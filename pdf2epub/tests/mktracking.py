#!/usr/bin/env python3
"""Harf aralığı (tracking) ve boşluk karakteri olmayan dizgileri taklit eden PDF'ler üretir.
pdf.js, iki yazı parçası arası 0,10-0,60 em ise metne kendisi boşluk koyar; bu, kelime ortalarına boşluk sokar ("uçuyor du").
Kullanım: python mktracking.py cikti_klasoru    -> iz_glyph.pdf, iz_nospace.pdf, iz_glyphtj.pdf (+ doğru metin: *.pdf.txt)
"""
import random, sys, os
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A5
random.seed(3)
base = "uçuyordu planladığı düşmeye öğrenme yanlış anlaşılmıştır kariyerinin motorunun yağ basıncında düşüş olduğunu fark etti gecenin bir yarısında yükseklikte tek başına uçuyordu fabrikaya üretime devam edebilmesi için gereken parçaları taşıdığı önemli uçuş yapıyordu".split()
asc = {'ç': 'c', 'ı': 'i', 'ğ': 'g', 'ö': 'o', 'ş': 's', 'ü': 'u'}
a = lambda w: ''.join(asc.get(ch, ch) for ch in w)
esc = lambda w: w.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)')

def make(path, style):
    c = canvas.Canvas(path, pagesize=A5); truth = []
    for pg in range(3):
        y = A5[1] - 60
        for _ in range(30):
            ln = [a(random.choice(base)) for _ in range(random.randint(4, 6))]
            parts = []
            for wi, w in enumerate(ln):
                chunks = [w]
                if len(w) > 5:   # kelime içinde 0-2 yerde küçük boşluk (0,115-0,175 em)
                    cut = sorted(set(random.randint(2, len(w) - 2) for _ in range(random.randint(0, 2)))); prev = 0; chunks = []
                    for k in cut: chunks.append(w[prev:k]); prev = k
                    chunks.append(w[prev:])
                seq = []
                for ci, ch in enumerate(chunks):
                    seq.append('(' + esc(ch) + ')')
                    if ci < len(chunks) - 1: seq.append(str(-random.choice([115, 125, 140, 160, 175])))
                parts.append(' '.join(seq))
                if wi < len(ln) - 1:
                    if style == 'glyph': parts.append('( )')                                         # gerçek boşluk glifi
                    elif style == 'nospace': parts.append(str(-random.choice([260, 290, 320, 350])))  # boşluk glifi yok, yalnız aralık (LaTeX gibi)
                    else: parts.append(f'( ) {-random.choice([40, 90])}')                             # boşluk glifi + ek aralık
            t = c.beginText(30, y); t.setFont('Times-Roman', 11); t._code.append('[' + ' '.join(parts) + '] TJ'); c.drawText(t); y -= 14
            truth.append(' '.join(ln))
        c.showPage()
    c.save(); open(path + '.txt', 'w').write('\n'.join(truth))

out = sys.argv[1]; os.makedirs(out, exist_ok=True)
for n, st in (('iz_glyph', 'glyph'), ('iz_nospace', 'nospace'), ('iz_glyphtj', 'glyph_tj')): make(os.path.join(out, n + '.pdf'), st)
