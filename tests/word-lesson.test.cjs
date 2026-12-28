// えいごのことば（MQ-77）：まねする回数、テストへの切り替え、合格、記録の保護を確かめる。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = file => fs.readFileSync(path.resolve(__dirname, "../dist", file), "utf8");
const lessonSource = read("scripts/word-lesson.js"), testSource = read("scripts/dolch-test.js"), app = read("app.js");
const WORDS = ["AA", "BB", "CC", "DD", "EE", "FF", "GG", "HH", "II", "JJ", "KK", "LL"];
const KEY = "mq.dolch-test.v1.kid";

function harness({ store = {}, failVoice = false } = {}) {
  const els = new Map(), timers = new Map(), storage = new Map(Object.entries(store)), spoken = [], shown = [], listeners = {};
  const counts = { complete:0, quit:0, asked:0 };
  let id = 0, now = 0, voice = null, control = { failVoice };
  class El {
    constructor() { Object.assign(this, { children:[], handlers:{}, dataset:{}, hidden:false, disabled:false, className:"", textContent:"", innerHTML:"" }); }
    append(...nodes) { nodes.forEach(node => { node.parent = this; this.children.push(node); }); }
    replaceChildren(...nodes) { this.children = nodes; }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(node => node !== this); }
    addEventListener(name, fn) { this.handlers[name] = fn; }
    setAttribute() {}
    click() { if (!this.disabled) this.handlers.click?.(); }
    decode() { return Promise.resolve(); }
  }
  const setTimeout = (fn, ms) => { timers.set(++id, { fn, at:now + ms }); return id; };
  const clearTimeout = key => timers.delete(key);
  const document = {
    hidden:false, createElement:() => new El(), addEventListener:(name, fn) => { listeners[name] = fn; },
    getElementById(key) { if (!els.has(key)) els.set(key, new El()); return els.get(key); }
  };
  const vocabulary = () => WORDS.map(word => ({ word, label:word, meaning:word }));
  const window = {
    setTimeout, clearTimeout, addEventListener:(name, fn) => { listeners[name] = fn; },
    MQPhonicsWords:{
      alphabetFontsReady:Promise.resolve(), prepareReadingFonts:() => Promise.resolve(), appendSpelledWord() {}, shuffle:items => [...items],
      getBasicVocabulary:vocabulary, getPart2Vocabulary:vocabulary, getPart3Vocabulary:vocabulary
    },
    MQEnglishVoice:{
      prepare() {}, stop() { if (voice) timers.delete(voice); voice = null; },
      speak(word, handlers) {
        this.stop();
        spoken.push(word);
        voice = setTimeout(() => { voice = null; (control.failVoice ? handlers.onerror : handlers.onend)?.(); }, 500);
      }
    }
  };
  const localStorage = { getItem:key => storage.get(key) ?? null, setItem:(key, value) => storage.set(key, value) };
  const sandbox = {
    window, document, localStorage, navigator:{}, console, setTimeout, clearTimeout, setInterval:() => 0, clearInterval() {},
    Image:class extends El {}, Date:class extends Date { static now() { return now; } }
  };
  vm.createContext(sandbox);
  vm.runInContext("Math.random = () => .999;", sandbox); // 出題順を固定する。
  vm.runInContext(testSource, sandbox);
  vm.runInContext(lessonSource, sandbox);
  const get = key => document.getElementById(key), flush = () => new Promise(resolve => setImmediate(resolve));
  async function run(ms) {
    const end = now + ms;
    for (;;) {
      const next = [...timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      now = next[1].at;
      timers.delete(next[0]);
      next[1].fn();
      await flush();
    }
    now = end;
  }
  return {
    get, run, flush, spoken, shown, listeners, counts, control, api:window.MQWordLesson,
    history:() => JSON.parse(storage.get(KEY) || "null"),
    async begin(today, extra = {}) {
      spoken.length = 0;
      await window.MQWordLesson.start({
        profileId:"kid", today, show:screen => shown.push(screen),
        onComplete:() => counts.complete++, onQuit:() => counts.quit++, onQuitRequest:() => counts.asked++, ...extra
      });
      window.MQWordLesson.begin();
    },
    // 途中の音声を待たずに答える。wrong の言葉だけ、英語を1回まちがえる。
    async takeTest(wrong = []) {
      const card = word => get("dolch-test-board").children.find(item => item.dataset.word === word);
      for (let index = 0; index < WORDS.length; index++) {
        const word = spoken.at(-1);
        if (wrong.includes(word)) { card(WORDS.find(item => item !== word && !card(item).disabled)).click(); await run(500); }
        card(word).click(); await run(500);
        card(word).click(); await run(500);
      }
    }
  };
}
const daysOf = (...days) => ({ [KEY]:JSON.stringify({ version:1, runs:[], words:{}, lesson:{ days } }) });
const WHOLE_LESSON = 200000;

test("the first three days imitate every word three times, with no test", async () => {
  const h = harness();
  for (const [index, day] of ["d1", "d2", "d3"].entries()) {
    await h.begin(day);
    await h.run(WHOLE_LESSON);
    assert.deepEqual([...h.spoken], WORDS.flatMap(word => [word, word, word]));
    assert.equal(h.counts.complete, index + 1);
  }
  assert.ok(!h.shown.includes("dolch-test-screen"));
  assert.deepEqual(h.history().lesson.days, ["d1", "d2", "d3"]);
});

test("two rounds on the same day count as one day", async () => {
  const h = harness();
  for (const day of ["d1", "d1", "d2", "d2"]) { await h.begin(day); await h.run(WHOLE_LESSON); }
  assert.deepEqual(h.history().lesson.days, ["d1", "d2"]);
  await h.begin("d3");
  await h.run(WHOLE_LESSON);
  assert.equal(h.spoken.length, 36, "the third day is still imitation only");
});

test("from day four: once each, then the test, then only the missed words; the next day those get three", async () => {
  const h = harness({ store:daysOf("d1", "d2", "d3") });
  await h.begin("d4");
  await h.run(WHOLE_LESSON);
  assert.deepEqual([...h.spoken], WORDS, "once each");
  assert.equal(h.get("word-lesson-action").textContent, "はじめる");
  assert.equal(h.counts.complete, 0);
  h.get("word-lesson-action").click();
  await h.flush();
  assert.equal(h.shown.at(-1), "dolch-test-screen");
  await h.takeTest(["CC", "HH"]);
  assert.equal(h.get("dolch-test-score-spelling").textContent, "10 / 12");
  assert.equal(h.get("dolch-test-finish").textContent, "まちがえた ことばを まねする");
  assert.equal(h.get("dolch-test-message").hidden, true, "no message when the goal is missed");
  h.spoken.length = 0;
  h.get("dolch-test-finish").click();
  assert.equal(h.shown.at(-1), "word-lesson-screen");
  await h.run(WHOLE_LESSON);
  assert.deepEqual([...h.spoken], ["CC", "CC", "CC", "HH", "HH", "HH"]);
  assert.equal(h.counts.complete, 1);
  await h.begin("d5");
  await h.run(WHOLE_LESSON);
  assert.deepEqual([...h.spoken], WORDS.flatMap(word => ["CC", "HH"].includes(word) ? [word, word, word] : [word]));
});

test("passing takes two good tests on different days", async () => {
  const h = harness({ store:daysOf("d1", "d2", "d3") });
  const day = async name => {
    await h.begin(name); await h.run(WHOLE_LESSON);
    h.get("word-lesson-action").click(); await h.flush();
    await h.takeTest();
    const message = h.get("dolch-test-message").textContent;
    assert.equal(h.get("dolch-test-finish").textContent, "のりものをそだてる");
    h.get("dolch-test-finish").click();
    return message;
  };
  assert.equal(await day("d4"), "つぎの日も できたら ごうかく！");
  assert.equal(await day("d4"), "つぎの日も できたら ごうかく！", "the same day does not count twice");
  assert.equal(h.api.isPassed("kid", "part1"), false);
  assert.equal(await day("d5"), "ごうかく！");
  assert.equal(h.api.isPassed("kid", "part1"), true);
  assert.equal(h.history().lesson.passedOn, "d5");
  assert.equal(h.counts.complete, 3);
});

test("accuracy and speed both decide a pass, and a bad day in between breaks the streak", () => {
  const { api } = harness();
  const run = (day, english, seconds) => ({ lesson:true, day, english, meaning:12, seconds, mistakes:Object.fromEntries(WORDS.map(word => [word, { spelling:0, meaning:0 }])) });
  const state = (...runs) => api.passState({ runs }, runs.at(-1));
  assert.equal(state(run("d4", 11, 180), run("d5", 11, 180)), "passed");
  assert.equal(state(run("d4", 10, 60)), "", "10 of 12 is below 90%");
  assert.equal(state(run("d4", 12, 181)), "", "over 15 seconds per word");
  assert.equal(state(run("d4", 12, 60), run("d5", 9, 60), run("d6", 12, 60)), "almost");
});

test("old test records stay, and do not skip the first three days", async () => {
  const old = { version:1, runs:[{ at:"2026-12-01T00:00:00Z", english:12, meaning:12, seconds:60, mistakes:{ AA:{ spelling:0, meaning:0 } } }], words:{ AA:{ sessions:4 } } };
  const h = harness({ store:{ [KEY]:JSON.stringify(old) } });
  await h.begin("d1");
  await h.run(WHOLE_LESSON);
  assert.equal(h.spoken.length, 36);
  assert.deepEqual(h.history(), { ...old, lesson:{ days:["d1"] } });
});

test("asking to quit pauses; quitting saves nothing", async () => {
  const h = harness();
  await h.begin("d1");
  await h.run(1500);
  h.get("word-lesson-quit").click();
  assert.equal(h.counts.asked, 1);
  h.api.pause();
  await h.run(60000);
  assert.equal(h.spoken.length, 1, "silent while the question is open");
  h.api.resume();
  await h.run(0);
  assert.equal(h.spoken.length, 2, "the same word is said again");
  h.api.quit();
  await h.run(WHOLE_LESSON);
  assert.deepEqual([h.counts.quit, h.counts.complete, h.history(), h.spoken.length], [1, 0, null, 2]);
});

test("quitting during the test stops both parts once", async () => {
  const h = harness({ store:daysOf("d1", "d2", "d3") });
  await h.begin("d4");
  await h.run(WHOLE_LESSON);
  h.get("word-lesson-action").click();
  await h.flush();
  h.api.quit();
  assert.equal(h.counts.quit, 1);
  assert.deepEqual(h.history().lesson.days, ["d1", "d2", "d3"]);
  assert.equal(h.history().runs.length, 0);
});

test("leaving the app or losing sound waits for つづける, and never traps the child", async () => {
  const h = harness();
  await h.begin("d1");
  await h.run(700);
  h.listeners.blur();
  await h.run(60000);
  assert.equal(h.get("word-lesson-action").textContent, "つづける");
  assert.equal(h.spoken.length, 1);
  h.control.failVoice = true;
  h.get("word-lesson-action").click();
  await h.run(1000);
  assert.equal(h.get("word-lesson-action").hidden, false, "the first failure offers a retry");
  h.get("word-lesson-action").click();
  await h.run(10000);
  assert.equal(h.get("word-lesson-count").textContent, "2 / 12", "a second failure moves on");
});

test("the QA sample keeps no record", async () => {
  const h = harness();
  await h.begin("d1", { record:false, sampleDays:3 });
  await h.run(WHOLE_LESSON);
  assert.equal(h.spoken.length, 12);
  h.get("word-lesson-action").click();
  await h.flush();
  await h.takeTest(["AA"]);
  h.get("dolch-test-finish").click();
  await h.run(WHOLE_LESSON);
  assert.equal(h.counts.complete, 1);
  assert.equal(h.history(), null);
});

test("the merged mode takes over whichever daily count the family had set", () => {
  const begin = app.indexOf("  const mergedModeIds"), end = app.indexOf("  function cloneParentSettings", begin);
  const parentModeSetting = vm.runInNewContext(`const parentEnergyLevels=[{id:"medium"}];${app.slice(begin, end)};parentModeSetting`);
  const target = (dailyTargetCounts, id = "dolch-part3") => parentModeSetting({ dailyTargetCounts, enabledModes:{} }, id).target;
  assert.equal(target({ "dolch-part3":1, "dolch-part3-test":0 }), 1);
  assert.equal(target({ "dolch-part3":0, "dolch-part3-test":2 }), 2);
  assert.equal(target({ "dolch-part3":0, "dolch-part3-test":0 }), 0);
  assert.equal(target({}), 0, "never adds a new daily task by itself");
  assert.equal(target({ normal:3 }, "normal"), 3);
});
