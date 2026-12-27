import {
  lazy,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import hljs from "highlight.js/lib/common";
import { Check, ChevronDown, Eye, FilePlus, FileText, FolderOpen, Pencil, Save, SaveAll } from "lucide-react";
import { convertFileSrc, invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import Menu from "./editor/Menu.jsx";
import { renderMarkdown, toggleTaskByIndex } from "./lib/markdown.js";
import { resolveLocalPath } from "./lib/paths.js";

// Loaded on first use so that opening a file to read stays fast.
const Editor = lazy(() => import("./editor/Editor.jsx"));

const APP_NAME = "Markdown Viewer & Editor";

function isMarkdown(name) {
  return /\.(md|markdown)$/i.test(name);
}

function localImageSrc(src, filePath) {
  const path = filePath && resolveLocalPath(src, filePath);
  return path ? convertFileSrc(path) : src;
}

async function confirmAction(message, action) {
  return isTauri() ? invoke("confirm", { message, action }) : window.confirm(message);
}

function download(name, text) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

const Logo = ({ className = "" }) => (
  <img src="/favicon.svg" alt="" draggable={false} className={`h-8 w-8 shrink-0 ${className}`} />
);

function EmptyState({ error, children }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#191919]">
      <Logo className="absolute top-3 left-4" />
      <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-[#3a3a3a] bg-[#202020] p-12">
        <FileText className="h-16 w-16 text-[#6b6b6b]" strokeWidth={1.5} />
        <p className="text-lg font-medium text-[#e6e6e6]">
          Drag a markdown file here
        </p>
        <p className="text-sm text-[#6b6b6b]">.md or .markdown</p>
        <div className="mt-2 flex gap-2">{children}</div>
        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>
    </div>
  );
}

function Button({ Icon, isPrimary, className = "", children, ...props }) {
  return (
    <button
      type="button"
      className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
        isPrimary
          ? "bg-[#2383e2] text-white hover:bg-[#1a6fc4]"
          : "bg-[#2f2f2f] text-[#e6e6e6] enabled:hover:bg-[#3a3a3a] disabled:text-[#8a8a8a]"
      } ${className}`}
      {...props}
    >
      <Icon size={16} />
      <span className="max-md:sr-only">{children}</span>
    </button>
  );
}

function Header({ fileName, isDirty, error, children }) {
  return (
    <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-[#2f2f2f] bg-[#191919] px-4 py-3">
      <Logo />
      <span className="truncate font-medium text-[#e6e6e6]">{fileName}</span>
      {isDirty && (
        <span
          role="img"
          aria-label="Unsaved changes"
          title="Unsaved changes"
          className="h-2 w-2 shrink-0 rounded-full bg-[#e6e6e6]"
        />
      )}
      <p role="alert" className="ml-auto text-sm text-red-400">
        {error}
      </p>
      {children}
    </header>
  );
}

// Without `onToggleTask` the checkboxes are read-only.
function Preview({ markdown, filePath, onToggleTask, onOpenLink }) {
  const articleRef = useRef(null);
  // A new object would make React write the HTML again, without the changes the
  // effects below make to it.
  const html = useMemo(() => ({ __html: renderMarkdown(markdown) }), [markdown]);

  useEffect(() => {
    const article = articleRef.current;
    if (!article) return;

    article.querySelectorAll("pre code").forEach((block) => {
      hljs.highlightElement(block);
    });

    if (!onToggleTask) return;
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
      img.src = localImageSrc(img.getAttribute("src"), filePath);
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
    <article
      ref={articleRef}
      className="prose prose-invert max-w-none"
      onClick={onLinkClick}
      dangerouslySetInnerHTML={html}
    />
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
  // Edited markdown while the editor is open; `markdown` stays as last saved.
  const [draft, setDraft] = useState(null);
  const previewed = useDeferredValue(draft);
  const isDirty = draft !== null && draft !== markdown;
  const isDirtyRef = useRef(false);
  isDirtyRef.current = isDirty;
  const isSaving = useRef(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef(null);
  const previewRef = useRef(null);
  const saveMenuButtonRef = useRef(null);
  // Where the menu next to "Save" is open.
  const [saveMenuAt, setSaveMenuAt] = useState(null);
  const closeSaveMenu = useCallback((isCancelled) => {
    setSaveMenuAt(null);
    if (isCancelled) saveMenuButtonRef.current?.focus();
  }, []);
  // A new document that has no file yet.
  const [isUntitled, setIsUntitled] = useState(false);
  // Changes with the document, so that the editor starts over.
  const [documentId, setDocumentId] = useState(0);

  function showDocument(text, name, path, isNew = false) {
    setMarkdown(text);
    setFileName(name);
    setFilePath(path);
    setIsUntitled(isNew);
    setDraft(isNew ? text : null);
    setDocumentId((id) => id + 1);
    window.scrollTo(0, 0);
  }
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
      showDocument(reader.result, file.name, path);
    };
    reader.onerror = () => setError("Could not read the file.");
    reader.readAsText(file);
    return new Promise((resolve) => {
      reader.onloadend = resolve;
    });
  }

  const canDiscard = useCallback(
    async () =>
      !isDirtyRef.current || confirmAction("Discard your unsaved changes?", "Discard"),
    []
  );

  async function onFile(file) {
    if (file && (await canDiscard())) readFile(file);
  }

  const openPath = useCallback(async (path) => {
    if (!path || !(await canDiscard())) return;
    try {
      const bytes = await invoke("read_file", { path });
      await readFile(new File([bytes], path.split("\\").pop()), path);
    } catch (e) {
      setError(String(e));
    }
  }, [canDiscard]);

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
      fileName ? `${fileName} - ${APP_NAME}` : APP_NAME
    );
  }, [fileName]);

  // Ask before a close or reload throws edits away.
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    const unlisten =
      isTauri() &&
      getCurrentWindow().onCloseRequested(async (e) => {
        if (!(await canDiscard())) e.preventDefault();
      });
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      if (unlisten) unlisten.then((stop) => stop());
    };
  }, [isDirty, canDiscard]);

  // Resolves to false when the file no longer holds `expected`.
  const saveFile = useCallback(
    (expected, contents, overwrite = false) =>
      invoke("save_file", { path: filePath, expected, contents, overwrite }),
    [filePath]
  );

  async function onEdit() {
    setError("");
    if (filePath) {
      try {
        // Saving it unchanged tells now, not after an hour of typing, whether
        // the file can be written and is still the one on screen.
        if (!(await saveFile(markdown, markdown))) {
          await openPath(filePath);
          setError("The file had changed on disk and was reloaded. Press Edit again.");
          return;
        }
      } catch (e) {
        setError(String(e));
        return;
      }
    }
    setDraft(markdown);
  }

  async function onSave() {
    if (isUntitled) return onSaveAs();
    if (!isDirty) return true;
    if (isSaving.current) return false;
    isSaving.current = true;
    setError("");
    try {
      if (!filePath) download(fileName, draft);
      else if (
        !(await saveFile(markdown, draft)) &&
        !(
          (await confirmAction(
            "The file changed on disk since you opened it. Replace it with your version?",
            "Replace"
          )) && (await saveFile(markdown, draft, true))
        )
      )
        return false;
      setMarkdown(draft);
      return true;
    } catch (e) {
      setError(String(e));
      return false;
    } finally {
      isSaving.current = false;
    }
  }

  async function onSaveAs() {
    if (isSaving.current) return false;
    isSaving.current = true;
    setError("");
    try {
      if (isTauri()) {
        const path = await invoke("save_file_as", {
          name: fileName,
          folderOf: filePath,
          contents: draft,
        });
        if (!path) return false;
        setFileName(path.split("\\").pop());
        setFilePath(path);
      } else {
        const name = window.prompt("File name:", fileName)?.trim();
        if (!name) return false;
        const fullName = isMarkdown(name) ? name : `${name}.md`;
        download(fullName, draft);
        setFileName(fullName);
      }
      setIsUntitled(false);
      setMarkdown(draft);
      return true;
    } catch (e) {
      setError(String(e));
      return false;
    } finally {
      isSaving.current = false;
    }
  }

  async function onDone() {
    if (!isDirty || (await onSave())) setDraft(null);
  }

  async function onNew() {
    if (!(await canDiscard())) return;
    setError("");
    showDocument("", "Untitled.md", null, true);
  }

  function onKeyDown(e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || document.querySelector("dialog[open]")) return;
    const isEditing = draft !== null;
    const action = {
      s: () => isEditing && (e.shiftKey ? onSaveAs() : onSave()),
      n: !e.shiftKey && onNew,
      o: !e.shiftKey && onOpen,
    }[e.key.toLowerCase()];
    if (!action) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) action();
  }
  const onKeyDownRef = useRef(null);
  onKeyDownRef.current = onKeyDown;
  useEffect(() => {
    // Before the editor, and also when nothing has the focus.
    const listener = (e) => onKeyDownRef.current(e);
    window.addEventListener("keydown", listener, true);
    return () => window.removeEventListener("keydown", listener, true);
  }, []);

  // The editor keeps this function, while "Save as" can change the path.
  const filePathRef = useRef(null);
  filePathRef.current = filePath;
  const resolveSrc = useCallback((src) => localImageSrc(src, filePathRef.current), []);

  // Keeps the preview at about the same place as the text being edited.
  function onEditorScroll({ currentTarget: { scrollTop, scrollHeight, clientHeight } }) {
    const preview = previewRef.current;
    const progress = scrollTop / Math.max(1, scrollHeight - clientHeight);
    preview.scrollTop = progress * (preview.scrollHeight - preview.clientHeight);
  }

  async function onOpen() {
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
    onFile(e.dataTransfer.files[0]);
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
        const undo = (reason) => {
          setMarkdown(markdown);
          setError(String(reason));
        };
        saveFile(markdown, next).then(
          (saved) => saved || undo("Not saved: the file changed on disk. Open it again."),
          undo
        );
      }
      return true;
    },
    [markdown, filePath, saveFile]
  );

  if (isStarting) return null;

  const fileButtons = (
    <>
      <Button Icon={FilePlus} onClick={onNew} title="Ctrl+N">
        New file
      </Button>
      <Button Icon={FolderOpen} onClick={onOpen} title="Ctrl+O">
        Open file
      </Button>
    </>
  );

  return (
    <div
      className="relative min-h-screen"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".md,.markdown"
        className="hidden"
        onChange={(e) => {
          onFile(e.target.files[0]);
          // Lets the same file be chosen again.
          e.target.value = "";
        }}
      />
      {fileName ? (
        <>
          <Header fileName={fileName} isDirty={isDirty} error={error}>
            {fileButtons}
            {draft === null ? (
              <Button Icon={Pencil} isPrimary onClick={onEdit}>
                Edit
              </Button>
            ) : (
              <>
                <div className="flex shrink-0 gap-px">
                  <Button
                    Icon={Save}
                    onClick={onSave}
                    disabled={!isDirty && !isUntitled}
                    title="Ctrl+S"
                    className="rounded-r-none"
                  >
                    Save
                  </Button>
                  <button
                    ref={saveMenuButtonRef}
                    type="button"
                    title="More ways to save"
                    aria-label="More ways to save"
                    aria-haspopup="menu"
                    aria-expanded={saveMenuAt !== null}
                    onClick={(e) => {
                      const { left, bottom } = e.currentTarget.parentElement.getBoundingClientRect();
                      setSaveMenuAt(saveMenuAt ? null : { x: left, y: bottom + 6 });
                    }}
                    className="rounded-r-lg bg-[#2f2f2f] px-1.5 text-[#e6e6e6] transition-colors hover:bg-[#3a3a3a] aria-expanded:bg-[#3a3a3a]"
                  >
                    <ChevronDown size={16} />
                  </button>
                </div>
                <Button Icon={Check} isPrimary onClick={onDone} title="Save and go back to reading">
                  Done
                </Button>
              </>
            )}
          </Header>
          {saveMenuAt && (
            <Menu
              label="More ways to save"
              at={saveMenuAt}
              sections={[
                {
                  label: "Save",
                  items: [
                    { label: "Save as...", hint: "Ctrl+Shift+S", Icon: SaveAll, run: onSaveAs },
                  ],
                },
              ]}
              onClose={closeSaveMenu}
            />
          )}
          {draft === null ? (
            <main className="mx-auto max-w-3xl px-4 py-8">
              <Preview
                markdown={markdown}
                filePath={filePath}
                onToggleTask={onToggleTask}
                onOpenLink={onOpenLink}
              />
            </main>
          ) : (
            <main className="grid h-[calc(100vh-57px)] md:grid-cols-2">
              <section aria-label="Editor" className="flex min-h-0 min-w-0 flex-col">
                <Suspense>
                  <Editor
                    key={documentId}
                    markdown={markdown}
                    resolveSrc={resolveSrc}
                    onChange={setDraft}
                    onScroll={onEditorScroll}
                  />
                </Suspense>
              </section>
              <section
                aria-label="Preview, read-only"
                className="hidden min-h-0 min-w-0 flex-col border-l border-[#3a3a3a] bg-[#121212] md:flex"
              >
                <div className="pane-title">
                  <Eye size={14} /> Preview
                  <span className="ml-auto">Read-only</span>
                </div>
                <div ref={previewRef} className="grow cursor-default overflow-y-auto px-8 py-8">
                  <Preview
                    markdown={previewed ?? draft}
                    filePath={filePath}
                    onOpenLink={onOpenLink}
                  />
                </div>
              </section>
            </main>
          )}
        </>
      ) : (
        <EmptyState error={error}>{fileButtons}</EmptyState>
      )}
      {isDragging && <DragOverlay />}
    </div>
  );
}
