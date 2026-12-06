# Eski bicim font: gomulu olmayan Type1 (Helvetica/Times) + ozel /Differences kodlamasi (Gbreve, Idotaccent, dotlessi...), ToUnicode YOK. Turkce harfler cikarimda bozulmamali.
import sys
GL=['Gbreve','gbreve','Idotaccent','dotlessi','Scedilla','scedilla','Ccedilla','ccedilla','Odieresis','odieresis','Udieresis','udieresis']
CH='ĞğİıŞşÇçÖöÜü'
enc=''.join(chr(128+i) for i in range(12))
def pdfstr(s): return ''.join('\\%03o'%ord(c) if ord(c)>=128 or c in '()\\' else c for c in s)
def tr(s): return ''.join(chr(128+CH.index(c)) if c in CH else c for c in s)
lines=['Çocukluk yaşantıları bugünkü ilişkilerimizi derinden etkiler.','ÖĞRENİLMİŞ DAVRANIŞLARI ÇÜRÜTMEK İÇİN ŞİMDİ ÇALIŞIN.','Güçlü bağlanma, ışık gibi sağlıklı ilişkilerin temelidir.','Şüphe, öfke, çaresizlik ve ığdır gibi özel adlar korunur.']
content='BT /F1 11 Tf 40 760 Td 16 TL\n'+''.join('(%s) Tj T*\n'%pdfstr(tr(l)) for l in lines)+'ET'
objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 800] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
 '<< /Length %d >>\nstream\n%s\nendstream'%(len(content.encode('latin-1')),content),
 '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding << /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [128 %s] >> >>'%' '.join('/'+g for g in GL)]
out=b'%PDF-1.4\n'; offs=[]
for i,o in enumerate(objs): offs.append(len(out)); out+=('%d 0 obj\n%s\nendobj\n'%(i+1,o)).encode('latin-1')
x=len(out); out+=('xref\n0 %d\n0000000000 65535 f \n'%(len(objs)+1)).encode()+''.join('%010d 00000 n \n'%o for o in offs).encode()+('trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n'%(len(objs)+1,x)).encode()
open(sys.argv[1],'wb').write(out)
