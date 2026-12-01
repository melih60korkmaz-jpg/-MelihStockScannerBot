import io, random, sys
from reportlab.lib.pagesizes import A5
from reportlab.platypus import BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, PageBreak, Table, TableStyle, Image as RLImage, NextPageTemplate
from reportlab.platypus.flowables import Flowable
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from reportlab.graphics.shapes import Drawing, Rect, String
from PIL import Image
OUT=sys.argv[1]; CHAPTERS=int(sys.argv[2]) if len(sys.argv)>2 else 5; HEAVY=len(sys.argv)<=3
random.seed(7)
D='/usr/share/fonts/truetype/liberation/LiberationSerif-'
for n,f in [('S','Regular'),('SB','Bold'),('SI','Italic'),('SBI','BoldItalic')]: pdfmetrics.registerFont(TTFont(n,D+f+'.ttf'))
registerFontFamily('S',normal='S',bold='SB',italic='SI',boldItalic='SBI')
W,H=A5
body=ParagraphStyle('b',fontName='S',fontSize=10,leading=14.5,alignment=4,firstLineIndent=14,embeddedHyphenation=1,uriWasteReduction=0.3)
body0=ParagraphStyle('b0',parent=body,firstLineIndent=0)
h1=ParagraphStyle('h1',fontName='SB',fontSize=22,leading=28,spaceBefore=40,spaceAfter=18)
h2=ParagraphStyle('h2',fontName='SB',fontSize=14,leading=19,spaceBefore=14,spaceAfter=6)
quote=ParagraphStyle('q',parent=body0,fontName='SI',leftIndent=18,rightIndent=18,fontSize=9.5)
bul=ParagraphStyle('bl',parent=body0,leftIndent=16,bulletIndent=4)
small=ParagraphStyle('sm',fontName='S',fontSize=7.5,leading=9.5)
words="öğrenme bellek tekrar aralıklı pratik hatırlama şeması bilişsel çalışma stratejisi anlamlandırma zihinsel model kalıcı bilgi unutma eğrisi geri çağırma sınav yoğunlaştırılmış karıştırarak çalışmak zorluk istenen başarı beceri uzmanlık sezgi deneyim motivasyon dikkat kavramsal öğrenci öğretmen araştırma bulgular kanıt değerlendirme düşünme biçimleri".split()
def sent():
    n=random.randint(8,18); w=[random.choice(words) for _ in range(n)]; w[0]=w[0].capitalize()
    return ' '.join(w)+random.choice(['.','.','.','?','!'])
import re
V='aeıioöuüAEIİOÖUÜ'
def soft(w):
    if len(w)<7 or not w.isalpha(): return w
    return re.sub(r'(?<=['+V+r'])(?=[^'+V+r']['+V+r'])','\u00ad',w)
def para(k): return re.sub(r'[^\s]+',lambda m:soft(m.group(0)),' '.join(sent() for _ in range(k)))
class Mark(Flowable):
    def __init__(s,key,title,lvl): super().__init__(); s.key,s.title,s.lvl=key,title,lvl
    def wrap(s,w,h): return (0,0)
    def draw(s): s.canv.bookmarkPage(s.key); s.canv.addOutlineEntry(s.title,s.key,s.lvl,0)
def hf(c,d):
    c.saveState(); c.setFont('SI',8); c.drawString(30,H-24,"Aklında Kalsın — Test Kitabı"); c.setFont('S',9); c.drawCentredString(W/2,18,str(d.page)); c.restoreState()
class Doc(BaseDocTemplate):
    def __init__(s,fn):
        super().__init__(fn,pagesize=A5,title="Aklında Kalsın (Test)",author="Test Yazar")
        one=Frame(30,40,W-60,H-80,id='one',leftPadding=0,rightPadding=0)
        c1=Frame(30,40,(W-60)/2-8,H-80,id='c1',leftPadding=0,rightPadding=0); c2=Frame(30+(W-60)/2+8,40,(W-60)/2-8,H-80,id='c2',leftPadding=0,rightPadding=0)
        s.addPageTemplates([PageTemplate(id='one',frames=[one],onPage=hf),PageTemplate(id='two',frames=[c1,c2],onPage=hf)])
chs=["Öğrenme Hakkında Yanlış Anlamalar","Aralıklı Tekrarın Gücü","Zorluk İstenen Bir Şeydir","Karıştırarak Çalışmak","Sonuç ve Öneriler"]
chs=[chs[i%5] if i<5 else f"Ek Bölüm {i+1}" for i in range(CHAPTERS)]
st=[Paragraph("İÇİNDEKİLER",h1)]
for i,t in enumerate(chs,1): st.append(Paragraph(f'<a href="#ch{i}" color="black">{i}. {t} ........ {5+i*6}</a>',body0))
st.append(PageBreak())
for i,t in enumerate(chs,1):
    st.append(Mark(f'ch{i}',f"{i}. {t}",0)); st.append(Paragraph(f'<a name="ch{i}"/>{i}. {t}',h1))
    st.append(Paragraph(para(5),body0))
    for _ in range(4): st.append(Paragraph(para(random.randint(3,6)),body))
    st.append(Paragraph("Alt Başlık Örneği",h2)); st.append(Mark(f'sh{i}',f"{i}.1 Alt başlık",1))
    st.append(Paragraph(para(4)+f' Bu önemli bir iddiadır<super>{i}</super>. '+para(3),body0))
    st.append(Paragraph('<i>"'+para(2)+'"</i> — bir araştırmacı',quote))
    for _ in range(2): st.append(Paragraph(para(random.randint(3,6)),body))
    for k in range(3): st.append(Paragraph(f'• <b>Madde {k+1}:</b> '+para(1),bul))
    st.append(Paragraph(para(4)+' <b>Kalın vurgu</b> ve <i>italik vurgu</i> içerir. Ayrıntılar için <a href="https://example.com/kaynak?a=1&amp;b=2" color="blue">bu bağlantıya</a> bakın.',body))
    if HEAVY and i==2:
        t=Table([["Yöntem","Başarı %","Süre (saat)"]]+[[f"Yöntem {k}",f"{40+k*7}",f"{k+1}"] for k in range(1,6)],colWidths=[90,60,70])
        t.setStyle(TableStyle([('FONT',(0,0),(-1,-1),'S',8.5),('GRID',(0,0),(-1,-1),.5,colors.grey),('BACKGROUND',(0,0),(-1,0),colors.lightgrey)]))
        st += [Spacer(1,8),t,Spacer(1,8)]
        d=Drawing(200,100); d.add(Rect(0,0,200,100,fillColor=colors.whitesmoke,strokeColor=colors.grey))
        for k in range(6): d.add(Rect(12+k*30,5,20,12+k*12,fillColor=colors.HexColor('#2563eb'),strokeColor=None))
        d.add(String(10,86,"Şekil 1: Başarı grafiği",fontName='S',fontSize=8)); st += [d,Spacer(1,8)]
        im=Image.new('RGB',(240,140))
        for x in range(240):
            for y in range(140): im.putpixel((x,y),(x,y*2%255,(x+y)%255))
        b=io.BytesIO(); im.save(b,'JPEG'); b.seek(0); st += [RLImage(b,200,117),Paragraph("Şekil 2: Örnek fotoğraf.",small),Spacer(1,8)]
    if HEAVY and i==3:
        st += [NextPageTemplate('two'),PageBreak()]
        for _ in range(14): st.append(Paragraph(para(random.randint(3,5)),body))
        st += [NextPageTemplate('one'),PageBreak()]
    if i<len(chs): st.append(PageBreak())
Doc(OUT).build(st)
