// えいごのことば（MQ-77）：まねする回数、テストへの切り替え、合格、記録の保護を確かめる。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { loadModeRuntime, missionTargets } = require("./mode-select-helper.cjs");
const { plain } = require("./app-runtime-helper.cjs");
const read = file => fs.readFileSync(path.resolve(__dirname, "../dist", file), "utf8");
const lessonSource = read("scripts/word-lesson.js"), testSource = read("scripts/dolch-test.js");
const WORDS = ["AA", "BB", "CC", "DD", "EE", "FF", "GG", "HH", "II", "JJ", "KK", "LL"];
const KEY = "mq.dolch-test.v1.kid";

function harness({ store = {}, failVoice = false } = {}) {
  const els = new Map(), timers = new Map(), storage = new Map(Object.entries(store)), spoken = [], shown = [], listeners = {}, order = [], open = [], written = [];
  const counts = { complete:0, quit:0, asked:0 };
  let id = 0, now = 0, voice = null, control = { failVoice };
  class El {
    constructor() { Object.assign(this, { children:[], handlers:{}, dataset:{}, hidden:false, disabled:false, className:"", textContent:"", innerHTML:"" }); }
    // Everything the lesson ever writes on the screen.
    get textContent() { return this.text; } set textContent(value) { this.text = value; written.push(String(value)); }
    get innerHTML() { return this.markup; } set innerHTML(value) { this.markup = value; written.push(String(value)); }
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
    MQStorageKeys:require("../dist/scripts/storage-keys.js"),
    setTimeout, clearTimeout, addEventListener:(name, fn) => { listeners[name] = fn; },
    MQPhonicsWords:{
      prepareReadingFonts:() => Promise.resolve(), appendSpelledWord() {}, shuffle:items => [...items],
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
    get, run, flush, document, spoken, order, open, shown, written, listeners, counts, control, api:window.MQWordLesson,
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
const litDots = h => h.get("word-lesson-dots").children.filter(dot => dot.className === "is-done").length;

test("the first three rounds imitate every word three times, with no test", async () => {
  const h = harness();
  for (const [index, day] of ["d1", "d1", "d2"].entries()) {
    await h.begin(day);
    await h.run(WHOLE_LESSON);
    assert.deepEqual([...h.order], WORDS.flatMap(word => [word, word, word, "ja:" + word]));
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

test("each word is imitated from its first English, and the Japanese voice and text come once at the end", async () => {
  const h = harness();
  const meaning = () => h.get("word-lesson-meaning").className, turn = () => /is-turn/.test(h.get("word-lesson-cue").className);
  await h.begin("d1");
  await h.run(1100);
  assert.deepEqual([[...h.order], litDots(h)], [[], 0], "waits for the device to open its sound output");
  assert.equal(h.get("word-lesson-count").textContent, "1 / 12");
  await h.run(200); // 1.3秒：1回目の英語（1.2〜1.7秒）
  assert.deepEqual([[...h.order], litDots(h), turn()], [["AA"], 1, false]);
  await h.run(500); // 1.8秒：英語が終わったら、すぐ子どもの番（〜3.7秒）
  assert.equal(turn(), true, "the child's turn follows the very first English");
  await h.run(1800); // 3.6秒
  assert.deepEqual([...h.order], ["AA"], "nothing talks over the child");
  await h.run(300); // 3.9秒：2回目（3.7〜4.2秒、まねは〜6.2秒）
  assert.deepEqual([h.order.length, litDots(h)], [2, 2]);
  await h.run(2400); // 6.3秒：3回目（6.2〜6.7秒、まねは〜8.7秒）
  assert.deepEqual([h.order.length, litDots(h)], [3, 3]);
  await h.run(2800); // 9.1秒：日本語はまだ
  assert.deepEqual([[...h.order], meaning(), turn()], [["AA", "AA", "AA"], "is-waiting", false]);
  await h.run(200); // 9.3秒：日本語（9.2〜9.7秒）
  assert.deepEqual([[...h.order], meaning(), turn()], [["AA", "AA", "AA", "ja:AA"], "", false], "the Japanese text appears with its voice");
  await h.run(1200); // 10.5秒：日本語をまねしても重ならない（0.9秒＋次の言葉の0.6秒）
  assert.deepEqual([h.order.length, meaning(), h.get("word-lesson-count").textContent], [4, "", "1 / 12"], "the text stays for a while");
  await h.run(600); // 11.1秒
  assert.deepEqual([h.order.length, meaning(), h.get("word-lesson-count").textContent], [4, "is-waiting", "2 / 12"], "and is hidden again for the next word");
  await h.run(200); // 11.3秒
  assert.deepEqual([h.order.at(-1), litDots(h)], ["BB", 1]);
  assert.ok(h.written.some(text => text.includes("まねしてね")));
  assert.deepEqual(h.written.filter(text => text.includes("きいてね")), [], "the child is never told only to listen");
});

test("stopping while the Japanese is read says only the Japanese again", async () => {
  const h = harness();
  await h.begin("d1");
  await h.run(9300);
  h.listeners.blur();
  await h.run(60000);
  assert.deepEqual([...h.order], ["AA", "AA", "AA", "ja:AA"]);
  h.get("word-lesson-action").click();
  await h.run(1800);
  assert.deepEqual([...h.order], ["AA", "AA", "AA", "ja:AA", "ja:AA"]);
  await h.run(1500);
  assert.equal(h.order.at(-1), "BB");
});

test("from round four: once each, then the test, then only the missed words; next time those get three", async () => {
  const h = harness({ store:roundsOf(3) });
  await h.begin("d4");
  assert.equal(h.get("word-lesson-meaning").className, "", "with no Japanese voice, the text is there from the start");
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
  h.spoken.length = 0;
  h.get("dolch-test-finish").click();
  assert.equal(h.shown.at(-1), "word-lesson-screen");
  await h.run(WHOLE_LESSON);
  assert.deepEqual([...h.spoken], ["CC", "CC", "CC", "HH", "HH", "HH"]);
  assert.equal(h.counts.complete, 1);
  await h.begin("d5");
  while (h.spoken.length < 3) await h.run(100);
  assert.deepEqual([h.get("word-lesson-note").hidden, h.get("word-lesson-note").textContent], [false, "まえに まちがえたよ"]);
  await h.toReady();
  assert.deepEqual([...h.spoken], WORDS.flatMap(word => Array(["CC", "HH"].includes(word) ? 3 : 1).fill(word)));
});

// 1日分：はじまりの画面から、テスト、その後の練習の終わりまで。
async function fullDay(h, day, wrong = []) {
  await h.begin(day);
  if (h.shown.at(-1) === "word-lesson-screen") { await h.toReady(); h.get("word-lesson-action").click(); await h.flush(); }
  else await h.run(1300);
  await h.takeTest(wrong);
  const result = { goal:h.get("dolch-test-goal-text").textContent, action:h.get("dolch-test-finish").textContent, title:h.get("dolch-test-title").textContent,
    stamps:[1, 2].filter(n => /is-done/.test(h.get("dolch-test-stamp-" + n).className)).length };
  h.order.length = 0;
  h.get("dolch-test-finish").click();
  await h.run(WHOLE_LESSON);
  return result;
}

test("one mistake or fewer on two days in a row moves the test to the front", async () => {
  const h = harness({ store:roundsOf(3) });
  let day = await fullDay(h, "d4", ["CC"]);
  assert.deepEqual([day.stamps, day.goal], [1, "まちがい 1つまでが 2日 つづいたら\nつぎから テストで スタート！"]);
  day = await fullDay(h, "d4");
  assert.deepEqual([day.stamps, day.action], [1, "のりものをそだてる"], "the same day does not count twice");
  assert.equal(h.history().lesson.testFirstOn, undefined);
  day = await fullDay(h, "d5");
  assert.deepEqual([day.stamps, day.goal], [2, "やったね！ つぎからは テストから はじまるよ！"]);
  assert.equal(h.history().lesson.testFirstOn, "d5");
  assert.equal(h.api.isGraduated("kid", "part1"), false);
});

test("the test-first stage: test, then every word once, with the missed ones explained and heard again", async () => {
  const h = harness({ store:{ [KEY]:JSON.stringify({ version:1, runs:[], words:{}, lesson:{ rounds:6, testFirstOn:"d5" } }) } });
  await h.begin("d6");
  await h.flush();
  assert.equal(h.shown[0], "dolch-test-screen", "no practice before the test");
  assert.equal(h.spoken.length, 0, "waits for the device to open its sound output");
  await h.run(1300);
  assert.equal(h.spoken.length, 1);
  await h.takeTest(["BB"]);
  assert.equal(h.get("dolch-test-finish").textContent, "こえに だして れんしゅう");
  h.order.length = 0;
  await h.run(10100); // 押さなくても進む
  assert.equal(h.shown.at(-1), "word-lesson-screen");
  assert.equal(h.get("word-lesson-note").hidden, true);
  while (h.order.length < 2) await h.run(100);
  assert.deepEqual([h.get("word-lesson-note").hidden, h.get("word-lesson-note").textContent], [false, "さっき まちがえたよ"]);
  assert.equal(h.get("word-lesson-meaning").className, "is-waiting");
  await h.run(WHOLE_LESSON);
  assert.deepEqual([...h.order], WORDS.flatMap(word => word === "BB" ? ["BB", "BB", "BB", "ja:BB"] : [word]));
  assert.deepEqual([h.counts.complete, h.history().lesson.rounds, h.history().runs[0].testFirst], [1, 7, true]);
});

test("a perfect test on two days in a row graduates; one mistake starts over", async () => {
  const h = harness({ store:{ [KEY]:JSON.stringify({ version:1, runs:[], words:{}, lesson:{ rounds:6, testFirstOn:"d5" } }) } });
  assert.equal((await fullDay(h, "d6")).stamps, 1);
  assert.equal((await fullDay(h, "d7", ["AA"])).stamps, 0);
  assert.equal((await fullDay(h, "d8")).stamps, 1);
  assert.equal(h.api.isGraduated("kid", "part1"), false);
  const last = await fullDay(h, "d9");
  assert.deepEqual([last.stamps, last.title], [2, "そつぎょう！ おめでとう！"]);
  assert.deepEqual([...h.order], WORDS, "still says every word once");
  assert.equal(h.api.isGraduated("kid", "part1"), true);
  assert.equal(h.history().lesson.graduatedOn, "d9");
  const after = await fullDay(h, "d10", ["AA"]);
  assert.deepEqual([after.stamps, after.goal], [2, "この パートは そつぎょう しました！"], "graduation is never taken away");
});

test("English and meaning are both judged, and speed is not", () => {
  const { api } = harness();
  const run = (day, english, meaning, testFirst) => ({ lesson:true, day, english, meaning, seconds:9999, testFirst, mistakes:Object.fromEntries(WORDS.map(word => [word, {}])) });
  const days = (...runs) => api.clearedDays({ runs }, runs.at(-1));
  assert.equal(days(run("d4", 11, 11), run("d5", 11, 12)), 2);
  assert.equal(days(run("d4", 12, 12), run("d5", 12, 10)), 0);
  assert.equal(days(run("d4", 12, 12), run("d5", 12, 10), run("d6", 12, 12)), 1);
  assert.equal(days(run("d5", 12, 12), run("d6", 12, 12, true)), 1, "earlier-stage results do not count for graduation");
});

test("old test records stay, and do not skip the first three rounds", async () => {
  const old = { version:1, runs:[{ at:"2026-12-01T00:00:00Z", english:12, meaning:12, seconds:60, mistakes:{ AA:{ spelling:0, meaning:0 } } }], words:{ AA:{ sessions:4 } } };
  const h = harness({ store:{ [KEY]:JSON.stringify(old) } });
  await h.begin("d1");
  await h.run(WHOLE_LESSON);
  assert.equal(h.spoken.length, 36);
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
  assert.equal(h.get("word-lesson-jumps").hidden, true);
  let restarted = null;
  await h.begin("d1", { onJump:sample => { restarted = h.begin("d1", { sample }); } });
  assert.equal(h.get("word-lesson-jumps").hidden, false);
  await h.run(3000);
  h.get("word-lesson-jump").click();
  await restarted;
  await h.toReady();
  assert.equal(h.get("word-lesson-action").textContent, "はじめる");
  assert.deepEqual([h.spoken.length, h.counts.quit, h.counts.complete, h.history()], [12, 0, 0, null]);
});

test("the app offers the jump only in the preview, and a jump keeps what the lesson was for", () => {
  // MQ-155: the real start of the lesson in app.js runs with a stand-in lesson.
  const play = (preview, body) => {
    const lesson = { starts:[], start(options) { lesson.starts.push(options); return Promise.resolve(); }, begin() {}, quit() {} };
    return loadModeRuntime({ real:["startWordLessonMode"], spies:["openPhonicsRewardSelection", "showFixedScreenWhenReady"], settings:{ dailyTargetCounts:{ "dolch-basic":1 } },
      globals:() => ({ windowProperties:{ MQWordLesson:lesson } }) }, (runtime) => {
      lesson.starts.length = 0;
      runtime.document.getElementById("app-version").classList.toggle("is-preview", preview);
      return body(runtime, lesson.starts);
    });
  };
  play(false, (runtime, starts) => {
    runtime.tap("dolch-basic");
    assert.deepEqual([starts.length, starts[0].part, starts[0].onJump], [1, "part1", null], "never shown in production");
  });
  const target = { rounds:3 };
  // The child's own lesson: after the jump it still counts, once, and leads to the vehicles.
  play(true, (runtime, starts) => {
    runtime.tap("dolch-basic");
    runtime.events.length = 0;
    starts[0].onJump(target);
    assert.deepEqual([starts.length, starts[1].part, plain(starts[1].sample)], [2, "part1", target]);
    assert.equal(typeof starts[1].onJump, "function", "and can jump again");
    starts[1].onComplete();
    assert.deepEqual(plain(runtime.events), [["save-mission", { "dolch-basic":1 }], ["openPhonicsRewardSelection"]]);
  });
  // A sample opened from the developer tools: it never counts, before or after a jump.
  play(true, (runtime, starts) => {
    runtime.get("startWordLessonMode")("dolch-basic", { rounds:0 });
    runtime.events.length = 0;
    starts[0].onJump(target);
    starts[1].onComplete();
    assert.deepEqual(plain(runtime.store.mission?.completedCounts ?? {}), {});
    assert.deepEqual([runtime.spies.openPhonicsRewardSelection.calls.length, plain(runtime.spies.showFixedScreenWhenReady.calls)], [0, [["start-screen"]]]);
  });
});

test("from round four there is no Japanese, and the pace stays the same", async () => {
  const h = harness({ store:roundsOf(3) });
  await h.begin("d4");
  assert.deepEqual([h.get("word-lesson-meaning").className, litDots(h)], ["", 0]);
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

test("the second check-only button goes straight to the test, without a record", async () => {
  const h = harness();
  let restarted = null;
  await h.begin("d1", { onJump:sample => { restarted = h.begin("d1", { sample }); } });
  h.get("word-lesson-jump-first").click();
  await restarted;
  await h.run(1300);
  assert.equal(h.shown.at(-1), "dolch-test-screen");
  await h.takeTest();
  h.get("dolch-test-finish").click();
  await h.run(WHOLE_LESSON);
  assert.deepEqual([h.counts.complete, h.history()], [1, null]);
});

test("the QA sample keeps no record", async () => {
  const h = harness();
  await h.begin("d1", { sample:{ rounds:3 } });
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
  // What the parent screen shows and what the child is asked for must agree.
  const target = (dailyTargetCounts, id = "dolch-part3") => { const { parent, child } = missionTargets({ dailyTargetCounts, enabledModes:{} }); assert.equal(child[id], parent[id]); return parent[id]; };
  assert.equal(target({ "dolch-part3":1, "dolch-part3-test":0 }), 1);
  assert.equal(target({ "dolch-part3":0, "dolch-part3-test":2 }), 2);
  assert.equal(target({ "dolch-part3":0, "dolch-part3-test":0 }), 0);
  assert.equal(target({}), 0, "never adds a new daily task by itself");
  assert.equal(target({ normal:3 }, "normal"), 3);
});
