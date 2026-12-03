import sys,re,zipfile,json
d=sys.argv[1]; bad=[]
def paras(epub):
    z=zipfile.ZipFile(epub); h=''.join(z.read(x).decode() for x in sorted(z.namelist()) if re.match(r'OEBPS/c\d+\.xhtml',x)); h=h[h.index('<body'):]
    return h
h=paras(d+'/siir.epub'); want=json.load(open(d+'/siir.json',encoding='utf-8'))['poems']
verses=[[re.sub(r'<[^>]+>','',x).strip() for x in re.findall(r'<span class="vl">(.*?)</span>',m,re.S)] for m in re.findall(r'<p class="v">(.*?)</p>',h,re.S)]
for st in want:
    if st not in verses: bad.append(f"SIIR: kita korunmadi: {st[:2]}")
txt=re.sub(r'\s+',' ',re.sub(r'<[^>]+>',' ',h))
for t in ["Orta Dizeler","Uzun Dizeler","Deniz Türküsü","Şükrü’nün Evi","Ihlamur","Çığlık çığlığa","Ortalı Dizeler"]:
    if t not in txt: bad.append(f"EKSIK: {t}")
if len(re.findall(r'<h\d',h))<3: bad.append("baslik sayisi az (siir basliklari)")
z=zipfile.ZipFile(d+'/siir.epub'); 
if 'OEBPS/images/cover.jpg' not in z.namelist(): bad.append("KAPAK yok")
nv=len(re.findall(r'<p class="v">',paras(d+'/duzyazi.epub')))
if nv: bad.append(f"YANLIS POZITIF: duzyazida {nv} paragraf siir sanildi")
h3=paras(d+'/tiyatro.epub'); t3=re.sub(r'\s+',' ',re.sub(r'<[^>]+>',' ',h3))
for t in ["AYŞE","ÖMER","Neredeydin bu kadar zamandır? Seni bekledim.","Yolda kar vardı. Atım ayağını burktu.","(Omuzundan kar tanelerini siler.)","(Sahne: Eski bir han. Akşam. İçeride ocak yanıyor.)"]:
    if t not in t3: bad.append(f"TIYATRO eksik: {t}")
pp=[re.sub(r'<[^>]+>','',m).strip() for m in re.findall(r'<p[^>]*>(.*?)</p>',h3,re.S)]
for ch in ["AYŞE","ÖMER"]:
    if any(p.startswith(ch+' ') and len(p)>len(ch)+1 for p in pp): bad.append(f"TIYATRO: {ch} adi konusmayla ayni paragrafa yapismis")
print("SIIR/TIYATRO:",'TAMAM' if not bad else 'FARK VAR'); [print('  ',b) for b in bad]; sys.exit(1 if bad else 0)
