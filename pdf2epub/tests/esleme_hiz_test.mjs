// Kelime sirasi eslemesinin hizli hali, duz (yavas) hesapla birebir ayni sonucu vermelidir. Asagidaki iki islev bilerek degistirilmemis eski surumdur (olcut).
import { _debug as Y } from '../../docs/pdf2epub/reflow.mjs'; import { loadTrDict } from '../../docs/pdf2epub/trdict.mjs';
const lev = (a, b) => { const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; };
function siraEsle(A, B) {
  const n = A.length, m = B.length; if (!n || !m || n * m > 1500000) return [];
  const W = m + 1, D = new Float32Array((n + 1) * W), T = new Uint8Array((n + 1) * W), memo = new Map();
  const ben = (x, y) => { if (x === y) return 0; const L = Math.max(x.length, y.length); if (Math.abs(x.length - y.length) > 3 || L < 3) return 9; const k = x + '|' + y; let v = memo.get(k); if (v === undefined) { const d = lev(x, y); v = d <= Math.ceil(L * 0.5) && d < L ? 0.35 + d / L : 9; memo.set(k, v); } return v; };
  for (let i = 1; i <= n; i++) { D[i * W] = i; T[i * W] = 2; }
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const x = A[i - 1], y = B[j - 1]; let b = D[(i - 1) * W + j] + 1, t = 2; const l = D[i * W + j - 1] + 1; if (l < b) { b = l; t = 3; }
    const d = D[(i - 1) * W + j - 1] + ben(x, y); if (d <= b) { b = d; t = 1; }
    if (i > 1 && y.length > A[i - 2].length && y.length >= x.length + A[i - 2].length - 1 && y.length <= x.length + A[i - 2].length + 2) { const d2 = D[(i - 2) * W + j - 1] + 0.2 + ben(A[i - 2] + x, y); if (d2 < b) { b = d2; t = 4; } }
    if (j > 1 && x.length > B[j - 2].length + 1 && Math.abs(x.length - y.length - B[j - 2].length) <= 1) { const d3 = D[(i - 1) * W + j - 2] + 0.2 + ben(x, B[j - 2] + y); if (d3 < b) { b = d3; t = 5; } }
    D[i * W + j] = b; T[i * W + j] = t; }
  let bj = 0; for (let j = 1; j <= m; j++) if (D[n * W + j] < D[n * W + bj]) bj = j;
  const st = []; let i = n, j = bj;
  while (i > 0) { const t = j === 0 ? 2 : T[i * W + j]; if (t === 1) { st.push({ i: i - 1, n: 1, j: j - 1, m: 1 }); i--; j--; } else if (t === 2) { st.push({ i: i - 1, n: 1, j: -1, m: 0 }); i--; } else if (t === 3) { st.push({ i: -1, n: 0, j: j - 1, m: 1 }); j--; } else if (t === 4) { st.push({ i: i - 2, n: 2, j: j - 1, m: 1 }); i -= 2; j--; } else { st.push({ i: i - 1, n: 1, j: j - 2, m: 2 }); i--; j -= 2; } }
  st.reverse(); const ayni = q => { const e = st[q]; return !!e && e.n === 1 && e.m === 1 && A[e.i] === B[e.j]; };
  return st.map((e, k) => ({ ...e, capa: (ayni(k - 1) && (ayni(k + 1) || ayni(k - 2))) || (ayni(k + 1) && ayni(k + 2)) })).filter(e => e.n && e.m);
}

const K = [...(await loadTrDict()).keys()].slice(0, 3000); let s = 7; const R = n => { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >> 8) % n; };
const boz = w => { const k = R(w.length); return R(2) ? w.slice(0, k) + 'ıiğlrnm'[R(7)] + w.slice(k + 1) : w.slice(0, k) + w.slice(k + 1); };
let fark = 0, te = 0, ty = 0;
for (let q = 0; q < 150; q++) { const B = Array.from({ length: 50 + R(400) }, () => K[R(3000)]), A = [], a = R(B.length >> 1);
  for (let i = a; i < Math.min(B.length, a + 5 + R(200)); i++) { const z = R(12); if (z === 0) continue; if (z === 1) A.push(boz(B[i])); else if (z === 2 && B[i].length > 4) A.push(B[i].slice(0, 2), B[i].slice(2)); else if (z === 3 && B[i + 1]) { A.push(B[i] + B[++i]); } else A.push(B[i]); }
  let t = performance.now(); const e = JSON.stringify(siraEsle(A, B)); te += performance.now() - t; t = performance.now(); const y = JSON.stringify(Y.siraEsle(A, B)); ty += performance.now() - t; if (e !== y) fark++; }
for (let q = 0; q < 50000; q++) { const a = K[R(3000)], b = R(2) ? boz(a) : K[R(3000)]; if (lev(a, b) !== Y.lev(a, b)) fark++; }
console.log(`ESLEME HIZI: ${fark ? 'FARK VAR ' + fark : 'TAMAM (sonuc ayni)'} eski ${te | 0} ms, yeni ${ty | 0} ms`); process.exit(fark ? 1 : 0);
