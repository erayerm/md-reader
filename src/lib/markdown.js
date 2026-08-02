import { marked } from "marked";
import DOMPurify from "dompurify";

// Converts markdown text into safe HTML (GFM enabled, XSS sanitized).
export function renderMarkdown(text) {
  const html = marked.parse(text, { gfm: true, breaks: true });
  return DOMPurify.sanitize(html);
}

// Matches a GFM task list marker at the start of a list item, e.g. "- [ ]" / "1. [x]".
const TASK_RE = /^(\s*(?:[-*+]|\d+[.)])\s+)\[([ xX])\]/;
// Matches the start of a fenced code block (``` or ~~~).
const FENCE_RE = /^\s*(?:```|~~~)/;

// Toggles the Nth task list checkbox in the source, counting only real task
// items (skipping look-alike lines inside fenced code blocks) so the index
// stays aligned with the checkboxes marked renders in document order.
export function toggleTaskByIndex(text, targetIndex) {
  const lines = text.split("\n");
  let inFence = false;
  let index = -1;
  for (let i = 0; i < lines.length; i++) {
    if (FENCE_RE.test(lines[i])) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = lines[i].match(TASK_RE);
    if (!match) continue;
    index += 1;
    if (index === targetIndex) {
      const next = match[2] === " " ? "x" : " ";
      lines[i] = lines[i].replace(TASK_RE, `$1[${next}]`);
      break;
    }
  }
  return lines.join("\n");
}
