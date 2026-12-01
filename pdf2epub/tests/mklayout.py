#!/usr/bin/env python3
"""Yerleşim hatalarını yeniden üreten PDF'ler: büyük baş harf (drop cap), satır sonu "1-" + "38." aralığı.
Kullanım: python mklayout.py cikti_klasoru -> dropcap.pdf, numrange.pdf (+ doğru metin *.pdf.txt)"""
import os, sys
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A5
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
D = '/usr/share/fonts/truetype/liberation/LiberationSerif-'
pdfmetrics.registerFont(TTFont('S', D + 'Regular.ttf')); pdfmetrics.registerFont(TTFont('SB', D + 'Bold.ttf')); pdfmetrics.registerFont(TTFont('SI', D + 'Italic.ttf'))
W, H = A5; X0 = 36; BODY = 11; LEAD = 15.5
def lines_of(c, text, font, size, width):
    words = text.split(); out = []; cur = ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if c.stringWidth(t, font, size) <= width: cur = t
        else: out.append(cur); cur = w
    if cur: out.append(cur)
    return out
def para_dropcap(c, y, cap, rest, nlines=3):
    cw = c.stringWidth(cap, 'SB', 48) + 6
    c.setFont('SB', 48); c.drawString(X0, y - 30, cap)                      # buyuk baş harf
    ls_in = lines_of(c, rest, 'S', BODY, W - 2 * X0 - cw)
    first = ls_in[:nlines]; remain = ' '.join(ls_in[nlines:])
    for i, ln in enumerate(first): c.setFont('S', BODY); c.drawString(X0 + cw, y - i * LEAD, ln)
    y -= nlines * LEAD
    for ln in lines_of(c, remain, 'S', BODY, W - 2 * X0): c.setFont('S', BODY); c.drawString(X0, y, ln); y -= LEAD
    return y
# ---- dropcap
c = canvas.Canvas(f'{OUT}/dropcap.pdf', pagesize=A5); y = H - 60; truth = []
t1 = "Eğitimin kalitesini artırmak gibi bir derdiniz mi var? Belki de sadece anne ya da babasınızdır ve çocuğunuzun daha başarılı bir şekilde öğrenmesini istiyorsunuzdur. Fark etmez! Bu kitap öğrendiklerinizin çok daha fazla aklınızda kalması ve öğrenmenizin daha başarılı ve verimli olması için yazıldı. Bir konuyu öğrenmeye ya da bir sınava hazırlanmaya çalışıyorsanız burada işinize yarayacak yöntemler bulacaksınız."
t2 = "Öğrendiklerinizi çok çabuk mu unutuyorsunuz? Sınavlara hazırlanırken öğrendiklerinizin daha fazla aklınızda kalmasını mı istiyorsunuz? Dil öğrenme konusunda daha başarılı mı olmak istiyorsunuz?"
for cap, body in (('B', "ir " + t1[0].lower() + t1[1:]), ('Ö', "ğrenme konusunda sorun yaşıyorsanız bu bölüm tam size göre. " + t2), ('A', "klınızda kalmayan şeyler için aşağıdaki yöntemleri deneyebilirsiniz. " + t1)):
    y = para_dropcap(c, y, cap, body) - 12; truth.append(cap + body)
c.showPage(); c.save(); open(f'{OUT}/dropcap.pdf.txt', 'w', encoding='utf-8').write('\n'.join(truth))
# ---- numrange: satir sonu "1-" ardindan "38."
c = canvas.Canvas(f'{OUT}/numrange.pdf', pagesize=A5); y = H - 70
L = ["M. L. Gick ve K. J. Holyoak, Schema induction and analogical transfer, Cognitive",
     "Psychology 15 (1983), 1-", "38. Öğrenenler belirli bir problemi çözmek için ya tek bir örnek incelediler ya da",
     "çözümlerine dair ortak öğeleri bulmak için iki farklı türde problemi karşılaştırdılar.",
     "39. Bu karşılaştırmalı yaklaşım örnekleri hatırlamaya daha az odaklanılmasını sağladı.",
     "40. Ayrıntılar için bkz. sayfa 12-", "15 ve ekler."]
for ln in L: c.setFont('S', BODY); c.drawString(X0, y, ln); y -= LEAD
c.showPage(); c.save()
open(f'{OUT}/numrange.pdf.txt', 'w', encoding='utf-8').write("M. L. Gick ve K. J. Holyoak, Schema induction and analogical transfer, Cognitive Psychology 15 (1983), 1-38. Öğrenenler belirli bir problemi çözmek için ya tek bir örnek incelediler ya da çözümlerine dair ortak öğeleri bulmak için iki farklı türde problemi karşılaştırdılar.\n39. Bu karşılaştırmalı yaklaşım örnekleri hatırlamaya daha az odaklanılmasını sağladı.\n40. Ayrıntılar için bkz. sayfa 12-15 ve ekler.")
# ---- toc: noktali sag hizali sayfa numarali icindekiler (numarasiz girisler) + bir yutulmus bosluk
c = canvas.Canvas(f'{OUT}/toc.pdf', pagesize=A5); y = H - 70
c.setFont('SB', 16); c.drawString(X0, y, 'İçindekiler'); y -= 34
entries = [("Bir DüşünceTarzı Çalışması", 295), ("Beyinoloji", 299), ("Değişim Hakkında Daha Fazlası", 301), ("İlk Adımı Atmak", 304), ("Değişmek İstemeyen İnsanlar", 306)]
for t, pg in entries:
    c.setFont('S', BODY); c.drawString(X0, y, t); w = c.stringWidth(t, 'S', BODY); dots = ' ' + '. ' * int((W - 2 * X0 - w - 40) / c.stringWidth('. ', 'S', BODY)); c.drawString(X0 + w, y, dots); c.drawRightString(W - X0, y, str(pg)); y -= LEAD * 1.4
c.showPage(); c.save()
open(f'{OUT}/toc.pdf.txt', 'w', encoding='utf-8').write('İçindekiler\n' + '\n'.join(f"{t} … {pg}" for t, pg in entries).replace("DüşünceTarzı", "Düşünce Tarzı"))
