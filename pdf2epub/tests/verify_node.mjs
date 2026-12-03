// verifyEpub (uygulamadaki kalite kapisi) komut satiri: node verify_node.mjs kitap.epub [--bozuk=...]
import fs from 'node:fs';
import { verifyEpub } from '../../docs/pdf2epub/reflow.mjs';
const f = process.argv[2]; const buf = fs.readFileSync(f);
const r = await verifyEpub(new Blob([buf]), {});
console.log(JSON.stringify({ ok: r.ok, errors: r.errors, warnings: r.warnings, stats: r.stats }));
process.exit(r.ok ? 0 : 1);
