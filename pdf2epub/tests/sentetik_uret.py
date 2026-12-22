"""Sentetik PDF seti: metni bilinen (altin) belgeler. Her biri icin EPUB harf dizisi altin metinle karsilastirilir (bosluklar sayilmaz).
Kullanim: sentetik_set.sh  (gerekenler: reportlab, pymupdf, node, tests/node_modules)"""
import json, fitz
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.pagesizes import A5
pdfmetrics.registerFont(TTFont('DV','/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'))
pdfmetrics.registerFont(TTFont('DVS','/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
GOLD={}
PARA=["Çocukların şımarık gülüşleri öğleden sonra ığdır'dan İstanbul'a uzanan yolda yankılandı.",
"Ağustos'ta Şişli'deki üç güzel öğrenci ürkek bir yağmurlu günün hüzünlü hikâyesini dinledi.",
"IĞDIR ISPARTA İZMİR İSTANBUL ŞANLIURFA ÇANAKKALE ÖĞRETMEN ÜNİVERSİTE",
"ığdır ısparta izmir istanbul şanlıurfa çanakkale öğretmen üniversite ışık ıslak"]
def wrap(c,t,font,size,w):
    words=t.split(); lines=[];cur=''
    for x in words:
        if c.stringWidth((cur+' '+x).strip(),font,size)>w: lines.append(cur);cur=x
        else: cur=(cur+' '+x).strip()
    if cur: lines.append(cur)
    return lines
def mk(name,pages,size=A5):
    c=canvas.Canvas(name,pagesize=size); txt=[]
    for pg in pages: pg(c,txt); c.showPage()
    c.save(); GOLD[name]=' '.join(txt)
def p_tam(c,txt):
    y=520; c.setFont('DV',11)
    for t in PARA*2:
        for l in wrap(c,t,'DV',11,300): c.drawString(40,y,l); y-=15
        y-=6; txt.append(t)
def p_iki(c,txt):
    c.setFont('DV',9); colx=[30,215]
    L=[PARA[1]*3, PARA[0]*3]
    for i,t in enumerate(L):
        y=520
        for l in wrap(c,t,'DV',9,160): c.drawString(colx[i],y,l); y-=12
        txt.append(t)
def p_tablo(c,txt):
    c.setFont('DVS',9); rows=[['Şehir','Nüfus','Bölge'],['İstanbul','15.840.900','Marmara'],['Ağrı','510.626','Doğu Anadolu'],['Şanlıurfa','2.170.110','Güneydoğu']]
    y=500
    for r in rows:
        for j,cell in enumerate(r): c.drawString(40+j*95,y,cell); txt.append(cell)
        c.line(35,y-4,320,y-4); y-=22
def p_siir(c,txt):
    c.setFont('DV',11); y=520
    S=["Bir ağaç gibi yalnız ve hür","ve bir orman gibi kardeşçesine","bu hasret bizim","","Kalbimde şimdi bir güvercin","kanadında ışık, ağzında dut"]
    for i,l in enumerate(S):
        if l: c.drawString(70+(30 if i%3==1 else 0),y,l); txt.append(l)
        y-=16 if l else 20
def p_dipnot(c,txt):
    c.setFont('DV',8); c.drawString(150,560,'ÖRNEK KİTAP BAŞLIĞI'); c.setFont('DV',11); y=520
    for l in wrap(c,PARA[1]+' Bu satırda bir dipnot¹ var.','DV',11,300): c.drawString(40,y,l); y-=15
    txt.append(PARA[1]+' Bu satırda bir dipnot¹ var.'); c.setFont('DV',8); c.line(40,80,140,80); c.drawString(40,68,'¹ Dipnot metni: bu açıklamadır.'); txt.append('¹ Dipnot metni: bu açıklamadır.'); c.drawString(190,30,'12')
def p_tire(c,txt):
    c.setFont('DV',11); y=520
    L=["Öğretmenlerimizin çalışkanlıkları üni-","versitenin güzelliğine katkı sağladı ve","kütüphane görevlisi arkadaşlarımız, ça-","lışma saatlerini uzattılar."]
    for l in L: c.drawString(40,y,l); y-=15
    txt.append("Öğretmenlerimizin çalışkanlıkları üniversitenin güzelliğine katkı sağladı ve kütüphane görevlisi arkadaşlarımız, çalışma saatlerini uzattılar.")
def p_aralikli(c,txt):
    c.setFont('DV',16); x=60
    for ch in 'K İ T A P':
        c.drawString(x,520,ch); x+=14
    txt.append('KİTAP'); c.setFont('DV',11); c.drawString(40,480,PARA[0][:60]); txt.append(PARA[0][:60])
mk('A_tam.pdf',[p_tam,p_tam]); mk('B_iki_sutun.pdf',[p_iki]); mk('C_tablo.pdf',[p_tablo]); mk('D_siir.pdf',[p_siir]); mk('E_dipnot_baslik.pdf',[p_dipnot,p_dipnot]); mk('F_tire.pdf',[p_tire]); mk('G_aralikli_baslik.pdf',[p_aralikli])
# encrypted
d=fitz.open('A_tam.pdf'); d.save('I_sifreli.pdf',encryption=fitz.PDF_ENCRYPT_AES_256,owner_pw='o',user_pw='u',permissions=0); GOLD['I_sifreli.pdf']=''
# scan (image only)
d=fitz.open('A_tam.pdf'); out=fitz.open()
for pg in d:
    pix=pg.get_pixmap(dpi=150); np=out.new_page(width=pg.rect.width,height=pg.rect.height); np.insert_image(np.rect,pixmap=pix)
out.save('J_tarama.pdf'); GOLD['J_tarama.pdf']=GOLD['A_tam.pdf']
# empty
d=fitz.open(); [d.new_page() for _ in range(3)]; d.save('K_bos.pdf'); GOLD['K_bos.pdf']=''
# mixed: text + a text-bearing page with only tiny fonts

src=fitz.open('A_tam.pdf'); out2=fitz.open()
for pg in src:
    r=pg.rect; np=out2.new_page(width=r.height,height=r.width); np.show_pdf_page(np.rect,src,pg.number,rotate=90); np.set_rotation(90)
out2.save('M_yan_icerik_dondurulmus.pdf')
for pg in out2: pg.set_rotation(270)
out2.save('L_bas_asagi.pdf'); GOLD['L_bas_asagi.pdf']=GOLD['A_tam.pdf']   # metin 180 derece ters; GOLD['M_yan_icerik_dondurulmus.pdf']=GOLD['A_tam.pdf']
d=fitz.open()
for _ in range(4): d.insert_pdf(fitz.open('A_tam.pdf'))
for i in (2,6):
    p=d[i]; p.add_redact_annot(p.rect); p.apply_redactions()
d.set_toc([[1,'Bölüm A',1],[1,'Bölüm B (bos)',3],[1,'Bölüm C',4],[1,'Bölüm D (bos)',7],[1,'Bölüm E',8]]); d.save('N_bos_bolum.pdf')   # icindekiler bos sayfaya isaret ediyor
json.dump(GOLD,open('gold.json','w'),ensure_ascii=False)
print(list(GOLD))
