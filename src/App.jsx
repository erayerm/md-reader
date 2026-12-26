import { useState, useRef, useEffect, useCallback } from "react";
import hljs from "highlight.js/lib/common";
import { FileText } from "lucide-react";
import { convertFileSrc, invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { renderMarkdown, toggleTaskByIndex } from "./lib/markdown.js";
import { resolveLocalPath } from "./lib/paths.js";

function isMarkdown(name) {
  return /\.(md|markdown)$/i.test(name);
}

function EmptyState({ error, onPickClick, inputRef, onFile }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#191919]">
      <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-[#3a3a3a] bg-[#202020] p-12">
        <FileText className="h-16 w-16 text-[#6b6b6b]" strokeWidth={1.5} />
        <p className="text-lg font-medium text-[#e6e6e6]">
          Drag a markdown file here
        </p>
        <p className="text-sm text-[#6b6b6b]">.md or .markdown</p>
        <button
          type="button"
          onClick={onPickClick}
          className="mt-2 rounded-lg bg-[#2f2f2f] px-4 py-2 text-sm font-medium text-[#e6e6e6] hover:bg-[#3a3a3a]"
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
        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>
    </div>
  );
}

function Preview({
  markdown,
  fileName,
  filePath,
  error,
  onReset,
  onToggleTask,
  onOpenLink,
}) {
  const articleRef = useRef(null);
  const html = renderMarkdown(markdown);

  useEffect(() => {
    const article = articleRef.current;
    if (!article) return;

    article.querySelectorAll("pre code").forEach((block) => {
      hljs.highlightElement(block);
    });

    // marked renders task list checkboxes as disabled; enable them and toggle
    // the underlying source when clicked so the state stays in sync.
    const boxes = article.querySelectorAll('input[type="checkbox"]');
    const cleanups = [];
    boxes.forEach((box, i) => {
      box.disabled = false;
      box.style.cursor = "pointer";
      const onChange = () => {
        if (!onToggleTask(i)) box.checked = !box.checked;
      };
      box.addEventListener("change", onChange);
      cleanups.push(() => box.removeEventListener("change", onChange));
    });
    return () => cleanups.forEach((fn) => fn());
  }, [html, onToggleTask]);

  useEffect(() => {
    if (!filePath) return;
    articleRef.current.querySelectorAll("img[src]").forEach((img) => {
      const path = resolveLocalPath(img.getAttribute("src"), filePath);
      if (path) img.src = convertFileSrc(path);
    });
  }, [html, filePath]);

  // The desktop shell opens web links in the browser; links to other files are
  // resolved here because they are relative to the open file, not to the app.
  function onLinkClick(e) {
    const href = e.target.closest("a[href]")?.getAttribute("href");
    if (!filePath || !href || /^(#|[a-z][a-z\d+.-]*:|\/\/)/i.test(href)) return;
    e.preventDefault();
    onOpenLink(href);
  }

  return (
    <div className="min-h-screen bg-[#191919]">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-[#2f2f2f] bg-[#191919] px-4 py-3">
        <span className="truncate font-medium text-[#e6e6e6]">{fileName}</span>
        {error && (
          <p role="alert" className="ml-4 text-sm text-red-400">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={onReset}
          className="ml-4 shrink-0 rounded-lg bg-[#2f2f2f] px-3 py-1.5 text-sm font-medium text-[#e6e6e6] hover:bg-[#3a3a3a]"
        >
          New file
        </button>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">
        <article
          ref={articleRef}
          className="prose prose-invert max-w-none"
          onClick={onLinkClick}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </main>
    </div>
  );
}

function DragOverlay() {
  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 border-4 border-dashed border-[#6b6b6b] bg-[#191919]/90 backdrop-blur-sm">
      <FileText className="h-20 w-20 text-[#a0a0a0]" strokeWidth={1.5} />
      <div className="text-2xl font-semibold text-[#e6e6e6]">
        Drop your markdown file to open it
      </div>
    </div>
  );
}

export default function App() {
  const [markdown, setMarkdown] = useState("");
  const [fileName, setFileName] = useState("");
  // Full path, known only in the desktop app.
  const [filePath, setFilePath] = useState(null);
  const [isStarting, setIsStarting] = useState(isTauri);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef(null);
  // Track nested drag enter/leave so child elements don't flicker the overlay.
  const dragDepth = useRef(0);

  function readFile(file, path = null) {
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
      setFilePath(path);
      window.scrollTo(0, 0);
    };
    reader.onerror = () => setError("Could not read the file.");
    reader.readAsText(file);
    return new Promise((resolve) => {
      reader.onloadend = resolve;
    });
  }

  const openPath = useCallback(async (path) => {
    if (!path) return;
    try {
      const bytes = await invoke("read_file", { path });
      await readFile(new File([bytes], path.split("\\").pop()), path);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    if (!isTauri()) return;
    invoke("current_file")
      .then(openPath)
      .finally(() => setIsStarting(false));
    // The native drop event carries the file path, which the HTML one hides.
    const unlisten = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === "over") return;
      setIsDragging(payload.type === "enter" && payload.paths.length > 0);
      if (payload.type === "drop") openPath(payload.paths[0]);
    });
    return () => {
      unlisten.then((stop) => stop());
    };
  }, [openPath]);

  useEffect(() => {
    if (!isTauri()) return;
    getCurrentWindow().setTitle(
      fileName ? `${fileName} - Markdown Reader` : "Markdown Reader"
    );
  }, [fileName]);

  async function onPickClick() {
    if (isTauri()) openPath(await invoke("pick_file"));
    else inputRef.current?.click();
  }

  function onOpenLink(href) {
    const path = resolveLocalPath(href, filePath);
    if (path) openPath(path);
    else setError("This link cannot be opened.");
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
    setFilePath(null);
    setError("");
  }

  // Flip the Nth task checkbox in the markdown source and, in the desktop app,
  // in the file. Returns false when the source could not be updated.
  const onToggleTask = useCallback(
    (index) => {
      const next = toggleTaskByIndex(markdown, index);
      if (next === null) {
        setError("This checkbox cannot be changed here.");
        return false;
      }
      setError("");
      setMarkdown(next);
      if (filePath) {
        invoke("save_tasks", { expected: markdown, contents: next }).catch((e) => {
          setMarkdown(markdown);
          setError(String(e));
        });
      }
      return true;
    },
    [markdown, filePath]
  );

  if (isStarting) return null;

  return (
    <div
      className="relative min-h-screen"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {fileName ? (
        <Preview
          markdown={markdown}
          fileName={fileName}
          filePath={filePath}
          error={error}
          onReset={onReset}
          onToggleTask={onToggleTask}
          onOpenLink={onOpenLink}
        />
      ) : (
        <EmptyState
          error={error}
          inputRef={inputRef}
          onFile={readFile}
          onPickClick={onPickClick}
        />
      )}
      {isDragging && <DragOverlay />}
    </div>
  );
}
