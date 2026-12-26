// Akan metin dönüştürücüyü Node'da çalıştırır (tarayıcıdakiyle aynı kod): node reflow_node.mjs kitap.pdf cikti_klasoru
import * as pdfjs from '../../docs/pdf2epub/lib/pdf.min.mjs';
import { convertReflowable, tsvSatirlari, sozlukBirlestir } from '../../docs/pdf2epub/reflow.mjs';
import { loadTrDict } from '../../docs/pdf2epub/trdict.mjs';
import { loadTrGenis } from '../../docs/pdf2epub/trgenis.mjs';
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), lib = path.join(here, '../../docs/pdf2epub/lib');
const { createCanvas } = createRequire(here + '/')('@napi-rs/canvas');
pdfjs.GlobalWorkerOptions.workerSrc = path.join(lib, 'pdf.worker.min.mjs');
const T0 = Date.now();
const [,, pdfPath, outDir] = process.argv;
const pdf = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(pdfPath)), isEvalSupported: false, standardFontDataUrl: lib + '/standard_fonts/', verbosity: 0 }).promise;
fs.rmSync(outDir, { recursive: true, force: true }); fs.mkdirSync(outDir, { recursive: true });
const env = { makeCanvas: (w, h) => { const canvas = createCanvas(w, h); return { canvas, ctx: canvas.getContext('2d') }; },
  encode: async (c, kind, q) => new Uint8Array(kind === 'png' ? c.toBuffer('image/png') : c.toBuffer('image/jpeg', Math.round(q * 100))), uuid: () => crypto.randomUUID() };
const addFile = async (p, d) => { const f = path.join(outDir, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, d); };
const meta = await pdf.getMetadata().catch(() => ({}));
const imageText = process.env.IMGTEXT_DIR ? async n => { const f = path.join(process.env.IMGTEXT_DIR, 'p-' + String(n).padStart(3, '0') + '.txt'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; } : null;   // sayfa goruntusunden bagimsiz OCR (tesseract) ciktilari
if (imageText && process.env.GRCTSV_DIR) imageText.yunanca = async n => { const f = path.join(process.env.GRCTSV_DIR, 'p-' + String(n).padStart(3, '0') + '.tsv'); return fs.existsSync(f) ? tsvSatirlari(fs.readFileSync(f, 'utf8')) : null; };
const r = await convertReflowable({ pdf, pdfjs, env, addFile, imageText, repair: process.env.REPAIR || 'auto', dict: process.env.NODICT ? null : process.env.DARSOZLUK ? await loadTrDict() : sozlukBirlestir(await loadTrDict(), await loadTrGenis()), layout: process.env.LAYOUT || 'siki', spaceMode: process.env.SPACEMODE || undefined, title: (meta.info && meta.info.Title) || path.basename(pdfPath, '.pdf'), author: meta.info && meta.info.Author });
console.log(JSON.stringify({ pages: r.n, chapters: r.chapters, figures: r.figures, scanPages: r.scanPages, droppedLines: r.droppedLines, failed: r.failed, errors: r.errors, repair: { mode: r.repair.mode, merged: r.repair.merged, corrected: r.repair.corrected, nfd: r.repair.nfdMarks } }));

fs.writeFileSync(path.join(outDir,'_rapor.json'),JSON.stringify({fontReport:r.fontReport,perf:r.perf,headSuspect:r.headSuspect,outlineMiss:r.outlineMiss,outlineCount:r.outlineCount,srcCompare:r.srcCompare,pageStats:(r.pageQuality||{}).stats,pages:r.n,scanPages:r.scanPages,lossyPages:r.lossyPages||[],junkPages:r.junkPages||[],ocrPages:r.ocrPages||0,failed:r.failed,sanitized:r.sanitizedChars||0,spacing:r.spacing||null,repair:{dipnot:r.repair.dipnot||null,italik:r.repair.italik||null,imageVerify:r.repair.imageVerify||null,mode:r.repair.mode,merged:r.repair.merged,corrected:r.repair.corrected,camel:r.repair.camel||0,spaced:r.repair.spaced||0,dictFixed:r.repair.dictFixed||0,report:(r.repair.report||[])}}));
console.error(`PERF: sure=${((Date.now() - T0) / 1000).toFixed(1)} sn, en yuksek bellek=${Math.round(process.resourceUsage().maxRSS / 1024)} MB, sayfa=${r.n}, cropSuspect=${(r.cropSuspectPages || []).length} [${(r.cropSuspectPages || []).slice(0, 30).join(",")}], vec=${r.vecRegions}`);
