// Resolves a relative link or image inside a markdown file to a Windows path.
// Returns null when it leaves the file's own drive or network server, so a
// document cannot make the app contact another machine.
export function resolveLocalPath(href, filePath) {
  const parts = filePath.split("\\");
  const root = filePath.startsWith("\\\\") ? `//${parts[2]}/` : `${parts[0]}/`;
  try {
    const base = `file:///${parts.map(encodeURIComponent).join("/")}`;
    const url = new URL(href, base);
    if (url.protocol !== "file:" || url.host) return null;
    const path = decodeURIComponent(url.pathname).slice(1);
    return path.startsWith(root) ? path.replaceAll("/", "\\") : null;
  } catch {
    return null;
  }
}
