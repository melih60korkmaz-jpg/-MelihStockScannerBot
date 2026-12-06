#!/usr/bin/env bash
# Kelime SINIRI (birlesme/ayrilma) degerlendirmesi: sentetik varyantlar + (varsa) gercek kitaplar. Sonuc: sonuclar/bosluk_<ETIKET>.json
# Kullanim: bosluk_degerlendir.sh ETIKET [GIT_REF] [gercek_kitaplar.json]
#   GIT_REF verilirse O surumun motoru (git worktree) calistirilir; verilmezse calisma agaci. Depodaki dosyalara yazmaz (gecici klasor); gercek kitaplari yalniz okur.
set -u; cd "$(dirname "$0")"; export NODE_PATH="$PWD/node_modules:$(npm root -g)"
ETIKET=${1:?etiket}; REF=${2:-}; LISTE=${3:-}; ROOT=$(git rev-parse --show-toplevel); T=$(mktemp -d); trap 'git -C "$ROOT" worktree remove --force "$T/w" >/dev/null 2>&1; rm -rf "$T"' EXIT
if [ -n "$REF" ]; then git -C "$ROOT" worktree add -q --detach "$T/w" "$REF" && mkdir -p "$T/w/pdf2epub/tests" && cp reflow_node.mjs "$T/w/pdf2epub/tests/" && ln -s "$PWD/node_modules" "$T/w/pdf2epub/tests/node_modules"; RUN="$T/w/pdf2epub/tests"; SHA=$(git -C "$ROOT" rev-parse --short "$REF"); else RUN="$PWD"; SHA="calisma-agaci:$(git -C "$ROOT" rev-parse --short HEAD)"; fi
cnv() { ( cd "$RUN" && node reflow_node.mjs "$1" "$2" >/dev/null 2>"$2.err" ); }
mkdir -p "$T/syn" "$T/res"; python3 mkbosluk.py "$T/syn" >/dev/null
for f in "$T"/syn/bosluk_*.pdf; do n=$(basename "$f" .pdf); cnv "$f" "$T/o_$n" && python3 bosluk_olcum.py "$T/o_$n" --ocr "$T/syn/$n" --ad "sentetik:${n#bosluk_}" --json "$T/res/$n.json" | cut -c1-200; done
if [ -n "$LISTE" ] && [ -f "$LISTE" ]; then
  python3 - "$LISTE" > "$T/liste.tsv" <<'PY'
import json,sys
for k in json.load(open(sys.argv[1]))['kitaplar']: print('\t'.join([k['ad'],k['pdf'],k.get('ocr',''),','.join(k.get('ref',['pdf']))]))
PY
  while IFS=$'\t' read -r ad pdf ocr refs; do
    cnv "$pdf" "$T/o_$ad" || continue
    for r in ${refs//,/ }; do
      if [ "$r" = pdf ]; then python3 bosluk_olcum.py "$T/o_$ad" --pdf "$pdf" --ad "$ad:pdftotext" --ornek 0 --json "$T/res/${ad}_pdf.json" | cut -c1-220
      elif [ -n "$ocr" ]; then python3 bosluk_olcum.py "$T/o_$ad" --ocr "$ocr" --ad "$ad:ocr" --ornek 0 --json "$T/res/${ad}_ocr.json" | cut -c1-220; fi
    done
  done < "$T/liste.tsv"
fi
python3 - "$T/res" "sonuclar/bosluk_$ETIKET.json" "$ETIKET" "$SHA" <<'PY'
import json,glob,sys,datetime
res=[json.load(open(f)) for f in sorted(glob.glob(sys.argv[1]+'/*.json'))]
import os
for r in res:   # motorun kendi olcumu (_rapor.json: esik, mod, secim/ret nedeni, ayni sayfalarda eski-yeni kiyas, gercek harf kaybi)
    ad=r['ad'].split(':')[0]; d=os.path.join(os.path.dirname(sys.argv[1]),'o_'+('bosluk_'+r['ad'].split(':')[1] if ad=='sentetik' else ad),'_rapor.json')
    try: r['motor']=json.load(open(d))['spacing']; r['motor'].pop('samples',None); r['motor'].pop('stratSamples',None)
    except Exception: r['motor']=None
for r in res:
    if r['ad'].startswith('sentetik'): r['ornekler']={k:v[:3] for k,v in r['ornekler'].items()}
json.dump({'etiket':sys.argv[3],'surum':sys.argv[4],'tarih':datetime.date.today().isoformat(),'sonuclar':res},open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
print('kaydedildi:',sys.argv[2],len(res),'olcum')
PY
