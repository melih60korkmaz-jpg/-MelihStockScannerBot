#!/usr/bin/env python3
"""Sayfa yapisi regresyon testi (mkyapi.py PDF'inin EPUB cikti klasoru): numarali liste, iki sutun sirasi, tablo/sema gorseli kirpilmasi, diyalog konusmacilari.
Kullanim: yapi_check.py cikti_klasoru"""
import sys, re, os
from PIL import Image
d = sys.argv[1]; t = open(d + '/OEBPS/c0001.xhtml', encoding='utf8').read()
plain = lambda s: re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', s)).strip()
fail = []
def ok(c, m):
    if not c: fail.append(m)
# L: numarali maddeler gercek HTML listesi (<ol><li>), 3 madde, sirali, numara metinde, metin bozulmamis
ol = re.search(r'<ol class="nl"[^>]*>(.*?)</ol>', t, re.S)
li = re.findall(r'<li>(.*?)</li>', ol.group(1), re.S) if ol else []
ok(len(li) == 3, 'numarali liste <ol> degil ya da 3 madde degil: %r' % li)
ok(li and li[0].startswith('1. Sağlığım çok kötü, hiçbir şey yapamam.') and li[1].startswith('2. Mutlu değilim') and li[2].startswith('3. Başarılı olmak'), 'madde metni/sirasi bozuldu: %r' % li)
ok('<p class="li">' not in t, 'liste maddesi hem paragraf hem liste')
# M/V: iki sutun: once butun sol, sonra butun sag
p2 = plain(t[t.index('id="pg2"'):t.index('id="pg3"')])
L = [m.start() for m in re.finditer('Sol sütun|sol sütun', p2)]; R = [m.start() for m in re.finditer('Sağ sütun|sağ sütun', p2)]
ok(len(L) == 8 and len(R) == 8, 'sutun satir sayisi: %d/%d' % (len(L), len(R)))
ok(L and R and max(L) < min(R), 'sutunlar karisti (sol/sag satirlar ic ice)')
# J/K: tablo ve sema gorsel olarak, eksiksiz
figs = re.findall(r'<img src="(images/f\d+\.png)"', t)
ok(len(figs) == 2, 'sayfa 3-4 icin 2 gorsel beklenir, bulunan %d (sema parcalanmis/yok)' % len(figs))
if len(figs) == 2:
    tb = Image.open(d + '/OEBPS/' + figs[0]); sm = Image.open(d + '/OEBPS/' + figs[1])
    ok(tb.width / tb.height > 2.5, 'tablo gorseli kirpilmis gorunuyor %s' % (tb.size,))
    # sema: kutu (200x110) + elips (170x45) ve aradaki bosluk = en az ~165 pt yukseklik, 200 pt genislik (olcek ~3)
    ok(sm.height / sm.width > 0.5, 'sema gorseli elipsi icermiyor (kirpilmis) %s' % (sm.size,))
    ok(sm.width >= 400, 'gorsel dusuk cozunurluk %s' % (sm.size,))
ok('Boyun eğen başa çıkma' not in plain(t), 'sema ici yazi govdeye sizmis (gorselde kalmali)')
ok('Şekil 1. Şema döngüsü örneği.' in t, 'sekil alt yazisi yok')
# diyalog
for sp in ('TERAPİST:', 'PAMELA:', 'KEITH:'):
    ok(re.search(r'<p>%s ' % sp, t) is not None, 'konusmaci ayri paragraf degil: ' + sp)
# tekrar yok
ok(t.count('Sağlığım çok kötü') == 1, 'tekrarlanan metin')
if fail: print('YAPI TESTI BASARISIZ:\n  ' + '\n  '.join(fail)); sys.exit(1)
print('SAYFA YAPISI: TAMAM (numarali liste <ol>, sutun sirasi, tablo/sema gorseli eksiksiz, konusmaci paragraflari)')
