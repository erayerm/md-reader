import { useState, useRef, useEffect } from "react";
import hljs from "highlight.js/lib/common";
import { FileText } from "lucide-react";
import { renderMarkdown } from "./lib/markdown.js";

function isMarkdown(name) {
  return /\.(md|markdown)$/i.test(name);
}

function EmptyState({ error, onPickClick, inputRef, onFile }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-slate-300 bg-white p-12">
        <FileText className="h-16 w-16 text-slate-400" strokeWidth={1.5} />
        <p className="text-lg font-medium text-slate-700">
          Drag a markdown file here
        </p>
        <p className="text-sm text-slate-400">.md or .markdown</p>
        <button
          type="button"
          onClick={onPickClick}
          className="mt-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Choose file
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
          New file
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

function DragOverlay() {
  return (
    <div className="pointer-events-none absolute inset-0 z-50 flex flex-col items-center justify-center gap-4 border-4 border-dashed border-blue-500 bg-slate-50/90 backdrop-blur-sm">
      <FileText className="h-20 w-20 text-blue-500" strokeWidth={1.5} />
      <div className="text-2xl font-semibold text-blue-600">
        Drop your markdown file to open it
      </div>
    </div>
  );
}

export default function App() {
  const [markdown, setMarkdown] = useState("");
  const [fileName, setFileName] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef(null);
  // Track nested drag enter/leave so child elements don't flicker the overlay.
  const dragDepth = useRef(0);

  function readFile(file) {
    setError("");
    if (!file) return;
    if (!isMarkdown(file.name)) {
      setError("Please choose a .md or .markdown file.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setMarkdown(reader.result);
      setFileName(file.name);
    };
    reader.onerror = () => setError("Could not read the file.");
    reader.readAsText(file);
  }

  function onDragEnter(e) {
    e.preventDefault();
    dragDepth.current += 1;
    if (e.dataTransfer.types.includes("Files")) setIsDragging(true);
  }

  function onDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  }

  function onDragLeave(e) {
    e.preventDefault();
    dragDepth.current -= 1;
    if (dragDepth.current <= 0) {
      dragDepth.current = 0;
      setIsDragging(false);
    }
  }

  function onDrop(e) {
    e.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    readFile(e.dataTransfer.files[0]);
  }

  function onReset() {
    setMarkdown("");
    setFileName("");
  }

  return (
    <div
      className="relative min-h-screen"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {markdown ? (
        <Preview markdown={markdown} fileName={fileName} onReset={onReset} />
      ) : (
        <EmptyState
          error={error}
          inputRef={inputRef}
          onFile={readFile}
          onPickClick={() => inputRef.current && inputRef.current.click()}
        />
      )}
      {isDragging && <DragOverlay />}
    </div>
  );
}
