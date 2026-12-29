import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import { useEffect, useImperativeHandle, useRef, useState, type ComponentType, type Ref } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';

import type { EngineMessage, ReaderOptions } from '../../services/pdf/protocol';
import { openRange } from '../../services/storage/bookFiles';

// Paketin sınıf tipi bu TypeScript sürümünde `never`e çöküyor; özellik tipleri korunarak yeniden tanımlanır.
const Web = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebView> }>;

let installed: Promise<string> | null = null;

/** Paketteki motoru belge klasörüne kopyalar; uygulama başına bir kez. */
function installEngine(): Promise<string> {
  installed ??= (async () => {
    const asset = Asset.fromModule(require('../../../assets/pdfjs/engine.html'));
    await asset.downloadAsync();
    new Directory(Paths.document, 'pdfjs').create({ intermediates: true, idempotent: true });
    const target = new File(Paths.document, 'pdfjs/engine.html');
    await new File(asset.localUri!).copy(target, { overwrite: true });
    return target.uri;
  })().catch((error) => {
    installed = null;
    throw error;
  });
  return installed;
}

export interface EngineHandle {
  call(command: string, ...args: unknown[]): void;
}

interface Props {
  filePath: string;
  fileSize: number;
  /** Verilirse okuyucu, verilmezse yalnızca kapak üretilir. */
  reader?: ReaderOptions;
  onMessage: (message: EngineMessage) => void;
  onFail: (reason: string) => void;
  ref?: Ref<EngineHandle>;
  style?: StyleProp<ViewStyle>;
}

/** PDF.js motorunu barındırır ve istediği dosya parçalarını besler. */
export function EngineView({ filePath, fileSize, reader, onMessage, onFail, ref, style }: Props) {
  const webView = useRef<WebView>(null);
  const range = useRef<ReturnType<typeof openRange> | null>(null);
  const [uri, setUri] = useState<string | null>(null);

  const call = (command: string, ...args: unknown[]) =>
    webView.current?.injectJavaScript(`window.raf && window.raf.${command}(...${JSON.stringify(args)});true;`);
  useImperativeHandle(ref, () => ({ call }), []);

  useEffect(() => {
    let active = true;
    installEngine().then(
      (value) => active && setUri(value),
      () => active && onFail('PDF motoru kurulamadı'),
    );
    return () => {
      active = false;
      range.current?.close();
      range.current = null;
    };
  }, []);

  const receive = (event: WebViewMessageEvent) => {
    const message = JSON.parse(event.nativeEvent.data) as EngineMessage;
    try {
      if (message.type === 'ready') {
        range.current?.close();
        range.current = openRange(filePath);
        if (reader) call('read', fileSize, reader);
        else call('cover', fileSize);
      } else if (message.type === 'range') {
        range.current?.read(message.begin, Math.min(message.end, fileSize)).then(
          (data) => data !== null && call('data', message.begin, data),
          () => onFail('Dosya okunamadı'),
        );
      } else onMessage(message);
    } catch {
      onFail('Dosya açılamadı');
    }
  };

  if (!uri) return null;
  return (
    <Web
      ref={webView}
      source={{ uri }}
      style={[styles.web, style]}
      originWhitelist={['file://*', 'blob:*', 'about:*']}
      allowingReadAccessToURL={Paths.document.uri}
      allowFileAccess
      onMessage={receive}
      onError={() => onFail('PDF görüntüleyici yüklenemedi')}
      onContentProcessDidTerminate={() => onFail('Bellek yetersiz kaldı')}
      onRenderProcessGone={() => onFail('Bellek yetersiz kaldı')}
      scrollEnabled={false}
      bounces={false}
      hideKeyboardAccessoryView
      setSupportMultipleWindows={false}
    />
  );
}

const styles = StyleSheet.create({ web: { flex: 1, backgroundColor: 'transparent' } });
