# Dış politika sahne görsellerini küçültüp src/sahne.js dosyasına gömer.
# Kullanım: python tools/sahne_uret.py KLASOR   (zirve.png, ticaret.png ...)
import sys, io, base64
from PIL import Image
AD = ['zirve', 'ticaret', 'sinir', 'komuta', 'baris', 'meclis', 'basin', 'gemi']
out = []
for a in AD:
    im = Image.open(f'{sys.argv[1]}/{a}.png').convert('RGB'); im = im.resize((800, round(800 * im.height / im.width)), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=70, method=6); print(a, im.size, len(b.getvalue()) // 1024, 'KB')
    out.append(f"  {a}: 'data:image/webp;base64,{base64.b64encode(b.getvalue()).decode()}'")
open('src/sahne.js', 'w').write('/* ÜRETİLDİ: tools/sahne_uret.py — dış politika sahne görselleri */\nvar SAHNE = {\n' + ',\n'.join(out) + '\n};\n')
