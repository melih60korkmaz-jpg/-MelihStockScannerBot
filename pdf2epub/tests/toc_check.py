# Icindekiler sayfasi liste olarak tanınmali (metin degismemeli); paragraf arasindaki kalin satirlar alt baslik olmali; siir bozulmamali
import re, sys, glob
d = sys.argv[1]; x = ''.join(open(f, encoding='utf-8').read() for f in sorted(glob.glob(d + '/OEBPS/c*.xhtml')))
bad = []
toc = re.findall(r'<p class="toc">(.*?)</p>', x)
if len(toc) < 7: bad.append(f'icindekiler girisi {len(toc)} (7 bekleniyor)')
for e in ['Giriş 11', 'Sonuç 243', 'Bir Sorumluluk Ortağı Her Şeyi Nasıl Değiştirebilir 221']:
    if e not in toc: bad.append('giris metni bozuldu/eksik: ' + e)
h4 = re.findall(r'<h4 [^>]*>(Alt Başlık \d)</h4>', x)
if len(h4) != 3: bad.append(f'alt baslik {len(h4)} (3 bekleniyor)')
css = open(d + '/OEBPS/style.css', encoding='utf-8').read()
if 'p.toc{' not in css: bad.append('p.toc CSS yok')
print('ICINDEKILER/ALT BASLIK: ' + ('FARK VAR\n  ' + '\n  '.join(bad) if bad else 'TAMAM (7 giris liste, 3 alt baslik, metin ayni)')); sys.exit(1 if bad else 0)
