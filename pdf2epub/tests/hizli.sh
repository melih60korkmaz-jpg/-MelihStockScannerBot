#!/usr/bin/env bash
# Hizli paket (~1-2 dk): motor/CSS/OCR kurallarinin birim duzeyinde kontrolu. YAYIN ICIN YETMEZ: yayin oncesi yayinla.sh (tam paket) calisir.
cd "$(dirname "$0")"; export NODE_PATH="$PWD/node_modules:$(npm root -g)"; W=$(mktemp -d); fail=0
node ocr_known_errors.mjs || fail=1
node ai_denetim_test.mjs || fail=1
node font_eslesme_test.mjs || fail=1
node gercek_hatalar_test.mjs || fail=1
node dict_safety.mjs | tail -1 || fail=1
python3 mkbook.py "$W/kitap.pdf" 3 2>/dev/null; LAYOUT=siki node reflow_node.mjs "$W/kitap.pdf" "$W/sk" >/dev/null 2>&1 || fail=1
LAYOUT=dengeli node reflow_node.mjs "$W/kitap.pdf" "$W/d" >/dev/null 2>&1 || fail=1; LAYOUT=klasik node reflow_node.mjs "$W/kitap.pdf" "$W/k" >/dev/null 2>&1 || fail=1
python3 css_lint.py "$W/sk/OEBPS/style.css" "$W/d/OEBPS/style.css" "$W/k/OEBPS/style.css" || fail=1
python3 layout_content_check.py "$W/sk" "$W/k" || fail=1
python3 mktoc.py "$W/toc.pdf" && LAYOUT=siki node reflow_node.mjs "$W/toc.pdf" "$W/tocout" >/dev/null 2>&1 && python3 toc_check.py "$W/tocout" || fail=1
node layout_render_test.mjs "$W/sk" --check --profil=siki | tail -1 || fail=1
[ $fail = 0 ] && echo "HIZLI PAKET GECTI (yayin icin tam paket gerekir)" || echo "HIZLI PAKET BASARISIZ"; exit $fail
