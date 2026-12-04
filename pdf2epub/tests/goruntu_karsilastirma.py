#!/usr/bin/env python3
"""EPUB metnini SAYFA GORUNTUSUNDEN bagimsiz okunmus metinle (tesseract ciktilari) sayfa sayfa karsilastirir. Kaynak PDF'in metin katmani bozuksa bile gercege en yakin olcudur.
Kullanim: goruntu_karsilastirma.py cikti.epub ocr_klasoru   (ocr_klasoru: p-001.txt ...)
Olculer: epub kelimesinin goruntude de gecme orani; goruntude olmayan kelimeler (supheli); en kotu sayfalar. Tahminle degisiklik yapmaz, yalniz raporlar."""
import sys, re, zipfile, os, unicodedata, collections, html
W = re.compile(r"[^\W\d_]{4,}", re.U)
def low(t): return unicodedata.normalize('NFC', t).replace('İ', 'i').replace('I', 'ı').lower()
z = zipfile.ZipFile(sys.argv[1]); pages = collections.defaultdict(list)
cur = 1
for n in sorted(x for x in z.namelist() if re.search(r'c\d+\.xhtml$', x)):
    h = z.read(n).decode('utf8')
    parts = re.split(r'<span class="pg" id="pg(\d+)"></span>', h)
    for k in range(1, len(parts), 2):
        pages[int(parts[k])].append(re.sub(r'<(figure|img)[^>]*>.*?(</figure>|/>)', ' ', parts[k + 1], flags=re.S))
tot = ok = 0; bad = []; worst = []
for pg, htm in sorted(pages.items()):
    fs = [os.path.join(sys.argv[2], 'p-%03d.txt' % q) for q in (pg - 1, pg, pg + 1)]   # paragraf sayfa sinirini asabilir: komsu sayfalar da sayilir
    if not os.path.exists(fs[1]): continue
    img = set(low(w) for f in fs if os.path.exists(f) for w in W.findall(open(f, encoding='utf8').read()))
    words = [low(w) for w in W.findall(html.unescape(re.sub(r'<[^>]+>', ' ', ' '.join(htm))))]
    if len(words) < 20 or len(img) < 20: continue
    m = sum(1 for w in words if w in img); tot += len(words); ok += m
    worst.append((len(words) - m, pg, [w for w in words if w not in img][:6]))
    for w in words:
        if w not in img: bad.append(w)
worst.sort(reverse=True)
print('EPUB kelimesi (>=4 harf) sayfa goruntusunde de bulunan: %d / %d (%%%.2f)' % (ok, tot, 100 * ok / max(1, tot)))
print('Goruntude bulunmayan kelime: %d (tesseract kendi hatalari ve italik/dekoratif yazilar dahil)' % (tot - ok))
print('Goruntuden dogrulanamayan en cok kelime iceren 8 sayfa:', [(p, n) for n, p, _ in worst[:8]])
print('Ornek:', [x for _, _, x in worst[:3]])
