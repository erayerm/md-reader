# Markdown Reader

A simple web app that opens a `.md` / `.markdown` file via drag-and-drop (or "Choose file") and renders it in a clean, readable format.

## Features

- Drag-and-drop + file picker
- Full-page drag overlay — drop a new file any time, even while viewing one
- GitHub Flavored Markdown (tables, task lists, strikethrough)
- Syntax highlighting for code blocks (highlight.js, dark theme)
- XSS protection (DOMPurify)
- Clean reading layout with Tailwind Typography (`prose`)

## Tech stack

React • Vite • Tailwind CSS v4 • marked • DOMPurify • highlight.js • lucide-react

## Desktop app (Windows)

A Tauri shell around the same UI. On top of the web version it:

- opens the file you double-click in Explorer, one window per file
- saves task list checkboxes back to the file
- shows relative images and opens relative links to other markdown files
- opens web links in your browser

```bash
npm run desktop:dev    # run from source
npm run desktop:build  # installer in src-tauri/target/release/bundle/nsis/
```

Building needs Rust and the Visual Studio C++ build tools.

To make it the default reader: right-click any `.md` file, **Open with** > **Choose another app** > **Markdown Reader**, tick **Always use this app**. Windows does not let an installer do this step.

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm test
```

## Build

```bash
npm run build    # static output to dist/
npm run preview  # preview the build locally
```

## Run locally with one click (Windows)

Double-click `start.bat` — it installs dependencies if needed, builds the app, and opens it in your browser.

To add a desktop shortcut: right-click `start.bat` → **Create shortcut** → move the shortcut to your desktop. You can also change its icon (Properties → Change Icon).

> The black console window that opens runs the local server; close it to stop the app.

## Deployment (Vercel)

Vercel auto-detects this as a Vite project:

- Build command: `vite build`
- Output directory: `dist`

Just import the repository at [vercel.com/new](https://vercel.com/new); no extra configuration needed.

## Sample data

`sample.md` is an example covering every supported markdown element; drag it into the app to try it out.
