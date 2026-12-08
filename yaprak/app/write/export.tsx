import React, { useState } from 'react';
import { Alert, ScrollView, Share, Switch, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { Button, ErrorState, H, Loading } from '../../src/components/ui';
import * as api from '../../src/lib/api';
import * as a3 from '../../src/lib/api3';
import { buildEpub } from '../../src/lib/export/epub';
import { buildDocx } from '../../src/lib/export/docx';
import { buildPdfHtml } from '../../src/lib/export/pdfhtml';
import { slug } from '../../src/lib/export/common';
import { useAsync, friendly } from '../../src/lib/useAsync';
import { useAuth } from '../../src/lib/auth';
import { colors } from '../../src/lib/theme';

const FORMATS = {
  epub: { label: 'EPUB (Apple Books ve e-kitap okuyucular)', mime: 'application/epub+zip', uti: 'org.idpf.epub-container' },
  docx: { label: 'DOCX (Word, Pages, Google Docs)', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', uti: 'org.openxmlformats.wordprocessingml.document' },
  pdf: { label: 'PDF (okuma ve yazdırma)', mime: 'application/pdf', uti: 'com.adobe.pdf' },
} as const;
type Fmt = keyof typeof FORMATS;

/** Yazar kitabını cihazda üretilen EPUB/DOCX/PDF dosyası olarak dışa aktarır; yapay zekâ ya da sunucu dönüşümü kullanılmaz. */
export default function ExportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { userId } = useAuth();
  const book = useAsync(() => api.getBook(id), [id]);
  const [drafts, setDrafts] = useState(false); const [busy, setBusy] = useState<Fmt | 'txt' | null>(null);
  if (book.loading && !book.data) return <Loading />;
  if (!book.data || book.data.author_id !== userId) return <ErrorState message="Kitabı yalnızca sahibi dışa aktarabilir." />;
  async function run(f: Fmt) {
    setBusy(f);
    try {
      const data = await a3.loadExportBook(id, drafts); const name = slug(data.title);
      let uri: string;
      if (f === 'pdf') { uri = (await Print.printToFileAsync({ html: buildPdfHtml(data) })).uri; }
      else {
        const bytes = f === 'epub' ? buildEpub(data) : buildDocx(data);
        const file = new File(Paths.cache, `${name}.${f}`); file.create({ overwrite: true }); await file.write(bytes); uri = file.uri;
      }
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: FORMATS[f].mime, UTI: FORMATS[f].uti, dialogTitle: data.title });
      else Alert.alert('Dosya hazır', 'Bu cihazda paylaşım menüsü yok.');
    } catch (e) { Alert.alert('Dışa aktarılamadı', friendly(e)); } finally { setBusy(null); }
  }
  async function plain() { setBusy('txt'); try { await Share.share({ title: book.data!.title, message: await a3.manuscriptText(id) }); } catch (e) { Alert.alert('Yedek alınamadı', friendly(e)); } finally { setBusy(null); } }
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 60 }}>
      <Text style={{ fontSize: 20, fontWeight: '800', color: colors.ink }}>{book.data.title}</Text>
      <Text style={{ color: colors.sub, lineHeight: 19 }}>Kitabın kapağı, adı, yazar adı, içindekiler, bölüm başlıkları, bölüm sırası ve paragraf düzeniyle cihazında üretilir. Metindeki görseller dosyaya alınmaz.</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Switch value={drafts} onValueChange={setDrafts} /><Text style={{ color: colors.ink, flex: 1 }}>Taslak bölümleri de ekle</Text></View>
      <H>Yayın hazırlığı</H>
      {(() => { const b = book.data!; const checks: [boolean, string][] = [[!!b.cover_url, 'Kapak görseli'], [!!(b.description ?? '').trim(), 'Kısa tanıtım yazısı'], [!!b.category_id, 'Kategori'], [(b.chapter_count ?? 0) > 0, 'En az bir yayımlanmış bölüm'], [b.visibility === 'published', 'Kitap yayında']];
        return <View style={{ gap: 4 }}>{checks.map(([ok, t]) => <Text key={t} style={{ color: ok ? colors.sageText : colors.blushText }}>{ok ? 'Hazır' : 'Eksik'}: {t}</Text>)}</View>; })()}
      <H>Biçim seç</H>
      {(Object.keys(FORMATS) as Fmt[]).map((f) => <Button key={f} title={busy === f ? 'Hazırlanıyor…' : FORMATS[f].label} disabled={!!busy} onPress={() => run(f)} />)}
      <H>Hızlı yedek</H>
      <Button kind="ghost" title={busy === 'txt' ? 'Hazırlanıyor…' : 'Düz metin olarak paylaş'} disabled={!!busy} onPress={plain} />
      <Text style={{ color: colors.sub, fontSize: 12, lineHeight: 17 }}>Dosya oluşunca paylaşım menüsü açılır: “Kitaplar”a, “Dosyalar”a veya e-postana gönderebilirsin.</Text>
    </ScrollView>
  );
}
