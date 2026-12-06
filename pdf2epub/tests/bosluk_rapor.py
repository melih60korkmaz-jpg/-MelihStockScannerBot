#!/usr/bin/env python3
"""Yeni bosluk algoritmasi raporu (her test icin): eski ve yeni kelime sonuclari, yanlis birlesme, yanlis ayrilma, sozlukte bilinen kelime orani, gercek kelime kaybi, kullanilan esik.
Kullanim: bosluk_rapor.py ESKI.json YENI.json   (bosluk_degerlendir.sh ciktilari; YENI, SPACEMODE=otomatik|yeni ile uretilmis olmali)
Olculer iki ayri kaynaktan gelir ve karistirilmaz: (1) harici referansa gore (bosluk_olcum.py: birlesme/ayrilma/ref_only), (2) motorun ayni sayfalarda kendi karsilastirmasi (sozluk orani, suphelenilen birlesme/ayrilma, harf kaybi)."""
import json, sys
a, b = [{r['ad']: r for r in json.load(open(f))['sonuclar']} for f in sys.argv[1:3]]
for ad in sorted(set(a) & set(b)):
    x, y = a[ad], b[ad]; m = y.get('motor') or {}; sc = m.get('scores') or {}
    print(f"== {ad}  [mod={m.get('mode','?')} secilen={m.get('chosen','?')}]")
    print(f"   kelime (ref/epub)       eski {x['ref_kelime']}/{x['epub_kelime']}   yeni {y['ref_kelime']}/{y['epub_kelime']}")
    print(f"   YANLIS BIRLESME         eski {x['birlesme']}   yeni {y['birlesme']}      (referansa gore)")
    print(f"   YANLIS AYRILMA          eski {x['ayrilma']}   yeni {y['ayrilma']}      (referansa gore)")
    print(f"   referansta olup EPUB'da yok (ref_only)  eski {x['ref_only']}   yeni {y['ref_only']}      (referans gurultusu icerir; artis = olasi kayip)")
    print(f"   EPUB'da olup referansta yok             eski {x['epub_only']}   yeni {y['epub_only']}")
    if sc:
        e, n = sc['eski'], sc['yeni']
        print(f"   sozlukte bilinen oran   eski {e['oran']:.4f}   yeni {n['oran']:.4f}   (motor, {e['sayfa']} sayfa: bas/orta/son)")
        print(f"   suphe birlesme/ayrilma  eski {e['yanlis_birlesme_suphe']}/{e['yanlis_ayrilma_suphe']}   yeni {n['yanlis_birlesme_suphe']}/{n['yanlis_ayrilma_suphe']}")
        print(f"   GERCEK KAYIP (harf dizisi, motor): {sc['gercek_kayip']['sayfa']} sayfa, {sc['gercek_kayip']['harf']} harf")
        print(f"   karar: {'KABUL' if sc['kabul'] else 'RET'} {'; '.join(sc['ret_nedenleri'])}")
    print(f"   esik: eski {m.get('thrEski', '?') if m else '?'} yeni {m.get('thr', '?') if m.get('chosen')=='yeni' else '(kullanilmadi)'}  neden: {m.get('neden', '-')}")
