# Siir kitabi, sagi duzensiz (justify olmayan) duzyazi ve tiyatro metni
import sys, os, random, json
from reportlab.lib.pagesizes import A5
from reportlab.pdfgen import canvas
from reportlab.platypus import SimpleDocTemplate, Paragraph, PageBreak
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
D='/usr/share/fonts/truetype/liberation/LiberationSerif-'
for n,f in [('S','Regular'),('SB','Bold'),('SI','Italic')]: pdfmetrics.registerFont(TTFont(n,D+f+'.ttf'))
out=sys.argv[1]; os.makedirs(out,exist_ok=True); W,H=A5; random.seed(3)
POEMS=[("Deniz Türküsü",[["Gözlerin bir deniz gibi","Baktıkça kayboluyorum","Sessizliğin içinde","Adını fısıldıyorum"],["Ağaçlar eğilir yele","Kuşlar göçer güneye","Ben kalırım bu şehirde","Seni anarak geceye"]]),
("Şükrü’nün Evi",[["Çocukluğum o sokakta kaldı","Ihlamur kokan akşamlarda","İncecik bir ses çağırdı","Öğrendim ayrılığı: ğ ş ı"],["Üşüyen ellerim cebimde","Çığlık çığlığa bir kış","Güneş doğmadan yürüdüm","Küllenmiş düşlerin peşinde"],["Son kıta tek başına","Dört satır olmasa da","Kalır"]]),
("Orta Dizeler",[["Akşam inerken şehrin üstüne yavaşça","Sokak lambaları birer birer yanardı","Çocuklar eve dönerdi ellerinde ekmek","Annem pencereden bize el sallardı"],["Eski mahallenin taş döşeli yolunda","Rüzgârla savrulan yaprakları saydım","Geçmişin kokusu sindi her köşeye","Ben o günlere yeniden döndüm"]]),
("Uzun Dizeler",[["Dağların ardında ağaran sabahın ilk ışığı, ovanın üstüne usulca yayılırken","Çiftçinin ağır adımları toprağa karışır, kuşların şarkısı rüzgâra eşlik eder","Ben de kalkarım, ellerimde dünün yorgunluğu, gözlerimde yarının umudu","Köyün çeşmesinden akan serin su, çocukluğumun tüm özlemini yüzüme çarpar"],["Öğle olunca gölgeler kısalır, çınarın altında yaşlılar sessizce çay yudumlar","Akşam yaklaştıkça şehrin gürültüsü uzaklaşır, yüreğime tuhaf bir huzur dolar"]]),
("Yağmur",[["yağmur yağıyor","küçük harfle başlayan","modern bir şiir","noktasız ve virgülsüz"],["sokaklar ıslak","pencereler buğulu","ben içeride","sen hiçbir yerde"]])]
c=canvas.Canvas(out+'/siir.pdf',pagesize=A5); c.setTitle("Deniz Türküsü ve Diğer Şiirler"); c.setAuthor("Test Şair")
c.setFillColorRGB(.1,.2,.5); c.rect(0,0,W,H,fill=1); c.setFillColorRGB(1,1,1); c.setFont('SB',26); c.drawCentredString(W/2,H/2+20,"DENİZ TÜRKÜSÜ"); c.setFont('SI',14); c.drawCentredString(W/2,H/2-10,"Şiirler — Test Şair"); c.showPage()
for ti,(title,stanzas) in enumerate(POEMS):
    y=H-90; c.setFillColorRGB(0,0,0); c.setFont('SI',8); c.drawString(40,H-28,"Deniz Türküsü ve Diğer Şiirler"); c.setFont('SB',15); c.drawString(40,y,title); y-=34
    for st in stanzas:
        for k,ln in enumerate(st):
            x=40+(14 if (ti==0 and k%2==1) else 0)
            c.setFont('S',10.5 if ti==4 else 12); c.drawString(x,y,ln); y-=17
        y-=16
    c.setFont('S',9); c.drawCentredString(W/2,22,str(c.getPageNumber())); c.showPage()
# ortali siir
c.setFont('SB',15); c.drawCentredString(W/2,H-90,"Ortalı Dizeler"); y=H-125
for st in [["Ay doğdu denizin üstüne","Bir gümüş yol uzandı"],["Gemiler uyur limanda","Rüzgâr hafifçe esti"]]:
    for ln in st: c.setFont('SI',12); c.drawCentredString(W/2,y,ln); y-=17
    y-=16
c.setFont('S',9); c.drawCentredString(W/2,22,str(c.getPageNumber())); c.showPage(); c.save()
json.dump({"poems":[[s for s in st] for _,sts in POEMS for st in sts]+[["Ay doğdu denizin üstüne","Bir gümüş yol uzandı"],["Gemiler uyur limanda","Rüzgâr hafifçe esti"]]},open(out+'/siir.json','w'),ensure_ascii=False)
# sagi duzensiz duzyazi (ters-tam-dolu satirlar): siir sanilmamali
words="öğrenme bellek tekrar aralıklı pratik hatırlama şeması bilişsel çalışma stratejisi anlamlandırma zihinsel kalıcı bilgi unutma eğrisi geri çağırma sınav yoğunlaştırılmış karıştırarak çalışmak zorluk istenen başarı beceri uzmanlık sezgi deneyim motivasyon dikkat".split()
st=ParagraphStyle('r',fontName='S',fontSize=11,leading=16,alignment=0,firstLineIndent=14,spaceAfter=0)
doc=SimpleDocTemplate(out+'/duzyazi.pdf',pagesize=A5,leftMargin=45,rightMargin=45,topMargin=50,bottomMargin=50,title="Düzyazı")
fl=[]
for _ in range(40):
    fl.append(Paragraph(' '.join(' '.join(random.choice(words) for _ in range(random.randint(7,14))).capitalize()+'.' for _ in range(random.randint(3,6))),st))
doc.build(fl)
# tiyatro
c=canvas.Canvas(out+'/tiyatro.pdf',pagesize=A5); c.setTitle("Kış Masalı (Oyun)"); y=H-70
c.setFont('SB',15); c.drawCentredString(W/2,H-50,"BİRİNCİ PERDE"); y=H-90
script=[("(Sahne: Eski bir han. Akşam. İçeride ocak yanıyor.)",'SI',0),("AYŞE","SB",0),("Neredeydin bu kadar zamandır? Seni bekledim.","S",24),("ÖMER","SB",0),("Yolda kar vardı. Atım ayağını burktu.","S",24),("(Omuzundan kar tanelerini siler.)",'SI',24),("AYŞE","SB",0),("Hep böyle bahaneler bulursun.","S",24)]
for t,f,x in script:
    c.setFont(f,11.5); c.drawString(40+x,y,t); y-=19 if f=='SB' else 17
c.setFont('S',9); c.drawCentredString(W/2,22,str(c.getPageNumber())); c.showPage(); c.save()
