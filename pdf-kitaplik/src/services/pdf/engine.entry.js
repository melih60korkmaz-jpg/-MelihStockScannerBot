// WebView içinde çalışır; scripts/build-pdf-engine.mjs bunu assets/pdfjs/engine.html'e paketler.
// İnternet ve ayrı worker dosyası kullanmaz: worker modülü ana iş parçacığında yüklenir.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import jbig2 from 'pdfjs-dist/wasm/jbig2.wasm';
import openjpeg from 'pdfjs-dist/wasm/openjpeg.wasm';

const COVER_WIDTH = 240;
const WASM = { 'jbig2.wasm': jbig2, 'openjpeg.wasm': openjpeg };

// Taranmış PDF'lerdeki JBIG2/JPEG2000 görselleri için çözücüler pakete gömülüdür.
class EmbeddedDataFactory {
  async fetch({ filename }) {
    if (!WASM[filename]) throw new Error(`Gömülü değil: ${filename}`);
    return WASM[filename].slice();
  }
}

const post = (message) => window.ReactNativeWebView.postMessage(JSON.stringify(message));

async function render(data) {
  const task = pdfjs.getDocument({
    data,
    BinaryDataFactory: EmbeddedDataFactory,
    useWorkerFetch: false,
    wasmUrl: 'embedded/',
    isEvalSupported: false,
  });
  try {
    const document_ = await task.promise;
    const page = await document_.getPage(1);
    const scale = COVER_WIDTH / page.getViewport({ scale: 1 }).width;
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    // Aşırı uzun sayfalar kapak oranında kırpılır.
    canvas.height = Math.round(Math.min(viewport.height, COVER_WIDTH * 2));
    await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport, background: '#ffffff' }).promise;
    post({ type: 'done', pageCount: document_.numPages, image: canvas.toDataURL('image/jpeg', 0.82).split(',')[1] });
  } finally {
    await task.destroy();
  }
}

const fail = (error) => post({ type: 'error', message: String(error?.message ?? error) });
const chunks = [];

window.raf = {
  /** Kitabı doğrudan yerel dosyadan okur; izin yoksa React Native'den veriyi ister. */
  fromUrl(url) {
    const request = new XMLHttpRequest();
    request.open('GET', url);
    request.responseType = 'arraybuffer';
    request.onload = () => {
      if (!request.response?.byteLength) return post({ type: 'need-data' });
      render(new Uint8Array(request.response)).catch(fail);
    };
    request.onerror = () => post({ type: 'need-data' });
    request.send();
  },
  chunk(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    chunks.push(bytes);
  },
  fromChunks() {
    const data = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0));
    let offset = 0;
    for (const c of chunks.splice(0)) {
      data.set(c, offset);
      offset += c.length;
    }
    render(data).catch(fail);
  },
};

post({ type: 'ready' });
