#!/usr/bin/env python3
"""Buyuk kitap testi: mkbig.py PDF'i icin reflow_node ciktisi. Kullanim: buyuk_check.py cikti_klasoru perf_satiri_dosyasi (stderr). Sayfa kaybi, hata, bellek tavani (700 MB) ve sure tavani (240 sn)."""
import sys, re, json
d, perf = sys.argv[1], open(sys.argv[2], encoding='utf8').read()
m = re.search(r'sure=([\d.]+) sn, en yuksek bellek=(\d+) MB, sayfa=(\d+)', perf); fail = []
if not m: fail.append('PERF satiri yok')
else:
    sec, mb, pg = float(m[1]), int(m[2]), int(m[3])
    if pg != 520: fail.append('sayfa %d' % pg)
    if mb > 700: fail.append('bellek %d MB (>700)' % mb)
    if sec > 240: fail.append('sure %.0f sn (>240)' % sec)
r = json.load(open(d + '/_rapor.json')); pf = r['perf']
if r['failed']: fail.append('basarisiz sayfa: %r' % r['failed'][:10])
if pf['extractedPages'] != 520 or pf['headings'] < 12: fail.append('perf: %r' % pf)
txt = ' '.join(open(f, encoding='utf8').read() for f in __import__('glob').glob(d + '/OEBPS/c*.xhtml'))
miss = [k for k in range(520) if ('(%d.0)' % (k + 1)) not in txt and ('(%d.0' % (k + 1)) not in txt]
if len(miss) > 0: fail.append('sayfa metni kayip: %r' % miss[:10])
print('BUYUK KITAP (520 sayfa): ' + ('FARK VAR ' + '; '.join(fail) if fail else 'TAMAM (sayfa kaybi yok, %d MB, %.0f sn, %d kirpma, canvas toplami %s Mpx)' % (mb, sec, pf['crops'], pf['canvasMpxTotal']))); sys.exit(1 if fail else 0)
