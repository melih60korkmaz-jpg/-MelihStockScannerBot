#!/usr/bin/env python3
"""Paragraf yapısını doğru metinle karşılaştırır (her satır = bir paragraf). Kullanım: python layout_check.py kitap.pdf kitap.epub
Ayrıca yarım boyutlu (<sup>/<sub>) metin kalmadığını doğrular."""
import re, sys, zipfile
pdf, epub = sys.argv[1:3]
z = zipfile.ZipFile(epub); h = ''.join(z.read(x).decode() for x in sorted(z.namelist()) if re.match(r'OEBPS/c\d+\.xhtml', x)); body = h[h.index('<body'):]
got = [re.sub(r'<[^>]+>', '', m[1]).strip() for m in re.findall(r'<(p|h\d|li)[^>]*>(.*?)</\1>', body)]
truth = [t.strip() for t in open(pdf + '.txt', encoding='utf-8').read().split('\n')]
ok = got == truth and '<sup>' not in body and '<sub>' not in body
print(f"{pdf.split('/')[-1]}: {'TAMAM' if ok else 'FARK VAR'} (paragraf {len(got)}/{len(truth)})")
if not ok:
    for g, t in zip(got, truth):
        if g != t: print('   cikan:', g[:140], '\n   dogru:', t[:140])
sys.exit(0 if ok else 1)
