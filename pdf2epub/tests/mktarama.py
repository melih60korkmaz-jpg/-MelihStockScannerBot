#!/usr/bin/env python3
"""Taranmis (yalniz resim) PDF: sayfa 1 = kapak benzeri kisa baslik, sayfa 2 = duz yazi sayfasi (metin katmani YOK). Kullanim: mktarama.py cikti.pdf"""
import sys, io, glob
from PIL import Image, ImageDraw, ImageFont
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
F = glob.glob('/usr/share/fonts/**/LiberationSerif-Regular.ttf', recursive=True)[0]
W, H, S = 595, 842, 3
def page(lines, size):
    im = Image.new('L', (W * S, H * S), 255); d = ImageDraw.Draw(im); f = ImageFont.truetype(F, size * S); y = 90
    for t in lines: d.text((50 * S, y * S), t, font=f, fill=0); y += int(size * 1.9)
    b = io.BytesIO(); im.save(b, 'PNG'); b.seek(0); return b
cover = page(['HAYATI YENİDEN', 'KEŞFEDİN'], 34)
txt = page(['Çocukluk yaşantıları bugünkü ilişkilerimizi derinden etkiler ve bu etkiyi',
 'fark etmek değişimin ilk adımıdır. Terapist, danışanla birlikte bu duyguların',
 'kaynağını araştırır ve sağlıklı başa çıkma yollarını birlikte bulmaya çalışır.',
 'Güvenli bağlanma, sağlıklı ilişkilerin temelidir ve kendimizi anlamamıza yardım',
 'eder. Kendinizi eleştirmek yerine anlamaya çalışmak hayatınızı kolaylaştırır.',
 'Bu yüzden duygularınızı bastırmayın, onları fark edin ve ifade etmeyi öğrenin.'], 12)
c = canvas.Canvas(sys.argv[1], pagesize=(W, H))
for b in (cover, txt): c.drawImage(ImageReader(b), 0, 0, W, H); c.showPage()
c.save()
