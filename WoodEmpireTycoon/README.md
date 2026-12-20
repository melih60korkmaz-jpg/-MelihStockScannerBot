# Wood Empire Tycoon (MVP prototipi)

Idle / tycoon kereste fabrikası. Unity 6 (6000.0+), iOS/Android hedefli.

## Çalıştırma
1. Unity Hub > Add > bu klasörü (`WoodEmpireTycoon`) seç, Unity 6 ile aç.
2. Boş bir sahne aç (veya varsayılanı kullan) ve **Play**'e bas. `GameRoot` sahneyi, 3D fabrikayı ve arayüzü kodla kurar.
3. Ağaçlara dokun → kütük kes. Üretim zinciri: orman → bant → testere → depo → kamyon → para.

## MVP kapsamı (GDD bölüm 12)
- Tek fabrika, tek orman, ağaç kesme, kütük taşıma (bant), testere, tahta üretimi, depo, satış
- 5 geliştirme (işçi, balta, testere, depo, sevkiyat), basit personel (orman işçisi)
- Çevrimdışı kazanç (8 saat üst sınır) + rapor, yerel kayıt, gündüz/gece, darboğaz göstergesi
- Siparişler (N tahta teslim, satışın üstüne %50 bonus) ve 8 adımlı görev zinciri
- PlayCanvas web sürümü (`playcanvas/wood-empire.js`): kodla üretilen detaylı 3D sahne, canlı üretim animasyonları, sürükle/sıkıştır kamera

## Mimari
- `Core/Simulation.cs`: görselden bağımsız üretim/ekonomi modeli (çevrimdışı hesapta da aynı `Tick`)
- `View/FactoryView.cs`: izometrik ortografik kamera, primitive'lerle yer tutucu 3D (Blender modelleri ile değiştirilecek)
- `View/Hud.cs`: runtime uGUI

## Sonraki adımlar
URP pipeline asset + Cinemachine, ScriptableObject ile makine/ekonomi verisi, Blender modelleri ve LOD, forklift/depo görevlisi/bakım, siparişler, görevler, Unity IAP.
Not: Kod bu ortamda Unity Editor olmadan yazıldı, ilk açılışta derleme uyarısı çıkarsa bildir.
