// PDF.js kurulumu ve dosyanın parça parça okunması. Bütün dosya hiçbir zaman WebView belleğine alınmaz.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerSource from 'raf:pdf-worker';
import jbig2 from 'pdfjs-dist/wasm/jbig2.wasm';
import openjpeg from 'pdfjs-dist/wasm/openjpeg.wasm';

import type { EngineMessage } from '../protocol.ts';

export { pdfjs };

declare global {
  interface Window {
    ReactNativeWebView: { postMessage(message: string): void };
    raf: Record<string, (...args: any[]) => unknown>;
  }
}

export const post = (message: EngineMessage) => window.ReactNativeWebView.postMessage(JSON.stringify(message));
export const fail = (error: unknown) => post({ type: 'error', message: String((error as Error)?.message ?? error) });

const WASM: Record<string, Uint8Array> = { 'jbig2.wasm': jbig2, 'openjpeg.wasm': openjpeg };

// Taranmış PDF'lerdeki JBIG2/JPEG2000 görselleri için çözücüler pakete gömülüdür.
class EmbeddedDataFactory {
  async fetch({ filename }: { filename: string }) {
    if (!WASM[filename]) throw new Error(`Gömülü değil: ${filename}`);
    return WASM[filename].slice();
  }
}

/** Arayüz donmasın diye ayrı iş parçacığı denenir; açılamazsa ana iş parçacığında çalışır. */
function startWorker(): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const inline = () => {
      if (settled) return;
      settled = true;
      const script = document.createElement('script');
      script.textContent = workerSource;
      document.head.appendChild(script);
      resolve();
    };
    try {
      const url = URL.createObjectURL(
        new Blob([workerSource, '\nself.postMessage({ rafWorker: true });'], { type: 'text/javascript' }),
      );
      const worker = new Worker(url);
      const timer = setTimeout(inline, 3000);
      worker.onerror = () => {
        clearTimeout(timer);
        worker.terminate();
        inline();
      };
      worker.addEventListener('message', function ready(event) {
        if (!event.data?.rafWorker || settled) return;
        settled = true;
        clearTimeout(timer);
        worker.removeEventListener('message', ready);
        pdfjs.GlobalWorkerOptions.workerPort = worker;
        resolve();
      });
    } catch {
      inline();
    }
  });
}

const workerReady = startWorker();
let transport: InstanceType<typeof pdfjs.PDFDataRangeTransport> | null = null;

/** React Native'in `range` isteğine verdiği yanıt. */
export function receiveData(begin: number, base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  transport?.onDataRange(begin, bytes);
}

/** Parola isteyen dosyada `onPassword` verilmezse açma işlemi hata ile biter. */
export async function openDocument(length: number, onPassword?: (submit: (value: string) => void, wrong: boolean) => void) {
  await workerReady;
  transport = new pdfjs.PDFDataRangeTransport(length, null);
  transport.requestDataRange = (begin: number, end: number) => post({ type: 'range', begin, end });
  const task = pdfjs.getDocument({
    range: transport,
    rangeChunkSize: 512 * 1024,
    disableAutoFetch: true,
    disableStream: true,
    BinaryDataFactory: EmbeddedDataFactory,
    useWorkerFetch: false,
    wasmUrl: 'embedded/',
    isEvalSupported: false,
  } as any);
  if (onPassword) task.onPassword = (submit: (value: string) => void, reason: number) => onPassword(submit, reason === 2);
  return task.promise;
}
