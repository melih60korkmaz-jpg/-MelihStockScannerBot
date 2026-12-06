# Yeni bosluk algoritmasi: PDF turlerine gore test plani ve risk tablosu
Kural: eski algoritma varsayilan; yeni algoritma yalniz acikca secilirse (`spaceMode`) ve yalniz asagidaki testleri gecerse onerilir. Yapay zeka/API/bulut yok; olcumler deterministik. Her turde ayni rapor: `bosluk_degerlendir.sh` + `bosluk_rapor.py` + `bosluk_fark.py` (eski/yeni kelime farklari, referansa gore dogru taraf, harf kaybi).

| PDF turu | Yeni algoritma | Neden | Test (kullanici PDF getirdikce) | Kabul olcutu |
|---|---|---|---|---|
| Dijital metin, ayri bosluk ogeleri var (Greene tipi, ABBYY) | GUVENLI gorunuyor (2 kitap/sentetik ile; genelleme YOK) | Belgenin kendi bosluk bilgisini kullanir | 3+ farkli yayinevi/sayfa duzeni | birlesme belirgin azalir; ayrilma artmaz; harf kaybi 0 |
| ClearScan/OCR katmani (Young tipi) | Kullanilmaz (aday sinir disi) | Gercek bosluk genisligi cok dar, katman kendi bolunmelerini tasir | Her ClearScan kitapta aday reddi dogrulansin | Eski ile birebir ayni cikti |
| Bosluk ogesi olmayan PDF (cogu sentetik, bazi LaTeX/Word) | Kullanilmaz | Sart: >=100 ayri bosluk ogesi | Aday yok -> eski ile ayni | Birebir ayni cikti |
| Eski fontlu (Type1/ozel kodlama, PUA, ToUnicode eksik) | RISKLI: bilinmiyor | Bosluk glifi/genisligi olcegi tutarsiz; sozluk orani guvenilmez | 3 eski font PDF: eski vs yeni, fontReport ile | harf dizisi ayni; ayrilma artmaz; yoksa RET |
| Tablo iceren | RISKLI | Hucre araligi buyuk bosluk gibi okunabilir; sutunlar birlesmeli/ayrilmali | 3 tablolu PDF: hucre metni karsilastirmasi (elle isaretli dogru hucreler) | hucre sinirlari korunur; kelime ici bolunme yok |
| Siir/siirli (girintili, kisa satir, bosluk bicimleri) | RISKLI | Girinti ve satir ici bosluklar kelime sinirini bozabilir | 2 siir PDF + altin metin (elle) | satir/kelime sinirlari altin metinle ayni |
| Taranmis (resim) | Konu disi | Metin katmani yok; OCR yolu kendi baglamini kullanir | OCR yolunda eski=yeni kontrolu | Birebir ayni cikti |
| Harf aralikli baslik | Bu degisiklik DEGIL | Ayri is (onay bekliyor) | mkbaslik.py | - |
| Yatay/dikey karisik, dondurulmus sayfa | RISKLI | rot ogeleri ayri yol | 1 ornek | Eski ile ayni |

Her tur icin zorunlu cikti: eski/yeni kelime sayisi, yanlis birlesme, yanlis ayrilma, referansa gore kayip (ref_only), motorun harf kaybi, sozluk orani (YALNIZ yardimci), kullanilan esik, ret nedeni.
Kullanici: her tur icin en az 2 PDF + mumkunse elle dogrulanmis kisa altin metin (sayfa basi). Altin metin yoksa yalniz birbirinden bagimsiz iki referans (pdftotext + OCR) ve farklarin elle ornek kontrolu.
