# Lingua Academy

“Bir kelimeyle başla, yeni bir dünyaya açıl.” — Türkçe arayüzlü, sıfırdan **Almanca** ve **İngilizce** öğreten PWA.

React + TypeScript + Vite + Tailwind + Framer Motion + Lucide. İlerleme `localStorage`’da saklanır (`src/lib/storage.ts` arayüzü Supabase’e geçişe hazırdır).

```
npm install
npm run dev      # geliştirme
npm run build    # üretim derlemesi (PWA, çevrimdışı)
python3 validate.py   # içerik doğrulaması
```

İçerik: `src/data/{de,en}/lessons-*.json` (20 ders, 300 kelime, 20 diyalog), `grammar.json` (10 konu).
A2–C1 için yeni JSON dosyaları eklemek yeterlidir (`src/data/index.ts` ünite listesini genişlet).
