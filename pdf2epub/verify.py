#!/usr/bin/env python3
"""Uretilen EPUB'u kaynak PDF ile karsilastirip dogrular.

Kullanim: python verify.py kitap.pdf kitap.epub      (pip install epubcheck numpy pillow)
Kontroller: epubcheck, ZIP butunlugu + mimetype, sayfa sayisi/boyutu,
gorsel fark (MuPDF ile), metin katmaninin kelimelerle hizasi (dondurulmemis sayfalar).
"""
import io, re, sys, zipfile
import numpy as np
import pymupdf
from PIL import Image


def main(pdf_path, epub_path):
    ok = True
    def rep(name, good, detail=""):
        nonlocal ok; ok &= bool(good)
        print(f"[{'OK ' if good else 'HATA'}] {name} {detail}")
    pdf = pymupdf.open(pdf_path); z = zipfile.ZipFile(epub_path)
    first = z.infolist()[0]
    rep("mimetype ilk ve sikistirilmamis", first.filename == "mimetype" and first.compress_type == 0)
    rep("ZIP butunlugu", z.testzip() is None)
    try:
        from epubcheck import EpubCheck
        r = EpubCheck(epub_path); rep("epubcheck", r.valid, "; ".join(str(m) for m in r.messages[:3]))
    except ImportError:
        print("[--] epubcheck kurulu degil (pip install epubcheck)")
    pages = sorted(n for n in z.namelist() if re.match(r"OEBPS/p\d+\.xhtml$", n))
    rep("sayfa sayisi", len(pages) == len(pdf), f"({len(pages)}/{len(pdf)})")
    step = max(1, len(pdf) // 30)
    worst = 0; miss = tot = dim_bad = link_want = link_got = link_bad = 0
    for i, pn in enumerate(pages):
        page = pdf[i]; x = z.read(pn).decode()
        W, H = map(int, re.search(r"width=(\d+), height=(\d+)", x).groups())
        dim_bad += abs(W - page.rect.width) > 1 or abs(H - page.rect.height) > 1
        if i % step == 0:  # buyuk dosyalarda gorsel kontrolu orneklemeyle yap (metin/baglanti hepsinde)
            img = next((Image.open(io.BytesIO(z.read(n))).convert("L") for n in z.namelist() if n.startswith(f"OEBPS/images/p{i+1:04d}.")))
            a_ = np.asarray(img).astype(float)
            # goruntu boyutu yukari yuvarlandigi icin gercek olcek +-1 piksel belirsiz; adaylarin en iyisi alinir
            best = 1e9
            for sx, sy in {(img.width / page.rect.width,) * 2, ((img.width - 1) / page.rect.width,) * 2,
                           (img.height / page.rect.height,) * 2, ((img.height - 1) / page.rect.height,) * 2}:
                ref = page.get_pixmap(matrix=pymupdf.Matrix(sx, sy), colorspace=pymupdf.csGRAY, alpha=False)
                r_ = np.frombuffer(ref.samples, np.uint8).reshape(ref.height, ref.width).astype(float)
                h_, w_ = min(r_.shape[0], a_.shape[0]), min(r_.shape[1], a_.shape[1])
                best = min(best, np.abs(a_[:h_, :w_] - r_[:h_, :w_]).mean())
            worst = max(worst, best)
        spans = []  # her biri: gorunen koordinatta 4 kose (donme dahil)
        for st in re.findall(r'<span style="([^"]*)"', x):
            d = dict(kv.split(":", 1) for kv in st.split(";") if ":" in kv)
            l, t = float(d["left"][:-2]), float(d["top"][:-2])
            w_, h_ = float(d["width"][:-2]), float(d["height"][:-2])
            m = re.search(r"rotate\(([-\d.]+)rad\)", d.get("transform", ""))
            ang = float(m.group(1)) if m else 0.0
            ox, oy = l, t + h_                       # transform-origin: sol-alt
            pts = [(l, t), (l + w_, t), (l + w_, t + h_), (l, t + h_)]
            c, s_ = np.cos(ang), np.sin(ang)
            pts = [(ox + (px - ox) * c - (py - oy) * s_, oy + (px - ox) * s_ + (py - oy) * c) for px, py in pts]
            spans.append((min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts)))
        for w in page.get_text("words"):
            r_w = pymupdf.Rect(w[:4]) * page.rotation_matrix
            cx, cy = (r_w.x0 + r_w.x1) / 2, (r_w.y0 + r_w.y1) / 2; tot += 1
            miss += not any(x0 - 3 <= cx <= x1 + 3 and y0 - 3 <= cy <= y1 + 3 for x0, y0, x1, y1 in spans)
        want = sum(1 for lk in page.get_links()
                   if (lk.get("kind") == pymupdf.LINK_GOTO and 0 <= lk.get("page", -1) < len(pdf))
                   or (lk.get("kind") == pymupdf.LINK_URI and re.match(r"(?i)(https?:|mailto:)", (lk.get("uri") or "").strip())))
        got = len(re.findall(r"<a href=", x)); link_want += want; link_got += got
        if want != got: link_bad += 1
    rep("sayfa boyutlari", dim_bad == 0, f"(uyusmayan: {dim_bad})")
    rep("gorsel fark (ort. mutlak, 0-255)", worst < 8, f"(en kotu sayfa: {worst:.2f})")
    rep("baglantilar", link_bad == 0, f"(PDF: {link_want}, EPUB: {link_got})")
    rep("metin katmani hizasi", miss == 0, f"(eslesmeyen kelime: {miss}/{tot})")
    print("SONUC:", "tum kontroller gecti" if ok else "SORUN VAR")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    if len(sys.argv) != 3: sys.exit(__doc__)
    main(*sys.argv[1:])
