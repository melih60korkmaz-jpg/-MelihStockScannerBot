#!/usr/bin/env python3
"""sentetik_karsilastir.py EPUB_KOKU_KLASORU: sentetik_uret.py'nin gold.json'u ile her EPUB'in harf dizisini karsilastirir.
Kabul: eksik harf YOK (altin metindeki her harf EPUB'da sirayla var) ve benzerlik >= esik. Bolum basligi gibi eklenen metin 'fazla' sayilir, hata degildir."""
import json, re, glob, html, difflib, sys
G = json.load(open('gold.json')); S = sys.argv[1]
ESIK = {'A_tam': .99, 'B_iki_sutun': .99, 'C_tablo': .95, 'D_siir': .95, 'E_dipnot_baslik': .98, 'F_tire': .97, 'G_aralikli_baslik': .95, 'M_yan_icerik_dondurulmus': .99, 'L_bas_asagi': .99}
BILGI = {'I_sifreli', 'J_tarama', 'K_bos'}   # metin beklenmez (sifreli: uygulama mesaj verir; tarama: OCR cihazda; bos: metin yok)
norm = lambda s: re.sub(r'\s+', '', s)
def epub_text(d):
    t = ''
    for f in sorted(glob.glob(d + '/OEBPS/c*.xhtml')):
        x = open(f, encoding='utf8').read(); x = re.sub(r'<(script|style)[^>]*>.*?</\1>', '', x, flags=re.S); t += ' ' + html.unescape(re.sub(r'<[^>]+>', ' ', x))
    return t.replace('\u00ad', '')
bad = 0
for k, g in G.items():
    n = k[:-4]
    if n in BILGI or n not in ESIK: continue
    a, b = norm(g), norm(epub_text(f'{S}/{n}')); sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
    eksik = sum(i2 - i1 for t, i1, i2, j1, j2 in sm.get_opcodes() if t in ('delete', 'replace')); r = sm.ratio()
    ok = eksik == 0 and r >= ESIK[n]; bad += not ok
    print(f"{'TAMAM' if ok else 'HATA '} {n:26s} altin={len(a):4d} epub={len(b):4d} benzerlik={r:.4f} eksik_harf={eksik}")
sys.exit(1 if bad else 0)
