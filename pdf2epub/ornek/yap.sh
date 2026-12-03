#!/usr/bin/env bash
# Apple Books / iPhone'da elle denemek icin ornek EPUB'lar uretir (test PDF'lerinden). Kullanim: bash ornek/yap.sh
set -euo pipefail
cd "$(dirname "$0")/../tests"; export NODE_PATH="$PWD/node_modules"; OUT="$PWD/../ornek"; W=$(mktemp -d)
mk() { node reflow_node.mjs "$1" "$W/$2" >/dev/null 2>&1; python3 zipepub.py "$W/$2" "$OUT/$2.epub"; }
python3 mkletters.py "$W/h" >/dev/null 2>&1;   mk "$W/h/L_lo_liberation_nfd.pdf" 01-turkce-harfler-ayrisik
python3 mkpoem.py "$W/p" >/dev/null 2>&1;      mk "$W/p/siir.pdf" 02-siir-kitabi; mk "$W/p/tiyatro.pdf" 03-tiyatro-metni
python3 mkbook.py "$W/kitap.pdf" 5 >/dev/null 2>&1; mk "$W/kitap.pdf" 04-kitap-baslik-tablo-gorsel-sutun
python3 mknfd.py "$W/nfd" >/dev/null 2>&1;     mk "$W/nfd/nfd_uzun_nfd.pdf" 05-uzun-metin-ayrisik
python3 mkreal.py "$W/real.pdf" >/dev/null 2>&1; mk "$W/real.pdf" 06-gercek-yapilar-diyalog-dipnot-tire
ls -la "$OUT"/*.epub
for f in "$OUT"/*.epub; do python3 -c "
from epubcheck import EpubCheck; r=EpubCheck('$f'); print('epubcheck', '$(basename "$f")', 'gecerli' if r.valid and not r.messages else 'HATALI '+str(r.messages[:2]))"; node verify_node.mjs "$f" | cut -c1-110; done
