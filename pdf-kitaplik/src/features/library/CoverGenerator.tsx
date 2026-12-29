import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState, type ComponentType, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';

import { bookFileExists, readBase64 } from '../../services/storage/bookFiles';
import type { Book } from '../../types/models';
import { useLibrary } from './LibraryProvider';

/** Bu boyutun üstünde WebView belleği taşabilir. */
const MAX_DIRECT_BYTES = 150 * 1024 * 1024;
/** Dosya köprü üzerinden aktarılmak zorunda kalırsa. */
const MAX_BRIDGE_BYTES = 30 * 1024 * 1024;
const CHUNK = 512 * 1024;
const TIMEOUT_MS = 60_000;

// Paketin sınıf tipi bu TypeScript sürümünde `never`e çöküyor; özellik tipleri korunarak yeniden tanımlanır.
const EngineView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebView> }>;

/** Motoru, kitapların okunabildiği belge klasörüne kopyalar. */
async function installEngine(): Promise<string> {
  const asset = Asset.fromModule(require('../../../assets/pdfjs/engine.html'));
  await asset.downloadAsync();
  new Directory(Paths.document, 'pdfjs').create({ intermediates: true, idempotent: true });
  const target = new File(Paths.document, 'pdfjs/engine.html');
  await new File(asset.localUri!).copy(target, { overwrite: true });
  return target.uri;
}

/** Kapağı olmayan kitapları görünmeyen bir WebView'da sırayla işler. */
export function CoverGenerator() {
  const { books, addCover } = useLibrary();
  const [engine, setEngine] = useState<string | null>(null);
  // Başarısız kitap bu oturumda tekrar denenmez; rafta renkli sırtla kalır.
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());

  const next = books.find(
    (b) => b.pageCount === null && !failed.has(b.id) && b.fileSize <= MAX_DIRECT_BYTES && bookFileExists(b.filePath),
  );

  useEffect(() => {
    if (next && !engine) installEngine().then(setEngine, (error) => console.warn('PDF motoru kurulamadı', error));
  }, [next, engine]);

  const giveUp = useCallback((id: string) => setFailed((current) => new Set(current).add(id)), []);

  if (!next || !engine) return null;
  return <CoverJob key={next.id} book={next} engine={engine} onCover={addCover} onFail={giveUp} />;
}

interface JobProps {
  book: Book;
  engine: string;
  onCover: (id: string, pageCount: number, image: string) => Promise<void>;
  onFail: (id: string) => void;
}

function CoverJob({ book, engine, onCover, onFail }: JobProps) {
  const webView = useRef<WebView>(null);
  const fail = useCallback(() => onFail(book.id), [book.id, onFail]);

  useEffect(() => {
    const timer = setTimeout(fail, TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [fail]);

  const run = (script: string) => webView.current?.injectJavaScript(`${script};true;`);

  const sendThroughBridge = async () => {
    if (book.fileSize > MAX_BRIDGE_BYTES) return fail();
    const data = await readBase64(book.filePath);
    // Parça boyu 4'ün katı olduğu için her parça tek başına çözülebilir.
    for (let i = 0; i < data.length; i += CHUNK) run(`window.raf.chunk("${data.slice(i, i + CHUNK)}")`);
    run('window.raf.fromChunks()');
  };

  const onMessage = (event: WebViewMessageEvent) => {
    const message = JSON.parse(event.nativeEvent.data);
    if (message.type === 'ready') run(`window.raf.fromUrl(${JSON.stringify(`../${book.filePath}`)})`);
    else if (message.type === 'need-data') sendThroughBridge().catch(fail);
    else if (message.type === 'done') onCover(book.id, message.pageCount, message.image).catch(fail);
    else fail();
  };

  return (
    <View style={styles.hidden}>
      <EngineView
        ref={webView}
        source={{ uri: engine }}
        originWhitelist={['file://*']}
        allowingReadAccessToURL={Paths.document.uri}
        allowFileAccess
        allowFileAccessFromFileURLs
        onMessage={onMessage}
        onError={fail}
        onContentProcessDidTerminate={fail}
        onRenderProcessGone={fail}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' },
});
