#!/usr/bin/env python3
"""Yeni bosluk algoritmasi KABUL testi (bir PDF icin): eski ve yeni (SPACEMODE, varsayilan otomatik) ayni PDF'ten uretilir, ayni referanslarla karsilastirilir.
Kriterler (hepsi saglanmali, aksi halde 'RET', cikis kodu 1):
  1. harf dizisi korunur (EPUB harf dizisi farkli sayfa = 0; motor sayfa-geri-donusu sayisi raporlanir)
  2. yanlis ayrilma artmaz (her referansta yeni <= eski)
  3. gercek kelime kaybi sifir (referansta eksik harf yeni <= eski; sinir disi/harf farki blogu 0)
  4. yanlis birlesme artmaz (her referansta yeni <= eski)
Kullanim: bosluk_kabul.py PDF --ad AD [--ocr KLASOR] [--pdfref] [--mod otomatik|yeni]   (en az bir referans); ciktilar gecici klasore yazilir, depo degismez."""
import sys, os, json, subprocess, tempfile, argparse
ap = argparse.ArgumentParser(); ap.add_argument('pdf'); ap.add_argument('--ad', required=True); ap.add_argument('--ocr'); ap.add_argument('--pdfref', action='store_true'); ap.add_argument('--mod', default='otomatik')
A = ap.parse_args(); here = os.path.dirname(os.path.abspath(__file__)); T = tempfile.mkdtemp(); env = dict(os.environ, NODE_PATH=here + '/node_modules')
def run(mod):
    o = f'{T}/{mod}'; subprocess.run(['node', 'reflow_node.mjs', A.pdf, o], cwd=here, env=dict(env, SPACEMODE=mod), capture_output=True, check=True); return o
eski, yeni = run('eski'), run(A.mod); fail = []
spacing = json.load(open(yeni + '/_rapor.json'))['spacing']; k = spacing.get('kontrol') or {}
print(f"== {A.ad}: mod={A.mod} secilen={spacing['chosen']} esik eski={spacing.get('thrEski'):.3f} yeni={spacing['thr']:.3f} neden={spacing.get('neden', '-')}")
if spacing['chosen'] == 'yeni': print(f"   tum kitap kontrolu: {k.get('sayfa')} sayfa, harf dizisi degisen {k.get('harfFarkli')}, eski ayarla uretilen sayfa {len(k.get('geri', []))}")
sc = spacing.get('scores') or {}
if sc: print(f"   ornek sayfa (bas/orta/son): sozluk orani {sc['eski']['oran']} -> {sc['yeni']['oran']} (yalniz yardimci), suphe ayrilma {sc['eski']['yanlis_ayrilma_suphe']} -> {sc['yeni']['yanlis_ayrilma_suphe']}")
refs = ([('pdftotext', ['--pdf', A.pdf])] if A.pdfref else []) + ([('ocr', ['--ocr', A.ocr])] if A.ocr else [])
for ad, a in refs:
    r = {}
    for nm, d in (('eski', eski), ('yeni', yeni)):
        j = f'{T}/{nm}_{ad}.json'; subprocess.run(['python3', 'bosluk_olcum.py', d, *a, '--ornek', '0', '--json', j], cwd=here, capture_output=True, check=True); r[nm] = json.load(open(j))
    print(f"   [{ad}] YANLIS BIRLESME {r['eski']['birlesme']} -> {r['yeni']['birlesme']}   YANLIS AYRILMA {r['eski']['ayrilma']} -> {r['yeni']['ayrilma']}   ref_only {r['eski']['ref_only']} -> {r['yeni']['ref_only']}")
    if r['yeni']['ayrilma'] > r['eski']['ayrilma']: fail.append(f'{ad}: yanlis ayrilma artti')
    if r['yeni']['birlesme'] > r['eski']['birlesme']: fail.append(f'{ad}: yanlis birlesme artti')
j = f'{T}/fark.json'; o = subprocess.run(['python3', 'bosluk_fark.py', eski, yeni, '--pdf', A.pdf, '--json', j, '--ornek', '0'], cwd=here, capture_output=True, text=True, check=True).stdout; F = json.load(open(j))
print(f"   GERCEK KAYIP: harf eski {F['harf_eski']} yeni {F['harf_yeni']}; harf dizisi farkli sayfa {F['harf_dizisi_farkli_sayfa']}; referansta eksik harf eski {F['eksik_harf_eski']} yeni {F['eksik_harf_yeni']}; harf farki blogu {F['sinir_disi_fark']}")
if F['harf_dizisi_farkli_sayfa']: fail.append('harf dizisi degisti')
if F['eksik_harf_yeni'] > F['eksik_harf_eski'] or F['harf_yeni'] < F['harf_eski']: fail.append('gercek harf kaybi')
if F['sinir_disi_fark']: fail.append('harf farki blogu')
print('   SONUC: ' + ('RET (' + '; '.join(fail) + ')' if fail else 'KABUL')); sys.exit(1 if fail else 0)
