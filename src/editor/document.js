import { getSchema } from "@tiptap/core";
import { MarkdownManager } from "@tiptap/markdown";
import { Marked } from "marked";
import { createExtensions } from "./extensions.js";
import { parseBlocks, splitList } from "./parse.js";

const extensions = createExtensions();
const schema = getSchema(extensions);
const manager = new MarkdownManager({ extensions, marked: new Marked() });
const marked = new Marked();

const FRONT_MATTER = /^---\n[\s\S]*?\n---[ \t]*(?:\n|$)/;

function serialize(node) {
  const text = manager.serialize({ type: "doc", content: [node] }).replace(/^\n+|\n+$/g, "");
  if (text.includes("`")) return text;
  // Bare addresses come back as [address](address).
  return text.replace(/\[(https?:[^\]\s]+)\]\((\S+?)\)(?!\w)/g, (match, label, href) =>
    label.replace(/\\(.)/g, "$1") === href ? href : match
  );
}

// Ignores what a rewrite may change without changing the meaning: paragraph
// tags inside loose lists, and white space outside code blocks.
const normalizeHtml = (html) =>
  html
    .replace(/<\/p>\s*<p>/g, "\n\n")
    .replace(/<\/?p>/g, "")
    .split(/(<pre>[\s\S]*?<\/pre>)/)
    .map((part, i) =>
      i % 2
        ? part
        : part
            .replace(/[ \t]*\n[ \t]*/g, "\n")
            .replace(/>\n+/g, ">")
            .replace(/\n+</g, "<")
            .trim()
    )
    .join("");

const rawNode = (text) =>
  schema.node("rawBlock", null, text ? [schema.text(text)] : []);

// The editor node for one block, or its source if writing the node back would
// not give the same document.
function toNode(text, token) {
  try {
    const [json, ...rest] = parseBlocks([token]);
    if (!json || rest.length) return rawNode(text);
    const node = schema.nodeFromJSON(json);
    node.check();
    const before = normalizeHtml(marked.parser([token]));
    const after = normalizeHtml(marked.parse(serialize(node.toJSON())));
    return before === after ? node : rawNode(text);
  } catch {
    return rawNode(text);
  }
}

// Splits markdown into editor blocks and remembers the source of each one, so
// that saving rewrites only the blocks that were edited.
export function openDocument(markdown) {
  const eol = markdown.includes("\r\n") ? "\r\n" : "\n";
  const source = markdown.replace(/\r\n?/g, "\n");
  const frontMatter = source.match(FRONT_MATTER)?.[0] ?? "";
  const blocks = [];
  let lead = "";

  function add(raw, createNode) {
    const text = raw.replace(/\n+$/, "");
    const gap = raw.slice(text.length);
    blocks.push({ index: blocks.length, text, gap, node: createNode(text) });
  }

  if (frontMatter) add(frontMatter, rawNode);
  for (const token of marked.lexer(source.slice(frontMatter.length))) {
    if (token.type === "space") {
      if (blocks.length) blocks.at(-1).gap += token.raw;
      else lead += token.raw;
      continue;
    }
    for (const part of token.type === "list" ? splitList(token) : [token]) {
      add(part.raw, (text) => toNode(text, part));
    }
  }

  const keyOf = (node) => JSON.stringify(node.toJSON());
  const originals = Map.groupBy(blocks, (block) => keyOf(block.node));
  // Unchanged nodes keep their identity between edits.
  const seen = new WeakMap();

  function candidates(node) {
    if (!seen.has(node)) {
      const isEmpty = node.type.name === "paragraph" && node.content.size === 0;
      seen.set(
        node,
        originals.get(keyOf(node)) ?? [{ text: isEmpty ? "" : serialize(node.toJSON()) }]
      );
    }
    return seen.get(node);
  }

  // shortcut: two neighbouring lists of the same kind merge once one is edited,
  // add a comment between them if that ever matters.
  function toMarkdown(doc) {
    let result = "";
    let previous = null;
    doc.forEach((node) => {
      const options = candidates(node);
      const next = previous ? previous.index + 1 : 0;
      const block = options.find((option) => option.index === next) ?? options[0];
      if (!block.text) return;
      const isInPlace = block.index === next;
      if (previous) result += isInPlace ? previous.gap : "\n\n";
      else if (isInPlace) result += lead;
      result += block.text;
      previous = block;
    });
    if (previous) result += previous.index === blocks.length - 1 ? previous.gap : "\n";
    return result.replaceAll("\n", eol);
  }

  const content = {
    type: "doc",
    content: blocks.length ? blocks.map((block) => block.node.toJSON()) : [{ type: "paragraph" }],
  };
  return { content, toMarkdown };
}
