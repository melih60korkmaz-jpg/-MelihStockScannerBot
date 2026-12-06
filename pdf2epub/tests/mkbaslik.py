# Baslik testi: buyuk harfli basliklarda karisan harf (BAÖIMLILIK, HAKLlLlK), govde cumlesi baslik boyutunda ("kaldınız."), dogru baslik (SAĞLIKLI YAŞAM) ve bos-sayfa
import sys
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A5
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
D='/usr/share/fonts/truetype/liberation/LiberationSerif-'
pdfmetrics.registerFont(TTFont('S',D+'Regular.ttf')); pdfmetrics.registerFont(TTFont('B',D+'Bold.ttf'))
c=canvas.Canvas(sys.argv[1],pagesize=A5); W,H=A5
body='Bu satır gövde metnidir ve yeterince uzundur ki sayfa dolsun diye yazılmıştır.'
heads=['SAĞLIKLI YAŞAM','BAÖIMLILIK ŞEMASI','BAŞARlSIZLlK SORUNLARI','DECIŞTIRMEK ISTIYORUM']
for p in range(5):
    y=H-60
    if p<4: c.setFont('B',16); c.drawString(40,y,heads[p]); y-=30
    c.setFont('S',10)
    if p==1:                       # baslik boyutunda, kucuk harfle baslayan govde cumlesi (baslik OLMAMALI)
        c.setFont('B',16); c.drawString(40,y,'kaldınız, çünkü yoruldunuz.'); y-=30; c.setFont('S',10)
    for i in range(0 if p==4 else 14): c.drawString(40,y,body+' %d'%i if False else body); y-=16
    c.showPage()
c.save()
