# Uzun, cesitli Turkce metin (cekimli kelimeler, ozel adlar, noktalama) -> LibreOffice (Word) ile NFC ve NFD PDF
import sys, os, subprocess, unicodedata
from docx import Document
from docx.shared import Pt
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
TEXT = """Çağdaş şairlerin öğrendiği her yeni sözcük, gönüllerindeki ışığı biraz daha büyütür. Ağaçların gölgesinde oturan çocuklar, dedelerinden dinledikleri masalları günlerce anlatırdı.
Hâlâ kâğıt üzerinde yazılan mektupların kokusunu özleyenler var; rüzgârın taşıdığı sesleri duyabilenler ise çok az. Özgürlüğün bedelini ödemiş insanların hikâyeleri, kütüphanelerin en değerli raflarında saklanır.
Üniversitedeki öğretmenlerimizden biri, öğrencilerinin düşüncelerini şekillendiren sorular sormayı çok severdi. Çözümü bulamayan arkadaşlarımız bile onun sabırlı yaklaşımından büyük cesaret alırdı.
Şükrü Bey'in İstanbul'daki eski evinde ıhlamur çayı içerken Ömer'le Çiğdem uzun uzun konuştular. Güneşin doğuşunu izlemek için yürüyüşe çıkan gençler, ormandaki küçük göleti görünce şaşırdılar.
Yöneticilerin aldığı kararlar çoğu zaman beklenmedik sonuçlar doğurur; bu yüzden geçmişin tecrübelerinden ders çıkarmak gerekir. Düzenli çalışmanın getirdiği başarı, insanın kendine güvenini artırır.
Kırmızı gül buketini getiren çiçekçi, müşterisinin tatlı gülümsemesine karşılık teşekkür etti. Ağabeyim İzmir'e gidince bana güzel hediyeler gönderdi; Çanakkale Boğazı'nın fotoğraflarını da ekledi.
Bütçenin açıklanmasından sonra ekonomistler, önümüzdeki yılların büyüme tahminlerini yeniden değerlendirdi. Yağmurlu havalarda kitap okumak, çoğu insan için en huzurlu ve verimli zamanlardan biridir.
Düşüncelerini özgürce ifade edebilen toplumlar, bilimde ve sanatta çok daha hızlı ilerler. Öğrencilerin ödevlerini zamanında teslim etmesi, öğretmenlerin işini oldukça kolaylaştırır.
"""
LINES = [l for l in TEXT.strip().split('\n')]
open(f'{OUT}/nfd_truth.txt', 'w', encoding='utf-8').write('\n'.join(LINES))
for nfd in (False, True):
    d = Document(); st = d.styles['Normal']; st.font.name = 'Liberation Serif'; st.font.size = Pt(12)
    for ln in LINES: d.add_paragraph(unicodedata.normalize('NFD' if nfd else 'NFC', ln))
    name = f'nfd_uzun{"_nfd" if nfd else ""}'; d.save(f'{OUT}/{name}.docx')
    subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '--outdir', OUT, f'{OUT}/{name}.docx'], capture_output=True, timeout=120)
