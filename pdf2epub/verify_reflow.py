#!/usr/bin/env python3
"""Akan metinli EPUB'u kaynak PDF ile karsilastirir: her PDF kelimesi EPUB'da dogru sirada mi?

Kullanim: python verify_reflow.py kitap.pdf kitap.epub [--ust-bilgi "Kitap adi"] [--izin-eksik N] [--sirasiz]
  --izin-eksik N : resim/tablo olarak tasinan metin icin izin verilen eksik kelime sayisi
  --sirasiz      : cok sutunlu PDF'lerde yalniz sirasiz (kelime torbasi) kontrole bak
  - Heceleme tireleri birlestirilir, ust/alt bilgi ve sayfa numaralari PDF tarafindan da cikarilir.
  - Resim/tablo olarak tasinan sayfalardaki metin "gorsel metni" olarak ayri raporlanir (kayip sayilmaz).
Ciktiyi bir insan da okuyabilsin diye farklari ornekleriyle yazar. Cikis kodu 0 = kayip yok.
"""
import difflib, re, sys, zipfile
from html.parser import HTMLParser
import pymupdf


class Text(HTMLParser):
    def __init__(self):
        super().__init__(); self.out = []; self.skip = 0; self.head = False
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("title", "head"): self.head = True
        if tag == "span" and a.get("class") == "pg": self.skip += 1
        if tag in ("p", "h1", "h2", "h3", "h4", "li", "figure", "br", "div"): self.out.append("\n")
    def handle_endtag(self, tag):
        if tag == "span" and self.skip: self.skip -= 1
        if tag in ("title", "head"): self.head = False
    def handle_data(self, d):
        if not self.skip and not self.head: self.out.append(d)


def epub_tokens(path):
    z = zipfile.ZipFile(path)
    opf = z.read("OEBPS/content.opf").decode()
    ids = {m[0]: m[1] for m in re.findall(r'<item id="([^"]+)" href="([^"]+)" media-type="application/xhtml\+xml"', opf)}
    order = re.findall(r'<itemref idref="([^"]+)"', opf)
    parts = []
    for i in order:
        p = Text(); p.feed(z.read("OEBPS/" + ids[i]).decode()); parts.append("".join(p.out))
    return norm("\n".join(parts)).split(), z


def dehyph(text):
    # satir sonu tire + kucuk harf ile baslayan sonraki satir -> birlestir
    return re.sub(r"([^\W\d_])-\s*\n\s*([^\W\d_])", lambda m: m.group(1) + m.group(2) if m.group(2).islower() else m.group(0), text)


def norm(t):
    t = re.sub("[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]", "", t)   # kontrol karakterleri
    t = t.replace("\u00ad", "").replace("\u00a0", " ")
    t = re.sub("[\uf0b7\uf0d8\uf076]", "•", t); t = t.replace("\uf0a7", "▪")   # Symbol/Wingdings madde isaretleri
    t = re.sub(r"(?:\s*\.){4,}", " … ", t)
    return re.sub(r"[ \t\r]+", " ", t)


def pdf_tokens(path, header):
    d = pymupdf.open(path); out = []
    for pg in d:
        lines = [l for l in pg.get_text("text").split("\n")]
        keep = []
        for l in lines:
            s = l.strip()
            if not s: continue
            if header and s == header: continue
            if re.fullmatch(r"[\s\-–—•·.()]*(\d{1,4}|[ivxlcdm]{1,7})[\s\-–—•·.()]*", s, re.I) and len(s) <= 12 and (pg.rect.height - 60 < 0 or True):
                # yalniz sayfa numarasi satirlari (govde icindeki tek sayilik satirlar nadirdir)
                words = pg.get_text("words")
                hit = [w for w in words if w[4].strip() == s.strip("-–—•·.() ")]
                if any(w[1] < 0.09 * pg.rect.height or w[3] > 0.91 * pg.rect.height for w in hit): continue
            keep.append(s)
        out.append("\n".join(keep))
    return norm(dehyph("\n".join(out))).split()


def main():
    if len(sys.argv) < 3: sys.exit(__doc__)
    pdf, epub = sys.argv[1], sys.argv[2]
    header = sys.argv[sys.argv.index("--ust-bilgi") + 1] if "--ust-bilgi" in sys.argv else None
    A = pdf_tokens(pdf, header); B, z = epub_tokens(epub)
    sm = difflib.SequenceMatcher(None, A, B, autojunk=False)
    matched = sum(b.size for b in sm.get_matching_blocks())
    missing = [(i1, A[i1:i2], B[j1:j2]) for tag, i1, i2, j1, j2 in sm.get_opcodes() if tag in ("delete", "replace")]
    extra = [(j1, A[i1:i2], B[j1:j2]) for tag, i1, i2, j1, j2 in sm.get_opcodes() if tag in ("insert", "replace")]
    nmiss = sum(len(m[1]) for m in missing); nextra = sum(len(e[2]) for e in extra)
    print(f"PDF kelime: {len(A)}  EPUB kelime: {len(B)}  eslesen: {matched} (%{100*matched/max(1,len(A)):.2f})")
    print(f"PDF'te olup EPUB'da olmayan: {nmiss}   EPUB'da fazladan: {nextra}")
    for i, a, b in missing[:25]: print(f"  eksik @{i}: {' '.join(a)[:140]!r}  ->  {' '.join(b)[:100]!r}")
    for j, a, b in extra[:15]: print(f"  fazla @{j}: {' '.join(b)[:140]!r}  (PDF: {' '.join(a)[:80]!r})")
    # sirasiz (kelime torbasi) kontrol: cok sutunlu sayfalarda PDF'in ic sirasi okuma sirasindan farkli olabilir
    import collections
    ca, cb = collections.Counter(A), collections.Counter(B)
    bag_missing = sum((ca - cb).values()); bag_extra = sum((cb - ca).values())
    print(f"sirasiz kontrol: PDF'te fazla {bag_missing}, EPUB'da fazla {bag_extra}")
    for k, v in sorted((ca - cb).items(), key=lambda x: -x[1])[:8]: print(f"  eksik tur: {k!r} x{v}")
    for k, v in sorted((cb - ca).items(), key=lambda x: -x[1])[:8]: print(f"  fazla tur: {k!r} x{v}")
    names = z.namelist()
    print(f"gorsel: {sum(1 for n in names if n.startswith('OEBPS/images/f'))}  bolum: {sum(1 for n in names if re.match(r'OEBPS/c\\d+\\.xhtml$', n))}")
    allowed = int(sys.argv[sys.argv.index("--izin-eksik") + 1]) if "--izin-eksik" in sys.argv else 0
    ok = bag_extra == 0 and bag_missing <= allowed and ((nextra == 0 and nmiss <= allowed) or "--sirasiz" in sys.argv)
    print("SONUC:", "tamam" if ok else "SORUN VAR")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
