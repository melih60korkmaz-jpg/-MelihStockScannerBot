# Icindekiler (nokta olmadan, sayfa numarasiyla biten girisler) + paragraf arasinda kalin alt baslik iceren test PDF'i
import sys
from reportlab.lib.pagesizes import A5
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
D='/usr/share/fonts/truetype/liberation/LiberationSerif-'
pdfmetrics.registerFont(TTFont('S',D+'Regular.ttf')); pdfmetrics.registerFont(TTFont('SB',D+'Bold.ttf'))
body=ParagraphStyle('b',fontName='S',fontSize=10,leading=14.5,alignment=4,firstLineIndent=14)
sub=ParagraphStyle('s',fontName='SB',fontSize=10,leading=14.5,spaceBefore=16,spaceAfter=6)
toc=ParagraphStyle('t',fontName='S',fontSize=10,leading=14.5,spaceAfter=10)
tocb=ParagraphStyle('tb',fontName='SB',fontSize=10,leading=14.5,spaceBefore=8,spaceAfter=3)
e=[Paragraph('İçindekiler',ParagraphStyle('h',fontName='SB',fontSize=20,leading=26,spaceAfter=14))]
for t,p in [('Giriş',11),('Benim Hikâyem',13),('Alışkanlıkların Temel Gücü Nasıl Küçük Değişiklikler Büyük Sonuçlar Doğurur',17),('Alışkanlıklarınız Kimliğinizi Nasıl Şekillendirir',31),('İlk Yasa Cazip Kılın',57),('Bir Sorumluluk Ortağı Her Şeyi Nasıl Değiştirebilir',221),('Sonuç',243)]:
    e.append(Paragraph(f'{t} {p}',toc))
e.append(PageBreak())
txt='Bir alışkanlık düzenli olarak tekrarlanan ve zamanla otomatik hale gelen davranıştır. Küçük değişiklikler başlangıçta fark edilmez ama zamanla birikerek büyük sonuçlar doğurur. '
for k in range(3):
    e.append(Paragraph(txt*3,body))
    e.append(Paragraph(txt*2,body))
    e.append(Paragraph(f'Alt Başlık {k+1}',sub))
    e.append(Paragraph(txt*3,body))
SimpleDocTemplate(sys.argv[1],pagesize=A5,title='toc').build(e)
