#!/usr/bin/env python3
"""Acrobat ClearScan benzeri kitap: her sayfaya dosya adi yer imi, metne yakin ust bilgi, kucuk yazili tanitim sayfasi, rakam yerine l."""
import sys, fitz
F = '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'; d = fitz.open()
G = ['Sabah erken saatte kalkan işçiler, çayırın kenarındaki yoldan', 'geçerek değirmene doğru yürüdü ve kapının önünde bir süre', 'bekledi. Güneş yükselince gölgeler kısaldı, ırmağın üzerinde', 'ince bir sis tabakası göründü ve çocuklar okula gitmek üzere', 'köprüden geçti. Öğle vaktinde herkes çınarın altında toplandı.']
def sayfa(): p = d.new_page(width=400, height=595); p.insert_font(fontname='f', fontfile=F); return p
p = sayfa()
for i, t in enumerate(["Ünlü filozof l 8 l 3'te doğdu ve uzun yıllar boyunca şehirde öğretmenlik", "yaptı; üniversiteden aynlarak köye yerleşti, orada kitaplarını yazdı. Bu", 'kitaplarda uirade" kavramını anlattı ve bunlann etkisi büyük oldu. Yazar', 'ömrünün sonuna kadar çalıştı, kitapları birçok dile çevrildi ve okundu.', 'Son yıllarında bahçesinde oturur, gelen öğrencilerle uzun uzun konuşurdu.', 'Kitapları bugün hala okunuyor ve üniversitelerde ders olarak anlatılıyor.', 'Köydeki evi sonradan müze oldu, her yıl binlerce kişi orayı ziyaret eder.']): p.insert_text((40, 200 + i * 11), t, fontname='f', fontsize=8)
for n in range(12):
    p = sayfa(); p.insert_text((40, 30), 'Değirmenin Uzun Hikayesi', fontname='f', fontsize=9.2)   # govdeye uzaklik: satir araliginin 1.9 kati
    for k in range(6):
        for i, t in enumerate(G): p.insert_text((40 + (12 if i == 0 else 0), 30 + 14 * 1.9 + (k * 5 + i) * 14), t if i else t[:58], fontname='f', fontsize=9.6)
d.set_toc([[1, '10-kitap - %04d' % (i + 1), i + 1] for i in range(len(d))])
d.set_metadata({'producer': 'Adobe Acrobat Pro 11.0.6 Paper Capture Plug-in with ClearScan'}); d.save(sys.argv[1], garbage=4, deflate=True)
