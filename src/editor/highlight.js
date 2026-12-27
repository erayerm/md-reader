import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import hljs from "highlight.js/lib/common";

const cache = new WeakMap();

// Colored ranges of a code block, as [from, to, class] offsets into its text.
function colorRanges(node) {
  if (cache.has(node)) return cache.get(node);
  const ranges = [];
  const { language } = node.attrs;
  if (language && hljs.getLanguage(language)) {
    const { value } = hljs.highlight(node.textContent, { language, ignoreIllegals: true });
    let offset = 0;
    const walk = (parent) =>
      parent.childNodes.forEach((child) => {
        const start = offset;
        if (child.nodeType === Node.TEXT_NODE) offset += child.data.length;
        else {
          walk(child);
          ranges.push([start, offset, child.className]);
        }
      });
    walk(new DOMParser().parseFromString(`<pre>\n${value}</pre>`, "text/html").body.firstChild);
  }
  cache.set(node, ranges);
  return ranges;
}

function decorate(doc) {
  const decorations = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "codeBlock") return !node.isTextblock;
    for (const [from, to, className] of colorRanges(node))
      decorations.push(Decoration.inline(pos + 1 + from, pos + 1 + to, { class: className }));
    return false;
  });
  return DecorationSet.create(doc, decorations);
}

function codeBlockView(node, view, getPos) {
  const dom = document.createElement("div");
  dom.className = "code-block";
  const select = document.createElement("select");
  select.contentEditable = "false";
  select.ariaLabel = "Code language";
  const pre = dom.appendChild(document.createElement("pre"));
  const contentDOM = pre.appendChild(document.createElement("code"));
  dom.append(select);

  function showLanguage(language) {
    const names = new Set([...hljs.listLanguages().sort(), language ?? ""]);
    names.delete("");
    select.replaceChildren(
      new Option("Plain text", ""),
      ...[...names].map((name) => new Option(name, name))
    );
    select.value = language ?? "";
  }
  showLanguage(node.attrs.language);
  select.addEventListener("change", () => {
    view.dispatch(view.state.tr.setNodeAttribute(getPos(), "language", select.value || null));
    view.focus();
  });

  return {
    dom,
    contentDOM,
    update(next) {
      if (next.type !== node.type) return false;
      if (next.attrs.language !== node.attrs.language) showLanguage(next.attrs.language);
      node = next;
      return true;
    },
    stopEvent: (event) => event.target === select,
    ignoreMutation: (mutation) =>
      mutation.type !== "selection" && !contentDOM.contains(mutation.target),
  };
}

export const CodeHighlight = Extension.create({
  name: "codeHighlight",
  addProseMirrorPlugins: () => [
    new Plugin({
      state: {
        init: (_, { doc }) => decorate(doc),
        apply: (tr, old) => (tr.docChanged ? decorate(tr.doc) : old),
      },
      props: {
        decorations(state) {
          return this.getState(state);
        },
        nodeViews: { codeBlock: codeBlockView },
      },
    }),
  ],
});
