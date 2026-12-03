# Apple Books kullanici ayarlarini kilitleyen CSS var mi? (!important, sabit yukseklik/genislik px, sabit punto, sabit yazi boyutu px)
import sys, re, zipfile, glob
bad = []
for f in sys.argv[1:]:
    css = open(f, encoding='utf-8').read() if not f.endswith('.epub') else zipfile.ZipFile(f).read('OEBPS/style.css').decode()
    if '!important' in css: bad.append(f + ': !important var')
    for m in re.finditer(r'(?<![-\w])(height|width|max-height|min-height|font-size)\s*:\s*([\d.]+)(px|pt)', css): bad.append(f + ': sabit olcu ' + m.group(0))
    for m in re.finditer(r'(^|[;{\s])(font-size)\s*:\s*(\d[\d.]*)\s*(?=[;}])', css): bad.append(f + ': birimsiz boyut ' + m.group(0))
    if re.search(r'(^|[}\s,])(html|body)\b[^{]*\{[^}]*font-size', css): bad.append(f + ': html/body font-size sabitliyor')
    if re.search(r'(?<![-\w])height:\s*[1-9]', css.replace('height:auto', '').replace('height:0;', '')): bad.append(f + ': sabit height')
print('CSS KILIT KONTROLU:', 'TAMAM (!important, sabit px olcu, sabit punto, sabit yukseklik yok)' if not bad else 'FARK VAR ' + '; '.join(bad)); sys.exit(1 if bad else 0)
