#!/usr/bin/env python3
"""Harf düzeyinde sınama PDF'leri: bilinen metni (tüm Türkçe harfler, düzeltme işaretleri, tırnaklar, ligatürler) farklı üretici ve fontlarla yazar.
Kullanım: python mkletters.py cikti_klasoru   -> L_*.pdf ve her birinin yanında doğru metin L_*.pdf.txt (NFC)
"""
import os, sys, unicodedata, subprocess, shutil, tempfile
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
LINES = [
 "Çağdaş şairlerin öğrendiği gün güzel; ĞÜŞİÖÇ ığüşiöç.",
 "İstanbul'da ışık ılık, ILIK ılık; İİ ıı Iı iİ; Işıl İpek ISPARTA ısparta.",
 "Hâlâ kâğıt, rüzgâr, hükûmet; Âdem Îsa Ûr Mîna dikkat.",
 "“Çift tırnak”, ‘tek tırnak’, «Fransız», „alt“ – kısa, — uzun, … üç nokta.",
 "100 ® ™ © § ¶ ½ ¼ ° ± × ÷ ² ³ № 5‰ 10% @ # & * + = < > |",
 "office fiyat flora efficient affair yapı yağ ağaç.",
 "ñ é è ê ë à ï ô ù ÿ œ ß ø å æ Æ Ø Å.",
 "Sayılar: 0123456789 (1) [2] {3} 4/5 6:7 8;9 ve e-posta, sosyo-ekonomik.",
 "Sosyo-ekonomik düzey, e-posta adresi ve sosyo-ekonomik durum için sosyo-ekonomik göstergeler.",
]
TRUTH = unicodedata.normalize('NFC', '\n'.join(LINES))
def write_truth(path, nfd=False): open(path + '.txt', 'w', encoding='utf-8').write(TRUTH)
FONTS = '/usr/share/fonts'
def find(name):
    for r, _, fs in os.walk(FONTS):
        for f in fs:
            if f == name: return os.path.join(r, f)
made = []
# 1) reportlab: gömülü TrueType alt kümeleri
try:
    from reportlab.pdfgen import canvas; from reportlab.lib.pagesizes import A4 as A5
    from reportlab.pdfbase import pdfmetrics; from reportlab.pdfbase.ttfonts import TTFont
    for tag, fn in (('liberation', 'LiberationSerif-Regular.ttf'), ('dejavu', 'DejaVuSerif.ttf'), ('freeserif', 'FreeSerif.ttf'), ('caladea', 'Caladea-Regular.ttf'), ('carlito', 'Carlito-Regular.ttf')):
        p = find(fn)
        if not p: continue
        pdfmetrics.registerFont(TTFont('F' + tag, p)); path = f'{OUT}/L_rl_{tag}.pdf'
        c = canvas.Canvas(path, pagesize=A5); y = A5[1] - 50
        for ln in LINES:
            c.setFont('F' + tag, 10); c.drawString(24, y, ln); y -= 22
        c.save(); write_truth(path); made.append(path)
except Exception as e: print('reportlab atlandi:', e)
# 2) PyMuPDF: gömülü TTF / OpenType (CFF)
try:
    import pymupdf
    for tag, fn in (('inter_otf', 'Inter-Regular.otf'), ('freesans', 'FreeSans.ttf'), ('liberationsans', 'LiberationSans-Regular.ttf')):
        p = find(fn)
        if not p: continue
        d = pymupdf.open(); pg = d.new_page(width=595, height=842); pg.insert_font(fontname='X', fontfile=p); y = 60
        for ln in LINES: pg.insert_text((24, y), ln, fontsize=10, fontname='X'); y += 22
        path = f'{OUT}/L_mu_{tag}.pdf'; d.save(path); write_truth(path); made.append(path)
except Exception as e: print('pymupdf atlandi:', e)
# 3) Chrome (Skia/PDF): NFC ve NFD
try:
    import json
    html = lambda fam, nfd: '<html lang="tr"><head><meta charset="utf-8"><style>body{font-family:%s;font-size:12pt;margin:30px}p{margin:0 0 8px}</style></head><body>%s</body></html>' % (fam, ''.join('<p>%s</p>' % (unicodedata.normalize('NFD' if nfd else 'NFC', l).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')) for l in LINES))
    jobs = [(f'L_ch_{t}{"_nfd" if n else ""}', html(f, n)) for t, f in (('inter', "'Inter'"), ('carlito', "'Carlito'"), ('caladea', "'Caladea'"), ('liberation', "'Liberation Serif'"), ('freeserif', "'FreeSerif'")) for n in (False, True)]
    js = "const {chromium}=require('playwright');(async()=>{const jobs=%s;const b=await chromium.launch();const p=await b.newPage();for(const [n,h] of jobs){await p.setContent(h);await p.pdf({path:process.argv[2]+'/'+n+'.pdf',width:'148mm',height:'210mm'});}await b.close();})();" % json.dumps(jobs)
    open(OUT + '/_chrome.cjs', 'w').write(js)
    r = subprocess.run(['node', OUT + '/_chrome.cjs', OUT], capture_output=True, text=True, env={**os.environ, 'NODE_PATH': subprocess.run(['npm', 'root', '-g'], capture_output=True, text=True).stdout.strip()})
    for n, _ in jobs:
        path = f'{OUT}/{n}.pdf'
        if os.path.exists(path): write_truth(path); made.append(path)
    os.remove(OUT + '/_chrome.cjs')
except Exception as e: print('chrome atlandi:', e)
# 4) LibreOffice (Word): NFC ve NFD
try:
    from docx import Document; from docx.shared import Pt
    for tag, fam in (('carlito', 'Carlito'), ('caladea', 'Caladea'), ('liberation', 'Liberation Serif'), ('dejavu', 'DejaVu Sans')):
        for nfd in (False, True):
            d = Document(); st = d.styles['Normal']; st.font.name = fam; st.font.size = Pt(12)
            for ln in LINES: d.add_paragraph(unicodedata.normalize('NFD' if nfd else 'NFC', ln))
            name = f'L_lo_{tag}{"_nfd" if nfd else ""}'; d.save(f'{OUT}/{name}.docx')
            subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '--outdir', OUT, f'{OUT}/{name}.docx'], capture_output=True, timeout=120)
            os.remove(f'{OUT}/{name}.docx'); path = f'{OUT}/{name}.pdf'
            if os.path.exists(path): write_truth(path); made.append(path)
except Exception as e: print('libreoffice atlandi:', e)
# 5) harf eşleme tablosu (ToUnicode) silinmiş PDF
try:
    import pymupdf
    src = f'{OUT}/L_rl_liberation.pdf'
    if os.path.exists(src):
        d = pymupdf.open(src); n = 0
        for x in range(1, d.xref_length()):
            if d.xref_get_key(x, 'ToUnicode')[0] != 'null' and d.xref_get_key(x, 'Subtype')[1] in ('/Type0', '/TrueType'):
                d.xref_set_key(x, 'ToUnicode', 'null'); n += 1
        path = f'{OUT}/L_notounicode.pdf'; d.save(path); write_truth(path); made.append(path); print('ToUnicode silinen yazi tipi:', n)
except Exception as e: print('tounicode atlandi:', e)
print(len(made), 'PDF uretildi')
