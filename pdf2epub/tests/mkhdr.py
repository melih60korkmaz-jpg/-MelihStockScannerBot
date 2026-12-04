# Calisan ust bilgi ("Giriş") bir sayfada OCR hatasiyla "Gl ri ş" okunmus: bozuk ust bilgi de silinmeli, govde metni korunmali
import sys
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A5
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
D='/usr/share/fonts/truetype/liberation/LiberationSerif-'
pdfmetrics.registerFont(TTFont('S',D+'Regular.ttf'))
c=canvas.Canvas(sys.argv[1],pagesize=A5); W,H=A5
body=['Bu satır gövde metnidir ve yeterince uzundur ki sayfa dolsun diye yazılmıştır %d.'%i for i in range(1,24)]
for p in range(10):
    c.setFont('S',7); c.drawString(40,H-30,'Gl ri ş' if p==5 else 'Giriş')   # sayfa 6: bozuk ust bilgi
    c.setFont('S',10)
    y=H-70
    for i,l in enumerate(body): c.drawString(40,y,l.replace('%d' ,'') + ' s%d-%d'%(p,i)); y-=16
    c.setFont('S',8); c.drawString(W/2,25,str(p+1)); c.showPage()
c.save()
