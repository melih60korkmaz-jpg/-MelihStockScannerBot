#!/usr/bin/env bash
# Akan metin dönüştürücünün uçtan uca testi: PDF üret -> dönüştür -> epubcheck -> kelime kaybı kontrolü.
# Gerekenler: node 22+, python3 (pymupdf reportlab pillow epubcheck fonttools), npm
set -euo pipefail
cd "$(dirname "$0")"; W=$(mktemp -d)
[ -d node_modules ] || npm install --no-audit --no-fund >/dev/null
export NODE_PATH="$PWD/node_modules"   # pdf.js Node ortaminda canvas (Path2D, DOMMatrix) bunu arar
python3 mkbook.py "$W/kitap.pdf" 5 2>/dev/null
python3 mkbook.py "$W/uzun.pdf" 90 light 2>/dev/null
fail=0
check() { # ad  ust-bilgi  izin-eksik
  node reflow_node.mjs "$W/$1.pdf" "$W/$1" 2>/dev/null | tail -1
  python3 zipepub.py "$W/$1" "$W/$1.epub"
  python3 ../verify_reflow.py "$W/$1.pdf" "$W/$1.epub" --ust-bilgi "$2" --izin-eksik "$3" 2>/dev/null | grep -E "PDF kelime|sirasiz|SONUC" || true
  python3 -c "
from epubcheck import EpubCheck; r=EpubCheck('$W/$1.epub'); print('epubcheck valid:', r.valid, '| mesaj:', len(r.messages)); raise SystemExit(0 if r.valid and not r.messages else 1)" 2>/dev/null || fail=1
  python3 ../verify_reflow.py "$W/$1.pdf" "$W/$1.epub" --ust-bilgi "$2" --izin-eksik "$3" >/dev/null 2>&1 || fail=1
}
echo "== kitap (tablo/grafik/foto metni gorsel olarak tasinir: 29 kelime izinli)"; check kitap "Aklında Kalsın — Test Kitabı" 29
echo "== uzun (273 sayfa)"; check uzun "Aklında Kalsın — Test Kitabı" 0
python3 mktracking.py "$W/iz" 2>/dev/null
for n in iz_glyph iz_nospace iz_glyphtj; do
  echo "== $n (harf araligi: kelime ici bosluk olmamali)"
  node reflow_node.mjs "$W/iz/$n.pdf" "$W/iz/$n" 2>/dev/null >/dev/null; python3 zipepub.py "$W/iz/$n" "$W/iz/$n.epub"
  python3 spacing_check.py "$W/iz/$n.pdf" "$W/iz/$n.epub" 2>/dev/null || fail=1
done
python3 mkletters.py "$W/harf" 2>/dev/null >/dev/null
echo "== harf duzeyi (Turkce harfler, tirnaklar, aksanlar; farkli uretici/font; kelime sinirlari dahil)"
for f in "$W"/harf/L_*.pdf; do n=$(basename "$f" .pdf)
  node reflow_node.mjs "$f" "$W/harf/$n" 2>/dev/null >/dev/null; python3 zipepub.py "$W/harf/$n" "$W/harf/$n.epub"
  out=$( (python3 letters_check.py "$f" "$W/harf/$n.epub" 2>/dev/null || true) | head -1); echo "$out" | cut -c1-120
  case "$out" in *TAMAM*|*RESIM*) ;; *) fail=1;; esac
done
python3 mknfd.py "$W/nfd" >/dev/null 2>&1
echo "== ayrisik (NFD) Unicode: uzun metin, LibreOffice; NFC ciktisi ve kelime sinirlari"
for n in nfd_uzun nfd_uzun_nfd; do node reflow_node.mjs "$W/nfd/$n.pdf" "$W/nfd/$n" 2>/dev/null >/dev/null; python3 zipepub.py "$W/nfd/$n" "$W/nfd/$n.epub"; python3 capraz_denetim.py "$W/nfd/$n.pdf" "$W/nfd/$n.epub" --kapi || fail=1; python3 nfd_check.py "$W/nfd/$n.epub" "$W/nfd/nfd_truth.txt" || fail=1; done
python3 mklayout.py "$W/lay" 2>/dev/null
echo "== yerlesim (buyuk bas harf, 1-38 sayfa araligi, icindekiler satirlari, yutulan bosluk)"
for n in dropcap numrange toc; do node reflow_node.mjs "$W/lay/$n.pdf" "$W/lay/$n" 2>/dev/null >/dev/null; python3 zipepub.py "$W/lay/$n" "$W/lay/$n.epub"; python3 layout_check.py "$W/lay/$n.pdf" "$W/lay/$n.epub" 2>/dev/null || fail=1; done
python3 mkreal.py "$W/real.pdf" 2>/dev/null
echo "== gercek yapilar (satir sonu tire, Turk-Alman, diyalog, dipnot, buyuk harf baslik, tirnaklar, sayilar)"
node reflow_node.mjs "$W/real.pdf" "$W/real" 2>/dev/null >/dev/null; python3 zipepub.py "$W/real" "$W/real.epub"; python3 real_check.py "$W/real.epub" || fail=1
PYTHONHASHSEED=0 python3 mkocr.py "$W/ocr" 40 2>/dev/null | tail -1
echo "== OCR onarimi (tarama taklidi: gorunmez metin katmaninda bolunmus kelime / ın->m hatalari)"
for m in off safe; do REPAIR=$m node reflow_node.mjs "$W/ocr/ocr.pdf" "$W/ocr/$m" 2>/dev/null >/dev/null; python3 zipepub.py "$W/ocr/$m" "$W/ocr/$m.epub"; done
out=$(python3 ocr_eval.py "$W/ocr/ocr.pdf.txt" "$W/ocr/safe.epub" "$W/ocr/off.epub" 2>/dev/null); echo "  guvenli: $out"
# sentetik dogru metin sozlukte olmayan uydurma kelimeler icerir ("ilkeı", "hatırlatı"); hizalama farki en cok 3 kelimeyi bozulmus gosterebilir
b=$(echo "$out" | sed -n 's/.*BOZDUGU: \([0-9]*\).*/\1/p'); [ -n "$b" ] && [ "$b" -le 3 ] || { echo "  HATA: onarim dogru kelimeyi bozdu"; fail=1; }
COVER=1 python3 mkocr.py "$W/cov" 30 2>/dev/null | tail -1
echo "== OCR kapak (anlamsiz OCR metni olan kapak/baslik sayfalari resim olmali)"
node reflow_node.mjs "$W/cov/ocr.pdf" "$W/cov/o" 2>/dev/null >/dev/null; python3 zipepub.py "$W/cov/o" "$W/cov/o.epub"
python3 - "$W/cov/o.epub" <<'PYT' || fail=1
import re, sys, zipfile
z = zipfile.ZipFile(sys.argv[1]); h = ''.join(z.read(x).decode() for x in sorted(z.namelist()) if re.match(r'OEBPS/c\d+\.xhtml', x)); txt = re.sub(r'<[^>]+>', ' ', h[h.index('<body'):])
bad = [t for t in ["HIZ't", "I<AHNEMAN", "DUŞUNM", "\ufffd", "HIZ'L"] if t in txt]
figs = re.findall(r'<figure><img src="images/', h)
ok = not bad and len(figs) >= 2
print(f"  kapak: {'TAMAM' if ok else 'FARK VAR'} (kalan cop: {bad or 'yok'}, resim sayfasi: {len(figs)})"); sys.exit(0 if ok else 1)
PYT
python3 mkpoem.py "$W/p" 2>/dev/null
echo "== siir / duzyazi (yanlis pozitif yok) / tiyatro"
for n in siir duzyazi tiyatro; do node reflow_node.mjs "$W/p/$n.pdf" "$W/p/$n" 2>/dev/null >/dev/null; python3 zipepub.py "$W/p/$n" "$W/p/$n.epub"; done
python3 poem_check.py "$W/p" || fail=1
nv=$(for f in "$W/kitap" "$W/uzun"; do cat "$f"/OEBPS/c*.xhtml; done | grep -c '<p class="v">' || true); [ "$nv" = 0 ] && echo "  duzyazi kitaplarda yanlis siir: 0" || { echo "  HATA: duzyazi kitapta $nv paragraf siir sanildi"; fail=1; }
echo "== OCR sozluk guvenligi (gecerli kelimeler degismemeli, \"smif\" tipi hatalar duzelmeli)"
node dict_safety.mjs || fail=1
node dict_safety2.mjs || fail=1
echo "== onceden acik kalan sorunlar: kucuk harfli uzun dizeler, (a)/(b) maddeleri, sayfa isareti yeri, duzyazi yanlis pozitifi"
mkdir -p "$W/acik"; python3 mkopen.py "$W/acik" || fail=1
for n in kucuk_siir ragged justified maddeler dipnot; do node reflow_node.mjs "$W/acik/$n.pdf" "$W/acik/$n" >/dev/null 2>&1 || fail=1; done
python3 open_check.py "$W/acik" || fail=1
echo "== kalite kapisi: bilerek bozulmus paketler yakalanmali"
python3 qa_negative.py "$W/p/siir.epub" "$W/neg" || fail=1
echo "== gercek tarayici (Chromium): arayuz, kalite kapisi, bozuk dosyalar, kapak, epubcheck"
printf '' > "$W/bozuk_bos.pdf"; printf 'bu bir pdf degil' > "$W/bozuk_metin.pdf"; head -c 1500 "$W/real.pdf" > "$W/bozuk_kesik.pdf"
NODE_PATH="$(npm root -g):$NODE_PATH" node browser_test.mjs "$W/br" "$W/real.pdf" "$W/p/siir.pdf" "$W/p/duzyazi.pdf" "$W/p/tiyatro.pdf" "$W/kitap.pdf" "$W/ocr/ocr.pdf" "$W/bozuk_bos.pdf" "$W/bozuk_metin.pdf" "$W/bozuk_kesik.pdf" > "$W/br.log" 2>&1 || fail=1; cut -c1-200 "$W/br.log"
for n in real siir tiyatro kitap; do
  src="$W/$n.pdf"; [ -f "$src" ] || src="$W/p/$n.pdf"
  python3 cover_check.py "$src" "$W/br/$n.epub" 2>/dev/null || fail=1
  python3 -c "
from epubcheck import EpubCheck; r=EpubCheck('$W/br/$n.epub'); print('  epubcheck $n:', 'gecerli' if r.valid and not r.messages else 'HATALI '+str([str(m) for m in r.messages][:2])); raise SystemExit(0 if r.valid and not r.messages else 1)" 2>/dev/null || fail=1
done
mkdir -p "$W/q"; cp "$W/br/siir.epub" "$W/br/tiyatro.epub" "$W/p/siir.json" "$W/p/duzyazi.epub" "$W/q/"; python3 poem_check.py "$W/q" | sed 's/^/  (tarayici ciktisi) /' || fail=1
echo "== okuma duzeni (Dengeli/Klasik): ekran ve yazi boyutlari, icerik degismezligi, ayar kaliciligi, siir gorunumu"
mkdir -p "$W/lay"; LAYOUT=dengeli node reflow_node.mjs "$W/kitap.pdf" "$W/lay/d" >/dev/null 2>&1 || fail=1; LAYOUT=siki node reflow_node.mjs "$W/kitap.pdf" "$W/lay/sk" >/dev/null 2>&1 || fail=1; LAYOUT=klasik node reflow_node.mjs "$W/kitap.pdf" "$W/lay/k" >/dev/null 2>&1 || fail=1
NODE_PATH="$(npm root -g):$NODE_PATH" node layout_render_test.mjs "$W/lay/d" --check --profil=dengeli || fail=1
NODE_PATH="$(npm root -g):$NODE_PATH" node layout_render_test.mjs "$W/lay/sk" --check --profil=siki || fail=1
python3 css_lint.py "$W/lay/sk/OEBPS/style.css" "$W/lay/d/OEBPS/style.css" "$W/lay/k/OEBPS/style.css" || fail=1
python3 layout_content_check.py "$W/lay/d" "$W/lay/k" || fail=1
python3 layout_content_check.py "$W/lay/sk" "$W/lay/k" || fail=1
echo "== icindekiler listesi ve alt baslik tanima"
python3 mktoc.py "$W/toc.pdf" && LAYOUT=siki node reflow_node.mjs "$W/toc.pdf" "$W/tocout" >/dev/null 2>&1 && python3 toc_check.py "$W/tocout" || fail=1
echo "== bilinen OCR hata kaliplari"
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
python3 mkgoruntu.py "$W/gor.pdf" && NODE_PATH="$(npm root -g):$NODE_PATH" node --no-warnings --experimental-strip-types goruntu_ui_test.mjs "$W/gor.pdf" || fail=1
NODE_PATH="$(npm root -g):$NODE_PATH" node atla_ui_test.mjs "$W/ocr/ocr.pdf" || fail=1
APP_HTML=1 NODE_PATH="$(npm root -g):$NODE_PATH" node --no-warnings --experimental-strip-types goruntu_ui_test.mjs "$W/gor.pdf" || fail=1
python3 -c "import sys; from pypdf import PdfReader, PdfWriter; r = PdfReader(sys.argv[1]); w = PdfWriter(); [w.add_page(r.pages[0]) for _ in range(5)]; w.write(sys.argv[2])" "$W/gor.pdf" "$W/gor5.pdf" && NODE_PATH="$(npm root -g):$NODE_PATH" node --no-warnings --experimental-strip-types devam_test.mjs "$W/gor5.pdf" 2 || fail=1
(cd ../../pdf2epub-expo && node --no-warnings --experimental-strip-types --test src/*.test.ts > "$W/kabuk.txt" 2>&1 && echo "KABUK (kayit, SQLite): TAMAM" || { cat "$W/kabuk.txt"; exit 1; }) || fail=1
python3 mkyunanca.py "$W/yun.pdf" && YUNANCA=1 APP_HTML=1 NODE_PATH="$(npm root -g):$NODE_PATH" node --no-warnings --experimental-strip-types goruntu_ui_test.mjs "$W/yun.pdf" || fail=1
python3 mktarama.py "$W/tar.pdf" && NODE_PATH="$(npm root -g):$NODE_PATH" node tarama_ui_test.mjs "$W/tar.pdf" || fail=1
python3 mktablo.py "$W/tablo.pdf" && LAYOUT=siki node reflow_node.mjs "$W/tablo.pdf" "$W/tabloout" >/dev/null 2>&1 && python3 tablo_check.py "$W/tabloout" || fail=1
python3 mkduzen.py "$W/duzen.pdf" && node reflow_node.mjs "$W/duzen.pdf" "$W/duzenout" >/dev/null 2>&1 && python3 duzen_check.py "$W/duzenout" || fail=1
python3 mktarama2.py "$W/t2.pdf" && node reflow_node.mjs "$W/t2.pdf" "$W/t2out" >/dev/null 2>&1 && python3 tarama2_check.py "$W/t2out" || fail=1
python3 mkbaslik.py "$W/baslik.pdf" && REPAIR=safe LAYOUT=siki node reflow_node.mjs "$W/baslik.pdf" "$W/baslikout" >/dev/null 2>&1 && python3 baslik_check.py "$W/baslikout" || fail=1
python3 mkeskifont.py "$W/eski.pdf" && node reflow_node.mjs "$W/eski.pdf" "$W/eskiout" >/dev/null 2>&1 && python3 eskifont_check.py "$W/eskiout" || fail=1
python3 mkbig.py "$W/big.pdf" && node reflow_node.mjs "$W/big.pdf" "$W/bigout" 2>"$W/bigperf.txt" >/dev/null; python3 buyuk_check.py "$W/bigout" "$W/bigperf.txt" || fail=1
python3 bosluk_olcum_test.py || fail=1
node bosluk_mod_test.mjs || fail=1
echo "== sentetik altin set (bilinen metin: sutun, tablo, siir, dipnot, tire, donuk sayfa): harf dizisi"
bash sentetik_set.sh || fail=1
echo "== kelime koruma: dogru kelime (cekim, bolunmus kelime, goruntu yanilgisi) bozulmaz"
node kelime_koruma_test.mjs || fail=1
node yazar_test.mjs || fail=1
node italik_dipnot_test.mjs || fail=1
node dipnot_bolge_test.mjs || fail=1
node bosluk_harf_test.mjs || fail=1
node esleme_hiz_test.mjs || fail=1
node kalan_harf_test.mjs || fail=1
node genis_sozluk_test.mjs || fail=1
node --no-warnings --experimental-strip-types parca_test.mjs || fail=1
node font_eslesme_test.mjs || fail=1
node gercek_hatalar_test.mjs || fail=1
node kalan_test.mjs || fail=1
echo "== U+FFFD kurtarma: eksik harf sozlukle bulunur (kuculuk/büyük/güzel)"
python3 mkfffd2.py "$W/fffd2.pdf" && LAYOUT=siki node reflow_node.mjs "$W/fffd2.pdf" "$W/f2out" >/dev/null 2>&1; python3 - "$W/f2out" <<'PY' || fail=1
import sys,glob
x="".join(open(f,encoding="utf-8").read() for f in sorted(glob.glob(sys.argv[1]+"/OEBPS/c*.xhtml")))
bad=[w for w in ("küçük","büyük","güzel") if w not in x]
if "\ufffd" in x: bad.append("U+FFFD kaldi")
print("U+FFFD KURTARMA: "+("FARK VAR "+str(bad) if bad else "TAMAM (kelimelerin eksik harfi sozlukla bulundu)")); sys.exit(1 if bad else 0)
PY
echo "== okunamayan karakter (U+FFFD): harf atilmaz/tahmin edilmez; bu sayfalar resim olur (kayip yok); EPUB dogrulamasi reddetmez"
python3 mkfffd.py "$W/fffd.pdf" && LAYOUT=siki node reflow_node.mjs "$W/fffd.pdf" "$W/fffdout" > "$W/fffd.json" 2>&1; python3 - "$W/fffdout" "$W/fffd.json" <<'PY' || fail=1
import sys,glob,json
x="".join(open(f,encoding="utf-8").read() for f in sorted(glob.glob(sys.argv[1]+"/OEBPS/c*.xhtml")))
j=json.loads([l for l in open(sys.argv[2]).read().splitlines() if l.startswith("{")][-1])
bad=[]
if "\ufffd" in x: bad.append("EPUB metninde U+FFFD kaldi")
import os
imgs=[f for f in glob.glob(sys.argv[1]+"/OEBPS/**/*",recursive=True) if f.lower().endswith((".jpg",".jpeg",".png"))]
if j.get("scanPages")!=2 and len(imgs)<2: bad.append("U+FFFD'li sayfa/satirlar resim olmadi: scanPages=%s resim=%d"%(j.get("scanPages"),len(imgs)))
if j.get("lossyPages") and j.get("scanPages")==0: bad.append("lossy ama scan degil")
print("U+FFFD: "+("FARK VAR "+str(bad) if bad else "TAMAM (bozuk karakterli sayfa/satirlar resim olarak tutuldu, harf atilmadi, EPUB temiz)")); sys.exit(1 if bad else 0)
PY
NODE_PATH="$(npm root -g):$NODE_PATH" node prefs_test.mjs "$W/real.pdf" || fail=1
LAYOUT=siki node reflow_node.mjs "$W/p/siir.pdf" "$W/lay/s" >/dev/null 2>&1 || fail=1
NODE_PATH="$(npm root -g):$NODE_PATH" node verse_render_test.mjs "$W/lay/s" || fail=1
echo "== arayuz (Forest Green): kontrast, davranis (tema, kitaplik, ilerleme, hareket azaltma), tum ekranlar x acik/koyu x 4 ekran boyutu"
python3 contrast_check.py || fail=1
NODE_PATH="$(npm root -g):$NODE_PATH" node ui_behavior_test.mjs "$W/kitap.pdf" || fail=1
NODE_PATH="$(npm root -g):$NODE_PATH" node ui_shots.mjs "$W/shots" "$W/kitap.pdf" "$W/bozuk_metin.pdf" || fail=1
[ $fail = 0 ] && echo "TUM TESTLER GECTI" || { echo "BAZI TESTLER BASARISIZ"; exit 1; }
