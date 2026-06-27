import { marked } from "marked";
import DOMPurify from "dompurify";

// Converts markdown text into safe HTML (GFM enabled, XSS sanitized).
export function renderMarkdown(text) {
  const html = marked.parse(text, { gfm: true, breaks: true });
  return DOMPurify.sanitize(html);
}
