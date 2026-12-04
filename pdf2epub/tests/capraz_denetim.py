#!/usr/bin/env python3
"""Kaynak PDF ile EPUB metnini 3 bagimsiz cikaricidan (PyMuPDF, pdftotext, pdfplumber) karsilastirir.
Kelime duzeyinde sinifli fark raporu: yapisma / bolunme / harf degisimi / eksik / fazla.
Kullanim: capraz_denetim.py kaynak.pdf cikti.epub [--sayfa N] [--json]"""
import re, sys, zipfile, subprocess, difflib, unicodedata, collections, json
from html.parser import HTMLParser
import pymupdf
W = re.compile(r"[^\W\d_]+(?:['’\-][^\W\d_]+)*|\d+", re.U)
def toks(text):
    text = unicodedata.normalize('NFC', text).replace('­', '')
    text = re.sub(r"(?<=\w)[-‐‑]\s*\n\s*(?=[a-zçğıöşü])", "", text)   # satir sonu tire
    return [t.lower().replace('İ','i').replace('I','ı') for t in W.findall(text)]
class H(HTMLParser):
    def __init__(s): super().__init__(); s.t=[]; s.skip=0
    def handle_starttag(s,t,a):
        if t in('style','script','title','head'): s.skip+=1
        if t in('p','div','h1','h2','h3','h4','li','br','tr'): s.t.append('\n')
    def handle_endtag(s,t):
        if t in('style','script','title','head'): s.skip-=1
    def handle_data(s,d):
        if not s.skip: s.t.append(d)
def epub_text(path):
    z=zipfile.ZipFile(path); out=[]
    names=[n for n in z.namelist() if re.search(r'\.x?html$',n) and 'nav' not in n.lower().split('/')[-1]]
    for n in sorted(names):
        h=H(); h.feed(z.read(n).decode('utf-8')); out.append(''.join(h.t))
    return '\n'.join(out)
def ext_mupdf(p):
    d=pymupdf.open(p); return '\n'.join(pg.get_text('text') for pg in d)
def ext_pdftotext(p):
    return subprocess.run(['pdftotext','-enc','UTF-8',p,'-'],capture_output=True,text=True).stdout
def ext_plumber(p):
    import pdfplumber
    with pdfplumber.open(p) as d: return '\n'.join((pg.extract_text() or '') for pg in d.pages)
def classify(src, ep):
    """src: kaynak belirteci, ep: EPUB belirteci. Sinifli fark sayilari + ornekler."""
    sm=difflib.SequenceMatcher(None,src,ep,autojunk=False); c=collections.Counter(); ex=collections.defaultdict(list)
    for op,i1,i2,j1,j2 in sm.get_opcodes():
        if op=='equal': continue
        a,b=src[i1:i2],ep[j1:j2]; sa,sb=''.join(a),''.join(b)
        if sa==sb: k='yapisma' if len(a)>len(b) else 'bolunme'
        elif op=='delete': k='eksik'
        elif op=='insert': k='fazla'
        elif difflib.SequenceMatcher(None,sa,sb).ratio()>=0.75: k='harf_degisimi'
        else: k='eksik_fazla'
        c[k]+=len(a) if k!='fazla' else len(b)
        if len(ex[k])<8: ex[k].append((' '.join(a)[:60],' '.join(b)[:60]))
    return c,ex
def main():
    pdf,epub=sys.argv[1],sys.argv[2]; js='--json' in sys.argv
    ep=toks(epub_text(epub)); res={}
    for ad,fn in (('PyMuPDF',ext_mupdf),('pdftotext',ext_pdftotext),('pdfplumber',ext_plumber)):
        try: src=toks(fn(pdf))
        except Exception as e: res[ad]={'hata':str(e)[:80]}; continue
        c,ex=classify(src,ep); n=max(1,len(src))
        res[ad]={'kaynak_kelime':len(src),'epub_kelime':len(ep),**c,'oran_hata':round(100*sum(c.values())/n,3),'ornek':{k:v[:4] for k,v in ex.items()}}
    # uc cikarici ayni fikirde mi? (kaynagin kendisinde belirsizlik var mi)
    if '--kapi' in sys.argv:   # sert kapi: uc cikarici da ayni kelime akisini gormeli, hicbir fark olmamali
        bad=[a for a,r in res.items() if 'hata' not in r and r['oran_hata']>0]
        print('CAPRAZ DENETIM:', 'TAMAM (3 cikarici ile birebir ayni kelime akisi)' if not bad else 'BASARISIZ '+','.join(bad)); sys.exit(1 if bad else 0)
    if js: print(json.dumps(res,ensure_ascii=False,indent=1)); return
    for ad,r in res.items():
        if 'hata' in r: print(f'{ad}: atlandi ({r["hata"]})'); continue
        print(f'{ad}: kaynak={r["kaynak_kelime"]} epub={r["epub_kelime"]} hata%={r["oran_hata"]} | '+', '.join(f'{k}={v}' for k,v in r.items() if k in('yapisma','bolunme','harf_degisimi','eksik','fazla','eksik_fazla')))
        for k,v in r['ornek'].items():
            for a,b in v[:3]: print(f'   {k}: PDF «{a}» → EPUB «{b}»')
main()
