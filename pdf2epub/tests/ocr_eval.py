#!/usr/bin/env python3
"""OCR onarımını ölçer: EPUB'daki her sayfanın kelimelerini doğru metinle karşılaştırır.
Kullanım: python ocr_eval.py ocr.pdf.txt ocr.epub   -> doğru kelime oranı + yanlış düzeltme (doğruyken bozulan) sayısı"""
import difflib, re, sys, zipfile
from html.parser import HTMLParser
class P(HTMLParser):
    def __init__(s): super().__init__(); s.pages = []; s.cur = []; s.head = False
    def handle_starttag(s, t, a):
        a = dict(a)
        if t in ('head', 'title'): s.head = True
        if t == 'span' and a.get('class') == 'pg': s.pages.append(s.cur); s.cur = []
        if t in ('p', 'h1', 'h2', 'h3', 'h4', 'li', 'br'): s.cur.append(' ')
    def handle_endtag(s, t):
        if t in ('head', 'title'): s.head = False
    def handle_data(s, d):
        if not s.head: s.cur.append(d)
def epub_pages(path):
    z = zipfile.ZipFile(path); opf = z.read('OEBPS/content.opf').decode()
    hrefs = dict(re.findall(r'<item id="([^"]+)" href="([^"]+\.xhtml)"', opf)); allp = []; carry = []
    for i in re.findall(r'<itemref idref="([^"]+)"', opf):
        p = P(); p.feed(z.read('OEBPS/' + hrefs[i]).decode()); pages = p.pages + [p.cur]
        # ilk parca onceki sayfanin devamidir
        if allp: allp[-1] += pages[0]
        else: allp.append(pages[0])
        allp += pages[1:]
    return [''.join(x).split() for x in allp if ''.join(x).strip() or True]
def matched(T, E):
    sm = difflib.SequenceMatcher(None, T, E, autojunk=False); idx = set()
    for b in sm.get_matching_blocks(): idx.update(range(b.a, b.a + b.size))
    return idx
def main(truth, epub, base=None):
    T = [w for t in open(truth, encoding='utf-8').read().split('\f') for w in t.split()]
    E = [w for pg in epub_pages(epub) for w in pg]; m = matched(T, E); ok, tot = len(m), len(T)
    msg = f"dogru kelime: {ok}/{tot}  (%{100*ok/tot:.2f})   hatali/eksik: {tot-ok}"
    if base:   # base = onarimsiz EPUB: onarimin BOZDUGU (base'de dogru, burada yanlis) kelimeleri say
        mb = matched(T, [w for pg in epub_pages(base) for w in pg]); bad = mb - m
        # Sentetik dogru metindeki sozlukte olmayan unlu uyumu bozuk kelimeler ("toplanmiş", "verdı") duzeltilirse bozma sayilmaz: yalniz i/ı farki
        # ("düşündu", "değerlendirdu": ince govdeye kalin ek) ayni turden: u/ü yalniz dogru metindeki kelimenin ince/kalin uyumu bozuksa ve duzeltme kirigi azaltiyorsa esit sayilir
        fold0 = lambda w: w.replace('ı', 'i').replace('I', 'i').replace('İ', 'i')
        kirik = lambda w: (lambda u: sum((x in 'eiöü') != (y in 'eiöü') for x, y in zip(u, u[1:])))([c for c in w.replace('I', 'ı').replace('İ', 'i').lower() if c in 'aeıioöuü'])
        ayni = lambda t, e: fold0(t) == fold0(e) or (kirik(e) < kirik(t) and fold0(t).replace('ü', 'u') == fold0(e).replace('ü', 'u'))
        sm = difflib.SequenceMatcher(None, T, E, autojunk=False); benign = set()
        for t, i1, i2, j1, j2 in sm.get_opcodes():
            if t == 'replace' and i2 - i1 == j2 - j1: benign.update(i1 + k for k in range(i2 - i1) if ayni(T[i1 + k], E[j1 + k]))   # kelime kelime: yanindaki baska hata bunu bozulmus gostermesin
        bad -= benign
        if len(sys.argv) > 4: print('BOZULAN:', [T[k] for k in sorted(bad)])
        msg += f"   duzelttigi: {len(m - mb)}   BOZDUGU: {len(bad)}"
    print(msg); return ok, tot
if __name__ == '__main__': main(*sys.argv[1:4])
