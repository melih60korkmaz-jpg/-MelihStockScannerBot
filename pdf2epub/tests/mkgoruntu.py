#!/usr/bin/env python3
"""ClearScan benzeri PDF: yazi tipinin kod->sekil eslemesi bilerek bozuk (kod 'q' ekranda 'm', kod 'w' ekranda 'ğ' gorunur: "qutlu"=mutlu, "dewiştirmek"=değiştirmek): metin katmani ile gorunen sayfa farkli.
Kullanim: mkgoruntu.py cikti.pdf"""
import sys, glob, os, tempfile
from fontTools.ttLib import TTFont as FT
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
F = glob.glob('/usr/share/fonts/**/LiberationSerif-Regular.ttf', recursive=True)[0]
ft = FT(F); cm = ft.getBestCmap()
for t in ft['cmap'].tables:
    if t.isUnicode():
        t.cmap[ord('q')] = cm[ord('m')]; t.cmap[ord('w')] = cm[ord('ğ')]
tmp = os.path.join(tempfile.mkdtemp(), 'bozuk.ttf'); ft.save(tmp)
pdfmetrics.registerFont(TTFont('S', tmp))
LAYER = ['Bu yüzden onların yaptıklarınızdan bile utanmayın.', 'Hayatınızı dewiştirmek ve qutlu olmak istiyorsanız başlayın.', 'Kendinizi eleştirmek yerine anlamaya çalışın.', 'Terapist bu duyguların kaynağını sizinle birlikte araştırır.', 'Çocukluk yaşantıları bugünkü ilişkilerinizi etkiler.', 'Güvenli bağlanma sağlıklı ilişkilerin temelidir.']
W, H = 595, 842
c = canvas.Canvas(sys.argv[1], pagesize=(W, H)); c.setFont('S', 13); y = 80
for l in LAYER: c.drawString(50, H - y, l); y += 26
c.showPage(); c.save()
