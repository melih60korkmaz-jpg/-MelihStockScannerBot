#!/usr/bin/env python3
"""Eski ve yeni bosluk algoritmasinin urettigi EPUB metinlerini kelime duzeyinde karsilastirir (deterministik, sozluk/AI yok; sozluk bilgisi ayri node adimindan gelir).
Kullanim: bosluk_fark.py ESKI_KLASOR YENI_KLASOR --pdf kaynak.pdf [--sozluk cikti.json] [--ornek N]
Cikti: degisen kelime sinirlari (eski yapisik->yeni ayrik = birlesme duzeltmesi; eski ayrik->yeni birlesik), referansa (pdftotext) gore hangi tarafin dogru oldugu,
harf duzeyinde gercek kayip (eski/yeni EPUB harf dizisi ve harf sayisi karsilastirmasi) ve ornek baglamlar."""
import sys, re, glob, html, json, subprocess, difflib, argparse, unicodedata, collections
ap = argparse.ArgumentParser(); ap.add_argument('eski'); ap.add_argument('yeni'); ap.add_argument('--pdf', required=True); ap.add_argument('--ornek', type=int, default=12); ap.add_argument('--kelimeler'); ap.add_argument('--sozluk'); ap.add_argument('--json')
A = ap.parse_args()
FOLD = str.maketrans('ıüöşçğâîûİIÜÖŞÇĞ', 'iuoscgaiuiiuoscg')
fold = lambda w: unicodedata.normalize('NFC', w).translate(FOLD).lower()
TOK = re.compile(r"[^\W\d_]+", re.U)
def clean(seg): return html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'<(figure|img)[^>]*>.*?(</figure>|/>)', ' ', seg, flags=re.S).replace('­', '')))
def pages(d):
    out = {}; cur = 1
    for f in sorted(glob.glob(d + '/OEBPS/c*.xhtml')):
        t = open(f, encoding='utf8').read(); parts = re.split(r'<span class="pg" id="pg(\d+)"></span>', t)
        out.setdefault(cur, []).append(clean(parts[0]))
        for k in range(1, len(parts), 2): cur = int(parts[k]); out.setdefault(cur, []).append(clean(parts[k + 1]))
    return {k: ' '.join(v) for k, v in out.items()}
E_, Y_ = pages(A.eski), pages(A.yeni)
ref = {i: p for i, p in enumerate(subprocess.run(['pdftotext', '-enc', 'UTF-8', A.pdf, '-'], capture_output=True).stdout.decode('utf8', 'replace').split('\f'), 1)}
seg = []; cnt = collections.Counter(); letters = collections.Counter()
for pg in sorted(set(E_) | set(Y_)):
    a, b = TOK.findall(E_.get(pg, '')), TOK.findall(Y_.get(pg, ''))
    fa, fb = [fold(w) for w in a], [fold(w) for w in b]
    letters['eski'] += sum(map(len, fa)); letters['yeni'] += sum(map(len, fb))
    if ''.join(fa) != ''.join(fb): cnt['harf_dizisi_farkli_sayfa'] += 1
    rf = ' ' + ' '.join(fold(w) for w in TOK.findall(ref.get(pg, ''))) + ' '
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, fa, fb, autojunk=False).get_opcodes():
        if tag == 'equal': continue
        sa, sb = ' '.join(fa[i1:i2]), ' '.join(fb[j1:j2])
        if ''.join(fa[i1:i2]) != ''.join(fb[j1:j2]): cnt['sinir_disi_fark'] += 1; seg.append(dict(pg=pg, tur='harf_farki', a=a[i1:i2], b=b[j1:j2], dogru='?')); continue
        tur = 'eski_yapisik_yeni_ayrildi' if (i2 - i1) < (j2 - j1) else ('eski_ayrik_yeni_birlesti' if (i2 - i1) > (j2 - j1) else 'sinir_kaydi')
        ina, inb = (' ' + sa + ' ') in rf, (' ' + sb + ' ') in rf
        dogru = 'yeni' if inb and not ina else 'eski' if ina and not inb else 'ikisi' if ina and inb else 'referansta_yok'
        cnt[tur + '|' + dogru] += 1; seg.append(dict(pg=pg, tur=tur, a=a[i1:i2], b=b[j1:j2], dogru=dogru, ctx_a=' '.join(a[max(0, i1 - 4):i2 + 4]), ctx_b=' '.join(b[max(0, j1 - 4):j2 + 4])))
print('harf sayisi: eski %d  yeni %d  fark %d   harf dizisi farkli sayfa: %d' % (letters['eski'], letters['yeni'], letters['yeni'] - letters['eski'], cnt['harf_dizisi_farkli_sayfa']))
def miss(P):   # referansta olup EPUB'ta eksik harf (harf sayimi, bosluktan bagimsiz); ust bilgi/sayfa no gibi bilerek dislananlar iki surumde de ayni sayilir
    tot = 0
    for pg, tx in ref.items():
        r = collections.Counter(fold(''.join(TOK.findall(tx)))); e = collections.Counter(fold(''.join(TOK.findall(P.get(pg, '')))))
        tot += sum((r - e).values())
    return tot
me, my = miss(E_), miss(Y_); print('referansta olup EPUB\'ta eksik harf: eski %d  yeni %d  fark %+d' % (me, my, my - me))
if A.json: json.dump(dict(harf_eski=letters['eski'], harf_yeni=letters['yeni'], harf_dizisi_farkli_sayfa=cnt['harf_dizisi_farkli_sayfa'], eksik_harf_eski=me, eksik_harf_yeni=my, sinir_disi_fark=cnt['sinir_disi_fark']), open(A.json, 'w'))
print('degisen sinir blogu:', len(seg)); [print('  %-42s %d' % (k, v)) for k, v in sorted(cnt.items()) if '|' in k]
if A.kelimeler: json.dump(sorted({w for s in seg for w in s['a'] + s['b']}), open(A.kelimeler, 'w'), ensure_ascii=False)
ann = json.load(open(A.sozluk)) if A.sozluk else None
if ann:   # sozluk orani degisimi: yalniz DEGISEN bloklardaki >=4 harfli kelimeler (motor olcusuyle ayni tanim: dict.has || morphKnown)
    tot = {'eski': [0, 0], 'yeni': [0, 0]}; nk = collections.Counter(); ex = collections.defaultdict(list)
    for s in seg:
        for side, ws in (('eski', s['a']), ('yeni', s['b'])):
            for w in ws:
                if len(w) >= 4:
                    k = ann.get(w.lower(), None); tot[side][0] += 1; tot[side][1] += 1 if k else 0
    print('degisen bloklarda >=4 harfli kelime (toplam, sozlukte): eski %s  yeni %s' % tuple(tot[x] for x in ('eski', 'yeni')))
    for s in seg:
        ka = [w for w in s['a'] if len(w) >= 4 and not ann.get(w.lower())]; kb = [w for w in s['b'] if len(w) >= 4 and not ann.get(w.lower())]
        if len(ka) > len(kb): ex['bilinmeyen_azaldi'].append((s['a'], s['b']))
        elif len(ka) < len(kb): ex['bilinmeyen_artti'].append((s['a'], s['b']))
        else: ex['esit'].append((s['a'], s['b']))
    print('bilinmeyen kelime degisimi (blok sayisi):', {k: len(v) for k, v in ex.items()})
    for k in ('bilinmeyen_azaldi', 'bilinmeyen_artti'):
        print('-- ' + k + ' ornekleri (eski -> yeni):'); [print('   ', ' '.join(a), '->', ' '.join(b)) for a, b in ex[k][:A.ornek]]
import random; random.seed(7)
for tur in ('eski_yapisik_yeni_ayrildi', 'eski_ayrik_yeni_birlesti'):
    for d in ('yeni', 'eski', 'ikisi', 'referansta_yok'):
        L = [s for s in seg if s['tur'] == tur and s['dogru'] == d]
        if L: print('\n### %s | referansa gore dogru taraf = %s (%d blok); ornekler:' % (tur, d, len(L)))
        for s in random.sample(L, min(A.ornek // 3 + 1, len(L))): print('  s.%d  ESKI: …%s…\n        YENI: …%s…' % (s['pg'], s['ctx_a'], s['ctx_b']))
