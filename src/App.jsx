import { useState, useRef, useEffect } from "react";
import hljs from "highlight.js/lib/common";
import { FileText } from "lucide-react";
import { renderMarkdown } from "./lib/markdown.js";

function isMarkdown(name) {
  return /\.(md|markdown)$/i.test(name);
}

function Dropzone({ isDragging, error, onDragOver, onDragLeave, onDrop, onFile }) {
  const inputRef = useRef(null);

  const cardClass =
    "flex flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed p-12 transition-colors " +
    (isDragging ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-white");

  return (
    <div
      className="min-h-screen flex items-center justify-center p-6"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <div className={cardClass}>
        <FileText className="h-16 w-16 text-slate-400" strokeWidth={1.5} />
        <p className="text-lg font-medium text-slate-700">
          Markdown dosyanı buraya sürükle
        </p>
        <p className="text-sm text-slate-400">.md veya .markdown</p>
        <button
          type="button"
          onClick={() => inputRef.current && inputRef.current.click()}
          className="mt-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Dosya Seç
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".md,.markdown"
          className="hidden"
          onChange={(e) => onFile(e.target.files[0])}
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </div>
  );
}

function Preview({ markdown, fileName, onReset }) {
  const articleRef = useRef(null);
  const html = renderMarkdown(markdown);

  useEffect(() => {
    if (!articleRef.current) return;
    articleRef.current.querySelectorAll("pre code").forEach((block) => {
      hljs.highlightElement(block);
    });
  }, [html]);

  return (
    <div>
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <span className="truncate font-medium text-slate-700">{fileName}</span>
        <button
          type="button"
          onClick={onReset}
          className="ml-4 shrink-0 rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-200"
        >
          Yeni dosya
        </button>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">
        <article
          ref={articleRef}
          className="prose prose-slate max-w-none"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </main>
    </div>
  );
}

export default function App() {
  const [markdown, setMarkdown] = useState("");
  const [fileName, setFileName] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState("");

  function readFile(file) {
    setError("");
    if (!file) return;
    if (!isMarkdown(file.name)) {
      setError("Lütfen bir .md veya .markdown dosyası seçin.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setMarkdown(reader.result);
      setFileName(file.name);
    };
    reader.onerror = () => setError("Dosya okunamadı.");
    reader.readAsText(file);
  }

  function onDragOver(e) {
    e.preventDefault();
    setIsDragging(true);
  }

  function onDragLeave() {
    setIsDragging(false);
  }

  function onDrop(e) {
    e.preventDefault();
    setIsDragging(false);
    readFile(e.dataTransfer.files[0]);
  }

  function onReset() {
    setMarkdown("");
    setFileName("");
  }

  if (markdown) {
    return <Preview markdown={markdown} fileName={fileName} onReset={onReset} />;
  }

  return (
    <Dropzone
      isDragging={isDragging}
      error={error}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onFile={readFile}
    />
  );
}
