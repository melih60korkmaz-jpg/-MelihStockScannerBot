// PDF.js'i tek, çevrimdışı bir HTML dosyasına paketler. Motor veya pdfjs-dist değişince `npm run build:pdf`.
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/** Worker kaynağı metin olarak gömülür: hem ayrı iş parçacığında hem yedek olarak aynı kopya kullanılır. */
const workerPlugin = {
  name: 'pdf-worker',
  setup({ onResolve, onLoad }) {
    onResolve({ filter: /^raf:pdf-worker$/ }, () => ({ path: 'worker', namespace: 'raf' }));
    onLoad({ filter: /.*/, namespace: 'raf' }, async () => {
      const worker = await build({
        entryPoints: [require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs')],
        bundle: true,
        minify: true,
        format: 'iife',
        target: 'safari16',
        define: { 'import.meta.url': '"file:///worker.js"' },
        legalComments: 'inline',
        write: false,
      });
      return { contents: worker.outputFiles[0].text, loader: 'text' };
    });
  },
};

const result = await build({
  entryPoints: ['src/services/pdf/engine/index.ts'],
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  target: 'safari16',
  loader: { '.wasm': 'binary' },
  define: { 'import.meta.url': '"file:///engine.js"' },
  plugins: [workerPlugin],
  legalComments: 'inline',
  write: false,
});

const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = `<!doctype html>
<!-- PDF.js (Apache-2.0, Mozilla), JBIG2 ve OpenJPEG çözücüleri dahil. Elle düzenlemeyin. -->
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
</head><body><script>${script}</script></body></html>`;
await mkdir('assets/pdfjs', { recursive: true });
await writeFile('assets/pdfjs/engine.html', html);
console.log(`assets/pdfjs/engine.html: ${(html.length / 1e6).toFixed(1)} MB`);
