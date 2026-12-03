# Gercek Turkce kitaplarda sik gorulen yapilar: satir sonu tire, diyalog, dipnot, BUYUK HARF baslik, siir, numarali liste
import sys
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A5
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
D='/usr/share/fonts/truetype/liberation/LiberationSerif-'
for n,f in [('S','Regular'),('SB','Bold'),('SI','Italic')]: pdfmetrics.registerFont(TTFont(n,D+f+'.ttf'))
W,H=A5; c=canvas.Canvas(sys.argv[1],pagesize=A5); c.setTitle("Gercek Yapilar"); L=40; P=15
def page(lines, size=11, y=H-60, hdr=True):
    if hdr: c.setFont('SI',8); c.drawString(L,H-28,"Gerçek Yapılar — Test Kitabı")
    for t,*o in lines:
        f=o[0] if o else 'S'; s=o[1] if len(o)>1 else size; x=o[2] if len(o)>2 else L
        c.setFont(f,s); c.drawString(x,y,t); y-=s*1.4 if not (len(o)>3) else o[3]
    c.setFont('S',9); c.drawCentredString(W/2,20,str(c.getPageNumber())); c.showPage()
# 1: gercek satir sonu tire (kelime birlesmeli) + yan tire korunmali
page([("IŞIK VE İNSANIN DOĞASI",'SB',16,26),
("Öğrencilerin çalış-",),("malarını daha verimli kıl-",),("mak için gereken sabır, bü-",),("yük bir özveri ister. Ayrıca",),
("sosyo-ekonomik durum ve Türk-",),("Alman ilişkileri ile ilgili",),("uzun-vadeli planlar yapılır.",),
("Bu iş bitmiş-",),("ti ama kimse fark etme-",),("di, çünkü herkes meşguldü.",)])
# 2: diyalog satirlari
page([("— Nereye gidiyorsun? diye sordu Ayşe.",),("— Okula, dedi Ömer. Ders başlamak üzere.",),
("— Çok geç kaldın zaten.",),("Sustular. Dışarıda yağmur yağıyordu ve şehrin ışıkları",),("birer birer yanıyordu.",),
("“Hayat güzeldir,” demişti babası. “Yeter ki bak.”",),("‘Tek tırnak’ ve «Fransız tırnağı» da var; İstanbul’un, Çağlar’ın.",)])
# 3: dipnot
page([("Bu bilgi uzun süredir bilinmektedir¹. Sonuçlar ise tartışmalıdır.",),("Başka bir cümle burada devam eder ve paragrafı bitirir.",)],y=H-60)
c.setFont('S',8); c.line(L,90,L+80,90); c.drawString(L,78,"1 Ayrıntılı kaynak: Yılmaz, M. (2019). Öğrenme ve Bellek. İstanbul."); c.setFont('S',9); c.drawCentredString(W/2,20,'3'); c.showPage()
# 4: siir (kisa satirlar ayri kalmali) + numarali liste
page([("Gün ağarırken dağlar",'SI',11,15),("Uykudan uyanır yavaşça",'SI',11,15),("Bir kuş öter uzaklarda",'SI',11,15),("Işık düşer ovaya",'SI',11,30),
("1. Önce planını yap.",),("2. Sonra uygula.",),("3. En sonunda değerlendir.",),("(a) Birinci alt madde ve devamı",),("%25 oranında artış, 3,5 puan, 12.000 kişi, 14:30 saatinde.",)])
# 5: harf avi (buyuk/kucuk i-I, noktali/noktasiz)
page([("ığdır ılık İSTANBUL ISPARTA ışık İZMİR ığ ÖĞRENCİ çığ ÇIĞ",),("ŞEKER şeker GÜÇ güç ÖZ öz ĞÜŞÇÖİ ğüşçöı",),("iI İı ıİ i̇",)])
c.save()
