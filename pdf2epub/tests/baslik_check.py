#!/usr/bin/env python3
"""Baslik regresyonu: mkbaslik.py PDF'inin EPUB cikti klasoru. Kullanim: baslik_check.py cikti_klasoru"""
import sys, re, glob, json
d = sys.argv[1]; x = ' '.join(open(f, encoding='utf8').read() for f in sorted(glob.glob(d + '/OEBPS/c*.xhtml')))
hs = [re.sub(r'<[^>]+>', '', h).strip() for h in re.findall(r'<h[1-4][^>]*>(.*?)</h[1-4]>', x, re.S)]
fail = []
ok = lambda c, m: c or fail.append(m)
ok('SAĞLIKLI YAŞAM' in hs, 'dogru baslik bozuldu: %r' % hs)
ok('BAĞIMLILIK ŞEMASI' in hs, 'BAÖIMLILIK duzeltilmedi: %r' % hs)
ok('BAŞARISIZLIK SORUNLARI' in hs, 'BAŞARlSIZLlK duzeltilmedi: %r' % hs)
ok(not any('kaldınız' in h for h in hs), 'govde cumlesi baslik olmus: %r' % hs)
ok('kaldınız, çünkü yoruldunuz.' in re.sub(r'<[^>]+>', ' ', x), 'govde cumlesi metinden kaybolmus')   # silinmemeli, paragraf olarak kalmali
r = json.load(open(d + '/_rapor.json')); pf = r.get('perf') or {}
ok(pf.get('pages') == 5 and pf.get('extractedPages') == 5, 'perf sayfa sayilari: %r' % pf)
ok(pf.get('emptyPages') == [5], 'bos sayfa: %r' % pf.get('emptyPages'))
ok(pf.get('headings', 0) >= 4 and 'seconds' in pf and 'crops' in pf, 'perf alanlari eksik: %r' % pf)
ok(isinstance(r.get('headSuspect'), list), 'headSuspect yok')
print('BASLIK: ' + ('FARK VAR ' + '; '.join(fail) if fail else 'TAMAM (karisan harf sozlukle duzeltildi, govde cumlesi baslik degil ve silinmedi, rapor alanlari: sayfa/bos sayfa/baslik/sure)')); sys.exit(1 if fail else 0)
