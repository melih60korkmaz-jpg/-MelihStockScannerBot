#!/bin/bash
# Sentetik altin set: PDF uret -> donustur -> harf dizisi karsilastir. Cikis kodu 0 = hepsi tamam.
set -e; cd "$(dirname "$0")"; export NODE_PATH=$PWD/node_modules
W=$(mktemp -d); cp sentetik_uret.py sentetik_karsilastir.py "$W"/; (cd "$W" && python3 sentetik_uret.py >/dev/null 2>&1)
for f in "$W"/[A-M]_*.pdf; do n=$(basename "$f" .pdf); node reflow_node.mjs "$f" "$W/out/$n" >/dev/null 2>&1 || true; done
(cd "$W" && python3 sentetik_karsilastir.py "$W/out"); r=$?; rm -rf "$W"; exit $r
