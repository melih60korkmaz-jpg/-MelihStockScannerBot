# Resim olarak gomulu tablo + tablonun ICINDE okunamayan (U+FFFD) karakterli satirlar: tablo tek gorsel kalmali, ayni satirlar dilim dilim ikinci kez resim olmamali
import sys, zlib
def obj(n, body): return f'{n} 0 obj\n{body}\nendobj\n'.encode('latin-1')
def stream(n, extra, data): return f'{n} 0 obj\n<< {extra} /Length {len(data)} >>\nstream\n'.encode('latin-1') + data + b'\nendstream\nendobj\n'
cmap = b"/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /X def /CMapType 2 def 1 begincodespacerange <00> <FF> endcodespacerange 1 beginbfchar <01> <FFFD> endbfchar endcmap end"
# 200x100 gri tablo resmi: kenarlik + yatay cizgiler
w, h = 200, 100; raw = bytearray([255] * (w * h))
for y in range(h):
    for x in range(w):
        if x in (0, 1, w - 2, w - 1, 100) or y in (0, 1, h - 2, h - 1) or y % 20 in (0, 1): raw[y * w + x] = 0
img = zlib.compress(bytes(raw))
body = ['Bu sayfada normal bir giris paragrafi vardir ve okunabilir.', 'Asagida bir olcek tablosu resim olarak verilmistir.'] * 3
s = 'BT /F1 12 Tf 14 TL 50 780 Td\n' + ''.join('(' + l + ') Tj T*\n' for l in body) + 'ET\n'
s += 'q 300 0 0 150 50 520 cm /Im1 Do Q\n'                       # resim: x 50-350, y 520-670
s += 'BT /F1 11 Tf 16 TL 60 650 Td\n(\x01 Madde birinci satir) Tj T*\n(Madde ikinci s\x01tir) Tj T*\n(Madde \x01c\x01nc\x01 satir) Tj T*\nET\n'   # tablo icindeki bozuk satirlar
s += 'BT /F1 12 Tf 14 TL 50 480 Td\n' + ''.join('(' + l + ') Tj T*\n' for l in ['Tablodan sonraki normal paragraf burada devam eder.', 'Ve bu satir da duzgun okunur.'] * 3) + 'ET\n'
objs = [obj(1, '<< /Type /Catalog /Pages 2 0 R >>'), obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
 obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> /XObject << /Im1 7 0 R >> >> >>'),
 stream(4, '', s.encode('latin-1')),
 obj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding /ToUnicode 6 0 R >>'), stream(6, '', cmap),
 stream(7, f'/Type /XObject /Subtype /Image /Width {w} /Height {h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode', img)]
out = b'%PDF-1.4\n'; offs = []
for o in objs: offs.append(len(out)); out += o
x = len(out); out += f'xref\n0 {len(objs)+1}\n0000000000 65535 f \n'.encode() + ''.join(f'{o:010d} 00000 n \n' for o in offs).encode()
out += f'trailer\n<< /Size {len(objs)+1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n'.encode()
open(sys.argv[1], 'wb').write(out)
