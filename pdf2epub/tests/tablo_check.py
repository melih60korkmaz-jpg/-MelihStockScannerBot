#!/usr/bin/env python3
"""Tablo regresyon testi (mktablo.py ciktisi): resim olarak gomulu tablo TEK gorsel olmali; tablo icindeki bozuk satirlar dilim dilim ayri resim olmamali; onceki/sonraki paragraflar yerinde ve eksiksiz.
Kullanim: tablo_check.py cikti_klasoru"""
import sys, re
d = sys.argv[1]; t = open(d + '/OEBPS/c0001.xhtml', encoding='utf8').read()
fail = []
imgs = re.findall(r'<img src="images/(f\d+\.\w+)"', t)
if len(imgs) != 1: fail.append('tablo icin 1 gorsel beklenir, %d bulundu (parcalanmis/tekrarlanmis tablo)' % len(imgs))
p = re.sub(r'<[^>]+>', '|', t)
if 'Asagida bir olcek tablosu resim olarak verilmistir.' not in p: fail.append('tablo oncesi paragraf eksik')
if 'Tablodan sonraki normal paragraf burada devam eder.' not in p: fail.append('tablo sonrasi paragraf eksik')
i, j = t.find('Asagida bir olcek'), t.find('<img'); k = t.find('Tablodan sonraki')
if not (0 < i < j < k): fail.append('sira bozuk: onceki paragraf < tablo < sonraki paragraf degil')
if re.search(r'Madde (birinci|ikinci)', p): fail.append('tablo ici satir hem resimde hem metinde (tekrar)')
if fail: print('TABLO TESTI BASARISIZ:\n  ' + '\n  '.join(fail)); sys.exit(1)
print('TABLO/GORSEL: TAMAM (resim tablo tek gorsel, icindeki bozuk satirlar tekrarlanmadi, sira korundu)')
