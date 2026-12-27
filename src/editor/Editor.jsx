import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { Placeholder } from "@tiptap/extensions";
import { TextSelection } from "@tiptap/pm/state";
import { ArrowDown, ArrowUp, Copy, PanelBottom, PanelRight, Redo2, Trash2, Undo2 } from "lucide-react";
import AddressDialog from "./AddressDialog.jsx";
import BlockHandle from "./BlockHandle.jsx";
import {
  blockPosAt,
  deleteBlock,
  duplicateBlock,
  isItem,
  moveBlock,
  neighbourTarget,
} from "./blockOps.js";
import { findBlocks, IMAGE_ITEM, TEXT_ITEMS, turnInto } from "./blocks.js";
import { openDocument } from "./document.js";
import { createExtensions } from "./extensions.js";
import { CodeHighlight } from "./highlight.js";
import Menu from "./Menu.jsx";
import SelectionToolbar from "./SelectionToolbar.jsx";
import SlashMenu from "./SlashMenu.jsx";

// Finds a "/query" being typed right before the cursor.
function findSlash(editor) {
  const { $from, from, empty } = editor.state.selection;
  if (!empty || $from.parent.type.spec.code) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, "\n", "\n");
  const query = before.match(/(?:^|\s)\/(\S*)$/)?.[1];
  if (query === undefined) return null;
  const isInTable = editor.isActive("table");
  const items = findBlocks(query, isInTable);
  if (!items.length) return null;
  const start = from - query.length - 1;
  return {
    title: isInTable ? "Table" : "Blocks",
    items,
    start,
    end: from,
    line: editor.view.coordsAtPos(start),
    focused: 0,
  };
}

function placeholder({ editor, node, pos }) {
  if (node.type.name === "heading") return `Heading ${node.attrs.level}`;
  const parent = editor.state.doc.resolve(pos).parent.type.name;
  if (parent === "listItem") return "List";
  if (parent === "taskItem") return "To-do";
  return parent === "doc" ? "Write something, or type / for blocks" : "";
}

function step(editor, pos, direction) {
  const { tr } = editor.state;
  const target = neighbourTarget(tr.doc, pos, direction);
  if (target !== null && moveBlock(tr, pos, target)) editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
}

function change(editor, action, pos) {
  editor.view.dispatch(action(editor.state.tr, pos).scrollIntoView());
  editor.view.focus();
}

// Puts the selection in a block, so that commands apply to it.
function selectBlock(editor, pos) {
  const node = editor.state.doc.nodeAt(pos);
  return editor
    .chain()
    .focus()
    .command(({ tr }) => {
      const start = tr.doc.resolve(pos + 1);
      tr.setSelection(
        node.type.name === "blockquote"
          ? TextSelection.between(start, tr.doc.resolve(pos + node.nodeSize - 1))
          : TextSelection.near(start)
      );
      return true;
    });
}

function UndoRedo({ editor }) {
  const can = useEditorState({
    editor,
    selector: ({ editor }) => ({ undo: editor.can().undo(), redo: editor.can().redo() }),
  });
  return [
    ["undo", "Undo (Ctrl+Z)", Undo2],
    ["redo", "Redo (Ctrl+Y)", Redo2],
  ].map(([name, title, Icon]) => (
    <button
      key={name}
      type="button"
      title={title}
      aria-label={title}
      disabled={!can[name]}
      onClick={() => editor.chain().focus()[name]().run()}
      className="rounded p-1 text-[#e6e6e6] transition-colors enabled:hover:bg-[#2f2f2f] disabled:text-[#5a5a5a]"
    >
      <Icon size={16} />
    </button>
  ));
}

// `markdown` is read once; changes are reported through `onChange`.
export default function Editor({ markdown, resolveSrc, onChange, onScroll }) {
  const [source] = useState(() => openDocument(markdown));
  const [slash, setSlash] = useState(null);
  // { pos, at } for a block, { at } for the selected text.
  const [menu, setMenu] = useState(null);
  const [dialog, setDialog] = useState(null);
  const scrollerRef = useRef(null);
  // The editor's handlers are created once and read the current ones here.
  const handlers = useRef(null);

  const editor = useEditor({
    extensions: [
      ...createExtensions(resolveSrc),
      CodeHighlight,
      Placeholder.configure({ placeholder, includeChildren: true }),
    ],
    content: source.content,
    autofocus: "start",
    editorProps: {
      attributes: {
        class: "prose prose-invert max-w-none outline-none",
        "aria-label": "Markdown editor",
      },
      handleKeyDown: (view, event) => handlers.current.onKeyDown(event),
    },
    onUpdate({ editor }) {
      onChange(source.toMarkdown(editor.state.doc));
      setSlash(findSlash(editor));
    },
    onSelectionUpdate: ({ editor }) => setSlash(findSlash(editor)),
    onBlur: () => setSlash(null),
  });

  function askImage() {
    setDialog({
      title: "Image address",
      placeholder: "https://... or images/photo.png",
      onSubmit: (src) => src && editor.chain().focus().setImage({ src }).run(),
    });
  }

  function askLink() {
    setDialog({
      title: "Link address",
      placeholder: "https://... or notes.md",
      value: editor.getAttributes("link").href,
      onSubmit(href) {
        const chain = editor.chain().focus().extendMarkRange("link");
        if (href) chain.setLink({ href }).run();
        else chain.unsetLink().run();
      },
    });
  }

  function selectSlashItem({ start, end }, item) {
    setSlash(null);
    const chain = editor.chain().focus().deleteRange({ from: start, to: end });
    if (item !== IMAGE_ITEM) return turnInto(chain, item);
    chain.run();
    askImage();
  }

  function openMenuAtCursor() {
    const pos = blockPosAt(editor.state.selection);
    const { left, bottom } = editor.view.coordsAtPos(editor.state.selection.from);
    setMenu({ pos, at: { x: left, y: bottom + 6 } });
  }

  function onSlashKey(event) {
    const count = slash.items.length;
    if (event.key === "Escape") setSlash(null);
    else if (event.key === "ArrowDown") setSlash({ ...slash, focused: (slash.focused + 1) % count });
    else if (event.key === "ArrowUp")
      setSlash({ ...slash, focused: (slash.focused - 1 + count) % count });
    else if (event.key === "Enter" || event.key === "Tab")
      // After ProseMirror is done with this key.
      queueMicrotask(() => selectSlashItem(slash, slash.items[slash.focused]));
    else return false;
    return true;
  }

  function onShortcut(event) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return false;
    const pos = blockPosAt(editor.state.selection);
    const key = event.key.toLowerCase();
    if (event.shiftKey && key === "arrowup") step(editor, pos, -1);
    else if (event.shiftKey && key === "arrowdown") step(editor, pos, 1);
    else if (event.shiftKey && key === "x") editor.commands.toggleStrike();
    else if (event.shiftKey) return false;
    else if (key === "d") change(editor, duplicateBlock, pos);
    else if (key === "/") openMenuAtCursor();
    else if (key === "k" && (!editor.state.selection.empty || editor.isActive("link"))) askLink();
    else return false;
    return true;
  }

  handlers.current = {
    onKeyDown: (event) => (slash && onSlashKey(event)) || onShortcut(event),
  };

  // Adds an empty block below (or uses this one if empty) and offers the kinds.
  function addBelow(pos) {
    const { tr, schema } = editor.state;
    const node = tr.doc.nodeAt(pos);
    let textPos = pos + (isItem(node) ? 2 : 1);
    const text = isItem(node) ? node.firstChild : node;
    if (text.type.name !== "paragraph" || text.content.size || node.childCount > 1) {
      const end = pos + node.nodeSize;
      const paragraph = schema.nodes.paragraph.create();
      tr.insert(end, isItem(node) ? node.type.create(null, paragraph) : paragraph);
      textPos = end + (isItem(node) ? 2 : 1);
    }
    tr.insertText("/", textPos).setSelection(TextSelection.create(tr.doc, textPos + 1));
    editor.view.dispatch(tr.scrollIntoView());
    editor.view.focus();
  }

  function menuSections({ pos }) {
    if (pos === undefined) {
      const items = TEXT_ITEMS.map((item) => ({
        ...item,
        run: () => turnInto(editor.chain().focus(), item),
      }));
      return [{ label: "Turn into", items }];
    }
    const node = editor.state.doc.nodeAt(pos);
    const sections = [
      {
        label: "Block",
        items: [
          { label: "Move up", hint: "Ctrl+Shift+Up", Icon: ArrowUp, run: () => step(editor, pos, -1) },
          { label: "Move down", hint: "Ctrl+Shift+Down", Icon: ArrowDown, run: () => step(editor, pos, 1) },
          { label: "Duplicate", hint: "Ctrl+D", Icon: Copy, run: () => change(editor, duplicateBlock, pos) },
          { label: "Delete", Icon: Trash2, run: () => change(editor, deleteBlock, pos) },
        ],
      },
    ];
    if (node.type.name === "table") {
      const inLastCell = () =>
        editor.chain().focus(TextSelection.near(editor.state.doc.resolve(pos + node.nodeSize), -1).from);
      sections.push({
        label: "Table",
        items: [
          { label: "Add row", Icon: PanelBottom, run: () => inLastCell().addRowAfter().run() },
          { label: "Add column", Icon: PanelRight, run: () => inLastCell().addColumnAfter().run() },
        ],
      });
    } else if (!["rawBlock", "horizontalRule"].includes(node.type.name)) {
      sections.push({
        label: "Turn into",
        items: TEXT_ITEMS.map((item) => ({
          ...item,
          run: () => turnInto(selectBlock(editor, pos), item),
        })),
      });
    }
    return sections;
  }

  // A click below the last block continues the document there.
  function onMouseDown(e) {
    if (e.target !== e.currentTarget) return;
    e.preventDefault();
    const last = editor.view.dom.lastElementChild.getBoundingClientRect();
    if (e.clientY <= last.bottom) return editor.commands.focus();
    const { lastChild, content } = editor.state.doc;
    if (lastChild.type.name === "paragraph" && !lastChild.content.size) editor.commands.focus("end");
    else editor.chain().insertContentAt(content.size, { type: "paragraph" }).focus("end").run();
  }

  useEffect(() => {
    // Positions in an open menu are stale once the document changes.
    const close = () => setMenu(null);
    editor.on("update", close);
    return () => editor.off("update", close);
  }, [editor]);

  return (
    <>
      <div className="pane-title">
        Editor
        <span className="ml-auto flex gap-1">
          <UndoRedo editor={editor} />
        </span>
      </div>
      <div ref={scrollerRef} className="grow overflow-y-auto" onScroll={onScroll}>
        <div
          className="relative min-h-full cursor-text py-8 pr-8 pl-16"
          onMouseDown={onMouseDown}
        >
          <EditorContent editor={editor} />
          <BlockHandle
            editor={editor}
            scrollerRef={scrollerRef}
            openPos={menu?.pos ?? null}
            onAdd={addBelow}
            onOpenMenu={(pos, at) => setMenu({ pos, at })}
          />
        </div>
      </div>
      <SelectionToolbar editor={editor} onLink={askLink} onTurnInto={(at) => setMenu({ at })} />
      {slash && (
        <SlashMenu
          {...slash}
          onFocus={(focused) => setSlash({ ...slash, focused })}
          onSelect={(item) => selectSlashItem(slash, item)}
        />
      )}
      {menu && (
        <Menu
          label="Block options"
          at={menu.at}
          sections={menuSections(menu)}
          onClose={(isCancelled) => {
            setMenu(null);
            if (isCancelled) editor.commands.focus();
          }}
        />
      )}
      {dialog && <AddressDialog {...dialog} onClose={() => setDialog(null)} />}
    </>
  );
}
