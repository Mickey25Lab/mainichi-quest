const test = require("node:test");
const assert = require("node:assert/strict");
const { loadModeSelect, shownModes } = require("./mode-select-helper.cjs");
const fs = require("node:fs");
const path = require("node:path");

const { loadWordPage } = require("./word-page-helper.cjs");

// Layout rules the word script carries as text (checked as text at the end of this file).
const source = fs.readFileSync(path.resolve(__dirname, "../dist/scripts/phonics-words.js"), "utf8");

// MQ-155: the real word scripts run on the stand-in page of tests/word-page-helper.cjs.
// The five-word mode, started the way the app starts it.
function fiveWords() {
  const page = loadWordPage();
  page.words.start({ onComplete() {}, onQuit() {} });
  return page;
}

test("Part 1 uses 12 distinct nouns, never MEN", () => {
  const words = loadWordPage().vocabulary("part1").map((entry) => entry.word);
  assert.equal(words.length, 12);
  assert.equal(new Set(words).size, 12);
  assert.ok(words.includes("MAN"));
  assert.ok(!words.includes("MEN"));
  assert.ok(!words.includes("TOP"));
});

test("existing five-word mode still begins with per-letter next button", () => {
  const page = fiveWords();
  assert.equal(page.get("phonics-words-progress-count").textContent, "1 / 5");
  assert.equal(page.get("phonics-words-action").textContent, "つぎへ");
});

test("the five-word mode uses fixed pitch 1.2 and has no selector", () => {
  const page = fiveWords();
  const letters = page.get("phonics-words-letters").children.length;
  for (let i=0; i<letters; ++i) page.get("phonics-words-action").click();
  assert.equal(page.spoken.length, 1, "the word starts inside the tap");
  assert.equal(page.spoken[0].pitch, 1.2);
  // Nothing on the page lets the child change the pitch.
  assert.equal(page.has("phonics-words-pitch-control"), false);
});

test("all 52 alphabet letters are drawn in one font that ships with the app", () => {
  const page = loadWordPage();
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  // The letters as the scripts put them on the page, one element per letter.
  const line = page.document.createElement("div");
  page.words.appendSpelledWord(line, letters, "phonics-words-glyph");
  assert.equal(line.children.map((glyph) => glyph.textContent).join(""), letters);
  // MQ-166: no letter is sent to a second font.
  assert.deepEqual([...new Set(line.children.map((glyph) => glyph.className))], ["phonics-words-glyph"]);
  // Nothing is fetched from another site, and the font comes with its licence.
  assert.equal(page.document.head.children.filter((node) => node.tagName === "LINK").length, 0);
  const css = page.document.head.children.find((node) => node.tagName === "STYLE").textContent;
  const file = css.match(/@font-face\{font-family:"Mique English";src:url\("([^"]+)"\)/)[1];
  const dist = path.resolve(__dirname, "../dist");
  assert.equal(fs.readFileSync(path.resolve(dist, file)).subarray(0, 4).toString(), "wOF2");
  assert.match(fs.readFileSync(path.resolve(dist, file.replace(".woff2", "-OFL.txt")), "utf8"), /SIL OPEN FONT LICENSE Version 1\.1/);
});

test("the five-word mode opens only after its letters can be drawn", async () => {
  const page = loadWordPage({ fonts:"manual" });
  let ready = false;
  void page.words.start({ onComplete() {}, onQuit() {} }).then(() => { ready = true; });
  await page.flush();
  assert.deepEqual(page.fontLoads.map((load) => load.spec), ['700 128px "Mique English"']);
  assert.equal(ready, false);
  await page.releaseFonts();
  assert.equal(ready, true);
});

test("five-word mode letters use the shared font mapping", () => {
  const introLetters = fiveWords().get("phonics-words-letters").children;
  assert.ok(introLetters.length > 0);
  assert.ok(introLetters.every(x => x.className.startsWith("phonics-words-letter")));
});

test("TOP uses summit meaning with ruby only on 上 and mountain-flag illustration", () => {
  const page = loadWordPage();
  const top = page.vocabulary("part3").find((entry) => entry.word === "TOP");
  assert.ok(top, "TOP remains in shared vocabulary data for Part 3");
  assert.equal(top.label, "いちばん上");
  assert.equal(top.meaning, "いちばん<ruby>上<rt>うえ</rt></ruby>");
  assert.doesNotMatch(JSON.stringify(top), /こま/);
  // Kept as text: what is drawn in the picture file itself.
  const svg = fs.readFileSync(path.resolve(__dirname, "../dist/assets/ui/phonics-words/top.svg"), "utf8");
  assert.match(svg, /<svg[\s>]/);
  assert.match(svg, /<title[^>]*>山のてっぺん<\/title>/);
  assert.match(svg, /山の頂上に赤い旗/);
  assert.doesNotMatch(svg, /<circle\b/, "sun and orange summit marker should both be removed");
});

test("mode selection and parent settings share the same definitions, with no duplicate 14-word label", () => {
  // MQ-155: turn every mode on and read the names the child really sees. Each
  // button's title and detail must be the table's label and detail, and the
  // buttons carry no name of their own before the table is applied.
  const { definitions, markup } = loadModeSelect();
  const shown = shownModes({ dailyTargetCounts:Object.fromEntries(definitions.map(mode => [mode.id, 1])) });
  assert.deepEqual([shown["dolch-basic"].title, shown["dolch-basic"].detail], ["えいごのことば", "パート１　きほんの名詞　12 words"]);
  for (const mode of definitions) {
    assert.equal(shown[mode.id].hidden, false, mode.id);
    assert.equal(shown[mode.id].title, mode.label, mode.id + ": title");
    assert.equal(shown[mode.id].detail, mode.detail, mode.id + ": detail");
    assert.equal(shown[mode.id].nameText, mode.label + mode.detail, mode.id + ": nothing else is shown as the name");
  }
  const choiceNames = [...markup.matchAll(/<span class="mode-select-name">([^<]*)<\/span>/g)];
  assert.equal(choiceNames.length, definitions.length, "every child mode title should be sourced from parentModeDefinitions");
  assert.ok(choiceNames.every(m => m[1] === ""), "no hardcoded child mode title is permitted");
});

test("NEST eggs have strong gray outlines and a gray crack mark", () => {
  // Kept as text: what is drawn in the picture file itself.
  const svg = fs.readFileSync(path.resolve(__dirname, "../dist/assets/ui/phonics-words/nest.svg"), "utf8");
  const eggs = [...svg.matchAll(/<ellipse[^>]*fill="#fcf5db"[^>]*>/g)];
  assert.equal(eggs.length, 3);
  eggs.forEach(egg => assert.match(egg[0], /stroke="#596168" stroke-width="3\.5"/, "outline should be strong gray"));
  assert.match(svg, /<path d="M108 82[^>]*stroke="#596168" stroke-width="4"/);
});

test("every word picture is generated from scripts/word-pictures and has no background panel", async () => {
  const dir = path.resolve(__dirname, "../dist/assets/ui/phonics-words");
  const pictures = (await import("../scripts/word-pictures/build.mjs")).pictures();
  assert.deepEqual(fs.readdirSync(dir).sort(), Object.keys(pictures).map(word => word + ".svg").sort());
  for (const [word, svg] of Object.entries(pictures)) {
    assert.equal(fs.readFileSync(path.join(dir, word + ".svg"), "utf8"), svg, word + ": run node scripts/word-pictures/build.mjs");
    // 景色を描くのは picnic だけ（Kimi決定、2026-12-30）。
    if (word !== "picnic") assert.doesNotMatch(svg, /<rect[^>]*width="2[2-9]\d"[^>]*height="2[2-9]\d"/, word + " has no background");
  }
});

test("all phonics lesson CTAs use the intro 420x88 geometry, and word cards end at the YouTube video bottom", () => {
  const styles = fs.readFileSync(path.resolve(__dirname, "../dist/styles.css"), "utf8");
  assert.match(styles, /--phonics-cta-width: 420px;/);
  assert.match(styles, /--phonics-cta-height: 88px;/);
  assert.match(styles, /--phonics-video-bottom: 867\.5625px;/);
  assert.match(styles, /\.phonics-intro-start\s*\{[^}]*width:var\(--phonics-cta-width\);[^}]*height:var\(--phonics-cta-height\);/);
  assert.match(styles, /\.phonics-youtube-end\s*\{[^}]*bottom:44px;[^}]*width:var\(--phonics-cta-width\);[^}]*height:var\(--phonics-cta-height\);/);
  assert.match(source, /\.phonics-words-stage \.phonics-intro-card\{[^}]*top:145px;transform:translateX\(-50%\);min-height:0;height:calc\(var\(--phonics-video-bottom\) - 145px\)/);
  assert.match(source, /#phonics-words-action\{bottom:44px;z-index:7;width:var\(--phonics-cta-width\);height:var\(--phonics-cta-height\)\}/);
  const videoBottom = (1050 + 685.125) / 2;
  const whiteCardTop = (1050 - 760) / 2;
  const whiteCardHeight = videoBottom - whiteCardTop;
  assert.equal(videoBottom, 867.5625);
  assert.equal(whiteCardTop, 145);
  assert.equal(whiteCardHeight, 722.5625);
});

