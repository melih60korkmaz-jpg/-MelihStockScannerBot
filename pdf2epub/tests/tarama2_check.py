#!/usr/bin/env python3
"""mktarama2.py ciktisinin denetimi."""
import re, sys, glob, html
d = sys.argv[1]; fs = sorted(glob.glob(d + '/OEBPS/c*.xhtml')); x = html.unescape('\n'.join(open(f, encoding='utf8').read().split('<body', 1)[1] for f in fs)); bad = []
nav = open(d + '/OEBPS/nav.xhtml', encoding='utf8').read()
if '10-kitap' in nav or len(fs) > 2: bad.append('sayfa adi yer imleri bolum sanildi (%d dosya)' % len(fs))
if 'Değirmenin Uzun' in x: bad.append('ust bilgi metne karisti: %d kez' % x.count('Değirmenin Uzun'))
if 'class="q"' in x: bad.append('kucuk yazili sayfa alinti sanildi')
for t in ["1813'te", 'ayrılarak', '"irade"', 'bunların']:
    if t not in x: bad.append('duzelmedi: ' + t)
if x.count('Sabah erken') != 72: bad.append('paragraf %d (72 olmali)' % x.count('Sabah erken'))
if bad: print('TARAMA KITAP TESTI BASARISIZ:\n  ' + '\n  '.join(bad)); sys.exit(1)
print('TARAMA KITAP: TAMAM (sayfa adi yer imi, yakin ust bilgi, kucuk yazili sayfa, l/1, tirnak)')
