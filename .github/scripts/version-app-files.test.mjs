import assert from "node:assert/strict";
import { test } from "node:test";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { versionAppFiles } from "./version-app-files.mjs";

function copyApp(t) {
  const root = mkdtempSync(join(tmpdir(), "mq-version-files-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "scripts"));
  for (const name of ["index.html", "app.js", "styles.css", "scripts"]) cpSync(join("dist", name), join(root, name), { recursive: true });
  return root;
}
const read = (root, name) => readFileSync(join(root, name), "utf8");
const versionOf = (text, name) => text.match(new RegExp(`\\./${name.replaceAll(".", "\\.")}\\?v=([0-9a-f]{12})["']`))?.[1];

test("画面とプログラムが読む js と css のすべてに番号が付く", (t) => {
  const root = copyApp(t);
  assert.ok(versionAppFiles(root) > 30);
  const files = ["index.html", "app.js", ...readdirSync(join(root, "scripts")).filter((name) => name.endsWith(".js")).map((name) => `scripts/${name}`)];
  for (const file of files) assert.doesNotMatch(read(root, file), /(?<!require\()["'(]\.\/(?:scripts\/)?[\w.-]+\.(?:js|css)["']/, file);
  // 先読みと、実際に使う styles.css は、同じアドレスでなければ2回読んでしまう。
  assert.equal(new Set([...read(root, "index.html").matchAll(/\.\/styles\.css[^"]*/g)].map(([address]) => address)).size, 1);
});

test("中身が変わったファイルだけ番号が変わり、後から読むファイルの変更も届く", (t) => {
  const before = copyApp(t), after = copyApp(t);
  writeFileSync(join(after, "styles.css"), read(after, "styles.css") + "\n");
  writeFileSync(join(after, "scripts/character-info.js"), read(after, "scripts/character-info.js") + "\n");
  versionAppFiles(before); versionAppFiles(after);
  const [old, now] = [before, after].map((root) => read(root, "index.html"));
  assert.notEqual(versionOf(old, "styles.css"), versionOf(now, "styles.css"));
  assert.notEqual(versionOf(old, "app.js"), versionOf(now, "app.js"), "app.js は character-info.js の番号を持つ");
  assert.equal(versionOf(old, "scripts/level-system.js"), versionOf(now, "scripts/level-system.js"));
});

test("ないファイルを呼び出していたら、公開を止める", (t) => {
  const root = copyApp(t);
  writeFileSync(join(root, "index.html"), '<script src="./scripts/nothing.js"></script>');
  assert.throws(() => versionAppFiles(root), /nothing\.js/);
});
