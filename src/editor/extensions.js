import { Extension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Code from "@tiptap/extension-code";
import CodeBlock from "@tiptap/extension-code-block";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import { BulletList, OrderedList, TaskItem, TaskList } from "@tiptap/extension-list";
import Paragraph from "@tiptap/extension-paragraph";
import { TableCell, TableHeader, TableKit } from "@tiptap/extension-table";

// Text that would turn into a heading, list, rule or underline when read back.
function escapeLineStart(line) {
  return line
    .replace(/^(\s*)(#{1,6}|[+-])(?=\s|$)/, "$1\\$2")
    .replace(/^(\s*\d+)([.)])(?=\s|$)/, "$1\\$2")
    .replace(/^(\s*)(-{2,}|=+)(?=\s*$)/, "$1\\$2");
}

const SafeParagraph = Paragraph.extend({
  renderMarkdown: (node, helpers) =>
    helpers.renderChildren(node.content ?? []).split("\n").map(escapeLineStart).join("\n"),
});

const FencedCodeBlock = CodeBlock.extend({
  renderMarkdown(node) {
    const code = node.content?.[0]?.text ?? "";
    const longest = Math.max(2, ...(code.match(/`+/g) ?? []).map((run) => run.length));
    const fence = "`".repeat(longest + 1);
    return `${fence}${node.attrs?.language ?? ""}\n${code}\n${fence}`;
  },
});

// Bold or linked code is common in markdown; Tiptap forbids it by default.
const CombinableCode = Code.extend({ excludes: "" });

// Keeps blank lines between items when a list was written with them.
const LIST_TYPES = ["bulletList", "orderedList", "taskList"];
const LooseLists = Extension.create({
  name: "looseLists",
  addGlobalAttributes: () => [
    { types: LIST_TYPES, attributes: { loose: { default: false, rendered: false } } },
  ],
});
const withLooseItems = (List) =>
  List.extend({
    renderMarkdown: (node, helpers) =>
      helpers.renderChildren(node.content ?? [], node.attrs?.loose ? "\n\n" : "\n"),
  });

// Markdown the editor cannot represent (front matter, HTML, footnotes, ...).
// It is shown and edited as source, and written back as it is.
const RawBlock = CodeBlock.extend({
  name: "rawBlock",
  parseHTML: () => [{ tag: "pre[data-raw]", preserveWhitespace: "full", priority: 100 }],
  renderHTML: () => ["pre", { "data-raw": "" }, 0],
  renderMarkdown: (node) => node.content?.[0]?.text ?? "",
  addCommands: () => ({}),
  addInputRules: () => [],
});

// "(address "title")"; addresses with spaces or parentheses need angle brackets.
function formatTarget(address, title) {
  const target = /[\s()]/.test(address) ? `<${address}>` : address;
  return title ? `(${target} "${title.replace(/["\\]/g, "\\$&")}")` : `(${target})`;
}

const SafeLink = Link.extend({
  renderMarkdown: ({ content, attrs }, helpers) =>
    `[${helpers.renderChildren(content ?? [])}]${formatTarget(attrs.href, attrs.title)}`,
});

// A node view, so that copied images keep the path written in the file.
const LocalImage = Image.extend({
  addOptions() {
    return { ...this.parent?.(), resolveSrc: (src) => src };
  },
  renderMarkdown: ({ attrs }) =>
    `![${(attrs.alt ?? "").replace(/[[\]\\]/g, "\\$&")}]${formatTarget(attrs.src, attrs.title)}`,
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("img");
      dom.src = this.options.resolveSrc(node.attrs.src);
      dom.alt = node.attrs.alt ?? "";
      return { dom };
    };
  },
});

export const createExtensions = (resolveSrc = (src) => src) => [
  StarterKit.configure({
    bulletList: false,
    code: false,
    codeBlock: false,
    link: false,
    orderedList: false,
    paragraph: false,
    // Its extra paragraph would be the first thing Undo removes.
    trailingNode: false,
    underline: false,
  }),
  LooseLists,
  withLooseItems(BulletList),
  withLooseItems(OrderedList),
  withLooseItems(TaskList),
  CombinableCode,
  SafeParagraph,
  FencedCodeBlock,
  RawBlock,
  SafeLink.configure({ openOnClick: false }),
  LocalImage.configure({ inline: true, resolveSrc }),
  TaskItem.configure({ nested: true }),
  TableKit.configure({ tableCell: false, tableHeader: false }),
  // A markdown cell holds one line.
  TableCell.extend({ content: "paragraph" }),
  TableHeader.extend({ content: "paragraph" }),
];
