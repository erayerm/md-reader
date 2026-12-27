import { test } from "node:test";
import assert from "node:assert/strict";
import { getSchema } from "@tiptap/core";
import { openDocument } from "./document.js";
import { createExtensions } from "./extensions.js";

const schema = getSchema(createExtensions());

function open(markdown) {
  const source = openDocument(markdown);
  return { doc: schema.nodeFromJSON(source.content), save: source.toMarkdown };
}

const paragraph = (text) => schema.node("paragraph", null, [schema.text(text)]);

const SAMPLE = [
  "---\ntitle: x\n---\n",
  "Title\n=====\nTight **`bold code`** and <kbd>html</kbd>.\n\n\n",
  "* star\n* list\n\n",
  "- plain\n- [ ] task\n\n  ```js\n  a\n  ```\n\n",
  "| a | b |\n|:-:|---|\n| `x` | [l][ref] |\n\n",
  "<!-- note -->\n\n[ref]: https://example.com\n",
].join("");

test("an unedited file is written back exactly", () => {
  for (const markdown of [SAMPLE, SAMPLE.replaceAll("\n", "\r\n"), "", "\n\nx", "x"]) {
    const { doc, save } = open(markdown);
    assert.equal(save(doc), markdown);
  }
});

test("an edit rewrites only its own block", () => {
  const { doc, save } = open("* a\n* b\n\nold\n\n<!-- keep -->\n");
  const edited = doc.copy(doc.content.replaceChild(1, paragraph("new")));
  assert.equal(save(edited), "* a\n* b\n\nnew\n\n<!-- keep -->\n");
});

test("markdown without an exact counterpart stays as source", () => {
  const { doc } = open("---\na: 1\n---\n<div>x</div>\n\na <b>x</b>\n\nplain\n");
  const types = doc.children.map((node) => node.type.name);
  assert.deepEqual(types, ["rawBlock", "rawBlock", "rawBlock", "paragraph"]);
});

test("typed text is not read back as markdown", () => {
  const { doc, save } = open("x\n");
  for (const text of ["# a", "1. a", "- a", "---", "*a*", "<b> &amp;", "[a](b)", "```"]) {
    const edited = doc.copy(doc.content.replaceChild(0, paragraph(text)));
    const { doc: reopened } = open(save(edited));
    assert.equal(reopened.child(0).type.name, "paragraph", text);
    assert.equal(reopened.textContent, text);
  }
});

test("code containing fences survives an edit", () => {
  const { doc, save } = open("x\n");
  const code = schema.node("codeBlock", { language: "md" }, [schema.text("```\na\n```")]);
  assert.equal(
    save(doc.copy(doc.content.replaceChild(0, code))),
    "````md\n```\na\n```\n````\n"
  );
});

test("addresses with spaces and parentheses survive an edit", () => {
  for (const markdown of ['![a](<my img (1).png> "t")', "[**b** c](<my doc.md>)", '[x](y.md "t")']) {
    const { doc, save } = open(`${markdown}\n`);
    const block = doc.child(0);
    assert.equal(block.type.name, "paragraph", markdown);
    const edited = block.copy(block.content.addToEnd(schema.text(" new")));
    assert.equal(save(doc.copy(doc.content.replaceChild(0, edited))), `${markdown} new\n`);
  }
});
