#!/usr/bin/env python3
"""Hunspell Türkçe sözlüğünü (npm dictionary-tr 2.0.0; MIT, (c) 2014 Harun Reşit Zafer) çekimli biçimleriyle açar ve
en küçük sonlu özdevinir (DAWG) olarak docs/pdf2epub/trgenis.mjs dosyasına gömer. Tam eşleşme verir, yaklaşık değildir.
Kullanım: npm pack dictionary-tr@2.0.0; tar xzf ...; python3 make-trgenis.py package docs/pdf2epub/trgenis.mjs"""
import base64, collections, gzip, re, sys
src, out = sys.argv[1:3]; ALF = 'abcçdefgğhıijklmnoöpqrsştuüvwxyzâîû'; low = lambda s: s.replace('İ', 'i').replace('I', 'ı').lower()
aff = collections.defaultdict(list)
for l in open(src + '/index.aff', encoding='utf-8'):
    p = l.split()
    if len(p) == 5 and p[0] == 'SFX': assert p[2] == '0' and p[4] == '.'; aff[p[1]].append(p[3])
W = set()
for l in open(src + '/index.dic', encoding='utf-8'):
    w, _, f = l.strip().partition('/')
    if not w or w.isdigit(): continue
    W.add(low(w)); W.update(low(w + ad) for k in f.split(',') if f for ad in aff.get(k, ()))
W = sorted((w for w in W if re.fullmatch('[' + ALF + ']{2,30}', w)), key=lambda w: [ALF.index(c) for c in w])
reg = {}; kids = [{}]; fin = [False]; stack = [(0, None)]; prev = ''   # kids[dugum] = {harf: dugum}
def kapat(n):
    while len(stack) - 1 > n:
        node, c = stack.pop(); key = (fin[node], tuple(kids[node].items())); q = reg.get(key)
        if q is None: reg[key] = node
        else: kids[stack[-1][0]][c] = q
for w in W:
    k = 0
    while k < min(len(w), len(prev)) and w[k] == prev[k]: k += 1
    kapat(k)
    for c in w[k:]: kids.append({}); fin.append(False); kids[stack[-1][0]][c] = len(kids) - 1; stack.append((len(kids) - 1, c))
    fin[stack[-1][0]] = True; prev = w
kapat(0)
# dugumler genislik sirasiyla; her dugumun kenarlari ardisik. kenar: harf | son kenar 64 | kelime sonu 128, hedef: ilk kenar no (0 = yok)
order, seen, i = [0], {0}, 0
while i < len(order):
    for t in kids[order[i]].values():
        if t not in seen and kids[t]: seen.add(t); order.append(t)
    i += 1
pos, p = {}, 1
for n in order: pos[n] = p; p += len(kids[n])
A, T = bytearray([0]), [0]
for n in order:
    E = list(kids[n].items())
    for k, (c, t) in enumerate(E): A.append(ALF.index(c) | (64 if k == len(E) - 1 else 0) | (128 if fin[t] else 0)); T.append(pos.get(t, 0))
raw = len(A).to_bytes(4, 'little') + bytes(A) + bytes(t & 255 for t in T) + bytes(t >> 8 & 255 for t in T) + bytes(t >> 16 for t in T)
z = gzip.compress(raw, 9, mtime=0)
open(out, 'w', encoding='utf-8').write(f"""// Otomatik uretildi (pdf2epub/tools/make-trgenis.py). Kaynak: Hunspell Turkce sozlugu (dictionary-tr 2.0.0), MIT, (c) 2014 Harun Resit Zafer; bkz. trdict.NOTICE.md
// {len(W)} cekimli kelime, {len(A)} kenarli DAWG. Yalniz 'bu kelime gercek mi' sorusuna cevap verir; metne kelime eklemez, ag baglantisi kullanmaz.
const B64 = '{base64.b64encode(z).decode()}';
const ALF = '{ALF}';
let onbellek = null;
export async function loadTrGenis() {{
  if (onbellek) return onbellek;
  const u8 = Uint8Array.from(atob(B64), c => c.charCodeAt(0));
  const d = new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const n = d[0] | d[1] << 8 | d[2] << 16 | d[3] << 24, A = d.subarray(4, 4 + n), T = new Uint32Array(n), kod = new Int8Array(400).fill(-1);
  for (let i = 0; i < n; i++) T[i] = d[4 + n + i] | d[4 + 2 * n + i] << 8 | d[4 + 3 * n + i] << 16;
  [...ALF].forEach((c, i) => {{ kod[c.charCodeAt(0)] = i; }});
  const has = w => {{ if (w.length < 2) return false; let p = 1, son = false;
    for (let i = 0; i < w.length; i++) {{ const k = w.charCodeAt(i), c = k < 400 ? kod[k] : -1; if (c < 0 || !p) return false; for (;;) {{ const a = A[p]; if ((a & 63) === c) {{ son = a > 127; p = T[p]; break; }} if (a & 64) return false; p++; }} }}
    return son; }};
  return (onbellek = {{ has, size: {len(W)} }});
}}
""")
print(len(W), 'kelime', len(order), 'dugum', len(A), 'kenar', len(z) // 1024, 'KB gzip')
