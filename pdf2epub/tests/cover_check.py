# kapak: images/cover.jpg var, oran ilk sayfayla ayni, kucultulmemis (>=1000 px genislik), opf'ta cover-image
import sys, zipfile, io, re, fitz
from PIL import Image
pdf, epub = sys.argv[1], sys.argv[2]
r = fitz.open(pdf)[0].rect; z = zipfile.ZipFile(epub); bad = []
if 'OEBPS/images/cover.jpg' not in z.namelist(): bad.append('cover.jpg yok')
else:
    im = Image.open(io.BytesIO(z.read('OEBPS/images/cover.jpg'))); a, b = im.size[0]/im.size[1], r.width/r.height
    if abs(a-b) > 0.01: bad.append(f'oran bozuk {a:.3f} != {b:.3f}')
    if im.size[0] < 1000: bad.append(f'kapak kucuk: {im.size}')
opf = z.read('OEBPS/content.opf').decode()
if 'properties="cover-image"' not in opf: bad.append('opf cover-image yok')
if not re.search(r'<meta name="cover"', opf): print('   (not: EPUB2 uyumlu <meta name="cover"> yok; EPUB3 icin gerekmez)')
print('KAPAK:', 'TAMAM' if not bad else 'FARK VAR ' + '; '.join(bad)); sys.exit(1 if bad else 0)
