#!/usr/bin/env python3
"""mkduzen.py ciktisinin denetimi. Kullanim: duzen_check.py cikti_klasoru"""
import re, sys, glob, html
d = sys.argv[1]; x = '\n'.join(re.sub(r'<head>.*?</head>', '', open(f, encoding='utf8').read(), flags=re.S) for f in sorted(glob.glob(d + '/OEBPS/c*.xhtml')))
duz = html.unescape(re.sub(r'<[^>]+>', '|', x)); bad = []
for t in ['Yanağa dokunulması, kendimizi gergin hissettiğimiz zamanlarda yatışmanın yoludur.', 'Şişirilmiş yanaklardan nefes vermek üzerimizdeki stresi atmanın etkili bir biçimidir.']:
    if t not in duz: bad.append('yan yana altyazi karisti: ' + t)
T = re.findall(r'<table.*?</table>', x, re.S)
if len(T) != 1: bad.append('tablo sayisi %d (1 olmali)' % len(T))
elif [re.findall(r'<td>(.*?)</td>', r) for r in re.findall(r'<tr>.*?</tr>', T[0])] != [['Şehir', 'Nüfus', 'Bölge'], ['Ağrı', '510.626', 'Doğu Anadolu'], ['Şanlıurfa', '2.170.110', 'Güneydoğu'], ['Iğdır', '203.594', 'Doğu Anadolu']]: bad.append('tablo hucreleri yanlis: ' + T[0])
nav = [html.unescape(t) for t in re.findall(r'<a [^>]*>([^<]*)</a>', open(d + '/OEBPS/nav.xhtml', encoding='utf8').read())]
if nav != ['Giriş', 'Derinleşin', 'Can Sıkıntısından Kaçmayın', 'Sosyal Medyadan Çıkın', 'Sonuç']: bad.append('icindekiler: %r' % nav)
for i in (1, 2, 3):
    if len(re.findall('Kural #%d' % i, duz)) != 1: bad.append('Kural #%d kayip/tekrar' % i)
B = [re.sub(r'<[^>]+>', ' ', open(f, encoding='utf8').read().split('<body', 1)[1]) for f in sorted(glob.glob(d + '/OEBPS/c*.xhtml'))]
for i, t in ((1, 'Derinleşin'), (2, 'Can Sıkıntısından'), (3, 'Sosyal Medyadan')):
    if not any('Kural #%d' % i in b and re.search(r'Kural #%d\s+%s' % (i, t), b) for b in B): bad.append('"Kural #%d" basligindan ayri bolumde kaldi' % i)
if duz.count('Sabah erken') != 28: bad.append('govde paragrafi %d (28 olmali)' % duz.count('Sabah erken'))
if bad: print('DUZEN TESTI BASARISIZ:\n  ' + '\n  '.join(bad)); sys.exit(1)
print('DUZEN: TAMAM (yan yana altyazi, metin tablosu, basili icindekiler, numarali liste tabloya donmedi)')
