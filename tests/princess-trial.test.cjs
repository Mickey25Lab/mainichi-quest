"use strict";
// プリンセスワールドの試作（MQ-201）：今のアプリと子どもの記録に触れないことを確かめる。
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { execFileSync } = require("node:child_process");
const { PREFIX, offline, scoped } = require("../scripts/preview/princess/storage.js");

const root = join(__dirname, "..");
const files = (dir, base = "") => readdirSync(join(dir, base), { withFileTypes:true }).flatMap((entry) => entry.isDirectory() ? files(dir, join(base, entry.name)) : [join(base, entry.name)]);

function fakeStorage(seed) {
  const map = new Map(Object.entries(seed));
  return { map, get length() { return map.size; }, key: (i) => [...map.keys()][i] ?? null, getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, String(v)), removeItem: (k) => void map.delete(k), clear: () => map.clear() };
}

test("the trial sees and clears only its own records", () => {
  const real = fakeStorage({ "mainichi-quest-profiles":"child", other:"1" });
  const trial = scoped(real);
  assert.equal(trial.length, 0);
  assert.equal(trial.getItem("mainichi-quest-profiles"), null);
  trial.setItem("mainichi-quest-profiles", "trial");
  trial.setItem("b", "2");
  assert.deepEqual([trial.key(0), trial.key(1), trial.key(2)], ["mainichi-quest-profiles", "b", null]);
  trial.removeItem("other");
  trial.clear();
  assert.equal(trial.length, 0);
  assert.deepEqual([...real.map], [["mainichi-quest-profiles", "child"], ["other", "1"]]);
});

test("the trial never talks to the cloud save", async () => {
  const sent = [], fetch = offline((input) => { sent.push(input); return Promise.resolve("ok"); });
  for (const url of ["/api/v1/me", "https://example.com/api/v1/records", new URL("https://example.com/api/v1/me"), { url:"https://example.com/api/v1/me" }]) await assert.rejects(fetch(url), TypeError);
  assert.equal(await fetch("./assets/princess/audio/bgm_top.mp3"), "ok");
  assert.deepEqual(sent, ["./assets/princess/audio/bgm_top.mp3"]);
});

test("the trial build adds its own files and changes none of the app's", async () => {
  const dist = mkdtempSync(join(tmpdir(), "princess-"));
  try {
    cpSync(join(root, "dist"), dist, { recursive:true, filter:(path) => !/dist\/(princess|assets\/princess)/.test(path) });
    const before = new Map(files(dist).map((file) => [file, readFileSync(join(dist, file))]));
    const { buildPrincess } = await import("../scripts/preview/princess/build.mjs");
    buildPrincess(dist);
    const added = [];
    for (const file of files(dist)) {
      if (before.has(file)) assert.ok(before.get(file).equals(readFileSync(join(dist, file))), file + " changed");
      else added.push(file);
    }
    assert.ok([...before.keys()].every((file) => existsSync(join(dist, file))));
    assert.deepEqual(added.filter((file) => !/^(princess(-play)?\.html$|princess\/|assets\/princess\/)/.test(file)), []);

    // 入れ物を分けるコードは、通信の失敗で抜けないよう、どのファイルより先にページへ埋め込む。
    const page = readFileSync(join(dist, "princess-play.html"), "utf8"), menu = readFileSync(join(dist, "princess.html"), "utf8");
    for (const html of [page, menu]) assert.ok(html.indexOf("root.PrincessTrial = local") > 0 && html.indexOf("root.PrincessTrial = local") < html.indexOf("<script src="));
    assert.match(readFileSync(join(dist, "princess/app.js"), "utf8"), /^if \(!window\.PrincessTrial /);
    assert.match(menu, /records\.clear\(\)/);
    assert.doesNotMatch(menu, /localStorage\.clear/);
    assert.doesNotMatch(page, /rel="manifest"/);
    // ページと app.js が読む試作のファイルは、すべてある。
    const app = readFileSync(join(dist, "princess/app.js"), "utf8");
    for (const [, path] of (page + app).matchAll(/["'(]\.\/((?:princess|assets\/princess)\/[\w./-]+\.\w+)/g)) assert.ok(existsSync(join(dist, path)), path + " is missing");
    for (const file of added.filter((name) => /^princess\/.*\.js$/.test(name))) execFileSync(process.execPath, ["--check", join(dist, file)]);
    assert.doesNotMatch(page + menu, /ロボットに|メダル|パトカー/);
  } finally { rmSync(dist, { recursive:true, force:true }); }
});

test("only a preview build makes the trial", () => {
  const source = readFileSync(join(root, "scripts/generate-preview-meta.mjs"), "utf8");
  const line = source.split("\n").find((text) => text.includes("buildPrincess("));
  assert.match(line, /^if \(metadata\.environment === "preview"\)/);
  assert.equal(PREFIX, "princess-trial:");
});
