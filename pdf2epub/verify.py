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
    worst = 0; miss = tot = dim_bad = 0
    for i, pn in enumerate(pages):
        page = pdf[i]; x = z.read(pn).decode()
        W, H = map(int, re.search(r"width=(\d+), height=(\d+)", x).groups())
        dim_bad += abs(W - page.rect.width) > 1 or abs(H - page.rect.height) > 1
        img = next((Image.open(io.BytesIO(z.read(n))).convert("L") for n in z.namelist() if n.startswith(f"OEBPS/images/p{i+1:04d}.")))
        ref = page.get_pixmap(matrix=pymupdf.Matrix(img.width / page.rect.width, img.height / page.rect.height), colorspace=pymupdf.csGRAY, alpha=False)
        r_ = np.frombuffer(ref.samples, np.uint8).reshape(ref.height, ref.width).astype(float)
        worst = max(worst, np.abs(np.asarray(img.resize((ref.width, ref.height))).astype(float) - r_).mean())
        if page.rotation: continue
        spans = [tuple(map(float, m)) for m in re.findall(r"left:([-\d.]+)px;top:([-\d.]+)px;font-size:[\d.]+px;(?:width|height):([\d.]+)px;(?:height|width):([\d.]+)px", x)]
        for w in page.get_text("words"):
            cx, cy = (w[0] + w[2]) / 2, (w[1] + w[3]) / 2; tot += 1
            miss += not any(l - 3 <= cx <= l + a + 3 and t - 3 <= cy <= t + b + 3 for l, t, a, b in spans) and not any(l - 3 <= cx <= l + b + 3 and t - 3 <= cy <= t + a + 3 for l, t, a, b in spans)
    rep("sayfa boyutlari", dim_bad == 0, f"(uyusmayan: {dim_bad})")
    rep("gorsel fark (ort. mutlak, 0-255)", worst < 8, f"(en kotu sayfa: {worst:.2f})")
    rep("metin katmani hizasi", miss == 0, f"(eslesmeyen kelime: {miss}/{tot})")
    print("SONUC:", "tum kontroller gecti" if ok else "SORUN VAR")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    if len(sys.argv) != 3: sys.exit(__doc__)
    main(*sys.argv[1:])
