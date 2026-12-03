# NFD (ayrisik harf) PDF: EPUB metni, dogru metinle kelime kelime ayni olmali ve tamami NFC olmali (normalizasyon oncesi/sonrasi karsilastirma)
import sys, zipfile, re, unicodedata, difflib
epub, truth = sys.argv[1], sys.argv[2]
t = open(truth, encoding='utf-8').read()
z = zipfile.ZipFile(epub); h = ''.join(z.read(x).decode() for x in sorted(z.namelist()) if re.match(r'OEBPS/c\d+\.xhtml', x)); h = h[h.index('<body'):]
txt = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', h)).strip()
bad = []
if txt != unicodedata.normalize('NFC', txt): bad.append('cikti NFC degil')
if re.search(r'[̀-ͯ]', txt): bad.append('ayri duran birlestirici isaret var')
tw, ow = unicodedata.normalize('NFC', t).split(), txt.split()
sm = difflib.SequenceMatcher(None, tw, ow, autojunk=False)
diff = [(tw[a:b], ow[c:d]) for op, a, b, c, d in sm.get_opcodes() if op != 'equal']
if diff: bad.append(f'{len(diff)} kelime farki: {diff[:4]}')
# harf sayilari birebir ayni mi
for ch in 'çğıöşüÇĞİÖŞÜâîû':
    if t.count(ch) != txt.count(ch): bad.append(f'{ch}: {t.count(ch)} yerine {txt.count(ch)}')
print('NFD/NFC:', 'TAMAM (%d kelime birebir, hepsi NFC)' % len(tw) if not bad else 'FARK VAR ' + '; '.join(bad)); sys.exit(1 if bad else 0)
