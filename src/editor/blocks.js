import {
  AlignLeft,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Image,
  List,
  ListOrdered,
  ListTodo,
  Minus,
  PanelBottom,
  PanelRight,
  Quote,
  Table,
  Trash2,
} from "lucide-react";
import { blockPosAt, extractItem, isItem } from "./blockOps.js";

// `hint` is the markdown that does the same while typing.
const item = (label, hint, Icon, keywords, run) => ({ label, hint, Icon, keywords, run });

const heading = (level) => (chain) => chain.toggleHeading({ level }).run();

// Kinds a block of text can be turned into.
export const TEXT_ITEMS = [
  item("Text", "", AlignLeft, "paragraph plain", (chain) => chain.setParagraph().run()),
  item("Heading 1", "#", Heading1, "h1 title", heading(1)),
  item("Heading 2", "##", Heading2, "h2", heading(2)),
  item("Heading 3", "###", Heading3, "h3", heading(3)),
  item("Bulleted list", "-", List, "ul", (chain) => chain.toggleBulletList().run()),
  item("Numbered list", "1.", ListOrdered, "ol ordered", (chain) => chain.toggleOrderedList().run()),
  item("To-do list", "[ ]", ListTodo, "task checkbox todo", (chain) => chain.toggleTaskList().run()),
  item("Quote", ">", Quote, "blockquote", (chain) => chain.toggleBlockquote().run()),
  item("Code", "```", Code, "codeblock snippet", (chain) => chain.toggleCodeBlock().run()),
];

export const IMAGE_ITEM = item("Image", "", Image, "picture photo");

const BLOCK_ITEMS = [
  ...TEXT_ITEMS,
  item("Table", "", Table, "grid", (chain) => chain.insertTable({ rows: 3, cols: 3 }).run()),
  item("Divider", "---", Minus, "hr rule line", (chain) => chain.setHorizontalRule().run()),
  IMAGE_ITEM,
];

const TABLE_ITEMS = [
  item("Add row below", "", PanelBottom, "insert", (chain) => chain.addRowAfter().run()),
  item("Add column right", "", PanelRight, "insert", (chain) => chain.addColumnAfter().run()),
  item("Delete row", "", Trash2, "remove", (chain) => chain.deleteRow().run()),
  item("Delete column", "", Trash2, "remove", (chain) => chain.deleteColumn().run()),
  item("Delete table", "", Trash2, "remove", (chain) => chain.deleteTable().run()),
];

export function findBlocks(query, isInTable) {
  const needle = query.toLowerCase();
  return (isInTable ? TABLE_ITEMS : BLOCK_ITEMS).filter(({ label, keywords }) =>
    `${label} ${keywords}`.toLowerCase().includes(needle)
  );
}

// Runs an item on plain text: lists and quotes do not change kind in place.
export function turnInto(chain, item) {
  if (TABLE_ITEMS.includes(item)) return item.run(chain);
  return item.run(
    chain
      .command(({ tr }) => {
        const { $from, $to } = tr.selection;
        const pos = blockPosAt(tr.selection);
        const node = tr.doc.nodeAt(pos);
        if (node && isItem(node) && $from.sameParent($to)) extractItem(tr, pos);
        return true;
      })
      .clearNodes()
  );
}
