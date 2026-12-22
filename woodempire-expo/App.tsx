import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { ActivityIndicator, AppState, BackHandler, Platform, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { Asset } from 'expo-asset';
import { File, Paths } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { nativeHead } from './bridge';

/**
 * Wood Empire Tycoon — Expo kabuğu. Oyun tek dosyalık HTML olarak WebView içinde çalışır.
 *  - navigator.vibrate → gerçek titreşim; arka plana geçiş oyuna bildirilir (kayıt + çevrimdışı kazanç).
 *  - Kayıt WebView'ın localStorage'ında durur, her kayıtta uygulama belgelerine de yedeklenir.
 *  - Prestij ve sıfırlama sayfayı yeniler: WebView baştan kurulur.
 */
const GAME = require('./assets/game.html');
// react-native-webview 14'ün birleşik prop tipi bu TypeScript sürümünde `never`e çöküyor; yalnız tip gevşetiliyor.
const GameView = WebView as unknown as ComponentType<Record<string, unknown>>;
const backup = () => new File(Paths.document, 'wood-empire-save.json');

function readBackup(): string {
  try { const f = backup(); return f.exists ? f.textSync() : ''; } catch { return ''; }
}

export default function App() {
  useKeepAwake();
  const [page, setPage] = useState<{ html: string; run: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const web = useRef<{ injectJavaScript: (js: string) => void } | null>(null);
  const raw = useRef('');

  // Oyunu (yeniden) kurar; en güncel yedek sayfaya gömülür.
  const mount = useCallback(() => {
    const html = raw.current.replace('<!--NATIVE-->', () => nativeHead(readBackup()));
    setPage((p) => ({ html, run: (p?.run ?? 0) + 1 }));
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const asset = Asset.fromModule(GAME);
        await asset.downloadAsync();
        raw.current = await new File(asset.localUri ?? asset.uri).text();
        mount();
      } catch (e) {
        setError(String((e as Error)?.message ?? e));
      }
    })();
  }, [mount]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'inactive') return;
      web.current?.injectJavaScript(`window.__weActive && window.__weActive(${st === 'active'}); true;`);
    });
    return () => sub.remove();
  }, []);

  // Android geri tuşu: önce açık pencereyi kapatır, açık pencere yoksa uygulamadan çıkar.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const h = BackHandler.addEventListener('hardwareBackPress', () => {
      web.current?.injectJavaScript('window.__weBack && window.__weBack(); true;');
      return true;
    });
    return () => h.remove();
  }, []);

  const onMessage = useCallback((e: WebViewMessageEvent) => {
    try {
      const m = JSON.parse(e.nativeEvent.data) as { t: string; p?: number | number[]; v?: string };
      if (m.t === 'save' && m.v) backup().write(m.v);
      else if (m.t === 'wipe') { const f = backup(); if (f.exists) f.delete(); }
      else if (m.t === 'reload') mount();
      else if (m.t === 'exit') BackHandler.exitApp();
      else if (m.t === 'haptic') {
        const strong = Array.isArray(m.p) || (typeof m.p === 'number' && m.p > 14);
        Haptics.impactAsync(strong ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    } catch { /* bozuk mesaj yok sayılır */ }
  }, [mount]);

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.err}>Oyun yüklenemedi</Text>
        <Text style={styles.errSub}>{error}</Text>
      </View>
    );
  }
  if (!page) {
    return <View style={styles.center}><ActivityIndicator size="large" color="#f5c24a" /></View>;
  }
  return (
    <View style={styles.root}>
      <StatusBar hidden />
      <GameView
        key={page.run}
        ref={web}
        style={styles.web}
        originWhitelist={['*']}
        source={{ html: page.html, baseUrl: 'https://woodempire.app/' }}
        onMessage={onMessage}
        onContentProcessDidTerminate={mount}
        onRenderProcessGone={mount}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        bounces={false}
        overScrollMode="never"
        scrollEnabled={false}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        setSupportMultipleWindows={false}
        androidLayerType="hardware"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#12301c' },
  web: { flex: 1, backgroundColor: '#12301c' },
  center: { flex: 1, backgroundColor: '#12301c', alignItems: 'center', justifyContent: 'center', padding: 24 },
  err: { color: '#fff6dd', fontSize: 20, fontWeight: '700' },
  errSub: { color: '#cfe0bd', marginTop: 8, textAlign: 'center' },
});
