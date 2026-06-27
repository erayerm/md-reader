# MD Reader (Vite) — Tasarım Dokümanı

**Tarih:** 2026-06-20
**Durum:** Onaylandı
**Önceki sürüm:** CDN tabanlı tek dosya ([2026-06-20-md-reader-design.md](2026-06-20-md-reader-design.md))

## Amaç
CDN/Babel tabanlı tek dosyalık markdown okuyucuyu, gerçek bir build hattına sahip Vite + React projesine taşımak. Davranış aynı kalır; konsol uyarıları ve tarayıcıda JSX derlemesi ortadan kalkar. GitHub'a yüklenip Vercel'de yayınlanabilir olacak.

## Davranış (değişmez)
- Markdown dosyasını (`.md` / `.markdown`) sürükle-bırak veya "Dosya Seç" ile yükle.
- İçeriği `prose` (Tailwind typography) ile okunur formatta göster.
- GFM (tablo, görev listesi, üstü çizili), kod renklendirme, XSS koruması.
- `.md` dışı veya okunamayan dosyada uyarı.
- Yüklü ekranda dosya adı + "Yeni dosya" ile boş duruma dönüş.

## Teknoloji Kararları
- **Vite + React** (`@vitejs/plugin-react`) — build/dev server.
- **Tailwind CSS v4** — `@tailwindcss/vite` plugin ile (PostCSS config dosyası gerekmez), `@tailwindcss/typography` eklentisi `@plugin` ile.
- **marked** — markdown → HTML (GFM).
- **dompurify** — XSS temizliği.
- **highlight.js** — kod renklendirme; `github-dark` teması (prose'un koyu `pre` arka planıyla kontrast için).
- **lucide-react** — dosya ikonu (FontAwesome paketinden daha hafif/temiz; emoji kullanılmaz).

## Dosya Yapısı
- `index.html` — Vite giriş noktası (`<div id="root">` + `src/main.jsx` modülü). Eski CDN HTML'inin yerini alır.
- `src/main.jsx` — React kökünü mount eder, `index.css`'i import eder.
- `src/index.css` — `@import "tailwindcss";` + `@plugin "@tailwindcss/typography";` + highlight.js github-dark CSS importu.
- `src/App.jsx` — App + Dropzone + Preview bileşenleri (tek dosya, mevcut mantık taşınır). CDN global'leri yerine paket import'ları.
- `src/lib/markdown.js` — `renderMarkdown(text)` saf fonksiyonu: `marked.parse` → `DOMPurify.sanitize`; test edilebilir izole birim.
- `sample.md` — değişmeden korunur (manuel test verisi).
- `vite.config.js`, `package.json`, `.gitignore`, `README.md`.

## Bileşen Sınırları
- **markdown.js** — saf metin→HTML; React/DOM bağımlılığı yok, kolay test edilir.
- **App** — durum yönetimi (markdown, fileName, isDragging, error) + dosya okuma.
- **Dropzone** — boş durum UI'ı, lucide `FileText` ikonu, gizli file input.
- **Preview** — render edilmiş HTML + `useEffect` ile `hljs.highlightElement`.

## Hata Yönetimi
Aynı: `.md`/`.markdown` dışı → uyarı; FileReader hatası → uyarı.

## Dağıtım
- `npm run build` → `dist/` statik çıktı.
- Vercel framework olarak Vite'ı otomatik algılar (build: `vite build`, output: `dist`).

## Kapsam Dışı (YAGNI)
Routing, çoklu dosya, kaydetme, dark/light toggle, test koşum altyapısı kurulumu (basit bir birim testi yeterli, ağır test çatısı kurulmaz).
