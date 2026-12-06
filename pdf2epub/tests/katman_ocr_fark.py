#!/usr/bin/env python3
"""EPUB metni ile bagimsiz sayfa-goruntusu OKUMASI (OCR) arasindaki kelime farklari (sayfa basina SequenceMatcher; yalniz birebir kelime degisimleri, >=4 harf).
Kullanim: katman_ocr_fark.py EPUB_KLASORU OCR_KLASORU [--ilk N] [--sayfa P]
UYARI: OCR de hata yapar (ozel adlar, hala/hâlâ gibi); sayilar 'OCR'dan farkli kelime' demektir, kesin hata sayisi degildir. Kesin dogru kaynak: sayfa goruntusu (elle bakilan ornekler)."""
import re, glob, html, difflib, collections, sys
TOK = re.compile(r"[^\W\d_]+", re.U); d = sys.argv[1]; o = sys.argv[2]; N = int(sys.argv[sys.argv.index('--ilk') + 1]) if '--ilk' in sys.argv else 25
only = int(sys.argv[sys.argv.index('--sayfa') + 1]) if '--sayfa' in sys.argv else None
out = {}; cur = 1
for f in sorted(glob.glob(d + '/OEBPS/c*.xhtml')):
    t = open(f, encoding='utf8').read(); parts = re.split(r'<span class="pg" id="pg(\d+)"></span>', t)
    cl = lambda s: html.unescape(re.sub(r'<[^>]+>', ' ', s.replace('­', '')))
    out.setdefault(cur, []).append(cl(parts[0]))
    for k in range(1, len(parts), 2): cur = int(parts[k]); out.setdefault(cur, []).append(cl(parts[k + 1]))
pairs = collections.Counter(); tot = mism = 0; pgs = set()
for pg, v in sorted(out.items()):
    if only and pg != only: continue
    try: r = re.sub(r'(\w)[-]\s*\n\s*(\w)', r'\1\2', open(f'{o}/p-{pg:03d}.txt', encoding='utf8').read())
    except OSError: continue
    a, b = TOK.findall(' '.join(v)), TOK.findall(r); tot += len(a)
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if tag == 'replace' and i2 - i1 == j2 - j1:
            for x, y in zip(a[i1:i2], b[j1:j2]):
                if x != y and len(x) >= 4: pairs[(x, y)] += 1; mism += 1; pgs.add(pg)
print(f'EPUB kelime {tot}; OCRdan farkli (birebir degisim, >=4 harf) {mism}; sayfa {len(pgs)}')
print(pairs.most_common(N))
