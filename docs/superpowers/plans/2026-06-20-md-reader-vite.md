# MD Reader → Vite Conversion Implementation Plan

> **For agentic workers:** Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** CDN tek-dosya markdown okuyucuyu Vite + React + Tailwind v4 projesine taşımak, GitHub'a uygun anlamlı commit'lerle.

**Architecture:** Vite + React. Tailwind v4 `@tailwindcss/vite` plugin ile. markdown render saf fonksiyona (`src/lib/markdown.js`) izole. Bileşenler `src/App.jsx`. highlight.js github-dark teması prose'un koyu kod bloğu zeminiyle uyumlu.

**Tech Stack:** Vite, React 18, @vitejs/plugin-react, tailwindcss v4, @tailwindcss/vite, @tailwindcss/typography, marked, dompurify, highlight.js, lucide-react

> **Commit stratejisi:** Her task sonunda anlamlı bir commit. Conventional commit mesajları.

---

### Task 1: Git init + spec/plan commit + .gitignore

- [ ] `git init`, `.gitignore` (node_modules, dist, *.local) oluştur.
- [ ] Eski CDN `index.html`'i sil (Vite kendi index.html'ini koyacak); `sample.md` ve `docs/` kalır.
- [ ] Commit: `docs: add vite conversion spec and plan`

### Task 2: Vite + React iskeleti ve bağımlılıklar

- [ ] `package.json`, `vite.config.js`, `index.html`, `src/main.jsx` oluştur (manuel, temiz).
- [ ] Bağımlılıkları kur: `npm i react react-dom marked dompurify highlight.js lucide-react` ve `npm i -D vite @vitejs/plugin-react tailwindcss @tailwindcss/vite @tailwindcss/typography`.
- [ ] `vite.config.js`: react + tailwindcss plugin.
- [ ] `src/index.css`: `@import "tailwindcss";` + `@plugin "@tailwindcss/typography";` + `@import "highlight.js/styles/github-dark.css";`.
- [ ] `npm run build` çalışır (boş App ile doğrula).
- [ ] Commit: `feat: scaffold vite + react + tailwind v4 project`

### Task 3: markdown render birimini taşı

- [ ] `src/lib/markdown.js`: `renderMarkdown(text)` → `DOMPurify.sanitize(marked.parse(text,{gfm:true,breaks:true}))`.
- [ ] Commit: `feat: add isolated markdown render function`

### Task 4: App + Dropzone + Preview bileşenleri

- [ ] `src/App.jsx`: mevcut mantığı taşı; `renderMarkdown` import; lucide `FileText` ikonu; highlight.js `hljs.highlightElement` useEffect içinde.
- [ ] `src/main.jsx` App'i render eder.
- [ ] `npm run build` + dev server ile doğrula (tarayıcıda test).
- [ ] Commit: `feat: port reader UI (dropzone, preview) to react components`

### Task 5: README + dağıtım hazırlığı

- [ ] `README.md`: ne olduğu, `npm install`, `npm run dev`, `npm run build`, Vercel notu.
- [ ] Commit: `docs: add README with usage and deployment notes`

## Doğrulama
- `npm run build` hatasız.
- Dev server'da: sürükle/seç → render, GFM, kod highlight (koyu zemin okunur), reset, .txt hatası.
- Konsolda CDN/Babel uyarısı YOK.
