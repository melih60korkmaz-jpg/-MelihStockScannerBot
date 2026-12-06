# Okuma duzeni degisikligi icerigi DEGISTIRMEMELI: iki duzen arasinda yalniz style.css (ve rastgele kimlik/zaman) farkli olabilir; klasik CSS eskisiyle birebir ayni
import sys, os, hashlib, glob
a, b = sys.argv[1], sys.argv[2]   # dengeli klasoru, klasik klasoru
bad = []
def files(d): return {os.path.relpath(p, d): p for p in glob.glob(d + '/**/*', recursive=True) if os.path.isfile(p)}
fa, fb = files(a), files(b)
if set(fa) != set(fb): bad.append(f'dosya listesi farkli: {set(fa) ^ set(fb)}')
same = 0
for k in sorted(set(fa) & set(fb)):
    if k in ('OEBPS/style.css', 'OEBPS/content.opf', '_rapor.json'): continue   # _rapor.json sure/bellek gibi olcumleri icerir
    if hashlib.md5(open(fa[k], 'rb').read()).digest() != hashlib.md5(open(fb[k], 'rb').read()).digest(): bad.append(f'icerik farkli: {k}')
    else: same += 1
snap = open(os.path.join(os.path.dirname(__file__), 'klasik.css.snapshot'), encoding='utf-8').read()
if open(fb['OEBPS/style.css'], encoding='utf-8').read() != snap: bad.append('klasik CSS eski gorunumden farkli')
if open(fa['OEBPS/style.css'], encoding='utf-8').read() == snap: bad.append('dengeli CSS klasikle ayni')
import re
oa, ob = [re.sub(r'urn:uuid:[0-9a-f-]+|<meta property="dcterms:modified">[^<]*', '', open(f[ 'OEBPS/content.opf'], encoding='utf-8').read()) for f in (fa, fb)]
if oa != ob: bad.append('content.opf (kimlik/zaman disinda) farkli')
print('ICERIK DEGISMEDI:', f'TAMAM ({same} dosya birebir ayni, yalniz style.css farkli, klasik CSS eskisiyle ayni)' if not bad else 'FARK VAR ' + '; '.join(bad)); sys.exit(1 if bad else 0)
