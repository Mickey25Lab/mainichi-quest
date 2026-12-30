const test = require("node:test");
const assert = require("node:assert/strict");
const { loadModeSelect, shownModes } = require("./mode-select-helper.cjs");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.resolve(__dirname, "../dist/scripts/phonics-words.js"), "utf8");
// Without an audio context the shared player falls back to device speech, which these tests observe.
const voiceSource = fs.readFileSync(path.resolve(__dirname, "../dist/scripts/english-voice.js"), "utf8");

function harness() {
  const elements = new Map();
  const pendingTimers = new Map();
  let timerId = 0;
  const spoken = [];
  const fontLoads = [];
  const fontResolvers = [];
  class Element {
    constructor() {
      this.hidden = false;
      this.disabled = false;
      this.textContent = "";
      this.innerHTML = "";
      this.children = [];
      this.handlers = {};
      this.classList = { toggle() {}, add() {} };
    }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = [...children]; }
    addEventListener(name, callback) { this.handlers[name] = callback; }
    setAttribute(name, value) { this[name] = value; }
    click() { this.handlers.click?.(); }
    decode() { return Promise.resolve(); }
  }
  const document = {
    fonts: {
      load(spec, text) {
        fontLoads.push({ spec, text });
        return new Promise(resolve => fontResolvers.push(resolve));
      },
      get ready() { return Promise.resolve(); }
    },
    head: { append() {} },
    createElement() { return new Element(); },
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new Element());
      return elements.get(id);
    }
  };
  const synthesizer = {
    speak(utterance) { spoken.push(utterance); },
    cancel() {},
    getVoices() { return []; }
  };
  const window = {
    speechSynthesis: synthesizer,
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    setTimeout(callback, delay) {
      const id = ++timerId;
      pendingTimers.set(id, { callback, delay });
      return id;
    },
    clearTimeout(id) { pendingTimers.delete(id); }
  };
  vm.runInNewContext(voiceSource, { window });
  vm.runInNewContext(source.replace(/\}\)\(\);\s*$/, "window.__fontTestLetter = wordLetter;})();"), { document, window, SpeechSynthesisUtterance: window.SpeechSynthesisUtterance });
  return {
    get: id => document.getElementById(id),
    start: args => window.MQPhonicsWords.start(args),
    spoken,
    fontLetter: window.__fontTestLetter,
    fontLoads,
    releaseFonts() { fontResolvers.splice(0).forEach(resolve => resolve([])); },
    runPause() {
      const [id, timer] = [...pendingTimers][0] || [];
      assert.ok(timer, "next utterance has a scheduled pause");
      assert.equal(timer.delay, 800);
      pendingTimers.delete(id);
      timer.callback();
    }
  };
}

test("Part 1 uses 12 distinct nouns, never MEN", () => {
  const begin = source.indexOf("const basicVocabulary = [");
  const end = source.indexOf("];", begin);
  assert.ok(begin >= 0 && end > begin, "basic word list exists");
  const words = [...source.slice(begin, end).matchAll(/\{word:"([A-Z]+)"/g)].map(m => m[1]);
  assert.equal(words.length, 12);
  assert.equal(new Set(words).size, 12);
  assert.ok(words.includes("MAN"));
  assert.ok(!words.includes("MEN"));
  assert.ok(!words.includes("TOP"));
});

test("existing five-word mode still begins with per-letter next button", () => {
  const h = harness();
  h.start({ onComplete() {}, onQuit() {} });
  assert.equal(h.get("phonics-words-progress-count").textContent, "1 / 5");
  assert.equal(h.get("phonics-words-action").textContent, "つぎへ");
});

test("the five-word mode uses fixed pitch 1.2 and has no selector", () => {
  const intro = harness();
  intro.start({ onComplete() {}, onQuit() {} });
  const letters = intro.get("phonics-words-letters").children.length;
  for (let i=0; i<letters; ++i) intro.get("phonics-words-action").click();
  assert.equal(intro.spoken.length, 1, "the word starts inside the tap");
  assert.equal(intro.spoken[0].pitch, 1.2);
  assert.doesNotMatch(source, /phonics-words-pitch-control|pitchOptions|changePitch/);
});

test("all 52 alphabet letters use Andika except uppercase Q and lowercase t/y in Jost", () => {
  const h = harness();
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  const exceptions = new Set(["Q", "t", "y"]);
  let jost = 0, andika = 0;
  for (const letter of letters) {
    const actual = h.fontLetter(letter, "phonics-words-glyph");
    if (exceptions.has(letter)) {
      assert.match(actual.className, /is-jost$/, letter);
      jost++;
    } else {
      assert.doesNotMatch(actual.className, /is-jost/, letter);
      andika++;
    }
  }
  assert.equal(jost, 3);
  assert.equal(andika, 49);
  assert.match(source, /family=Andika:wght@700&family=Jost:wght@700/);
  assert.match(source, /\.phonics-words-letter\.is-jost,\.phonics-words-glyph\.is-jost\{font-family:"Jost"/);
});

test("five-word mode letters use the shared font mapping", () => {
  const intro = harness();
  intro.start({ onComplete() {}, onQuit() {} });
  const introLetters = intro.get("phonics-words-letters").children;
  assert.ok(introLetters.every(x => x.className.startsWith("phonics-words-letter")));
});

test("TOP uses summit meaning with ruby only on 上 and mountain-flag illustration", () => {
  const topLine = source.split("\n").find(line => line.includes('{word:"TOP"'));
  assert.ok(topLine, "TOP remains in shared vocabulary data for Part 3");
  assert.match(topLine, /label:"いちばん上"/);
  assert.ok(topLine.includes('meaning:"いちばん<ruby>上<rt>うえ</rt></ruby>"'));
  assert.doesNotMatch(topLine, /こま/);
  const svg = fs.readFileSync(path.resolve(__dirname, "../dist/assets/ui/phonics-words/top.svg"), "utf8");
  assert.match(svg, /<svg[\s>]/);
  assert.match(svg, /<title[^>]*>山のてっぺん<\/title>/);
  assert.match(svg, /山の頂上に赤い旗/);
  assert.doesNotMatch(svg, /<circle\b/, "sun and orange summit marker should both be removed");
});

test("mode selection and parent settings share the same definitions, with no duplicate 14-word label", () => {
  const html = fs.readFileSync(path.resolve(__dirname, "../dist/index.html"), "utf8");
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
  assert.doesNotMatch(html, /14 words/);
});

test("NEST eggs have strong gray outlines and a gray crack mark", () => {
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

