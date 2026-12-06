#!/usr/bin/env bash
# Eski (git ref) ve yeni (calisma agaci) surumu ayni PDF'lerle karsilastirir: sure, tepe bellek, baslik sayisi, duzeltme, kaynak-EPUB kayip kelime, (varsa) goruntu eslesme orani.
# Kullanim: surum_karsilastir.sh ESKI_REF kitap.pdf [ocr_klasoru]   (depodaki dosyalara yazmaz; gecici klasor kullanir)
set -u; cd "$(dirname "$0")"; export NODE_PATH="$PWD/node_modules:$(npm root -g)"
OLD=${1:?eski git ref}; PDF=${2:?pdf}; OCR=${3:-}; T=$(mktemp -d); ROOT=$(git rev-parse --show-toplevel)
git -C "$ROOT" worktree add -q --detach "$T/old" "$OLD" && mkdir -p "$T/old/pdf2epub/tests" && cp reflow_node.mjs "$T/old/pdf2epub/tests/" && ln -s "$PWD/node_modules" "$T/old/pdf2epub/tests/node_modules"
run() { # ad klasor
  ( cd "$1/pdf2epub/tests" && node reflow_node.mjs "$PDF" "$T/$2" 2>"$T/$2.err" >"$T/$2.json" )
  python3 - "$2" "$T" <<'PY'
import json,re,sys
n,T=sys.argv[1],sys.argv[2]; e=open(f'{T}/{n}.err').read(); m=re.search(r'sure=([\d.]+) sn, en yuksek bellek=(\d+) MB',e)
r=json.load(open(f'{T}/{n}/_rapor.json')); s=r.get('srcCompare') or {}; pf=r.get('perf') or {}
print(f"{n:5s} sure={m[1]}sn bellek={m[2]}MB sayfa={r['pages']} baslik={pf.get('headings','-')} duzeltme={r['repair']['corrected']} kaynak->EPUB: degisen={s.get('changed')} kayip={s.get('lost')}")
PY
  if [ -n "$OCR" ]; then python3 zipepub.py "$T/$2" "$T/$2.epub" && python3 goruntu_karsilastirma.py "$T/$2.epub" "$OCR" 2>/dev/null | head -2; fi
}
run "$T/old" eski; run "$ROOT" yeni
git -C "$ROOT" worktree remove --force "$T/old"; rm -rf "$T"
