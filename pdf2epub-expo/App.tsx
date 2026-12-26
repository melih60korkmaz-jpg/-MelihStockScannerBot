import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { ActivityIndicator, Appearance, AppState, Platform, SafeAreaView, StatusBar as RNStatusBar, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { Asset } from 'expo-asset';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Sharing from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import { decodeBase64, SaveSession, type Msg, type Sink } from './src/bridge';
import { ParcaDeposu, type ParcaMsg } from './src/parca';
import { IslemDeposu, type Db, type IslemMsg, type Kaynak } from './src/islem';

/**
 * PDF → EPUB — Expo sarmalayıcı.
 * Dönüştürücü (pdf.js tabanlı, tek dosyalık HTML) bir WebView içinde çalışır; PDF telefondan çıkmaz.
 * Sayfa EPUB'u parça parça buraya yollar, burada dosyaya yazılır ve paylaşım menüsü (Kitaplar / Dosyalar) açılır.
 */
const CONVERTER = require('./assets/converter.html');
const PARCALAR: Record<string, number> = {
  trgenis: require('./assets/parca/trgenis.b64'), lib: require('./assets/parca/lib.b64'), worker: require('./assets/parca/worker.b64'),
  core: require('./assets/parca/core.b64'), coresimd: require('./assets/parca/coresimd.b64'), lang: require('./assets/parca/lang.b64'), grc: require('./assets/parca/grc.b64'),
};
const parcaDosya = async (ad: string) => {
  const m = PARCALAR[ad]; if (m === undefined) throw new Error('Parça yok: ' + ad);
  const a = Asset.fromModule(m); await a.downloadAsync(); return new File(a.localUri ?? a.uri);
};
const parcalar = new ParcaDeposu(async ad => (await parcaDosya(ad)).text());
// react-native-webview 14'ün birleşik prop tipi bu TypeScript sürümünde `never`e çöküyor; çalışma zamanı etkilenmez.
const Web = WebView as unknown as ComponentType<Record<string, unknown>>;

// Cache altında kendi klasörümüz; her kayıtta temizlenir (telefon dolmasın).
const outDir = () => new Directory(Paths.cache, 'pdf2epub');

function makeSink(): Sink {
  let file: File | null = null;
  let handle: { writeBytes(b: Uint8Array): Promise<void>; close(): void } | null = null;
  const close = () => { try { handle?.close(); } catch { /* zaten kapali */ } handle = null; };
  return {
    async begin(name) {
      close();
      const dir = outDir();
      try { if (dir.exists) dir.delete(); } catch { /* eski dosyalar silinemezse yine de devam */ }
      dir.create({ idempotent: true, intermediates: true });
      file = new File(dir, name);
      file.create({ overwrite: true });
      handle = file.open(FileMode.Truncate);
    },
    async write(bytes) {
      if (!handle) throw new Error('Dosya acik degil');
      await handle.writeBytes(bytes);
    },
    async end() {
      if (!file) throw new Error('Dosya yok');
      close();
      return file.uri;
    },
    async abort() {
      close();
      try { if (file?.exists) file.delete(); } catch { /* yok say */ }
      file = null;
    },
  };
}

// Yarida kalan donusumler: kaynak PDF kopyasi kalici belgeler klasorunde (onbellek degil), okunan sayfalar SQLite'ta.
function makeKaynak(): Kaynak {
  const dir = new Directory(Paths.document, 'pdf2epub-kaynak'), dosya = (id: string) => new File(dir, id + '.pdf'), gecici = (id: string) => new File(dir, id + '.part');
  let yaz: ReturnType<File['open']> | null = null, oku: { id: string; h: ReturnType<File['open']> } | null = null;
  const kapat = () => { try { yaz?.close(); } catch { /* zaten kapali */ } yaz = null; try { oku?.h.close(); } catch { /* zaten kapali */ } oku = null; };
  return {
    async basla(id) { kapat(); dir.create({ idempotent: true, intermediates: true }); const f = gecici(id); f.create({ overwrite: true }); yaz = f.open(FileMode.Truncate); },
    async yaz(b) { if (!yaz) throw new Error('Dosya acik degil'); await yaz.writeBytes(b); },
    async bitir(id) { kapat(); const h = dosya(id); if (h.exists) h.delete(); gecici(id).rename(id + '.pdf'); return dosya(id).uri; },
    async boyut(id) { const f = dosya(id); return f.exists ? f.size ?? -1 : -1; },
    async oku(id, off, len) { if (oku?.id !== id) { kapat(); oku = { id, h: dosya(id).open(FileMode.ReadOnly) }; } oku.h.offset = off; return oku.h.readBytes(len); },
    async sil(id) { kapat(); for (const f of [dosya(id), gecici(id)]) if (f.exists) f.delete(); },
  };
}
// expo-sqlite bu Expo Go surumunde yoksa uygulama eskisi gibi calisir, yalniz kaldigi yerden devam olmaz.
let depoSozu: Promise<IslemDeposu | null> | null = null;
const depoAl = () => depoSozu ??= (async () => {
  try {
    const sql = require('expo-sqlite') as typeof import('expo-sqlite');
    const d = new IslemDeposu(await sql.openDatabaseAsync('pdf2epub-islem.db') as unknown as Db, makeKaynak(), decodeBase64);
    await d.kur(); return d;
  } catch { return null; }
})();

export default function App() {
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState(0);          // WebView'i yeniden kurmak icin
  const [notice, setNotice] = useState<string | null>(null);
  const web = useRef<{ injectJavaScript: (js: string) => void } | null>(null);
  const [webDark, setWebDark] = useState<boolean | null>(null);   // sayfanin sectigi tema (Ayarlar > Gorunum)
  const dark = webDark ?? Appearance.getColorScheme() === 'dark';

  useEffect(() => {
    (async () => {
      try {
        const asset = Asset.fromModule(CONVERTER);
        await asset.downloadAsync();
        setHtml(await new File(asset.localUri ?? asset.uri).text());
      } catch (e) {
        setError(String((e as Error)?.message ?? e));
      }
    })();
  }, []);

  // Arayuz acildiktan sonra ayri parcalar telefona alinir (varsa hemen biter); internet kesilse de donusum calissin.
  useEffect(() => {
    if (!html) return;
    const t = setTimeout(() => { (async () => { for (const ad of Object.keys(PARCALAR)) await parcaDosya(ad).catch(() => {}); })(); }, 3000);
    return () => clearTimeout(t);
  }, [html]);

  const ack = useCallback((id: number | undefined, ok: boolean, msg?: string, veri?: unknown) => {
    if (id === undefined) return;
    web.current?.injectJavaScript(`window.__nativeAck && window.__nativeAck(${id}, ${ok}, ${JSON.stringify(msg ?? '')}, ${JSON.stringify(veri ?? null).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')}); true;`);
  }, []);

  const session = useMemo(() => new SaveSession(makeSink(), async (uri, name) => {
    if (!(await Sharing.isAvailableAsync())) throw new Error('Bu cihazda paylaşım desteklenmiyor');
    await Sharing.shareAsync(uri, { mimeType: 'application/epub+zip', UTI: 'org.idpf.epub-container', dialogTitle: name });
  }), []);

  // Mesajlar sirayla islenir (parcalar sirasi bozulmasin).
  const queue = useRef<Promise<void>>(Promise.resolve());
  const onMessage = useCallback((e: WebViewMessageEvent) => {
    let m: Msg;
    try { m = JSON.parse(e.nativeEvent.data) as Msg; } catch { return; }
    if (m.t === 'theme') { setWebDark(!!(m as { dark?: boolean }).dark); return; }
    if (m.t === 'busy') {
      if (m.v) activateKeepAwakeAsync('convert').catch(() => {}); else deactivateKeepAwake('convert').catch(() => {});
      return;
    }
    queue.current = queue.current.then(async () => {
      try {
        if (m.t.startsWith('is-')) { const d = await depoAl(); if (!d) throw new Error('Kayit yok'); ack(m.id, true, '', await d.handle(m as IslemMsg)); }
        else if (m.t === 'parca') ack(m.id, true, '', await parcalar.handle(m as ParcaMsg));
        else { await session.handle(m); ack(m.id, true); }
      }
      catch (err) { ack(m.id, false, String((err as Error)?.message ?? err)); }
    });
  }, [ack, session]);

  // Arka plan: yeni sayfa okumasi baslatilmaz, geri gelince surer. iOS arka planda calismayi garanti etmez; o ana kadar okunan sayfalar zaten kayitlidir.
  useEffect(() => {
    let once = false;
    const s = AppState.addEventListener('change', st => {
      const v = st === 'background'; if (st === 'inactive' || v === once) return; once = v;
      web.current?.injectJavaScript(`window.__arkaplan && window.__arkaplan(${v}); true;`);
      queue.current = queue.current.then(async () => { await (await depoAl())?.arkaplan(v); }).catch(() => {});
    });
    return () => s.remove();
  }, []);

  // Bellek yetmeyip WebView surecu olurse (ozellikle buyuk PDF'lerde) uygulama bos ekranda kalmasin.
  const crashed = useCallback(() => {
    deactivateKeepAwake('convert').catch(() => {});
    setNotice('Bellek yetmedi, dönüştürücü yeniden başlatıldı. Aşağıda "Yarım kalan" görünüyorsa oradan devam et; görünmüyorsa kaliteyi "Küçük dosya" yapıp tekrar dene.');
    queue.current = queue.current.then(async () => { await (await depoAl())?.coktu(); }).catch(() => {}).then(() => setKey(k => k + 1));
  }, []);

  const bg = dark ? '#0B1713' : '#FAF9F5';
  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: bg }]}>
        <Text style={[styles.err, { color: dark ? '#E58B76' : '#B4533F' }]}>Uygulama yüklenemedi</Text>
        <Text style={styles.errSub}>{error}</Text>
      </View>
    );
  }
  if (!html) {
    return (
      <View style={[styles.center, { backgroundColor: bg }]}>
        <ActivityIndicator size="large" color={dark ? '#D6A85F' : '#173F35'} />
      </View>
    );
  }
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: bg, paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight ?? 0 : 0 }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      {notice ? (
        <Text style={styles.notice} onPress={() => setNotice(null)}>{notice}  (kapatmak için dokun)</Text>
      ) : null}
      <Web
        key={key}
        ref={web}
        style={[styles.web, { backgroundColor: bg }]}
        originWhitelist={['*']}
        source={{ html, baseUrl: 'https://pdf2epub.app/' }}
        injectedJavaScriptBeforeContentLoaded="window.__NATIVE_SHELL='expo'; true;"
        onMessage={onMessage}
        onContentProcessDidTerminate={crashed}
        onRenderProcessGone={crashed}
        javaScriptEnabled
        domStorageEnabled
        allowFileAccess
        allowsInlineMediaPlayback
        setSupportMultipleWindows={false}
        bounces={false}
        overScrollMode="never"
        cacheEnabled
        onError={() => setError('Dönüştürücü açılamadı. Uygulamayı kapatıp yeniden aç.')}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  web: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  err: { fontSize: 18, fontWeight: '700', marginBottom: 8 },
  errSub: { color: '#78847B', textAlign: 'center' },
  notice: { backgroundColor: '#F3E6CB', color: '#5A4216', padding: 12, fontSize: 13 },
});
