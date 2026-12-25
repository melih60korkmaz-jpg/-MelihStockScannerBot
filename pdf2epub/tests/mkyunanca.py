#!/usr/bin/env python3
"""Yunanca alinti iceren bozuk katmanli PDF: ekranda dogru Yunanca gorunur, metin katmani anlamsiz harf dizisidir (ClearScan'deki gibi). Kullanim: mkyunanca.py cikti.pdf"""
import sys, glob, os, tempfile
from fontTools.ttLib import TTFont as FT
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
F = glob.glob('/usr/share/fonts/**/DejaVuSerif.ttf', recursive=True)[0]
ESLE = dict(zip('AqE7wGJXQxWjF', 'λόγοςικτδαήεπ'))   # katmandaki harf -> ekrandaki sekil
ft = FT(F); cm = dict(ft.getBestCmap())
for t in ft['cmap'].tables:
    if t.isUnicode():
        for a, b in ESLE.items(): t.cmap[ord(a)] = cm[ord(b)]
tmp = os.path.join(tempfile.mkdtemp(), 'yun.ttf'); ft.save(tmp); pdfmetrics.registerFont(TTFont('Y', tmp))
ters = {b: a for a, b in ESLE.items()}; y_ = lambda s: ''.join(ters[c] for c in s)
LAYER = ['Bu kitapta söz anlamına gelen ' + y_('λόγος') + ' kelimesi çok sık geçiyor.', 'Tartışma sanatı için kullanılan ' + y_('διαλεκτική') + ' sözcüğü eskidir.', 'Güvenli bağlanma sağlıklı ilişkilerin temelidir.', 'Bu yüzden onların yaptıklarından bile utanmayın.', 'Çocukluk yaşantıları bugünkü ilişkilerinizi etkiler.']
W, H = 595, 842; c = canvas.Canvas(sys.argv[1], pagesize=(W, H)); c.setFont('Y', 13); y = 80
for l in LAYER: c.drawString(50, H - y, l); y += 26
c.showPage(); c.save()
