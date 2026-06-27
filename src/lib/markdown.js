import { marked } from "marked";
import DOMPurify from "dompurify";

// Markdown metnini güvenli HTML'e çevirir (GFM açık, XSS temizlenmiş).
export function renderMarkdown(text) {
  const html = marked.parse(text, { gfm: true, breaks: true });
  return DOMPurify.sanitize(html);
}
