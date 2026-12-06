# 520 sayfalik kitap: her sayfada Turkce duzyazi, her 8 sayfada cizimli kutu (tablo/sema benzeri), her 40 sayfada baslik. Bellek/sure/sayfa kaybi testi icin.
import sys
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A5
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
D='/usr/share/fonts/truetype/liberation/LiberationSerif-'
pdfmetrics.registerFont(TTFont('S',D+'Regular.ttf')); pdfmetrics.registerFont(TTFont('B',D+'Bold.ttf'))
c=canvas.Canvas(sys.argv[1],pagesize=A5); W,H=A5
cum=['Çocukluk yaşantıları bugünkü ilişkilerimizi derinden etkiler.','Güvenli bağlanma sağlıklı ilişkilerin temelidir.','Duygularınızı bastırmayın, onları fark edin ve ifade edin.','Şemalarınızı anlamak değişimin ilk adımıdır.','Öğrenilmiş davranışları yeniden değerlendirebilirsiniz.']
KONU=['ŞEMALARI ANLAMAK','TERK EDİLME','GÜVEN SORUNLARI','DUYGUSAL YOKSUNLUK','SOSYAL İZOLASYON','BAĞIMLILIK','KUSURLULUK','BAŞARISIZLIK','BOYUN EĞİCİLİK','YÜKSEK STANDARTLAR','HAKLILIK','ÖZDENETİM','DEĞİŞİMİN FELSEFESİ']
for p in range(520):
    y=H-50
    if p%40==0: c.setFont('B',15); c.drawString(40,y,KONU[p//40]); y-=30
    c.setFont('S',9.5)
    for i in range(22): c.drawString(40,y,'%s (%d.%d)'%(cum[(p+i)%5],p+1,i)); y-=13
    if p%8==3:
        c.rect(40,40,W-80,70); c.setFont('B',9); c.drawString(50,95,'PUANLARINIZI YORUMLAMA')
        for k in range(4): c.line(50,85-k*12,W-50,85-k*12)
    c.setFont('S',8); c.drawString(W/2,20,str(p+1)); c.showPage()
c.save()
