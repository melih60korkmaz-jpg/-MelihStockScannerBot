# Cozulmemis sorunlar icin uretilen PDF'ler: kucuk harfli uzun dizeler, (a)/(b) maddeleri, dipnot yeri, sagi duzensiz ve iki yana yasli duzyazi
import sys, os, random
from reportlab.lib.pagesizes import A5
from reportlab.pdfgen import canvas
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.pdfmetrics import stringWidth
D='/usr/share/fonts/truetype/liberation/LiberationSerif-'
for n,f in [('S','Regular'),('SB','Bold'),('SI','Italic')]: pdfmetrics.registerFont(TTFont(n,D+f+'.ttf'))
out=sys.argv[1]; os.makedirs(out,exist_ok=True); W,H=A5; random.seed(5)
# 1) kucuk harfle baslayan uzun dizeler (bes kita, her dize ~70-85 karakter; sayfa metin genisligi dize uzunluguna yakin)
LOW=[["sabahın ilk ışığında dağların ardından sessizce yükselir bir türkü","köylerin üstüne iner, çeşmelerde biriken suyun serinliğini yüzüme sürer yavaşça","ben de kalkarım yorgunluğumu dünde bırakıp","bir kuş öter uzaktan, rüzgâr onu alır götürür ovanın en uzak ucuna kadar"],
["öğle olunca gölgeler kısalır, çınarın altında yaşlılar çay yudumlar","akşam yaklaştıkça şehrin gürültüsü uzaklaşır, yüreğime tuhaf bir huzur dolar bu saatte","geceyi bekleyen yıldızlar birer birer yanar"],
["kimse bilmez nerede biter bu yol, kimse sormaz nereye gider bu nehir ve neden","ben yine de yürürüm","ayaklarım toprağı tanır, toprak da beni; ikimiz de aynı sessizliği severiz","bir gün durursam, bilin ki yorulmadım"]]
c=canvas.Canvas(out+'/kucuk_siir.pdf',pagesize=A5); c.setTitle("Küçük Harfli Uzun Şiir"); c.setAuthor("Test Şair")
c.setFont('SB',15); c.drawString(30,H-70,"Uzun Dizeler"); y=H-105
for st in LOW:
    for ln in st: c.setFont('S',10.2); c.drawString(30,y,ln); y-=15
    y-=15
c.showPage()
c.setFont('SB',15); c.drawString(30,H-70,"İkili Dizeler"); y=H-105
for st in [[LOW[0][2],LOW[0][3]],[LOW[1][2],LOW[1][1]],[LOW[2][1],LOW[2][3]]]:
    for ln in st: c.setFont('S',10.2); c.drawString(30,y,ln); y-=15
    y-=15
c.save()
json_poems=[LOW[0],LOW[1],LOW[2],[LOW[0][2],LOW[0][3]],[LOW[1][2],LOW[1][1]],[LOW[2][1],LOW[2][3]]]
import json; json.dump({'poems':json_poems},open(out+'/kucuk_siir.json','w'),ensure_ascii=False)
# 2) duzyazi: sagi duzensiz VE iki yana yasli (siir sanilmamali), ayni dizgi genisligi
words="gelişme bellek tekrar aralıklı pratik hatırlama şema bilişsel çalışma strateji anlamlandırma zihinsel kalıcı bilgi unutma eğri geri çağırma sınav yoğun karıştırma zorluk başarı beceri uzmanlık sezgi deneyim motivasyon dikkat öğrenci kitap okuma yazma".split()
def prose(path, align):
    st=ParagraphStyle('p',fontName='S',fontSize=10.2,leading=15,alignment=align,firstLineIndent=14)
    doc=SimpleDocTemplate(path,pagesize=A5,leftMargin=30,rightMargin=30,topMargin=50,bottomMargin=50,title="Düzyazı")
    fl=[Paragraph(' '.join((' '.join(random.choice(words) for _ in range(random.randint(8,15)))).capitalize()+'.' for _ in range(random.randint(3,6))),st) for _ in range(40)]
    doc.build(fl)
prose(out+'/ragged.pdf',0); prose(out+'/justified.pdf',4)
# 3) (a)/(b) maddeleri ve numarali maddeler; birlestirilmemeli
c=canvas.Canvas(out+'/maddeler.pdf',pagesize=A5); c.setTitle("Maddeler")
c.setFont('SB',15); c.drawString(40,H-60,"Hükümler"); y=H-95
items=["(a) Taraflar sözleşmeyi yazılı bildirimle feshedebilir; bildirim on gün önceden yapılır.","(b) Fesih halinde tarafların birbirine karşı yükümlülükleri sona erer.","(c) Mücbir sebep hallerinde süre uzar.","1) İlk koşul: ödeme peşin yapılır.","2) İkinci koşul: teslimat on gün içindedir.","a) Alt madde bir","b) Alt madde iki"]
c.setFont('S',11)
for t in items:
    # uzun maddeyi iki satira sar
    import textwrap
    for k,ln in enumerate(textwrap.wrap(t,58)): c.drawString(40+(18 if k else 0),y,ln); y-=15
    y-=2
c.setFont('S',11); c.drawString(40,y-10,"Bu paragraf maddelerden sonra gelen normal düzyazıdır ve ayrı kalmalıdır."); c.save()
# 4) dipnot: sayfa sonu dipnotu sonraki sayfaya sarkan cumlenin ortasina gelmemeli
c=canvas.Canvas(out+'/dipnot.pdf',pagesize=A5); c.setTitle("Dipnot")
body="Bu cümle birinci sayfada başlar ve dipnot işaretini taşır¹ ardından devam eder ve tamamlanmak üzere ikinci sayfaya geçerek burada sona erer. Sonra yeni bir cümle gelir."
def page(lines, foot, n):
    y=H-60; c.setFont('S',11)
    for ln in lines: c.drawString(40,y,ln); y-=15
    c.setFont('S',8.5); c.line(40,95,120,95); c.drawString(40,84,foot); c.setFont('S',9); c.drawCentredString(W/2,25,str(n))
import textwrap
L=textwrap.wrap(body,50)
page(["Giriş paragrafı sayfanın üst kısmında yer alır ve yeterince uzundur ki"]+["dipnot sayfanın altına yerleşsin. "+L[0]]+L[1:2],"¹ Dipnot metni birinci sayfanın altındadır.",1); c.showPage()
page(L[2:]+["İkinci sayfa ikinci paragraf: devam eden metin burada sürer."],"",2); c.save()
