#!/usr/bin/env python3
"""Gercek PDF ile EPUB'u sayfa sayfa / kelime kelime karsilastirir ve tek rapor uretir.
Kullanim: gercek_pdf_raporu.py kitap.pdf [cikti_klasoru]   (motoru calistirir, EPUB'u uretir, PyMuPDF kaynagiyla karsilastirir)
Etiket kurali: TEMIZ/HATASIZ etiketi bu raporda yoktur; sonuc yalniz sayilarla verilir."""
import sys, os, re, json, subprocess, collections, difflib, unicodedata, zipfile, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pymupdf
HERE=os.path.dirname(os.path.abspath(__file__)); TR='çÇğĞıIiİöÖşŞüÜ'
W=re.compile(r"[^\W\d_]+(?:['’\-][^\W\d_]+)*|\d+",re.U)
def norm(t): return unicodedata.normalize('NFC',t).replace('­','')
def low(t): return t.replace('İ','i').replace('I','ı').lower()
def toks(t): return [low(x) for x in W.findall(norm(t))]
def run(pdf,out):
    env=dict(os.environ,LAYOUT='siki',NODE_PATH=HERE+'/node_modules:'+subprocess.run(['npm','root','-g'],capture_output=True,text=True).stdout.strip())
    subprocess.run(['node',HERE+'/reflow_node.mjs',pdf,out+'/x'],env=env,capture_output=True,timeout=3000)
    subprocess.run(['python3',HERE+'/zipepub.py',out+'/x',out+'/k.epub'],check=True,capture_output=True)
    return json.load(open(out+'/x/_rapor.json'))
class P:
    pass
def epub_text(path):
    from html.parser import HTMLParser
    class H(HTMLParser):
        def __init__(s): super().__init__(); s.t=[]; s.sk=0
        def handle_starttag(s,t,a):
            if t in('style','script','title','head'): s.sk+=1
            if t in('p','div','h1','h2','h3','h4','li','br','tr'): s.t.append('\n')
        def handle_endtag(s,t):
            if t in('style','script','title','head'): s.sk-=1
        def handle_data(s,d):
            if not s.sk: s.t.append(d)
    z=zipfile.ZipFile(path); o=[]
    for n in sorted(x for x in z.namelist() if re.search(r'\.x?html$',x) and not x.lower().endswith('nav.xhtml')):
        h=H(); h.feed(z.read(n).decode('utf-8')); o.append(''.join(h.t))
    return '\n'.join(o)
def main():
    pdf=sys.argv[1]; out=sys.argv[2] if len(sys.argv)>2 else '/tmp/gercek_rapor'; os.makedirs(out,exist_ok=True)
    eng=run(pdf,out); ept=epub_text(out+'/k.epub'); ep=toks(ept)
    doc=pymupdf.open(pdf)
    # tekrar eden ust/alt bilgi ve sayfa numarasi satirlari: kaynaktan baştan cikarilir (motor da bilincli atar)
    key=lambda l: re.sub(r'\d+','#',' '.join(toks(l)))
    first=collections.Counter()
    for p in doc:
        L=[l.strip() for l in p.get_text('text').split('\n') if l.strip()]
        for k in set(key(l) for l in L[:2]+L[-2:]): first[k]+=1
    hdr={k for k,v in first.items() if k and v>=max(3,0.2*len(doc))}
    src=[]; pg=[]; rawall=[]; nhdr=0
    for i,p in enumerate(doc):
        L=[l for l in p.get_text('text').split('\n')]; nz=[j for j,l in enumerate(L) if l.strip()]; edge=set(nz[:2]+nz[-2:])
        keep=[]
        for j,l in enumerate(L):
            if j in edge and (key(l) in hdr or re.fullmatch(r'\s*\d{1,4}\s*',l)): nhdr+=1; continue
            keep.append(l)
        raw='\n'.join(keep); rawall.append(raw); raw2=re.sub(r"(?<=\w)[-‐‑]\s*\n\s*(?=[a-zçğıöşü])","",norm(re.sub(r'(?<=\w)·[ \t]*\n[ \t]*(?=[a-zçğıöşü])','',re.sub('\u00ad[ \t]*\n[ \t]*','',raw))))   # yumusak tire + satir sonu: kelime birlesir
        t=toks(raw2); src+=t; pg+=[i+1]*len(t)
    sm=difflib.SequenceMatcher(None,src,ep,autojunk=False); cls=collections.defaultdict(list); bypg=collections.Counter()
    for op,i1,i2,j1,j2 in sm.get_opcodes():
        if op=='equal': continue
        a,b=src[i1:i2],ep[j1:j2]; sa,sb=''.join(a),''.join(b)
        if sa==sb: k='yapisma' if len(a)>len(b) else 'bolunme'
        elif op=='delete': k='eksik'
        elif op=='insert': k='fazla'
        elif difflib.SequenceMatcher(None,sa,sb).ratio()>=.75: k='harf_degisimi'
        else: k='eksik_fazla'
        cls[k].append((pg[i1] if i1<len(pg) else pg[-1],' '.join(a)[:70],' '.join(b)[:70]))
        bypg[pg[i1] if i1<len(pg) else pg[-1]]+=1
    # Turkce harf sayimi (PDF metin katmani / EPUB)
    sc=collections.Counter(c for c in norm(' '.join(rawall)) if c in TR); ec=collections.Counter(c for c in norm(ept) if c in TR)
    # satir sonu tire: kac tane, kactasi birlestirildi / korundu
    hy=re.findall(r"([^\W\d_]{2,})[-‐‑]\s*\n\s*([^\W\d_]{2,})",norm(' '.join(rawall))); eset=set(ep); joined=kept=lost=0; keptl=[]; lostl=[]
    for a,b in hy:
        j=low(a+b); k=low(a)+'-'+low(b)
        if k in eset or k in ' '.join(ep): kept+=1; keptl.append(a+'-'+b)
        elif j in eset: joined+=1
        else: lost+=1; lostl.append(a+'-'+b)
    rep=eng['repair']; sus=[x for x in rep['report'] if 'şüpheli' in x['act']]; done=[x for x in rep['report'] if 'şüpheli' not in x['act']]
    nreal=sum(len(v) for v in cls.values())
    img=sorted(set(eng['lossyPages'])|set(eng['junkPages'])); P_=lambda *a: print(*a)
    P_(f'=== GERCEK PDF RAPORU: {os.path.basename(pdf)} ===')
    P_(f"sayfa={eng['pages']}  kaynak_kelime={len(src)}  epub_kelime={len(ep)}  motor_kipi={rep['mode']}  OCR_sayfa={eng['ocrPages']}")
    P_('\n-- Turkce harf sayimi (PDF metin katmani -> EPUB; ust/alt bilgi farki beklenir) --')
    for c in TR: P_(f'  {c}: PDF={sc[c]:6d}  EPUB={ec[c]:6d}  fark={ec[c]-sc[c]:+d}')
    P_(f'\n-- Kelime farklari (kaynaktan {nhdr} ust/alt bilgi + sayfa no satiri onceden cikarildi: {sorted(hdr)[:3]}) --')
    for k in ('yapisma','bolunme','harf_degisimi','eksik','fazla','eksik_fazla'):
        v=cls.get(k,[]); P_(f'  {k}: {len(v)}')
        for p,a,b in v[:6]: P_(f'     s.{p}: PDF «{a}» → EPUB «{b}»')
    P_('  (yapisma: EPUB kaynaktaki iki parcayi birlestirmis; sayfa sonunda bolunmus kelimede dogru, baska yerde hata olabilir: ornekleri kontrol et)')
    P_('\n-- Satir sonu tire --'); P_(f'  toplam={len(hy)} birlestirildi={joined} tire_korundu={kept} (ornek: {", ".join(keptl[:5])}) bulunamadi={lost} {lostl[:6]}')
    P_('\n-- Resim olarak aktarilan sayfalar --'); P_(f"  {len(img)} sayfa (bozuk harf/anlamsiz OCR): {img[:40]}  | metinsiz/tarama: {eng['scanPages']}")
    P_('\n-- Ozet sayilar --')
    P_(f'  hatali_kelime (PDF ile EPUB arasinda kalan fark)={nreal}')
    P_(f"  duzeltilen_kelime (motorun degistirdigi)={rep['merged']+rep['corrected']+rep.get('camel',0)}")
    P_(f'  cozulemeyen_kelime (supheli listesi)={len(sus)}')
    P_(f'  resim_sayfa={len(img)+0}  atilan_karakter={eng["sanitized"]}  cizilemeyen_sayfa={len(eng["failed"])}')
    P_('\n-- Otomatik duzeltmeler: once -> sonra (ilk 25) --')
    for x in done[:25]: P_(f"  s.{x['page']}: «{x['from']}» → «{x['to']}»  ({x['act']})")
    P_('\n-- Supheli kelimeler (degistirilmedi, ilk 25) --')
    for x in sus[:25]: P_(f"  s.{x['page']}: «{x['from']}»  {x['to'] if x['to']!='?' else ''}")
    P_('\n-- En cok fark olan sayfalar --'); P_('  '+', '.join(f's.{p}={n}' for p,n in bypg.most_common(10)))
    sonuc='FARK YOK (bu kaynak/EPUB karsilastirmasinda)' if nreal==0 and not sus and not img else 'FARK/SUPHE VAR - yukaridaki listeleri incele'
    P_(f'\nSONUC: {sonuc}. Bu rapor yalniz PDF metin katmani ile EPUB arasini karsilastirir; metin katmaninin kendisi bozuksa bunu yakalayamaz (bkz. supheli kelimeler ve resim sayfalar).')
main()
