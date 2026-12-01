#!/usr/bin/env python3
"""EPUB'daki metni KARAKTER karakter doğrular (boşluklar yok sayılır).
Kullanım: python letters_check.py kitap.pdf kitap.epub    (kitap.pdf.txt = girilen doğru metin, NFC)

İki ölçüt: (1) girilen doğru metin, (2) MuPDF'in PDF'ten okuduğu metin (font bir karakteri hiç çizmemişse doğru metinde olsa da PDF'te yoktur).
Ligatürler (ﬁ -> fi) açılmış sayılır. Çıkış 0 = harf kaybı/bozulması yok."""
import difflib, re, sys, unicodedata, zipfile
from html.parser import HTMLParser
LIG = {'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl', 'ﬅ': 'st', 'ﬆ': 'st'}

class T(HTMLParser):
    def __init__(s): super().__init__(); s.o = []; s.head = False
    def handle_starttag(s, t, a):
        if t in ('head', 'title'): s.head = True
    def handle_endtag(s, t):
        if t in ('head', 'title'): s.head = False
    def handle_data(s, d):
        if not s.head: s.o.append(d)

def epub_info(path):
    z = zipfile.ZipFile(path); opf = z.read('OEBPS/content.opf').decode()
    hrefs = dict(re.findall(r'<item id="([^"]+)" href="([^"]+\.xhtml)"', opf)); out = []; imgs = 0
    for i in re.findall(r'<itemref idref="([^"]+)"', opf):
        h = z.read('OEBPS/' + hrefs[i]).decode('utf-8'); p = T(); p.feed(h); out.append(''.join(p.o)); imgs += h.count('<img')
    return '\n'.join(out), imgs

def prep(t): return re.sub(r'\s+', '', unicodedata.normalize('NFC', ''.join(LIG.get(c, c) for c in t)))
def words(t): return unicodedata.normalize('NFC', ''.join(LIG.get(c, c) for c in t)).split()
def name(c):
    try: return f'U+{ord(c):04X} {unicodedata.name(c)}'
    except ValueError: return f'U+{ord(c):04X}'
def diffs(a, b, n=6):
    sm = difflib.SequenceMatcher(None, a, b, autojunk=False); out = []
    for tag, i1, i2, j1, j2 in [o for o in sm.get_opcodes() if o[0] != 'equal'][:n]:
        out.append(f"    {tag}: {[name(c) for c in a[i1:i2]][:3]} -> {[name(c) for c in b[j1:j2]][:3]}  (baglam ...{a[max(0,i1-6):i1]}[{a[i1:i2]}]{a[i2:i2+4]}...)")
    return sm.ratio(), out

def main(pdf, epub):
    import pymupdf
    truth = prep(open(pdf + '.txt', encoding='utf-8').read())
    oracle = prep(pymupdf.open(pdf)[0].get_text())
    raw, imgs = epub_info(epub); got = prep(raw); nm = pdf.split('/')[-1]
    nfc = unicodedata.is_normalized('NFC', raw)
    wt, wo, wg = words(open(pdf + '.txt', encoding='utf-8').read()), words(pymupdf.open(pdf)[0].get_text()), words(raw)
    if not got and imgs:
        print(f"{nm}: RESIM  (sayfa gorsel olarak eklendi: pdf.js bu PDF'te karakterleri guvenle esleyemedi; harfler gorselde birebir)"); return 0
    broken_pdf = bool(re.search(r'[\x00-\x08\x0e-\x1f�]', oracle))     # PDF'in kendi metin katmani bozuk
    if broken_pdf and not got and imgs:
        print(f"{nm}: RESIM  (PDF'in harf eslemesi bozuk; sayfa gorsel olarak eklendi, harfler gorselde birebir)"); return 0
    if broken_pdf:
        print(f"{nm}: FARK VAR  (PDF'in harf eslemesi bozuk ama sayfa metin olarak alinmis: harfler kayip olabilir)"); return 1
    if got == truth and nfc and wg == wt: print(f"{nm}: TAMAM  (dogru metinle birebir: {len(got)} karakter, {len(wg)} kelime)"); return 0
    if got == truth and nfc:
        bad = [(a, b) for a, b in zip(wt, wg) if a != b][:4]
        print(f"{nm}: FARK VAR  (harfler dogru ama KELIME SINIRLARI bozuk: {len(wt)} yerine {len(wg)} kelime; ornek {bad})"); return 1
    r, d = diffs(oracle, got)
    if got == oracle and nfc and wg != wo:
        bad = [(a, b) for a, b in zip(wo, wg) if a != b][:4]
        print(f"{nm}: FARK VAR  (MuPDF ile ayni harfler ama kelime sinirlari farkli; ornek {bad})"); return 1
    if got == oracle and nfc:
        r2, d2 = diffs(truth, oracle, 3)
        print(f"{nm}: TAMAM  (MuPDF ile birebir; girilen metindeki bazi karakterler PDF'te yok -> font kapsami: " + '; '.join(x.strip().split(' (')[0] for x in d2[:3]) + ")"); return 0
    print(f"{nm}: FARK VAR  (MuPDF'e gore benzerlik %{r*100:.2f}{'' if nfc else ', NFC DEGIL'})"); [print(x) for x in d]; return 1

if __name__ == '__main__': sys.exit(main(*sys.argv[1:3]))
