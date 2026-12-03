# Cozulmemis sorunlarin duzeltme kontrolu: kucuk harfli uzun dizeler, (a)/(b) maddeleri, sayfa isareti, duzyazi yanlis pozitifi
import sys, re, glob, json
d = sys.argv[1]; bad = []
def body(n):
    return ''.join(open(f, encoding='utf-8').read() for f in sorted(glob.glob(f'{d}/{n}/OEBPS/c*.xhtml')))
def plain(h): return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', h)).strip()
# 1) kucuk harfli uzun dizeler
h = body('kucuk_siir'); want = json.load(open(f'{d}/kucuk_siir.json', encoding='utf-8'))['poems']
verses = [[re.sub(r'<[^>]+>', '', x).strip() for x in re.findall(r'<span class="vl">(.*?)</span>', m, re.S)] for m in re.findall(r'<p class="v">(.*?)</p>', h, re.S)]
ok = sum(1 for st in want if st in verses)
for st in want:
    if st not in verses: bad.append('KUCUK HARFLI DIZE korunmadi: ' + st[0][:40])
# yanlis pozitif: sagi duzensiz ve iki yana yasli duzyazi
for n in ('ragged', 'justified'):
    k = len(re.findall(r'<p class="v">', body(n)))
    if k: bad.append(f'YANLIS POZITIF: {n} duzyazisinda {k} paragraf siir sanildi')
# 2) (a)/(b) maddeleri
h = body('maddeler'); ps = [plain(m) for m in re.findall(r'<p[^>]*>(.*?)</p>', h, re.S)]
for pre in ['(a) Taraflar', '(b) Fesih', '(c) Mücbir', '1) İlk', '2) İkinci', 'a) Alt', 'b) Alt']:
    hit = [p for p in ps if p.startswith(pre)]
    if len(hit) != 1: bad.append('MADDE kayip/bolunmus: ' + pre)
for p in ps:
    if p.startswith('(a)') and 'yapılır.' not in p: bad.append('MADDE (a) devam satiri ayri paragraf olmus')
    if p.startswith('(b)') and 'sona erer.' not in p: bad.append('MADDE (b) devam satiri ayri paragraf olmus')
    if p.startswith('(c)') and 'Bu paragraf' in p: bad.append('MADDE (c) sonraki duzyaziyla birlesmis')
if not any(p.startswith('Bu paragraf maddelerden') for p in ps): bad.append('madde sonrasi duzyazi ayri paragraf degil')
if re.search(r'<p class="v">', h): bad.append('MADDELER siir sanilmis')
# 3) sayfa isareti devam eden paragrafin ONUNDE, dipnot sirasi bozulmaz
h = body('dipnot'); i2 = h.find('id="pg2"'); ip = h.find('devam eden metin') if 'devam eden metin' in h else -1
i_para = h.find('Giriş paragrafı'); i_fn = h.find('class="fn"')
if i2 < 0: bad.append('sayfa 2 isareti yok')
elif not (i2 < i_para): bad.append('sayfa 2 isareti dipnotun/paragrafin arkasinda kaldi')
for t in ['Giriş paragrafı', 'dipnot işaretini taşır', 'ikinci sayfaya geçerek burada sona erer', '¹ Dipnot metni', 'İkinci sayfa ikinci paragraf']:
    if t not in plain(h): bad.append('DIPNOT metin eksik: ' + t)
print('COZULMEMIS SORUNLAR (dize/madde/sayfa isareti):', f'TAMAM (kucuk harfli dize kitasi {ok}/{len(want)}, maddeler, sayfa isareti, duzyazi yanlis pozitifi yok)' if not bad else 'FARK VAR'); [print('  ', b) for b in bad]; sys.exit(1 if bad else 0)
