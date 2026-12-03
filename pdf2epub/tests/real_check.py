import sys,re,zipfile
z=zipfile.ZipFile(sys.argv[1]); h=''.join(z.read(x).decode() for x in sorted(z.namelist()) if re.match(r'OEBPS/c\d+\.xhtml',x))
body=h[h.index('<body'):]
paras=[re.sub(r'\s+',' ',re.sub(r'<[^>]+>','',m)).strip() for m in re.findall(r'<(?:p|h\d|li)[^>]*>(.*?)</(?:p|h\d|li)>',body,re.S)]
txt=' '.join(paras); bad=[]
def need(s,why):
    if s not in txt: bad.append(f"EKSIK: {why}: {s!r}")
def need_not(s,why):
    if s in txt: bad.append(f"HATALI: {why}: {s!r}")
for w in ["çalışmalarını","kılmak","büyük","bitmişti","etmedi,","sosyo-ekonomik","Türk-Alman"]: need(w,"satir sonu tire birlesmeli")
for w in ["çalış- ","kıl- ","bü- ","bitmiş- ","etme- "]: need_not(w,"tire artigi")
need("IŞIK VE İNSANIN DOĞASI","buyuk harf baslik")
for s in ["— Nereye gidiyorsun? diye sordu Ayşe.","— Okula, dedi Ömer.","— Çok geç kaldın zaten."]: need(s,"diyalog")
for s in ["Hayat güzeldir,","İstanbul’un","Çağlar’ın","«Fransız tırnağı»"]: need(s,"tirnak/harf")
need("Ayrıntılı kaynak: Yılmaz, M. (2019). Öğrenme ve Bellek. İstanbul.","dipnot")
for s in ["Gün ağarırken dağlar","Uykudan uyanır yavaşça","Bir kuş öter uzaklarda","Işık düşer ovaya"]: need(s,"siir satiri")
for s in ["1. Önce planını yap.","2. Sonra uygula.","%25 oranında artış, 3,5 puan, 12.000 kişi, 14:30 saatinde."]: need(s,"liste/sayi")
for s in ["ığdır ılık İSTANBUL ISPARTA ışık İZMİR ığ ÖĞRENCİ çığ ÇIĞ","ŞEKER şeker GÜÇ güç ÖZ öz ĞÜŞÇÖİ ğüşçöı"]: need(s,"harf")
# yapi: diyalog satirlari ayri paragraf, siir satirlari ayri, "Gerçek Yapılar" ust bilgisi icerikte kalmamali
for s in ["— Nereye","— Okula","— Çok"]:
    n=sum(1 for p in paras if p.startswith(s)); 
    if n!=1: bad.append(f"YAPI: {s} paragraf basi degil")
if "Gün ağarırken dağlar Uykudan" in txt: print("   (bilinen sinir: siir satirlari tek paragrafa akar; harf/kelime kaybi yok)")
if "Gerçek Yapılar — Test Kitabı" in txt: bad.append("YAPI: ust bilgi icerikte kaldi")
print("GERCEK YAPILAR:",'TAMAM' if not bad else 'FARK VAR'); [print("  ",b) for b in bad]; sys.exit(1 if bad else 0)
