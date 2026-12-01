#!/usr/bin/env python3
"""PDF -> EPUB3 (fixed-layout) donusturucu.

Her sayfa yuksek cozunurluklu goruntu olarak konur (duzen birebir korunur),
ustune gorunmez metin katmani eklenir (arama/secme calisir).
Kullanim: python pdf2epub.py kitap.pdf [cikti.epub] [--dpi 150] [--jpeg]
"""
import argparse, re, sys, uuid, zipfile, datetime
from html import escape
from pathlib import Path

import pymupdf as fitz


_BAD_XML = re.compile('[^\x09\x0a\x0d\x20-\ud7ff\ue000-\ufffd\U00010000-\U0010ffff]')


def clean(s):
    """XML 1.0'da gecersiz karakterleri (kontrol, yalniz vekil vb.) temizler."""
    return _BAD_XML.sub('', str(s or ''))


def page_xhtml(i, w, h, img_name, words, lang, links=()):
    spans = []
    for x0, y0, x1, y1, text, *_ in words:
        if not clean(text).strip():
            continue
        bh = max(y1 - y0, 1)
        spans.append(
            f'<span style="left:{x0:.2f}px;top:{y0:.2f}px;font-size:{bh*0.85:.2f}px;'
            f'width:{x1-x0:.2f}px;height:{bh:.2f}px">{escape(clean(text))}</span>')
    anchors = "".join(
        f'<a href="{escape(href, quote=True)}" style="left:{x0:.2f}px;top:{y0:.2f}px;'
        f'width:{x1-x0:.2f}px;height:{y1-y0:.2f}px" aria-label="Bağlantı">&#160;</a>'
        for x0, y0, x1, y1, href in links)
    link_div = f'<div class="l">{anchors}</div>' if anchors else ""
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="{lang}" xml:lang="{lang}">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width={w}, height={h}"/>
<title>Sayfa {i}</title>
<link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body style="width:{w}px;height:{h}px">
<img class="bg" src="images/{img_name}" alt="Sayfa {i}" width="{w}" height="{h}"/>
<div class="t">{"".join(spans)}</div>{link_div}
</body>
</html>'''


CSS = """html,body{margin:0;padding:0;}
body{position:relative;overflow:hidden;}
img.bg{position:absolute;left:0;top:0;}
.t{position:absolute;left:0;top:0;}
.t span{position:absolute;white-space:pre;color:transparent;-webkit-text-fill-color:transparent;text-shadow:none;line-height:1;overflow:hidden;}
.l{position:absolute;left:0;top:0;}
.l a{position:absolute;display:block;background:transparent;text-decoration:none;color:transparent;-webkit-tap-highlight-color:transparent;}
"""


def build(pdf_path, out_path, dpi=150, jpeg=False, lang="tr"):
    try:
        doc = fitz.open(pdf_path)
    except Exception:
        raise SystemExit(f"Hata: '{pdf_path}' acilamadi (dosya yok ya da gecerli bir PDF degil).")
    if doc.needs_pass:
        raise SystemExit("PDF sifreli; once sifreyi kaldirin.")
    n = len(doc)
    if n == 0:
        raise SystemExit("PDF'de sayfa yok.")
    meta = doc.metadata or {}
    title = re.sub(r"\s+", " ", (meta.get("title") or "").replace("_", " ")).strip() or re.sub(r"\s+", " ", Path(pdf_path).stem.replace("_", " ")).strip()
    author = (meta.get("author") or "").strip()
    uid = "urn:uuid:" + str(uuid.uuid4())
    ext, mime = ("jpg", "image/jpeg") if jpeg else ("png", "image/png")
    zoom = dpi / 72.0

    pages = []  # (w, h)
    failed = []
    files = {}
    for idx in range(n):
        page = doc[idx]
        # Sayfa dondurmasi dahil gorunen boyut
        rect = page.rect
        w, h = round(rect.width), round(rect.height)
        img_name = f"p{idx+1:04d}.{ext}"
        links = []
        try:
            pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), alpha=False)
            files[f"OEBPS/images/{img_name}"] = pix.tobytes("jpg" if jpeg else "png", **({"jpg_quality": 90} if jpeg else {}))
            # kelime koordinatlarini gorunen (dondurulmus) sayfaya cevir
            words = [(*tuple(fitz.Rect(wd[:4]) * page.rotation_matrix), *wd[4:])
                     for wd in page.get_text("words")]
            for lk in page.get_links():
                href = ""
                if lk.get("kind") == fitz.LINK_GOTO and 0 <= lk.get("page", -1) < n:
                    href = f"p{lk['page']+1:04d}.xhtml"
                elif lk.get("kind") == fitz.LINK_URI and re.match(r"(?i)(https?:|mailto:)", (lk.get("uri") or "").strip()):
                    href = clean(lk["uri"].strip())
                if href:
                    r = fitz.Rect(lk["from"]) * page.rotation_matrix
                    links.append((r.x0, r.y0, r.x1, r.y1, href))
        except Exception as e:  # tek sayfa bozuksa durma: beyaz sayfa koy
            failed.append(idx + 1)
            print(f"\nUyari: sayfa {idx+1} cizilemedi ({e}); bos birakildi.", file=sys.stderr)
            blank = fitz.open(); bp = blank.new_page(width=w, height=h)
            files[f"OEBPS/images/{img_name}"] = bp.get_pixmap(matrix=fitz.Matrix(zoom, zoom), alpha=False).tobytes("jpg" if jpeg else "png")
            words = []
            links = []
        files[f"OEBPS/p{idx+1:04d}.xhtml"] = page_xhtml(
            idx + 1, w, h, img_name, words, lang, links).encode("utf-8")
        pages.append((w, h))
        print(f"\rSayfa {idx+1}/{n}", end="", file=sys.stderr, flush=True)
    print(file=sys.stderr)

    # Icindekiler: PDF yer imleri, yoksa sayfa listesi
    toc = doc.get_toc(simple=True)
    items = "".join(
        f'<li><a href="p{min(max(p,1),n):04d}.xhtml">{escape(clean(t) or "-")}</a></li>'
        for _, t, p in toc) if toc else \
        "".join(f'<li><a href="p{i:04d}.xhtml">Sayfa {i}</a></li>' for i in range(1, n + 1))
    nav = f'''<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="{lang}" xml:lang="{lang}">
<head><meta charset="utf-8"/><title>Icindekiler</title></head>
<body><nav epub:type="toc" id="toc"><h1>Icindekiler</h1><ol>{items}</ol></nav>
<nav epub:type="landmarks" hidden="hidden"><ol><li><a epub:type="bodymatter" href="p0001.xhtml">Basla</a></li></ol></nav>
</body></html>'''
    files["OEBPS/nav.xhtml"] = nav.encode("utf-8")
    files["OEBPS/style.css"] = CSS.encode("utf-8")

    manifest = ['<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
                '<item id="css" href="style.css" media-type="text/css"/>']
    spine = []
    for i in range(1, n + 1):
        props = ' properties="cover-image"' if i == 1 else ""
        manifest.append(f'<item id="img{i}" href="images/p{i:04d}.{ext}" media-type="{mime}"{props}/>')
        manifest.append(f'<item id="pg{i}" href="p{i:04d}.xhtml" media-type="application/xhtml+xml"/>')
        spine.append(f'<itemref idref="pg{i}"/>')
    w0, h0 = pages[0]
    opf = f'''<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="{lang}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="bookid">{uid}</dc:identifier>
<dc:title>{escape(clean(title))}</dc:title>
{f"<dc:creator>{escape(clean(author))}</dc:creator>" if author else ""}
<dc:language>{lang}</dc:language>
<meta property="dcterms:modified">{datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")}</meta>
<meta property="rendition:layout">pre-paginated</meta>
<meta property="rendition:orientation">auto</meta>
<meta property="rendition:spread">none</meta>
</metadata>
<manifest>{"".join(manifest)}</manifest>
<spine>{"".join(spine)}</spine>
</package>'''
    files["OEBPS/content.opf"] = opf.encode("utf-8")
    files["META-INF/container.xml"] = b'''<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>'''

    with zipfile.ZipFile(out_path, "w") as z:
        # mimetype ilk dosya ve sikistirilmamis olmali
        z.writestr(zipfile.ZipInfo("mimetype"), "application/epub+zip", zipfile.ZIP_STORED)
        for name, data in files.items():
            z.writestr(name, data, zipfile.ZIP_STORED if name.endswith((".png", ".jpg")) else zipfile.ZIP_DEFLATED)
    if failed:
        print(f"Uyari: {len(failed)} sayfa cizilemedi: {failed[:20]}", file=sys.stderr)
    return n


def main():
    ap = argparse.ArgumentParser(description="PDF -> EPUB3 (duzeni koruyan)")
    ap.add_argument("pdf")
    ap.add_argument("out", nargs="?")
    ap.add_argument("--dpi", type=int, default=150, help="sayfa goruntu cozunurlugu (varsayilan 150)")
    ap.add_argument("--jpeg", action="store_true", help="PNG yerine JPEG (daha kucuk dosya)")
    ap.add_argument("--lang", default="tr")
    a = ap.parse_args()
    out = a.out or str(Path(a.pdf).with_suffix(".epub"))
    n = build(a.pdf, out, a.dpi, a.jpeg, a.lang)
    print(f"Tamam: {out} ({n} sayfa)")


if __name__ == "__main__":
    main()
