import { useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { Bold, ChevronDown, Code, Italic, Link2, Strikethrough } from "lucide-react";

const BUTTONS = [
  ["bold", "Bold (Ctrl+B)", Bold, (editor) => editor.chain().focus().toggleBold().run()],
  ["italic", "Italic (Ctrl+I)", Italic, (editor) => editor.chain().focus().toggleItalic().run()],
  ["strike", "Strikethrough (Ctrl+Shift+X)", Strikethrough, (editor) => editor.chain().focus().toggleStrike().run()],
  ["code", "Code (Ctrl+E)", Code, (editor) => editor.chain().focus().toggleCode().run()],
];
const NAMES = [...BUTTONS.map(([name]) => name), "link"];

const hasTextSelection = ({ state }) =>
  !state.selection.empty &&
  state.selection.$from.parent.isTextblock &&
  !state.selection.$from.parent.type.spec.code;

const OPTIONS = { placement: "top", offset: 8, flip: { padding: 8 }, shift: { padding: 8 } };

export default function SelectionToolbar({ editor, onLink, onTurnInto }) {
  const active = useEditorState({
    editor,
    selector: ({ editor }) => NAMES.map((name) => editor.isActive(name)),
  });
  const button = (isActive) =>
    `flex items-center gap-1 rounded p-1.5 text-sm text-[#e6e6e6] transition-colors hover:bg-[#3a3a3a] ${
      isActive ? "bg-[#4a4a4a]" : ""
    }`;

  return (
    <BubbleMenu
      editor={editor}
      shouldShow={hasTextSelection}
      options={OPTIONS}
      className="z-40 flex gap-0.5 rounded-lg border border-[#3a3a3a] bg-[#252525] p-1 shadow-xl"
      onMouseDown={(e) => e.preventDefault()}
    >
      <button
        type="button"
        aria-haspopup="menu"
        className={`${button(false)} px-2`}
        onClick={(e) => {
          const { left, bottom } = e.currentTarget.getBoundingClientRect();
          onTurnInto({ x: left, y: bottom + 6 });
        }}
      >
        Turn into <ChevronDown size={14} />
      </button>
      {BUTTONS.map(([name, title, Icon, run], i) => (
        <button
          key={name}
          type="button"
          title={title}
          aria-label={title}
          aria-pressed={active[i]}
          onClick={() => run(editor)}
          className={button(active[i])}
        >
          <Icon size={16} />
        </button>
      ))}
      <button
        type="button"
        title="Link (Ctrl+K)"
        aria-label="Link (Ctrl+K)"
        aria-pressed={active.at(-1)}
        onClick={onLink}
        className={button(active.at(-1))}
      >
        <Link2 size={16} />
      </button>
    </BubbleMenu>
  );
}
