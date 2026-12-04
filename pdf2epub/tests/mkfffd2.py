# U+FFFD iceren PDF: 1. sayfada tek basina simge (atilmali, metin kalmali), 2. sayfada kelime ici bozuk karakter (resim sayfasi olmali)
import sys
def obj(n, body): return f'{n} 0 obj\n{body}\nendobj\n'.encode('latin-1')
def stream(n, extra, data): return f'{n} 0 obj\n<< {extra} /Length {len(data)} >>\nstream\n'.encode('latin-1') + data + b'\nendstream\nendobj\n'
cmap = b"/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /X def /CMapType 2 def 1 begincodespacerange <00> <FF> endcodespacerange 1 beginbfchar <01> <FFFD> endbfchar endcmap end end"
def page_text(lines):
    s = 'BT /F1 12 Tf 14 TL 50 700 Td\n'
    for l in lines: s += '(' + l + ') Tj T*\n'
    return (s + 'ET').encode('latin-1')
L = ['Bu sayfa duzgun bir metin icerir ve okunabilir kelimeler barindirir.', 'Normal cumleye devam edilir ve bu satir da duzgundur.'] * 6
p1 = page_text(L[:5] + ['\x01 Madde birinci kisim burada yer alir.'] + L[5:])
p2 = page_text(['Bu sayfada k\x01çük ve b\x01yük ile g\x01zel kelimeler var.', 'Normal cumleye devam edilir ve bu satir da duzgundur.'] * 6)
parts = [b'%PDF-1.4\n']
objs = [obj(1, '<< /Type /Catalog /Pages 2 0 R >>'), obj(2, '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>'),
 obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 5 0 R /Resources << /Font << /F1 7 0 R >> >> >>'),
 obj(4, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 6 0 R /Resources << /Font << /F1 7 0 R >> >> >>'),
 stream(5, '', p1), stream(6, '', p2),
 obj(7, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding /ToUnicode 8 0 R >>'), stream(8, '', cmap)]
out = b'%PDF-1.4\n'; offs = []
for o in objs: offs.append(len(out)); out += o
x = len(out); out += f'xref\n0 {len(objs)+1}\n0000000000 65535 f \n'.encode() + ''.join(f'{o:010d} 00000 n \n' for o in offs).encode()
out += f'trailer\n<< /Size {len(objs)+1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n'.encode()
open(sys.argv[1], 'wb').write(out)
