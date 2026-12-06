#!/usr/bin/env bash
# Hizli paket (~1-2 dk): motor/CSS/OCR kurallarinin birim duzeyinde kontrolu. YAYIN ICIN YETMEZ: yayin oncesi yayinla.sh (tam paket) calisir.
cd "$(dirname "$0")"; export NODE_PATH="$PWD/node_modules:$(npm root -g)"; W=$(mktemp -d); fail=0
node ocr_known_errors.mjs || fail=1
node goruntu_dogrulama_test.mjs || fail=1
python3 mkhdr.py "$W/hdr.pdf" && LAYOUT=siki node reflow_node.mjs "$W/hdr.pdf" "$W/hdrout" >/dev/null 2>&1 && python3 - "$W/hdrout" <<'PY' || fail=1
import sys,glob,re
x=" ".join(open(f,encoding="utf-8").read() for f in sorted(glob.glob(sys.argv[1]+"/OEBPS/c*.xhtml"))); x=re.sub(r"<[^>]+>"," ",x)
bad=[]
if "Gl ri" in x or "Giriş" in x: bad.append("bozuk/normal ust bilgi kaldi")
if x.count("gövde metnidir")!=230: bad.append("govde satirlari %d (230 olmali)"%x.count("gövde metnidir"))
print("BOZUK UST BILGI: "+("FARK VAR "+str(bad) if bad else "TAMAM (OCR hatali 'Gl ri ş' dahil tum ust bilgiler silindi, govde 230/230 satir)")); sys.exit(1 if bad else 0)
PY
python3 mkyapi.py "$W/yapi.pdf" && LAYOUT=siki node reflow_node.mjs "$W/yapi.pdf" "$W/yapiout" >/dev/null 2>&1 && python3 yapi_check.py "$W/yapiout" || fail=1
python3 mkgoruntu.py "$W/gor.pdf" && NODE_PATH="$(npm root -g):$NODE_PATH" node goruntu_ui_test.mjs "$W/gor.pdf" || fail=1
python3 mktarama.py "$W/tar.pdf" && NODE_PATH="$(npm root -g):$NODE_PATH" node tarama_ui_test.mjs "$W/tar.pdf" || fail=1
python3 mktablo.py "$W/tablo.pdf" && LAYOUT=siki node reflow_node.mjs "$W/tablo.pdf" "$W/tabloout" >/dev/null 2>&1 && python3 tablo_check.py "$W/tabloout" || fail=1
python3 mkbaslik.py "$W/baslik.pdf" && REPAIR=safe LAYOUT=siki node reflow_node.mjs "$W/baslik.pdf" "$W/baslikout" >/dev/null 2>&1 && python3 baslik_check.py "$W/baslikout" || fail=1
python3 mkeskifont.py "$W/eski.pdf" && node reflow_node.mjs "$W/eski.pdf" "$W/eskiout" >/dev/null 2>&1 && python3 eskifont_check.py "$W/eskiout" || fail=1
python3 bosluk_olcum_test.py || fail=1
node bosluk_mod_test.mjs || fail=1
node font_eslesme_test.mjs || fail=1
node gercek_hatalar_test.mjs || fail=1
node kalan_test.mjs || fail=1
node dict_safety.mjs | tail -1 || fail=1
python3 mkbook.py "$W/kitap.pdf" 3 2>/dev/null; LAYOUT=siki node reflow_node.mjs "$W/kitap.pdf" "$W/sk" >/dev/null 2>&1 || fail=1
LAYOUT=dengeli node reflow_node.mjs "$W/kitap.pdf" "$W/d" >/dev/null 2>&1 || fail=1; LAYOUT=klasik node reflow_node.mjs "$W/kitap.pdf" "$W/k" >/dev/null 2>&1 || fail=1
python3 css_lint.py "$W/sk/OEBPS/style.css" "$W/d/OEBPS/style.css" "$W/k/OEBPS/style.css" || fail=1
python3 layout_content_check.py "$W/sk" "$W/k" || fail=1
python3 mktoc.py "$W/toc.pdf" && LAYOUT=siki node reflow_node.mjs "$W/toc.pdf" "$W/tocout" >/dev/null 2>&1 && python3 toc_check.py "$W/tocout" || fail=1
node layout_render_test.mjs "$W/sk" --check --profil=siki | tail -1 || fail=1
[ $fail = 0 ] && echo "HIZLI PAKET GECTI (yayin icin tam paket gerekir)" || echo "HIZLI PAKET BASARISIZ"; exit $fail
