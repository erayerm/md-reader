import assert from "node:assert/strict";
import { test } from "node:test";
import { getSchema } from "@tiptap/core";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import {
  blockPosAt,
  deleteBlock,
  duplicateBlock,
  extractItem,
  listBlocks,
  moveBlock,
  neighbourTarget,
} from "./blockOps.js";
import { openDocument } from "./document.js";
import { createExtensions } from "./extensions.js";

const schema = getSchema(createExtensions());
const ownText = ({ node }) => (node.isTextblock ? node : node.firstChild).textContent;

function run(markdown, change) {
  const { content, toMarkdown } = openDocument(markdown);
  const { tr } = EditorState.create({ doc: schema.nodeFromJSON(content) });
  const find = (text) => listBlocks(tr.doc).find((block) => ownText(block) === text);
  change(tr, find);
  tr.doc.check();
  return toMarkdown(tr.doc);
}
const before = (block) => block.pos;
const after = (block) => block.pos + block.node.nodeSize;

test("moves blocks without rewriting them", () => {
  const md = "# A\n\n* x\n* y\n\nB  \nb\n\nC\n";
  assert.equal(
    run(md, (tr, find) => moveBlock(tr, find("C").pos, before(find("A")))),
    "C\n\n# A\n\n* x\n* y\n\nB  \nb\n"
  );
});

test("moves list items within, between and out of lists", () => {
  const md = "- a\n- b\n  - c\n\ntext\n\n- [x] d\n";
  const move = (from, to) => run(md, (tr, find) => moveBlock(tr, find(from).pos, to(find)));
  assert.equal(move("a", (f) => after(f("b"))), "- b\n  - c\n- a\n\ntext\n\n- [x] d\n");
  assert.equal(move("c", (f) => before(f("a"))), "- c\n- a\n- b\n\ntext\n\n- [x] d\n");
  assert.equal(move("a", (f) => after(f("d"))), "- b\n  - c\n\ntext\n\n- [x] d\n- [ ] a\n");
  assert.equal(move("d", (f) => before(f("text"))), "- a\n- b\n  - c\n\n- [x] d\n\ntext\n");
  // A block next to itself, or an item into itself, stays.
  assert.equal(move("b", (f) => after(f("c"))), md);
});

test("joins the lists that a removed block kept apart", () => {
  assert.equal(run("- a\n\ntext\n\n- b\n", (tr, f) => deleteBlock(tr, f("text").pos)), "- a\n- b\n");
  assert.equal(run("only\n", (tr, f) => deleteBlock(tr, f("only").pos)), "");
});

test("duplicates a block", () => {
  assert.equal(run("a\n\nb\n", (tr, f) => duplicateBlock(tr, f("a").pos)), "a\n\na\n\nb\n");
});

test("steps up and down, leaving a list at its edge", () => {
  const step = (md, text, direction) =>
    run(md, (tr, f) => {
      const { pos } = f(text);
      const target = neighbourTarget(tr.doc, pos, direction);
      if (target !== null) moveBlock(tr, pos, target);
    });
  assert.equal(step("a\n\nb\n", "b", -1), "b\n\na\n");
  assert.equal(step("a\n\nb\n", "a", -1), "a\n\nb\n");
  assert.equal(step("t\n\n- a\n- b\n", "a", -1), "- a\n\nt\n\n- b\n");
  assert.equal(step("- a\n  - b\n- c\n", "b", 1), "- a\n- b\n- c\n");
});

test("takes an item with children out of its list", () => {
  assert.equal(
    run("- a\n- b\n  - c\n- d\n", (tr, f) => extractItem(tr, f("b").pos)),
    "- a\n\nb\n\n- c\n- d\n"
  );
});

test("finds the block around the cursor", () => {
  run("- a\n  - b\n\n> q\n", (tr, f) => {
    for (const text of ["a", "b", "q"]) {
      const { pos } = f(text);
      const selection = TextSelection.near(tr.doc.resolve(pos + 1));
      assert.equal(blockPosAt(selection), pos, text);
    }
  });
});
