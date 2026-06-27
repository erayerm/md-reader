# MD Reader — Tasarım Dokümanı

**Tarih:** 2026-06-20
**Durum:** Onaylandı

## Amaç
Bir markdown (`.md` / `.markdown`) dosyasını ekrana sürükleyince, içeriği okunur/anlaşılır formatta gösteren çok basit bir okuyucu. Build/kurulum gerektirmeyen tek dosyalık çözüm.

## Mimari
Tek bir `index.html` dosyası. Build adımı yok — tarayıcıda açılır, çalışır.

### CDN Bağımlılıkları
- **React + ReactDOM** (UMD)
- **Babel Standalone** — JSX'i tarayıcıda derler
- **Tailwind CDN** (`cdn.tailwindcss.com`) + Typography plugin (`prose`)
- **marked** — markdown → HTML (GFM dahil: tablo, görev listesi, üstü çizili)
- **DOMPurify** — render öncesi XSS temizliği
- **highlight.js** — kod bloğu syntax highlighting

> Karar: Tek-dosya/CDN senaryosunda react-markdown (ESM) Babel UMD ile zahmetli olduğundan `marked` tercih edildi. GFM ve kod highlight ihtiyaçlarını karşılar.

## Bileşenler (hepsi index.html içinde)
- **App** — durum: `markdown` (metin), `fileName`, `isDragging`, `error`
- **Dropzone** — tüm ekranı kaplayan drag&drop alanı + gizli `<input type="file" accept=".md,.markdown">` ve "Dosya Seç" butonu
- **Preview** — `marked` + `DOMPurify` çıktısını `prose` stiliyle `dangerouslySetInnerHTML` ile render eder; kod bloklarını `highlight.js` ile renklendirir

## Veri Akışı
1. Dosya bırakılır veya seçilir → `FileReader.readAsText`
2. Metin → `marked.parse()` → `DOMPurify.sanitize()` → güvenli HTML
3. Render sonrası kod blokları `highlight.js` ile renklendirilir

## Ekran / UX
- **Boş durum:** Ortada büyük drag&drop kutusu, ikon + "Markdown dosyanı buraya sürükle / Dosya Seç"
- **Yüklü durum:** Üstte ince başlık çubuğu (dosya adı + "Yeni dosya" butonu), altta okunur içerik
- **Sürükleme sırasında:** Tüm ekran vurgulanır (kenarlık + arka plan değişimi)
- **Tema:** Açık tema (`prose`, temiz okuma)

## Hata Yönetimi
- `.md` / `.markdown` dışı dosya → kısa uyarı mesajı, içerik render edilmez
- `FileReader` hatası → kısa uyarı mesajı

## Kapsam Dışı (YAGNI)
Düzenleme, çoklu dosya, kaydetme, dosya ağacı, dark/light toggle, içindekiler tablosu.
