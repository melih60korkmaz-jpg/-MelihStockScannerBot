#!/usr/bin/env python3
"""Kelime SINIRI olcumu: EPUB'taki bitisik yazim (BIRLESME hatasi) ve gereksiz bolunme (AYRILMA hatasi) ayri ayri sayilir.
Kullanim: bosluk_olcum.py EPUB_KLASORU --pdf kaynak.pdf            (referans: pdftotext, ayni metin katmaninin bagimsiz motoru)
          bosluk_olcum.py EPUB_KLASORU --ocr p-001.txt_klasoru     (referans: sayfa basina bir metin dosyasi: bagimsiz OCR ya da bilinen dogru metin)
          ... --json cikti.json   (olcumleri kaydet)   --ornek N  (ornek sayisi)
Yontem (deterministik, sozluksuz, tahminsiz): her sayfada referans ve EPUB kelime dizisi harf-katlanarak hizalanir (difflib). Birbirine uymayan blokta iki tarafin
BIRLESIMI ayni harf dizisiyse fark kelime SINIRIDIR: referans cok, EPUB az parca => birlesme; tersi => ayrilma. Iki taraf harf duzeyinde hizalanir; ESLESEN harflerin arasindaki kelime sinirlari karsilastirilir: referansta olup EPUB'ta olmayan sinir = birlesme, tersi = ayrilma (harf hatalari sinir olcumunu etkilemez).
Aciklanamayan farklar 'ref_only/epub_only/diger' olarak AYRICA raporlanir (gercek kayip adaylari GIZLENMEZ). Olcum, referansin dogrulugu kadar gecerlidir (sinirlar raporda)."""
import sys, re, glob, html, json, subprocess, difflib, os, argparse, unicodedata
ap = argparse.ArgumentParser(); ap.add_argument('epub'); ap.add_argument('--pdf'); ap.add_argument('--ocr'); ap.add_argument('--json'); ap.add_argument('--ornek', type=int, default=8); ap.add_argument('--ad', default='')
A = ap.parse_args()
FOLD = str.maketrans('ıüöşçğâîûİIÜÖŞÇĞ', 'iuoscgaiuiiuoscg')
def fold(w): return unicodedata.normalize('NFC', w).translate(FOLD).lower()
TOK = re.compile(r"[^\W\d_]+", re.U)
def tokens(t): return [fold(w) for w in TOK.findall(t)]
def dehyph(t): return re.sub(r'(\w)[-­]\s*\n\s*(\w)', r'\1\2', t)
# --- EPUB sayfalari
epub = {}; cur = 1
def clean(seg):
    seg = re.sub(r'<(figure|img)[^>]*>.*?(</figure>|/>)', ' ', seg, flags=re.S)
    return html.unescape(re.sub(r'<[^>]+>', ' ', seg.replace('\u00ad', '')))
for f in sorted(glob.glob(A.epub + '/OEBPS/c*.xhtml')):
    t = open(f, encoding='utf8').read(); parts = re.split(r'<span class="pg" id="pg(\d+)"></span>', t)
    epub.setdefault(cur, []).append(clean(parts[0]))      # sayfa isareti olmayan bas bolum: onceki dosyadaki son sayfaya aittir (bolum basliginda sayfa gecisi olabilir)
    for k in range(1, len(parts), 2):
        cur = int(parts[k]); epub.setdefault(cur, []).append(clean(parts[k + 1]))
# --- referans sayfalari
ref = {}
if A.pdf:
    out = subprocess.run(['pdftotext', '-enc', 'UTF-8', A.pdf, '-'], capture_output=True).stdout.decode('utf8', 'replace')
    for i, pg in enumerate(out.split('\f'), 1): ref[i] = dehyph(pg)
elif A.ocr:
    for f in glob.glob(A.ocr + '/p-*.txt'): ref[int(re.search(r'p-(\d+)', f)[1])] = dehyph(open(f, encoding='utf8').read())
else: sys.exit('--pdf ya da --ocr gerekli')
S = dict(sayfa=0, ref_kelime=0, epub_kelime=0, birlesme=0, ayrilma=0, ref_only=0, epub_only=0, harf_farkli_blok=0, diger=0)
ex = {k: [] for k in ('birlesme', 'ayrilma', 'ref_only', 'epub_only', 'diger')}
def add(k, v):
    if len(ex[k]) < A.ornek: ex[k].append(v)
import bisect
def anchors(a, b):
    """Patience hizalama: iki dizide de TEK kez gecen kelimelerden en uzun artan eslesme zinciri (sayfa/paragraf kaymalarina dayanikli, hizli)."""
    ca, cb = {}, {}
    for i, w in enumerate(a): ca[w] = ca.get(w, 0) + 1
    for j, w in enumerate(b): cb[w] = cb.get(w, 0) + 1
    pb = {w: j for j, w in enumerate(b) if cb[w] == 1}
    pairs = [(i, pb[w]) for i, w in enumerate(a) if ca[w] == 1 and w in pb]
    tails, idx, prev = [], [], [-1] * len(pairs)
    for k, (i, j) in enumerate(pairs):
        x = bisect.bisect_left(tails, j)
        if x == len(tails): tails.append(j); idx.append(k)
        else: tails[x] = j; idx[x] = k
        prev[k] = idx[x - 1] if x else -1
    out = []; k = idx[-1] if idx else -1
    while k >= 0: out.append(pairs[k]); k = prev[k]
    return out[::-1]
def segments(a, b):
    ai = bj = 0
    for i, j in anchors(a, b) + [(len(a), len(b))]:
        if i > ai or j > bj: yield ai, i, bj, j
        ai, bj = i + 1, j + 1
RA, RB = [], []
for pg in sorted(set(epub) & set(ref)):
    a, b = tokens(ref[pg]), tokens(' '.join(epub[pg]))
    if len(a) < 20: continue
    S['sayfa'] += 1; RA += a; RB += b
S['ref_kelime'] = len(RA); S['epub_kelime'] = len(RB)
def process(a, b):
    """a, b: kelime listeleri. Harf duzeyinde hizalar (>=4 harflik eslesen bloklar); eslesen harflerin arasindaki kelime sinirlarini karsilastirir."""
    cx, cy = ''.join(a), ''.join(b)
    ax = []; n_ = 0
    for w in a: ax.append((n_, n_ + len(w))); n_ += len(w)
    bx = []; n_ = 0
    for w in b: bx.append((n_, n_ + len(w))); n_ += len(w)
    rb = {s for s, _ in ax[1:]}; eb = {s for s, _ in bx[1:]}
    blocks = [m for m in difflib.SequenceMatcher(None, cx, cy, autojunk=False).get_matching_blocks() if m[2] >= 4]
    mx = bytearray(len(cx) + 1); my = bytearray(len(cy) + 1)
    jn = sp = 0
    for ii, jj, ln in blocks:
        for o in range(ln): mx[ii + o] = 1; my[jj + o] = 1
        for o in range(1, ln):
            r_, e_ = (ii + o) in rb, (jj + o) in eb
            if r_ and not e_: jn += 1; add('birlesme', (cx[max(0, ii + o - 8):ii + o] + '|' + cx[ii + o:ii + o + 8],))
            elif e_ and not r_: sp += 1; add('ayrilma', (cy[max(0, jj + o - 8):jj + o] + '|' + cy[jj + o:jj + o + 8],))
    S['birlesme'] += jn; S['ayrilma'] += sp
    for (s, e), w in zip(ax, a):
        if not any(mx[s:e]): S['ref_only'] += 1; add('ref_only', (w,))
    for (s, e), w in zip(bx, b):
        if not any(my[s:e]): S['epub_only'] += 1; add('epub_only', (w,))
for ai, ae, bj, be in segments(RA, RB):
    a, b = RA[ai:ae], RB[bj:be]
    if sum(map(len, a)) + sum(map(len, b)) <= 60000: process(a, b)
    else:                                  # cok buyuk aralik: once kelime duzeyinde bol, her blogu ayri isle
        for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
            if tag == 'equal': continue
            if sum(map(len, a[i1:i2])) + sum(map(len, b[j1:j2])) > 60000: S['diger'] += max(i2 - i1, j2 - j1); continue
            process(a[i1:i2], b[j1:j2])
n = max(1, S['ref_kelime'])
for k in ('birlesme', 'ayrilma', 'ref_only', 'epub_only', 'diger'): S[k + '_/10bin'] = round(S[k] * 1e4 / n, 1)
S['ad'] = A.ad or os.path.basename(A.epub.rstrip('/')); S['referans'] = 'pdftotext' if A.pdf else 'metin klasoru'; S['ornekler'] = ex
print(f"{S['ad']}: sayfa={S['sayfa']} ref_kelime={S['ref_kelime']} epub_kelime={S['epub_kelime']} | BIRLESME={S['birlesme']} (10bin kelimede {S['birlesme_/10bin']}) AYRILMA={S['ayrilma']} (10bin kelimede {S['ayrilma_/10bin']}) | ref_only={S['ref_only']} epub_only={S['epub_only']} diger={S['diger']}")
if A.json: json.dump(S, open(A.json, 'w'), ensure_ascii=False, indent=1)
