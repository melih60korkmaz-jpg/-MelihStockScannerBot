#!/usr/bin/env python3
"""EPUB metni ile referans metin (sayfa basina p-NNN.txt) arasinda olcum: karakter hata orani (CER), kelime hata orani,
yanlis birlestirme, yanlis ayirma, eksik/fazla harf. Referans elle dogrulanmis metin OLMALI; OCR ise sonuc 'OCR ile tutarlilik'tir, dogruluk degildir.
Kullanim: referans_metrik.py EPUB_KLASORU REF_KLASORU [--json cikti.json]"""
import re, glob, html, difflib, sys, json
TOK = re.compile(r"[^\W\d_]+", re.U)
d, o = sys.argv[1], sys.argv[2]
def epub_pages(d):
    out = {}; cur = 1
    cl = lambda s: html.unescape(re.sub(r'<[^>]+>', ' ', s.replace('­', '')))
    for f in sorted(glob.glob(d + '/OEBPS/c*.xhtml')):
        t = open(f, encoding='utf8').read(); parts = re.split(r'<span class="pg" id="pg(\d+)"></span>', t)
        out.setdefault(cur, []).append(cl(parts[0]))
        for k in range(1, len(parts), 2): cur = int(parts[k]); out.setdefault(cur, []).append(cl(parts[k + 1]))
    return out
def lower(s): return s.replace('I', 'ı').replace('İ', 'i').lower()
T = dict(ref_kelime=0, ref_harf=0, harf_hata=0, kelime_hata=0, yanlis_birlestirme=0, yanlis_ayirma=0, eksik_harf=0, fazla_harf=0, sayfa=0)
E = epub_pages(d)
for pg, v in sorted(E.items()):
    try: r = re.sub(r'(\w)[-­]\s*\n\s*(\w)', r'\1\2', open(f'{o}/p-{pg:03d}.txt', encoding='utf8').read())
    except OSError: continue
    a = [lower(x) for q in (pg - 1, pg, pg + 1) for x in TOK.findall(' '.join(E.get(q, [])))]; b = [lower(x) for x in TOK.findall(r)]  # a=EPUB, b=referans
    # sayfa isaretleri blok baslangicina konur: bloklar sayfalar arasi surebilir. EPUB'da pg-1..pg+1 penceresindeki metin referansin %60'indan azsa (pencere, sayfalar arasi suren bloklari karsilar) sayfa karsilastirilamaz, atlanir (kayip sayilmaz)
    if len(a) < 0.6 * len(b): T['atlanan_sayfa'] = T.get('atlanan_sayfa', 0) + 1; continue
    T['sayfa'] += 1; T['ref_kelime'] += len(b); T['ref_harf'] += sum(map(len, b))
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if tag == 'equal': continue
        if max(i2 - i1, j2 - j1) >= 8: T['uzun_fark_yoksayildi'] = T.get('uzun_fark_yoksayildi', 0) + 1; continue  # sayfa siniri/ust-alt bilgi/sutun sirasi farki: harf hatasi sayilmaz
        A, B = ''.join(a[i1:i2]), ''.join(b[j1:j2])
        T['kelime_hata'] += max(i2 - i1, j2 - j1)
        if A == B and (i2 - i1) != (j2 - j1):
            if (i2 - i1) < (j2 - j1): T['yanlis_birlestirme'] += 1   # EPUB'da bitisik, referansta ayri
            else: T['yanlis_ayirma'] += 1
            continue
        sm = difflib.SequenceMatcher(None, A, B, autojunk=False)
        for t2, x1, x2, y1, y2 in sm.get_opcodes():
            if t2 == 'equal': continue
            T['harf_hata'] += max(x2 - x1, y2 - y1)
            if t2 == 'insert': T['eksik_harf'] += y2 - y1
            elif t2 == 'delete': T['fazla_harf'] += x2 - x1
T['CER'] = round(T['harf_hata'] / max(1, T['ref_harf']), 5); T['WER'] = round(T['kelime_hata'] / max(1, T['ref_kelime']), 5)
print(json.dumps(T, ensure_ascii=False, indent=1))
if '--json' in sys.argv: json.dump(T, open(sys.argv[sys.argv.index('--json') + 1], 'w'), ensure_ascii=False)
