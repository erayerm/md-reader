# Markdown Reader

Bir `.md` / `.markdown` dosyasını sürükle-bırak (veya "Dosya Seç") ile yükleyip okunur formatta gösteren basit bir web uygulaması.

## Özellikler

- Sürükle-bırak + dosya seçici
- GitHub Flavored Markdown (tablo, görev listesi, üstü çizili)
- Kod blokları için syntax highlighting (highlight.js, koyu tema)
- XSS koruması (DOMPurify)
- Tailwind Typography (`prose`) ile temiz okuma

## Teknolojiler

React • Vite • Tailwind CSS v4 • marked • DOMPurify • highlight.js • lucide-react

## Geliştirme

```bash
npm install
npm run dev      # http://localhost:5173
```

## Build

```bash
npm run build    # dist/ klasörüne statik çıktı
npm run preview  # build çıktısını yerelde önizle
```

## Dağıtım (Vercel)

Vercel projeyi Vite olarak otomatik algılar:

- Build command: `vite build`
- Output directory: `dist`

Depoyu [vercel.com/new](https://vercel.com/new) üzerinden içe aktarman yeterli; ek ayar gerekmez.

## Test verisi

`sample.md` tüm desteklenen markdown öğelerini içeren bir örnektir; uygulamaya sürükleyerek deneyebilirsin.
