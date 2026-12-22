#!/bin/bash
# Sentetik altin set: PDF uret -> donustur -> harf dizisi karsilastir. Cikis kodu 0 = hepsi tamam.
set -e; cd "$(dirname "$0")"; export NODE_PATH=$PWD/node_modules
W=$(mktemp -d); cp sentetik_uret.py sentetik_karsilastir.py "$W"/; (cd "$W" && python3 sentetik_uret.py >/dev/null 2>&1)
for f in "$W"/[A-N]_*.pdf; do n=$(basename "$f" .pdf); node reflow_node.mjs "$f" "$W/out/$n" >/dev/null 2>&1 || true; done
python3 zipepub.py "$W/out/N_bos_bolum" "$W/N.epub" && node verify_node.mjs "$W/N.epub" >/dev/null && echo "TAMAM N_bos_bolum (icindekiler bos sayfaya isaret ediyor: bos bolum olusmaz, EPUB dogrulamasi gecer)" || { echo "HATA  N_bos_bolum: EPUB dogrulamasi basarisiz"; BAD=1; }
(cd "$W" && python3 sentetik_karsilastir.py "$W/out"); r=$?; [ -z "$BAD" ] || r=1; rm -rf "$W"; exit $r
