#!/usr/bin/env python3
"""Kelime boslugu (birlesme/ayrilma) sentetik test seti: bilinen dogru metin + kontrollu bosluk genisligi.
Kullanim: mkbosluk.py CIKTI_KLASORU  -> her varyant icin <ad>.pdf ve <ad>/p-001.txt ... (dogru metin, bosluk olcumu referansi)
Varyantlar: glif = metin katmaninda GERCEK bosluk karakteri var (yazi yaslama Tw ile daraltilir); konum = bosluk karakteri YOK, kelimeler yalniz aralikla ayrilir.
Sayi = kelime araligi (yazi boyutunun kati). harf = harf aralikli baslik (ayrilma hatasi sinamasi); sik/genis = harf aralik (Tc) +/-."""
import sys, os, random
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
D = '/usr/share/fonts/truetype/liberation/LiberationSerif-'; pdfmetrics.registerFont(TTFont('S', D + 'Regular.ttf')); pdfmetrics.registerFont(TTFont('B', D + 'Bold.ttf'))
T = """Çocukluk yaşantıları bugünkü ilişkilerimizi derinden etkiler ve bu etkiyi fark etmek değişimin ilk adımıdır.
Güvenli bağlanma sağlıklı ilişkilerin temelidir ve kendimizi anlamamıza yardım eder.
Duygularınızı bastırmayın, onları fark edin ve ifade etmeyi öğrenin çünkü bastırılan her duygu başka bir yerden çıkar.
Şemalarınızı anlamak, öğrenilmiş davranışları yeniden değerlendirmenin en kısa yoludur.
Kendinizi eleştirmek yerine anlamaya çalışmak hayatınızı belirgin biçimde kolaylaştırır.
İnsanların maskelerinin arkasını görmek için önce kendi karakterinizin sağlamlığını belirleyin.
Yüzeyin altına inip derinlikleri görebilseydik, davranışların kökenini çok daha rahat anlayabilirdik.
Karşılaştıkları büyüleyici sorunlar yüzünden birçok insan sürekli gerçekleşen özgelişim hikâyelerinden uzaklaşır.
Atinalılar savaş için hazırlanırken Perikles surların içindeki herkesi korumaya karar verdi.
Öğrendiklerimizi uygulamak, sadece okumaktan çok daha güçlü bir dönüşüm sağlar.""".split('\n')
FS, W, H = 11, 612, 700
def pages(n):                       # her sayfa: 22 satir, her satir 8-11 kelime (kitaptaki gibi rastgele ama sabit tohumlu)
    rnd = random.Random(7); out = []
    for p in range(n):
        lines = []
        for _ in range(22):
            ws = ' '.join(rnd.choice(T) for _ in range(2)).split(); k = rnd.randint(7, 9); s0 = rnd.randint(0, max(0, len(ws) - k)); lines.append(ws[s0:s0 + k])
        out.append(lines)
    return out
def build(path, name, gap, glyph, tc=0.0, head=False):
    pg = pages(2); c = canvas.Canvas(path, pagesize=(W, H)); truth = []
    for lines in pg:
        y = H - 60; txt = []
        if head:
            c.saveState(); c.setFont('B', 16); t = c.beginText(40, y); t.setFont('B', 16); t.setCharSpace(16 * 0.25); t.textOut('KİTABIN BAŞLIĞI'); c.drawText(t); c.restoreState(); txt.append('KİTABIN BAŞLIĞI'); y -= 30
        for ws in lines:
            line = ' '.join(ws); txt.append(line)
            if glyph:                  # tek metin dizisi, gercek bosluk karakteri, bosluk genisligi Tw ile ayarlanir
                sp = pdfmetrics.stringWidth(' ', 'S', FS); t = c.beginText(30, y); t.setFont('S', FS); t.setCharSpace(tc * FS); t.setWordSpace(gap * FS - sp - tc * FS); t.textOut(line); c.drawText(t)
            else:                      # her kelime ayri konumlanir, bosluk karakteri yok
                x = 30
                for w in ws:
                    t = c.beginText(x, y); t.setFont('S', FS); t.setCharSpace(tc * FS); t.textOut(w); c.drawText(t)
                    x += pdfmetrics.stringWidth(w, 'S', FS) + tc * FS * len(w) + gap * FS
            y -= 18
        c.showPage(); truth.append('\n'.join(txt))
    c.save(); return truth
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
V = [(f'glif_{g}', g, True, 0.0, False) for g in (0.30, 0.20, 0.15, 0.12, 0.09)] + [(f'konum_{g}', g, False, 0.0, False) for g in (0.30, 0.20, 0.15)] + \
    [('harf_aralikli_baslik', 0.28, True, 0.0, True), ('sik_harf_aralik', 0.25, True, -0.03, False), ('genis_harf_aralik', 0.32, True, 0.08, False)]
for name, gap, glyph, tc, head in V:
    truth = build(f'{out}/bosluk_{name}.pdf', name, gap, glyph, tc, head); d = f'{out}/bosluk_{name}'; os.makedirs(d, exist_ok=True)
    for i, t in enumerate(truth, 1): open(f'{d}/p-{i:03d}.txt', 'w', encoding='utf8').write(t)
print(len(V), 'varyant')
