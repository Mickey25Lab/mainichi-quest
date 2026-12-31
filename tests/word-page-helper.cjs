// MQ-155 (step 4): えいごのことば at work. The real scripts the page loads
// (english-voice.js, phonics-words.js, dolch-test.js and, when asked,
// word-lesson.js) run together on a stand-in page. Only what lies beyond them
// is replaced: the page's elements, the device voice, fonts, pictures, saving
// and the clock. The clock is a number the test moves by hand, the shuffle
// follows a fixed sequence, and nothing is fetched, so every run is the same.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const dist = path.resolve(__dirname, "../dist");

// The scripts the real page loads, in the order it loads them.
function pageScripts() {
  const page = fs.readFileSync(path.join(dist, "index.html"), "utf8");
  return [...page.matchAll(/<script src="\.\/(scripts\/[\w-]+\.js)"><\/script>/g)].map((match) => match[1]);
}

// What the page's scripts hand back belongs to the page; this copies it into plain test data.
const plain = (value) => value === undefined ? value : JSON.parse(JSON.stringify(value));

const WORD_SCRIPTS = ["scripts/english-voice.js", "scripts/phonics-words.js", "scripts/dolch-test.js"];
const START_TIME = Date.UTC(2026, 0, 5, 3, 0, 0);

// A fixed sequence in place of Math.random: the cards are really shuffled, the same way every run.
function fixedSequence(seed = 20260105) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

// options:
//   scripts      which of the page's scripts to run (default: the voice, the word list and the test)
//   random       replaces Math.random inside the page
//   fonts        "auto" (ready at once) or "manual" (ready when the test calls releaseFonts())
//   stylesheet   "auto" (the alphabet stylesheet loads at once) or "manual" (loadStylesheets())
//   pictures     "auto" (decoded at once), "manual" (releasePictures()), "fail" (decoding is refused),
//                or "legacy" (a browser without decode(): the test fires onload / onerror itself)
//   store        what is already saved, as { key: text }
function loadWordPage({ scripts = WORD_SCRIPTS, random = fixedSequence(), fonts = "auto", stylesheet = "auto", pictures = "auto", store = {} } = {}) {
  const all = [], timers = new Map(), storage = new Map(Object.entries(store));
  const spoken = [], fontLoads = [], images = [], warnings = [], listeners = { window:{}, document:{} };
  const waitingFonts = [], waitingPictures = [], waitingStylesheets = [];
  const canceled = { count:0 };
  let timerId = 0, now = START_TIME;

  class Element {
    constructor(tag = "div") {
      Object.assign(this, { tagName:tag.toUpperCase(), id:"", children:[], handlers:{}, dataset:{}, attributes:{}, style:{}, hidden:false, disabled:false, className:"", textContent:"", parent:null });
      this.markup = "";
      this.declared = [];
      const element = this;
      this.classList = {
        contains:(name) => element.className.split(/\s+/).includes(name),
        add:(name) => { if (!this.classList.contains(name)) element.className = (element.className + " " + name).trim(); },
        remove:(name) => { element.className = element.className.split(/\s+/).filter((item) => item !== name).join(" "); },
        toggle:(name, on = !this.classList.contains(name)) => { if (on) this.classList.add(name); else this.classList.remove(name); }
      };
      all.push(this);
    }
    append(...nodes) {
      for (const node of nodes) {
        node.parent = this;
        this.children.push(node);
        // A stylesheet link starts loading when it joins the page.
        if (node.tagName === "LINK") { if (stylesheet === "auto") node.fire("load"); else waitingStylesheets.push(node); }
      }
    }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter((node) => node !== this); this.parent = null; }
    replaceChildren(...nodes) { this.children.forEach((node) => { node.parent = null; }); this.children = []; this.append(...nodes); }
    addEventListener(type, handler) { (this.handlers[type] ||= []).push(handler); }
    fire(type) { for (const handler of this.handlers[type] || []) handler({ type, target:this }); }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] ?? null; }
    click() { if (!this.disabled) this.fire("click"); }
    // Markup written by the scripts: every element it gives an id becomes an element of the page.
    get innerHTML() { return this.markup; }
    set innerHTML(markup) {
      for (const node of this.declared) all.splice(all.indexOf(node), 1);
      this.markup = String(markup);
      this.declared = [...this.markup.matchAll(/<([a-z0-9]+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*>([^<]*)/g)].flatMap(([, tag, attributeText, text]) => {
        const attributes = Object.fromEntries([...attributeText.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(([, name, value]) => [name, value ?? ""]));
        if (!attributes.id) return [];
        const node = new Element(tag);
        Object.assign(node, { id:attributes.id, className:attributes.class || "", hidden:"hidden" in attributes, disabled:"disabled" in attributes, textContent:text.trim(), attributes, parent:this });
        return [node];
      });
    }
  }
  // A picture being fetched and decoded.
  class Picture extends Element {
    constructor() {
      super("img");
      this.complete = false;
      images.push(this);
      if (pictures !== "legacy") this.decode = () => {
        this.decodeAsked = true;
        if (pictures === "fail") return Promise.reject(new Error("the picture could not be decoded"));
        if (pictures === "auto") return Promise.resolve();
        return new Promise((resolve) => waitingPictures.push(resolve));
      };
    }
  }

  const setTimeout = (fn, ms = 0) => { timers.set(++timerId, { fn, at:now + ms }); return timerId; };
  const setInterval = (fn, ms) => { timers.set(++timerId, { fn, at:now + ms, every:ms }); return timerId; };
  const clearTimer = (id) => { timers.delete(id); };

  const app = new Element("main");
  app.id = "app";
  const head = new Element("head");
  const document = {
    hidden:false, head,
    fonts:{
      load(spec, text) {
        fontLoads.push({ spec, text });
        return fonts === "auto" ? Promise.resolve([]) : new Promise((resolve) => waitingFonts.push(resolve));
      },
      get ready() { return Promise.resolve(); }
    },
    createElement:(tag) => tag === "img" ? new Picture() : new Element(tag),
    // Only elements that are really on the page are found, as in the browser.
    getElementById:(id) => all.find((element) => element.id === id) || null,
    addEventListener:(type, handler) => { (listeners.document[type] ||= []).push(handler); }
  };
  class SpeechSynthesisUtterance { constructor(text) { this.text = text; } }
  const window = {
    setTimeout, clearTimeout:clearTimer, SpeechSynthesisUtterance,
    MQStorageKeys:require("../dist/scripts/storage-keys.js"), // MQ-176: the names of the saved items
    // No audio output: the shared voice falls back to the device voice, which the tests watch.
    AudioContext:undefined,
    speechSynthesis:{ getVoices:() => [], speak:(utterance) => { spoken.push(utterance); }, cancel:() => { canceled.count++; } },
    addEventListener:(type, handler) => { (listeners.window[type] ||= []).push(handler); }
  };
  const sandbox = vm.createContext({
    window, document, navigator:{}, SpeechSynthesisUtterance, Image:Picture,
    localStorage:{ getItem:(key) => storage.get(key) ?? null, setItem:(key, value) => { storage.set(key, String(value)); } },
    setTimeout, clearTimeout:clearTimer, setInterval, clearInterval:clearTimer,
    console:{ ...console, warn:(...args) => { warnings.push(args); } },
    pageRandom:random, pageNow:() => now
  });
  vm.runInContext(`Math.random = pageRandom;
    Date = class extends Date { constructor(...args) { if (args.length) super(...args); else super(pageNow()); } static now() { return pageNow(); } };`, sandbox);
  // The scripts run in the order the page loads them. One the page does not load is an error here.
  const onPage = pageScripts();
  for (const script of scripts) assert.ok(onPage.includes(script), `${script} is loaded by index.html`);
  for (const script of onPage.filter((name) => scripts.includes(name))) {
    vm.runInContext(fs.readFileSync(path.join(dist, script), "utf8"), sandbox, { filename:script });
  }

  const flush = () => new Promise((resolve) => setImmediate(resolve));
  // Moves the clock forward, running what falls due on the way.
  async function run(ms) {
    const end = now + ms;
    for (;;) {
      const next = [...timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!next) break;
      const [id, timer] = next;
      now = timer.at;
      if (timer.every) timer.at += timer.every; else timers.delete(id);
      timer.fn();
      await flush();
    }
    now = end;
    await flush();
  }
  const get = (id) => {
    const element = document.getElementById(id);
    assert.ok(element, `#${id} is on the page`);
    return element;
  };
  const counts = { complete:0, quit:0 };
  const cards = () => get("dolch-test-board").children;
  const card = (word) => {
    const found = cards().find((item) => item.dataset.word === word);
    assert.ok(found, `the card ${word} is on the board`);
    return found;
  };
  const release = (waiting) => { waiting.splice(0).forEach((resolve) => resolve([])); return flush(); };
  return {
    window, document, get, run, flush, counts, storage, spoken, canceled, fontLoads, images, warnings, listeners,
    has:(id) => Boolean(document.getElementById(id)),
    get now() { return now; },
    get words() { return window.MQPhonicsWords; },
    // The word list of a part, as the real word script hands it out.
    vocabulary:(part = "part1") => plain(part === "part3" ? window.MQPhonicsWords.getPart3Vocabulary() : part === "part2" ? window.MQPhonicsWords.getPart2Vocabulary() : window.MQPhonicsWords.getBasicVocabulary()),
    get api() { return window.MQDolchTest; },
    get lesson() { return window.MQWordLesson; },
    // Starts the test the way the lesson does. Returns what start() returns.
    start(profileId = "one", part = "part1", extra = {}) {
      return window.MQDolchTest.start({ profileId, part, onComplete:() => { counts.complete++; }, onQuit:() => { counts.quit++; }, ...extra });
    },
    cards, card,
    order:() => cards().map((item) => item.dataset.word),
    mark:(word) => card(word).children.filter((node) => node.className.includes("dt-card-mark")).map((node) => node.className),
    // The word being asked: the one the voice said last.
    asked:() => spoken.at(-1).text.toUpperCase(),
    answer(word) { card(word).click(); },
    // The half second the mark stays on the card.
    advance:() => run(500),
    // One reading ends.
    endSpeech() { spoken.at(-1).onend(); },
    // The three readings of one word, with the pauses between them.
    async finishThree() {
      for (let reading = 0; reading < 3; reading++) {
        spoken.at(-1).onend();
        if (reading < 2) await run(800);
      }
    },
    // Answers every remaining word correctly, without waiting for the voice.
    async answerAll() {
      while (get("dolch-test-summary").hidden) {
        const word = spoken.at(-1).text.toUpperCase();
        if (get("dolch-test-word").hidden) { card(word).click(); await run(500); }
        card(word).click(); await run(500);
      }
    },
    saved:(key) => storage.has(key) ? JSON.parse(storage.get(key)) : null,
    releaseFonts:() => release(waitingFonts),
    releasePictures:() => release(waitingPictures),
    loadStylesheets() { waitingStylesheets.splice(0).forEach((link) => link.fire("load")); return flush(); }
  };
}

module.exports = { loadWordPage, pageScripts, fixedSequence, plain, WORD_SCRIPTS };
