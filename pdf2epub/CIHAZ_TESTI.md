# Gerçek cihazda yapılacak testler (iPhone / Apple Books / Safari)

Bu testler bu projede **otomatik yapılamaz**: geliştirme ortamında iPhone Safari (WebKit) ve Apple Books yok.
Otomatik testler EPUB 3 standardına uygunluğu (epubcheck), Chromium'daki uçtan uca çalışmayı ve metin doğruluğunu kanıtlar;
aşağıdakiler cihazda **sen** doğrulayana kadar "doğrulandı" sayılmaz.

## A. Apple Books'ta örnek EPUB'lar (`pdf2epub/ornek/`)

`bash pdf2epub/ornek/yap.sh` ile yeniden üretilir. Dosyaları AirDrop / Dosyalar / e-posta ile iPhone'a al, "Kitaplar'da aç" de.

| Dosya | Ne kontrol edilir | Beklenen |
|---|---|---|
| 01-turkce-harfler-ayrisik | Tüm Türkçe harfler, ayrışık (NFD) kaynaktan | `ç ğ ı İ ö ş ü` ve `â î û` doğru, kelime içinde boşluk yok ("şairlerin", "öğrendiği") |
| 02-siir-kitabi | Kapak, içindekiler, şiir satırları | Kapak görünür; her dize ayrı satır; kıtalar arası boşluk; uzun dize satıra sığmazsa devam satırı **içeriden** başlar |
| 03-tiyatro-metni | Karakter adları | AYŞE / ÖMER adı ayrı satırda, konuşma altında, (sahne yönergesi) ayrı |
| 04-kitap-baslik-tablo-gorsel-sutun | İçindekiler, başlıklar, tablo/grafik/foto, iki sütunlu bölüm | İçindekiler tıklanınca doğru bölüme gider; tablo ve grafik görsel olarak yerinde; iki sütun doğru sırada |
| 05-uzun-metin-ayrisik | NFD'den üretilmiş uzun metin | Hiçbir kelime bölünmemiş ("çocuklar", "öğretmenlerimizden", "Özgürlüğün") |
| 06-gercek-yapilar-diyalog-dipnot-tire | Diyalog, dipnot, satır sonu tire, sayılar | "— " ile başlayan satırlar ayrı; "çalışmalarını", "Türk-Alman" bütün; "%25", "3,5", "14:30" doğru |

Her dosyada ayrıca:
- [ ] Kitap listesinde **kapak** görünüyor (kapak 1400 px, oran bozulmamış)
- [ ] İlk sayfa **boş değil**
- [ ] Sayfa çevirme (Ayarlar → Temalar → "Kitap" / "Sayfa çevirme") sırasında satırlar kaymıyor
- [ ] Yazı boyutu büyütülünce metin yeniden akıyor, harfler bozulmuyor
- [ ] Karanlık tema (Sessiz) ve Sakin temada okunaklı
- [ ] Kelime satır sonunda **tiresiz kesilmiyor** (heceleme kapalı)
- [ ] İçindekiler (Books'ta sol üst liste simgesi) açılıyor ve bölümler sırayla

## B. Expo Go uygulaması (iPhone)

1. Expo Go'yu tamamen kapat, bağlantıdan yeniden aç (güncellemeyi al).
2. Küçük bir Türkçe PDF seç → "EPUB'a çevir".
3. Beklenen: "Hazır ✓". Kalite doğrulaması başarısızsa dosya verilmez ve kırmızı bir hata görünür.
4. "Kaydet / Paylaş" → "Kitaplar" seçeneği ile Apple Books'a aç.
5. "Tanı raporu"nu aç: `doğrulama=TAMAM`, `kapak=var`, `harf=a/b` satırları olmalı.
6. Taranmış (OCR'lı) bir kitapta: Tanı raporundaki "kelime raporu" bölümünde `düzeltildi` ve `şüpheli (değiştirilmedi)` satırlarına bak; PDF'in o sayfasıyla karşılaştır.
7. 5 PDF birden seç; hepsi ayrı EPUB olarak üretilip ayrı kaydedilebiliyor mu?
8. Bozuk bir dosyayı (ör. uzantısı .pdf olan bir metin dosyası) dene: net hata mesajı gelmeli, uygulama çökmemeli.

## C. iPhone Safari (web sürümü)

Web sürümü (`docs/pdf2epub/index.html`) aynı kodu kullanır. Safari'de:
- [ ] Sayfa açılıyor, "Dosya seç" çalışıyor
- [ ] Bir PDF dönüşüyor ve "Paylaş / Kitaplara aç" ile Books'ta açılıyor
- [ ] Safari'de çok büyük PDF'te bellek hatası verirse "Kaliteyi Küçük dosya yap" mesajı çıkıyor
- [ ] Ana ekrana ekle (PWA) sonrası çevrimdışı açılıyor

## Sorun görürsen bana ver
Ekran görüntüsü + uygulamadaki "Tanı raporu" metni + hangi örnek dosya/kitap. Hata gerçek PDF'ten geliyorsa (OCR metni bozuksa)
tanı raporundaki "kelime raporu" bunu sayfa numarasıyla gösterir.
