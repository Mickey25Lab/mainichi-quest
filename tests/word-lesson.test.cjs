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
  const els = new Map(), timers = new Map(), storage = new Map(Object.entries(store)), spoken = [], shown = [], listeners = {}, order = [], open = [];
  const counts = { complete:0, quit:0, asked:0 };
  let id = 0, now = 0, voice = null, control = { failVoice };
  class El {
    constructor() { Object.assign(this, { children:[], handlers:{}, dataset:{}, hidden:false, disabled:false, className:"", textContent:"", innerHTML:"" }); }
    append(...nodes) { nodes.forEach(node => { node.parent = this; this.children.push(node); }); }
    replaceChildren(...nodes) { this.children = nodes; }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(node => node !== this); }
    addEventListener(name, fn) { this.handlers[name] = fn; }
    setAttribute(name, value) { this[name] = value; }
    style = {};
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
      prepare() {}, keepOpen(on) { open.push(on); }, stop() { if (voice) timers.delete(voice); voice = null; },
      speak(word, handlers) {
        this.stop();
        order.push(handlers.japanese ? "ja:" + handlers.japanese : word);
        if (!handlers.japanese) spoken.push(word);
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
    get, run, flush, document, spoken, order, open, shown, listeners, counts, control, api:window.MQWordLesson,
    history:() => JSON.parse(storage.get(KEY) || "null"),
    async begin(today, extra = {}) {
      spoken.length = order.length = 0;
      await window.MQWordLesson.start({
        profileId:"kid", today, show:screen => shown.push(screen),
        onComplete:() => counts.complete++, onQuit:() => counts.quit++, onQuitRequest:() => counts.asked++, ...extra
      });
      window.MQWordLesson.begin();
    },
    // 4回目からの、まねし終えて「はじめる」が出るところまで。押さなければ自動でテストに移る。
    async toReady() {
      for (let i = 0; i < 3000 && (get("word-lesson-action").hidden || get("word-lesson-action").textContent !== "はじめる"); i++) await run(100);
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
const roundsOf = rounds => ({ [KEY]:JSON.stringify({ version:1, runs:[], words:{}, lesson:{ rounds } }) });
const WHOLE_LESSON = 300000;
// 3回目までは、最初に1回聞かせるお手本と、その後のまねする回数。4回目からはまねする分だけ。
const heardFor = (word, repeats) => Array(repeats + 1).fill(word);
const litDots = h => h.get("word-lesson-dots").children.filter(dot => dot.className === "is-done").length;

test("the first three rounds imitate every word three times, with no test", async () => {
  const h = harness();
  for (const [index, day] of ["d1", "d1", "d2"].entries()) {
    await h.begin(day);
    await h.run(WHOLE_LESSON);
    assert.deepEqual([...h.spoken], WORDS.flatMap(word => heardFor(word, 3)));
    assert.equal(h.counts.complete, index + 1);
  }
  assert.ok(!h.shown.includes("dolch-test-screen"));
  assert.deepEqual(h.history().lesson, { rounds:3 });
});

test("two rounds a day reach the test on the second day", async () => {
  const h = harness();
  for (const day of ["d1", "d1", "d2"]) { await h.begin(day); await h.run(WHOLE_LESSON); }
  assert.equal(h.counts.complete, 3);
  await h.begin("d2");
  await h.toReady();
  assert.equal(h.get("word-lesson-action").textContent, "はじめる", "the fourth round has the test");
});

test("each word is heard in English and Japanese first, and each dot lights as its turn starts", async () => {
  const h = harness();
  await h.begin("d1");
  await h.run(1100);
  assert.deepEqual([...h.order], [], "waits for the device to open its sound output");
  await h.run(1900); // 1.2秒待つ → 英語 → 0.5秒 → 日本語（2.2〜2.7秒）
  assert.deepEqual([...h.order], ["AA", "ja:AA"]);
  assert.equal(litDots(h), 0);
  assert.match(h.get("word-lesson-guide").className, /is-waiting/, "まねしてね waits for the first turn");
  assert.equal(h.get("word-lesson-count").textContent, "1 / 12");
  await h.run(400); // 3.3秒：1回目の声が始まったところ
  assert.deepEqual([h.order.length, litDots(h)], [3, 1]);
  assert.doesNotMatch(h.get("word-lesson-guide").className, /is-waiting/);
  assert.doesNotMatch(h.get("word-lesson-cue").className, /is-turn/);
  await h.run(1000);
  assert.match(h.get("word-lesson-cue").className, /is-turn/, "the face speaks only on the child's turn");
  await h.run(1500);
  assert.deepEqual([h.order.length, litDots(h)], [4, 2]);
  await h.run(2500);
  assert.deepEqual([h.order.length, litDots(h)], [5, 3], "the third dot is on through the third turn");
  await h.run(2000);
  assert.equal(litDots(h), 3);
  await h.run(1000);
  assert.deepEqual([h.order.at(-1), litDots(h)], ["BB", 0]);
  assert.doesNotMatch(lessonSource, /きいてね/);
});

test("from round four: once each, then the test, then only the missed words; next time those get three", async () => {
  const h = harness({ store:roundsOf(3) });
  await h.begin("d4");
  await h.toReady();
  assert.deepEqual([...h.spoken], WORDS, "once each, with no first listen");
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
  await h.toReady();
  assert.deepEqual([...h.spoken], WORDS.flatMap(word => Array(["CC", "HH"].includes(word) ? 3 : 1).fill(word)));
});

test("passing takes two good tests on different days", async () => {
  const h = harness({ store:roundsOf(3) });
  const day = async name => {
    await h.begin(name); await h.toReady();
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

test("old test records stay, and do not skip the first three rounds", async () => {
  const old = { version:1, runs:[{ at:"2026-12-01T00:00:00Z", english:12, meaning:12, seconds:60, mistakes:{ AA:{ spelling:0, meaning:0 } } }], words:{ AA:{ sessions:4 } } };
  const h = harness({ store:{ [KEY]:JSON.stringify(old) } });
  await h.begin("d1");
  await h.run(WHOLE_LESSON);
  assert.equal(h.spoken.length, 48);
  assert.deepEqual(h.history(), { ...old, lesson:{ rounds:1 } });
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
  await h.run(600);
  assert.equal(h.spoken.length, 2, "the same word is said again");
  h.api.quit();
  await h.run(WHOLE_LESSON);
  assert.deepEqual([h.counts.quit, h.counts.complete, h.history(), h.spoken.length], [1, 0, null, 2]);
  assert.deepEqual(h.open, [true, false], "the sound output is released");
});

test("quitting during the test stops both parts once", async () => {
  const h = harness({ store:roundsOf(3) });
  await h.begin("d4");
  await h.toReady();
  h.get("word-lesson-action").click();
  await h.flush();
  h.api.quit();
  assert.equal(h.counts.quit, 1);
  assert.equal(h.history().lesson.rounds, 3);
  assert.equal(h.history().runs.length, 0);
});

test("leaving the app or losing sound waits for つづける, and never traps the child", async () => {
  const h = harness();
  await h.begin("d1");
  await h.run(1300);
  h.listeners.blur();
  await h.run(60000);
  assert.equal(h.get("word-lesson-action").textContent, "つづける");
  assert.equal(h.spoken.length, 1);
  h.control.failVoice = true;
  h.get("word-lesson-action").click();
  await h.run(1700);
  assert.equal(h.get("word-lesson-action").hidden, false, "the first failure offers a retry");
  h.get("word-lesson-action").click();
  await h.run(14000);
  assert.equal(h.spoken.at(-1), "BB", "a second failure moves on");
});

test("the check-only jump button appears only when asked for, and restarts at round four without a record", async () => {
  const h = harness();
  await h.begin("d1");
  assert.equal(h.get("word-lesson-jump").hidden, true);
  let restarted = null;
  await h.begin("d1", { onJump:() => { restarted = h.begin("d1", { record:false, sampleRounds:3 }); } });
  assert.equal(h.get("word-lesson-jump").hidden, false);
  await h.run(3000);
  h.get("word-lesson-jump").click();
  await restarted;
  await h.toReady();
  assert.equal(h.get("word-lesson-action").textContent, "はじめる");
  assert.deepEqual([h.spoken.length, h.counts.quit, h.counts.complete, h.history()], [12, 0, 0, null]);
  assert.match(app, /onJump:\$\("app-version"\)\.classList\.contains\("is-preview"\) \?/, "never shown in production");
  assert.match(app, /startWordLessonMode\(modeId, 3, !qa\)/);
});

test("from round four まねしてね is on from the first moment, with no Japanese", async () => {
  const h = harness({ store:roundsOf(3) });
  await h.begin("d4");
  assert.doesNotMatch(h.get("word-lesson-guide").className, /is-waiting/);
  assert.equal(litDots(h), 0);
  await h.run(1300);
  assert.deepEqual([[...h.order], litDots(h)], [["AA"], 1]);
  await h.run(3200);
  assert.deepEqual([...h.order], ["AA", "BB"]);
});

test("はじめる moves on by itself after five seconds, but not while asking to quit or in another app", async () => {
  const h = harness({ store:roundsOf(3) });
  await h.begin("d4");
  await h.toReady();
  await h.run(4500);
  assert.ok(!h.shown.includes("dolch-test-screen"));
  h.api.pause();
  await h.run(60000);
  assert.ok(!h.shown.includes("dolch-test-screen"), "waits while the question is open");
  h.api.resume();
  h.document.hidden = true;
  await h.run(20000);
  assert.ok(!h.shown.includes("dolch-test-screen"), "waits while the app is hidden");
  h.document.hidden = false;
  await h.run(5100);
  assert.equal(h.shown.at(-1), "dolch-test-screen");
});

test("the missed words start by themselves after ten seconds; a perfect result waits", async () => {
  const h = harness({ store:roundsOf(3) });
  const toResult = async (day, wrong) => { await h.begin(day); await h.toReady(); h.get("word-lesson-action").click(); await h.flush(); await h.takeTest(wrong); };
  await toResult("d4", ["CC"]);
  await h.run(9000);
  h.api.pause();
  await h.run(60000);
  assert.equal(h.shown.at(-1), "dolch-test-screen", "waits while the question is open");
  h.api.resume();
  await h.run(9900);
  assert.equal(h.shown.at(-1), "dolch-test-screen");
  await h.run(200);
  assert.equal(h.shown.at(-1), "word-lesson-screen");
  await h.run(20000);
  assert.equal(h.counts.complete, 1);
  await toResult("d5", []);
  await h.run(60000);
  assert.equal(h.counts.complete, 1, "のりものをそだてる waits for the child");
});

test("the QA sample keeps no record", async () => {
  const h = harness();
  await h.begin("d1", { record:false, sampleRounds:3 });
  await h.toReady();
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
