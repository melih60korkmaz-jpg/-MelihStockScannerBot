// Yeni bosluk algoritmasi guvenlik kurallari: varsayilan 'eski'; aday sinirlari; gercek bosluk karakteri yoksa aday YOK.
import { SPACE_MODE_VARSAYILAN, spacingCandidate } from '../../docs/pdf2epub/reflow.mjs';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('HATA:', m); } };
ok(SPACE_MODE_VARSAYILAN === 'otomatik', 'varsayilan mod otomatik (kullanici onayli); geri donus: sabiti eski yap');
const rep = (v, n) => Array(n).fill(v), mark = rep(0.2, 40);
ok(spacingCandidate(0.17, mark, rep(0.2, 99)).rejected, 'gercek bosluk <100: aday reddedilmeli (mevcut davranis)');
ok(spacingCandidate(0.17, mark, []).rejected, 'bosluk yok: aday reddedilmeli');
ok(spacingCandidate(0.17, mark, rep(0.06, 200)).rejected, 'bosluk genisligi <0.10: reddedilmeli');
ok(spacingCandidate(0.17, rep(0.09, 40), rep(0.2, 200)).rejected, 'hesaplanan esik <0.10: reddedilmeli (kirpilmaz)');
const c = spacingCandidate(0.17, rep(0.15, 40), rep(0.2, 200)); ok(!c.rejected && c.thr >= 0.10 && c.thr <= 0.17 && c.explicit, 'gecerli aday siniri icinde olmali: ' + JSON.stringify(c));
const h = spacingCandidate(0.14, rep(0.5, 40), rep(0.2, 200)); ok(h.thr <= 0.14, 'esik mevcut esigin USTUNE cikamaz');
const e = spacingCandidate(0.17, [], rep(0.2, 200)); ok(!e.rejected && e.thr === 0.17, 'isaret yoksa esik degismez, yalniz ayri bosluk ogeleri');
console.log(bad ? 'BOSLUK MOD KURALLARI: BASARISIZ' : 'BOSLUK MOD KURALLARI: TAMAM (varsayilan otomatik (geri donus: eski); aday siniri 0.10..mevcut esik; gercek bosluk karakteri yoksa aday yok)'); process.exit(bad ? 1 : 0);
