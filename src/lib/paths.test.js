import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveLocalPath } from "./paths.js";

const FILE = "C:\\My docs\\a#b\\readme.md";

test("resolves relative links next to the file", () => {
  assert.equal(resolveLocalPath("img/a%20b.png", FILE), "C:\\My docs\\a#b\\img\\a b.png");
  assert.equal(resolveLocalPath("../other.md#part", FILE), "C:\\My docs\\other.md");
  assert.equal(
    resolveLocalPath("x.png", "\\\\server\\share\\readme.md"),
    "\\\\server\\share\\x.png"
  );
});

test("rejects remote, foreign and malformed targets", () => {
  for (const href of [
    "https://example.com/a.png",
    "data:image/png;base64,AA",
    "//evil/share/a.png",
    "/////evil/share/a.png",
    "file://///evil/share/a.png",
    "100%.png",
  ]) {
    assert.equal(resolveLocalPath(href, FILE), null, href);
  }
});
