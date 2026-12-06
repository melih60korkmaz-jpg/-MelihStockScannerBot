#!/usr/bin/env python3
"""Iki bosluk degerlendirmesini (sonuclar/bosluk_*.json) yan yana karsilastirir. Kullanim: bosluk_karsilastir.py ESKI.json YENI.json
Birlesme ve ayrilma AYRI sutunlar. Kotulesme (>= %10 ya da >= 3 adet artis) isaretlenir: REGRESYON. Kayiplar gizlenmez: ref_only/epub_only de gosterilir."""
import json, sys
a, b = [{r['ad']: r for r in json.load(open(f))['sonuclar']} for f in sys.argv[1:3]]
ha, hb = [json.load(open(f)) for f in sys.argv[1:3]]
print(f"ESKI: {ha['etiket']} ({ha['surum']})   YENI: {hb['etiket']} ({hb['surum']})")
print(f"{'olcum':38s} {'birlesme e>y':>14s} {'ayrilma e>y':>14s} {'ref_only e>y':>14s} {'epub_only e>y':>15s}")
bad = 0
for ad in sorted(set(a) | set(b)):
    x, y = a.get(ad), b.get(ad)
    if not (x and y): print(f'{ad:38s} yalniz {"eski" if x else "yeni"}'); continue
    row = []
    for k in ('birlesme', 'ayrilma', 'ref_only', 'epub_only'):
        row.append(f"{x[k]:>6d}>{y[k]:<6d}")
        if k in ('birlesme', 'ayrilma') and y[k] - x[k] >= max(3, 0.1 * x[k]): row[-1] += '!'; bad += 1
    print(f'{ad:38s} ' + ' '.join(f'{c:>14s}' for c in row))
print('REGRESYON: %d olcumde birlesme ya da ayrilma ARTTI' % bad if bad else 'regresyon yok (birlesme/ayrilma artmadi)'); sys.exit(1 if bad else 0)
