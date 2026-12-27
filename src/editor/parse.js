// Turns marked tokens into editor JSON. Anything without an exact counterpart
// throws, and the caller keeps that block as source.

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: "\u00a0" };

function decodeEntities(text) {
  return text.replace(/&(#?\w+);/g, (match, name) => {
    if (!(name in ENTITIES)) throw new Error(`Unsupported entity: ${match}`);
    return ENTITIES[name];
  });
}

const MARKS = {
  strong: () => ({ type: "bold" }),
  em: () => ({ type: "italic" }),
  del: () => ({ type: "strike" }),
  link: (token) => ({ type: "link", attrs: { href: token.href, title: token.title ?? null } }),
};

function parseInline(tokens, marks = []) {
  return tokens.flatMap((token) => {
    if (token.type in MARKS) return parseInline(token.tokens, [...marks, MARKS[token.type](token)]);
    switch (token.type) {
      case "text":
        if (token.tokens) return parseInline(token.tokens, marks);
        return { type: "text", text: decodeEntities(token.text), marks };
      case "escape":
        return { type: "text", text: token.text, marks };
      case "codespan":
        return { type: "text", text: token.text, marks: [...marks, { type: "code" }] };
      case "checkbox": // already on the task item
        return [];
      case "br":
        return { type: "hardBreak" };
      case "image":
        return {
          type: "image",
          attrs: { src: token.href, alt: token.text, title: token.title ?? null },
          marks,
        };
      default:
        throw new Error(`Unsupported inline markdown: ${token.type}`);
    }
  });
}

const paragraph = (token) => ({ type: "paragraph", content: parseInline(token.tokens) });

// Groups neighbouring items, because the editor keeps task items and plain
// items in separate lists.
export function splitList(token) {
  const groups = [];
  for (const item of token.items) {
    const last = groups.at(-1);
    if (last && last.items[0].task === item.task) {
      last.items.push(item);
      last.raw += item.raw;
    } else {
      groups.push({ ...token, items: [item], raw: item.raw });
    }
  }
  // The last item's raw text lacks the line break that ends the list.
  const length = groups.reduce((sum, group) => sum + group.raw.length, 0);
  groups.at(-1).raw += token.raw.slice(length);
  return groups;
}

function parseList(token) {
  const isTask = token.items[0].task;
  if (isTask && token.ordered) throw new Error("Unsupported ordered task list");
  const type = isTask ? "taskList" : token.ordered ? "orderedList" : "bulletList";
  const attrs = { loose: token.loose };
  if (token.ordered) attrs.start = token.start;
  const content = token.items.map((item) => {
    const blocks = parseBlocks(item.tokens);
    // Every list item starts with a paragraph in the editor.
    if (blocks[0]?.type !== "paragraph") blocks.unshift({ type: "paragraph" });
    return isTask
      ? { type: "taskItem", attrs: { checked: item.checked }, content: blocks }
      : { type: "listItem", content: blocks };
  });
  return { type, attrs, content };
}

function parseTable(token) {
  const row = (cells, type) => ({
    type: "tableRow",
    content: cells.map((cell, i) => ({
      type,
      attrs: { align: token.align[i] },
      content: [paragraph(cell)],
    })),
  });
  return {
    type: "table",
    content: [
      row(token.header, "tableHeader"),
      ...token.rows.map((cells) => row(cells, "tableCell")),
    ],
  };
}

export function parseBlocks(tokens) {
  return tokens.flatMap((token) => {
    switch (token.type) {
      case "space":
      case "checkbox": // already on the task item
        return [];
      case "paragraph":
      case "text":
        return paragraph({ tokens: token.tokens ?? [token] });
      case "heading":
        return { ...paragraph(token), type: "heading", attrs: { level: token.depth } };
      case "code":
        return {
          type: "codeBlock",
          attrs: { language: token.lang || null },
          content: token.text ? [{ type: "text", text: token.text }] : [],
        };
      case "blockquote":
        return { type: "blockquote", content: parseBlocks(token.tokens) };
      case "hr":
        return { type: "horizontalRule" };
      case "list":
        return splitList(token).map(parseList);
      case "table":
        return parseTable(token);
      default:
        throw new Error(`Unsupported markdown: ${token.type}`);
    }
  });
}
