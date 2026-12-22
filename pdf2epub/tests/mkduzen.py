#!/usr/bin/env python3
"""Duzen testi PDF'i: yan yana iki altyazi, metin tablosu, basili icindekiler ("Kural #1" + baslik), numarali liste ve diyalog (tabloya DONUSMEMELI)."""
import sys, fitz
F = '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'
d = fitz.open()
def sayfa(): p = d.new_page(width=420, height=595); p.insert_font(fontname='f', fontfile=F); return p
def y(p, x, yy, t, s=10): p.insert_text((x, yy), t, fontname='f', fontsize=s)
G = ['Sabah erken saatte kalkan işçiler, çayırın kenarındaki yoldan', 'geçerek değirmene doğru yürüdü ve kapının önünde bir süre', 'bekledi. Güneş yükselince gölgeler kısaldı, ırmağın üzerinde', 'ince bir sis tabakası göründü ve çocuklar okula gitmek üzere', 'köprüden geçti. Öğle vaktinde herkes çınarın altında toplandı.']
def govde(p, y0, k=1):
    for j in range(k):
        for i, t in enumerate(G): y(p, 50, y0 + i * 14 + j * 70, t)
B = [('Giriş', 3), ('Derinleşin', 5), ('Can Sıkıntısından Kaçmayın', 7), ('Sosyal Medyadan Çıkın', 9), ('Sonuç', 11)]
p = sayfa(); y(p, 150, 80, 'İçindekiler')
for i, (t, n) in enumerate(B): y(p, 60, 130 + i * 22, t); y(p, 340, 130 + i * 22, str(n))
sayfa()
for i, (t, n) in enumerate(B):
    p = sayfa()
    if 0 < i < 4: y(p, 185, 90, 'Kural #%d' % i)
    y(p, 150, 112, t); govde(p, 190, 4)
    p = sayfa(); govde(p, 70)
    if i == 0:   # iki altyazi
        A = ['Yanağa dokunulması, kendimi-', 'zi gergin hissettiğimiz zaman-', 'larda yatışmanın yoludur.']; C = ['Şişirilmiş yanaklardan nefes', 'vermek üzerimizdeki stresi at-', 'manın etkili bir biçimidir.']
        for k in range(3): y(p, 50, 200 + k * 13, A[k], 9); y(p, 235, 200 + k * 13, C[k], 9)
        govde(p, 270)
    if i == 1:   # tablo
        for k, r in enumerate([('Şehir', 'Nüfus', 'Bölge'), ('Ağrı', '510.626', 'Doğu Anadolu'), ('Şanlıurfa', '2.170.110', 'Güneydoğu'), ('Iğdır', '203.594', 'Doğu Anadolu')]):
            for c, t in enumerate(r): y(p, 60 + c * 115, 200 + k * 18, t)
        govde(p, 300)
    if i == 2:   # numarali liste: tablo degil
        for k, t in enumerate(['Kapıyı kapatın.', 'Işığı söndürün.', 'Çayı için.', 'Uyuyun.']): y(p, 50, 200 + k * 16, '%d.' % (k + 1)); y(p, 78, 200 + k * 16, t)
        govde(p, 300)
d.save(sys.argv[1], garbage=4, deflate=True)
