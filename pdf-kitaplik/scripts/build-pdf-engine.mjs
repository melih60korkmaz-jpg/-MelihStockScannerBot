// PDF.js'i tek, çevrimdışı bir HTML dosyasına paketler. pdfjs-dist güncellenince `npm run build:pdf`.
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';

const result = await build({
  entryPoints: ['src/services/pdf/engine.entry.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  target: 'safari16',
  loader: { '.wasm': 'binary' },
  define: { 'import.meta.url': '"file:///engine.js"' },
  legalComments: 'inline',
  write: false,
});

const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = `<!doctype html>
<!-- PDF.js (Apache-2.0, Mozilla), JBIG2 ve OpenJPEG çözücüleri dahil. Elle düzenlemeyin. -->
<html><head><meta charset="utf-8"></head><body><script>${script}</script></body></html>`;
await mkdir('assets/pdfjs', { recursive: true });
await writeFile('assets/pdfjs/engine.html', html);
console.log(`assets/pdfjs/engine.html: ${(html.length / 1e6).toFixed(1)} MB`);
