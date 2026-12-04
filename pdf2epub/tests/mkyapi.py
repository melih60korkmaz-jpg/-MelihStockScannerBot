#!/usr/bin/env python3
"""Sayfa yapisi test PDF'i: numarali liste, iki sutun, cizgili tablo, ic yazili sema (cizim), diyalog. Kullanim: mkyapi.py cikti.pdf"""
import sys
from reportlab.lib.pagesizes import A5
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
import glob
f=[p for p in glob.glob('/usr/share/fonts/**/DejaVuSerif.ttf',recursive=True)]+glob.glob('/usr/share/fonts/**/DejaVuSans.ttf',recursive=True)
pdfmetrics.registerFont(TTFont('F',f[0]))
c=canvas.Canvas(sys.argv[1],pagesize=A5);W,H=A5
def para(x,y,lines,fs=11,lead=15):
    c.setFont('F',fs)
    for l in lines: c.drawString(x,y,l); y-=lead
    return y
# s1: numarali liste
c.setFont('F',16);c.drawString(40,H-60,'Bölüm Bir: Liste')
para(40,H-100,['Aşağıdaki cümleler sık duyulur:','1. Sağlığım çok kötü, hiçbir şey yapamam.','2. Mutlu değilim ve değişimden korkuyorum.','3. Başarılı olmak için çok çalışmalıyım.','Bu maddeler şüphesiz önemlidir.'])
c.showPage()
# s2: iki sutun
c.setFont('F',9)
n=['birinci','ikinci','üçüncü','dördüncü','beşinci','altıncı','yedinci','sekizinci']
sol=['Sol sütun %s satır'%k for k in n[:-1]]+['sol sütun son.']
sag=['Sağ sütun %s satır'%k for k in n[:-1]]+['sağ sütun son.']
para(30,H-60,sol,11,15);para(W/2+10,H-60,sag,11,15)
c.showPage()
# s3: cizgili tablo
c.setFont('F',10);xs=[30,120,210,300];ys=[H-80,H-105,H-130,H-155]
for x in xs: c.line(x,ys[0],x,ys[-1])
for y in ys: c.line(xs[0],y,xs[-1],y)
cells=[['Duygu','Düşünce','Davranış'],['Korku','Başaramam','Kaçınma'],['Öfke','Haksızlık','Saldırı']]
for r,row in enumerate(cells):
    for k,t in enumerate(row): c.drawString(xs[k]+6,ys[r]-17,t)
c.showPage()
# s4: sema (cizim + ic yazi)
c.rect(40,H-200,200,110); c.line(40,H-145,240,H-145)
c.setFont('F',10);c.drawString(55,H-120,'ÇOCUKLUK: Terk edilme');c.drawString(55,H-175,'YETİŞKİNLİK: Şema tetiklenir')
c.ellipse(60,H-260,230,H-215)
c.drawString(80,H-243,'Boyun eğen başa çıkma')
para(40,H-290,['Şekil 1. Şema döngüsü örneği.'],9)
c.showPage()
# s5: diyalog
para(40,H-60,['Terapi seansından bir bölüm aşağıdadır.','Danışan, terapistle birlikte çocukluk','anılarını gözden geçirir ve duyguları','adlandırmaya çalışır.','TERAPİST: Bunu hissettiğinizde ne yapıyorsunuz?','PAMELA: Sessizce geri çekiliyorum.','KEITH: Ben ise öfkeleniyorum.'],11,15)
c.showPage();c.save()
