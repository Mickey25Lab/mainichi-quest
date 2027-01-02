// えいごで おはなし（MQ-22）：音の順番、自動で進む時間、中断と再開、保存しないことを確かめる。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { shownModes, missionTargets, loadModeRuntime } = require("./mode-select-helper.cjs");
const { runApp, plain } = require("./app-runtime-helper.cjs");
const { loadVehicleScripts } = require("./vehicle-data-helper.cjs");
const root = path.resolve(__dirname, "../dist"), read = file => fs.readFileSync(path.join(root, file), "utf8");
const art = read("scripts/english-talk-art.js"), source = read("scripts/english-talk.js");

function harness({ friends = ["a.webp"] } = {}) {
  const els = new Map(), timers = new Map(), listeners = {}, spoken = [], open = [], shown = [], saving = [];
  const pictures = { fetched:new Set(), shown:new Set() }; // small pictures loaded in advance, and drawn on the screen
  const counts = { complete:0, quit:0, asked:0 }, control = { fail:0, lengths:{} };
  let id = 0, now = 0, voice = null, prepared = [];
  class El {
    constructor() { Object.assign(this, { handlers:{}, dataset:{}, hidden:false, textContent:"", innerHTML:"", list:new Set() });
      this.style = { setProperty() {} };
      this.classList = { add:x => this.list.add(x), remove:x => this.list.delete(x), contains:x => this.list.has(x), toggle:(x, on) => on ? this.list.add(x) : this.list.delete(x) }; }
    get innerHTML() { return this.markup; }
    set innerHTML(markup) { this.markup = markup; for (const [, name] of markup.matchAll(/src="\.\/assets\/ui\/english-talk\/([^"]+)"/g)) pictures.shown.add(name); }
    get src() { return this.file; }
    set src(file) { this.file = file; if (file.startsWith("./assets/ui/english-talk/")) pictures.fetched.add(file.split("/").at(-1)); }
    append() {} querySelectorAll(selector) { return this.found?.[selector] || ((this.found ||= {})[selector] = [new El(), new El(), new El()]); } querySelector(selector) { return (this.inner ||= {})[selector] ||= new El(); }
    setAttribute() {} addEventListener(name, fn) { this.handlers[name] = fn; } decode() { return Promise.resolve(); }
    click() { this.handlers.click?.(); }
  }
  const window = {
    setTimeout:(fn, ms) => { timers.set(++id, { fn, at:now + ms }); return id; }, clearTimeout:key => timers.delete(key),
    addEventListener:(name, fn) => { listeners[name] = fn; },
    MQPhonicsWords:{ prepareReadingFonts:() => Promise.resolve() },
    MQEnglishVoice:{
      keepOpen:on => open.push(on), prepare:clips => { prepared = [...clips]; }, stop() { timers.delete(voice); voice = null; },
      speak(text, on) {
        this.stop();
        spoken.push([on.clip, now]);
        if (control.fail) { control.fail--; on.onerror(); return; }
        on.onstart?.(control.unknown ? undefined : control.lengths[on.clip] || 1000);
        voice = window.setTimeout(() => { voice = null; on.onend?.(); }, control.lengths[on.clip] || 1000);
      }
    }
  };
  const get = key => { if (!els.has(key)) els.set(key, new El()); return els.get(key); };
  const document = { hidden:false, getElementById:get, createElement:() => new El(), addEventListener:(name, fn) => { listeners[name] = fn; } };
  // 保存先には触らないはずなので、少しでも触ったら saving に残す（try で囲んであっても見つかる）。
  const watched = name => new Proxy({}, { get(_, key) { saving.push(name + "." + String(key)); return () => null; }, set(_, key) { saving.push(name + "." + String(key)); return true; } });
  const localStorage = watched("localStorage");
  Object.assign(window, { localStorage, sessionStorage:localStorage, MQProfileStorage:watched("MQProfileStorage") });
  const sandbox = { window, document, navigator:{}, console, Image:El, Date:{ now:() => now }, localStorage, sessionStorage:localStorage };
  vm.createContext(sandbox);
  vm.runInContext(art, sandbox);
  vm.runInContext(source, sandbox);
  const api = window.MQEnglishTalk;
  return {
    api, get, spoken, open, shown, saving, pictures, counts, control, listeners, document, prepared:() => prepared, clips:() => spoken.map(x => x[0]),
    begin(extra = {}) {
      api.start({ lessonId:"1-1", title:"あいさつ 1-1", friends, show:x => shown.push(x), onComplete:() => counts.complete++, onQuit:() => counts.quit++, onQuitRequest:() => { counts.asked++; api.pause(); }, ...extra });
      api.begin();
    },
    run(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
        if (!next) break;
        now = next[1].at; timers.delete(next[0]); next[1].fn();
      }
      now = end;
    },
    until(clip) { for (let i = 0; i < 4000 && spoken.at(-1)?.[0] !== clip; i++) this.run(100); assert.equal(spoken.at(-1)?.[0], clip); }
  };
}
const kinds = steps => Array.from(steps, step => step.clip || step.label || step.ms);

test("each answer is heard once in Japanese, then in English and imitated three times; other answers get the same practice", () => {
  const { api } = harness();
  const once = ["english/hello-boy", "まねしてみよう！", 300];
  assert.deepEqual(kinds(api.build("answer", 0, [0])), ["talk/hello-boy", 2100, ...once, ...once, ...once, 800]);
  const steps = kinds(api.build("answer", 2, [0, 0, 1]));
  for (const [clip, times] of [["im-good", 3], ["im-great", 3], ["not-so-good", 3]]) assert.equal(steps.filter(x => x === "english/" + clip + "-boy").length, times, clip);
  assert.equal(steps[0], 500, "a short pause after a card is tapped");
  assert.ok(steps.indexOf("english/im-good-boy") < steps.indexOf("talk/n-all") && steps.indexOf("talk/n-all") < steps.indexOf("english/im-great-boy"));
});

test("Japanese never starts right after English, so it cannot cover a child who repeats at once", () => {
  const { api } = harness();
  assert.deepEqual(kinds(api.build("choose", 0)), ["talk/hello", 2100, "english/hello", 2000]);
  assert.deepEqual(kinds(api.build("choose", 2)), ["talk/how-are-you", 2100, "english/how-are-you", 2000, "talk/n-choose"]);
  for (const [screen, indexes] of [["choose", [0, 1, 2, 3]], ["talk", [0]]]) for (const index of indexes) for (const picked of [0, 1, 2]) {
    const picks = [0, 0, picked, 0];
    // 問いかけと答えの画面は続けて進むので、つなげて調べる。
    const steps = Array.from(screen === "choose" ? [...api.build("choose", index, picks), ...api.build("answer", index, picks)] : api.build(screen, index, picks));
    let quiet = Infinity;
    for (const step of steps) {
      if (step.kind.endsWith("-ja")) assert.ok(quiet >= 2000, `${screen} ${index} ${step.clip} after ${quiet}ms`);
      if (step.clip) quiet = step.kind.endsWith("-ja") ? Infinity : 0; else quiet += step.ms;
    }
  }
});

test("the child is told to answer by voice twice, and by the same chime every time", () => {
  const h = harness(), steps = [...h.api.build("talk")], turns = steps.filter(x => x.label === "きみの ばん！");
  assert.deepEqual(turns.map(x => x.chime), Array(4).fill("talk/your-turn"));
  assert.deepEqual(steps.filter(x => x.label && x.label !== "きみの ばん！").map(x => x.chime), Array(6).fill(undefined), "the chime means only: think and answer by yourself");
  assert.deepEqual(steps.filter(x => x.clip === "talk/n-answer").map(x => x.on), [0, 1]);
  h.control.lengths = { "talk/your-turn":600, "talk/n-answer":1000, "english/hello":800 };
  h.begin();
  h.run(5100);
  h.until("talk/n-talk"); h.until("english/hello");
  const at = clip => h.spoken.findLast(x => x[0] === clip)[1];
  h.until("talk/n-answer");
  assert.equal(at("talk/n-answer") - at("english/hello"), 800 + 1500, "a child who answers at once is not covered");
  h.until("talk/your-turn");
  assert.equal(at("talk/your-turn") - at("talk/n-answer"), 1300);
  assert.equal(h.get("english-talk-cue").hidden, false, "the chime and the gauge start together");
  const blue = () => h.get("english-talk-cue").classList.contains("is-answer");
  assert.equal(blue(), true, "the answer turn has its own color");
  h.until("english/hello-boy");
  assert.equal(at("english/hello-boy") - at("talk/your-turn"), 4000, "the chime takes no time from the child");
  h.run(1100);
  assert.deepEqual([h.get("english-talk-cue-label").textContent, blue()], ["まねしてみよう！", false], "imitating stays yellow");
  h.until("english/how-are-you"); h.until("talk/your-turn");
  assert.equal(at("talk/your-turn") - at("english/how-are-you"), 1000 + 800, "from the third question, only the chime");
});

test("the boy's mouth moves while the child speaks, and rests before and after so it never flaps without a break", () => {
  const h = harness(), screen = h.get("english-talk-screen"), faces = [];
  // 本物の画面と同じく、.et-face には男の子の顔も含まれる。
  const mouth = selector => { const face = screen.querySelectorAll(selector)[0].querySelector(".et-boy"); faces.push(face); return () => face.classList.contains("is-talking"); };
  const practice = mouth(".et-answer"), talk = mouth(".et-who.et-right");
  screen.querySelectorAll(".et-face").push(...faces);
  const times = (moving, ms) => { const list = [[0, moving()]]; for (let t = 100; t <= ms; t += 100) { h.run(100); if (moving() !== list.at(-1)[1]) list.push([t, moving()]); } return list; };
  h.begin(); h.run(5100);
  h.until("english/hello-boy");
  // 声1.0秒（口は0.8秒まで） → 閉じる0.5 → 動く2.0 → 閉じる0.2＋0.3 → 次の声
  const turn = [[0, true], [800, false], [1300, true], [3300, false], [3800, true]];
  assert.deepEqual(times(practice, 4000), turn, "practice");
  h.until("talk/n-answer"); h.until("talk/your-turn");
  assert.deepEqual(times(talk, 4000), [[0, false], [500, true], [3500, false], [4000, true]], "answering");
  assert.deepEqual(times(talk, 4000), turn.slice(0, 4), "imitating the right answer");
  // 口が動く前に止めたら、止まっている間に動き出さない。
  h.until("talk/your-turn"); h.run(100);
  h.listeners.blur(); h.run(5000);
  assert.equal(talk(), false);
  // 声の長さが分からないときは、声の終わりで閉じる。閉じている長さは変えない。
  const other = harness(), face = other.get("english-talk-screen").querySelectorAll(".et-answer")[0].querySelector(".et-boy");
  other.get("english-talk-screen").querySelectorAll(".et-face").push(face);
  other.control.unknown = true;
  other.begin(); other.run(5100); other.until("english/hello-boy");
  const open = [900, 200, 300, 200].map(ms => { other.run(ms); return face.classList.contains("is-talking"); });
  assert.deepEqual(open, [true, false, false, true]);
});

test("leaving during the child's turn stops it, and つづける gives the chime and the whole turn again", () => {
  const h = harness();
  h.begin(); h.run(5100);
  h.until("talk/your-turn");
  h.listeners.blur(); h.run(60000);
  assert.equal(h.clips().at(-1), "talk/your-turn");
  const heard = h.spoken.length;
  h.get("english-talk-action").click(); h.run(1300);
  assert.deepEqual([h.spoken.length, h.clips().at(-1)], [heard + 1, "talk/your-turn"]);
  h.until("english/hello-boy");
  assert.equal(h.spoken.at(-1)[1] - h.spoken.at(-2)[1], 4000);
});

test("the check-only button appears only when asked for, and goes straight to the conversation without a record", () => {
  const h = harness(), notes = [], log = { note:x => notes.push(x), mark() {} }, home = () => h.get("english-talk-body").innerHTML;
  h.begin({ log });
  assert.doesNotMatch(home(), /english-talk-jump/);
  h.api.quit();
  h.begin({ log, canJump:true });
  assert.match(home(), /おはなしから始める/);
  h.get("english-talk-jump").click();
  h.run(1300);
  assert.equal(h.clips().at(-1), "talk/n-talk");
  h.run(600000);
  assert.deepEqual([h.counts.complete, notes.length], [1, 0]);
});

test("the check-only arrow moves one place forward at a time, works with the back arrow, and leaves no record", () => {
  const h = harness(), notes = [], log = { note:x => notes.push(x), mark() {} }, skip = () => h.get("english-talk-skip");
  h.begin({ log });
  h.run(5100);
  assert.equal(skip().hidden, true, "never shown to children");
  h.api.quit();
  h.begin({ log, canJump:true });
  assert.equal(skip().hidden, false);
  const heard = [];
  skip().click(); h.run(1300); heard.push(h.clips().at(-1));
  for (let i = 0; i < 15; i++) { skip().click(); h.run(600); heard.push(h.clips().at(-1)); }
  assert.deepEqual(heard, ["talk/hello", "talk/hello-boy", "talk/good-morning", "talk/good-morning-boy", "talk/how-are-you", "talk/im-great-boy", "talk/n-all",
    "talk/nice-to-meet-you", "talk/nice-to-meet-you-too-boy", "talk/n-talk", "english/hello", "english/good-morning", "english/how-are-you", "talk/n-more", "english/nice-to-meet-you", heard.at(-1)]);
  assert.match(heard.at(-1), /^english\/(good-job|great|you-did-it|nice-work)$/);
  assert.equal(skip().hidden, true, "nothing after the last screen");
  h.get("english-talk-back").click(); h.run(100);
  assert.deepEqual([h.clips().at(-1), skip().hidden], ["english/nice-to-meet-you", false]);
  // 止まっているときは音の準備を待ってから鳴らす。やめる確認中は動かない。
  h.listeners.blur(); skip().click(); h.run(1300);
  assert.match(h.clips().at(-1), /^english\/(good-job|great|you-did-it|nice-work)$/);
  h.get("english-talk-back").click(); h.run(100); h.get("english-talk-quit").click(); skip().click(); h.run(60000);
  assert.equal(h.clips().at(-1), "english/nice-to-meet-you");
  h.api.resume(); h.run(600000);
  assert.deepEqual([h.counts.complete, notes.length], [1, 0]);
});

test("the app offers the check-only button only in the preview", () => {
  for (const preview of [false, true]) {
    const starts = [], lesson = { start(options) { starts.push(options); return Promise.resolve(); }, begin() {}, quit() {} };
    loadModeRuntime({ real:["startEnglishTalkMode"], spies:["openPhonicsRewardSelection", "showFixedScreenWhenReady"], settings:{ dailyTargetCounts:{ "english-talk-part1":1 } },
      globals:() => ({ windowProperties:{ MQEnglishTalk:lesson } }) }, runtime => {
      starts.length = 0;
      runtime.document.getElementById("app-version").classList.toggle("is-preview", preview);
      runtime.tap("english-talk-part1");
      assert.deepEqual(starts.map(x => x.canJump), [preview]);
    });
  }
});

test("after a phrase the next voice waits as long as the phrase took, plus a moment, so a child who repeats it is not covered", () => {
  const h = harness(), startOf = clip => h.spoken.find(x => x[0] === clip)[1];
  h.control.lengths = { "talk/hello":800, "talk/hello-boy":900, "talk/nice-to-meet-you-too-boy":1700, "talk/how-are-you":60000 };
  h.begin();
  h.until("english/nice-to-meet-you-too-boy");
  assert.equal(startOf("english/hello") - startOf("talk/hello"), 800 + 1500, "short phrase");
  assert.equal(startOf("english/hello-boy") - startOf("talk/hello-boy"), 900 + 1600);
  assert.equal(startOf("english/nice-to-meet-you-too-boy") - startOf("talk/nice-to-meet-you-too-boy"), 1700 + 2400, "long phrase");
  assert.equal(startOf("english/how-are-you") - startOf("talk/how-are-you"), 60000 + 3700, "a voice that never seemed to end does not hold the lesson");
  // ほめ言葉も、英語 → 間 → 日本語。
  for (let i = 0; i < 2000 && !/^talk\/(good-job|great|you-did-it|nice-work)$/.test(h.clips().at(-1)); i++) h.run(100);
  assert.equal(h.spoken.at(-1)[1] - h.spoken.at(-2)[1], 1000 + 1700);
});

test("in the conversation the child answers, hears the right pronunciation and says it again", () => {
  const { api } = harness();
  const steps = api.build("talk", 0, [0, 0, 2]), names = kinds(steps);
  assert.deepEqual(names.slice(0, 10), ["talk/n-talk", 800, "english/hello", 2100, "talk/n-answer", 300, "きみの ばん！", "english/hello-boy", "まねしてみよう！", 1000]);
  assert.equal(names.filter(x => x === "まねしてみよう！").length, 6);
  assert.deepEqual(Array.from(steps.filter(x => x.label).slice(0, 2), x => x.ms), [4000, 2500]);
  const from = names.indexOf("english/how-are-you"), to = names.indexOf("english/nice-to-meet-you");
  assert.deepEqual(names.slice(from + 3, to), ["english/not-so-good-boy", "まねしてみよう！", 800, "talk/n-more",
    800, "talk/im-great-boy", 2100, "english/im-great-boy", "まねしてみよう！", 800, "talk/im-good-boy", 2100, "english/im-good-boy", "まねしてみよう！", 1000]);
  assert.deepEqual(Array.from(steps.filter(x => x.stage === "all" && x.label), x => [x.card, x.ms]), [[0, 2500], [1, 2500]], "each other answer lights its own card while the child repeats it");
});

test("without any tap the lesson starts, picks the leftmost answer, and completes once", () => {
  const h = harness();
  h.begin();
  assert.deepEqual(h.shown, ["english-talk-screen"]);
  h.run(4900);
  assert.equal(h.spoken.length, 0);
  h.run(200);
  assert.equal(h.clips()[0], "talk/hello", "starts after 5 seconds");
  h.until("talk/n-choose");
  h.run(1000 + 9900);
  assert.equal(h.clips().at(-1), "talk/n-choose");
  h.run(1000);
  assert.equal(h.clips().at(-1), "talk/im-great-boy", "leftmost after 10 seconds");
  h.until("english/nice-to-meet-you-too-boy");
  for (let i = 0; i < 2000 && !/^english\/(good-job|great|you-did-it|nice-work)$/.test(h.clips().at(-1)); i++) h.run(100);
  h.run(9700);
  assert.equal(h.counts.complete, 0);
  h.run(400);
  assert.deepEqual([h.counts.complete, h.counts.quit, h.open.at(-1)], [1, 0, false], "finishes 10 seconds after the last screen appears");
  h.run(60000);
  assert.equal(h.counts.complete, 1);
});

test("cards appear when the teacher has finished the question, and a tap cuts the guide short", () => {
  const h = harness(), row = () => h.get("english-talk-row").classList, tap = i => h.get("english-talk-screen").querySelectorAll(".et-answer")[i].click();
  h.begin();
  h.run(5100);
  assert.equal(row().contains("is-hidden"), true, "only the teacher at first");
  h.until("english/hello"); h.run(1000);
  assert.deepEqual([row().contains("is-hidden"), row().contains("is-asking")], [false, false], "a single answer is shown but not tappable");
  h.until("talk/how-are-you");
  tap(1); h.run(100);
  assert.equal(h.clips().at(-1), "talk/how-are-you", "too early to choose");
  h.until("english/how-are-you");
  tap(1);
  assert.equal(row().contains("is-hidden"), true);
  h.run(1000);
  assert.deepEqual([row().contains("is-hidden"), row().contains("is-asking")], [false, true]);
  h.until("talk/n-choose"); h.run(100);
  h.get("english-talk-quit").click(); tap(2);
  h.api.resume(); h.run(1300);
  assert.equal(h.clips().at(-1), "talk/n-choose", "a tap behind the quit dialog does nothing");
  tap(1); h.run(490);
  assert.equal(h.clips().at(-1), "talk/n-choose");
  h.run(20);
  assert.equal(h.clips().at(-1), "talk/im-good-boy", "half a second after the tap");
  assert.equal(row().contains("is-asking"), false);
  tap(2); h.run(1000);
  assert.equal(h.clips().includes("talk/not-so-good-boy"), false, "chosen only once");
});

test("in the conversation speech bubbles appear one after another", () => {
  const h = harness(), duel = () => h.get("english-talk-duel").innerHTML, bubbles = () => ["et-left", "et-right"].map(side => duel().includes("et-bubble et-down " + side));
  h.begin();
  h.run(5100);
  h.until("talk/n-talk");
  assert.deepEqual(bubbles(), [false, false]);
  h.run(1100);
  assert.deepEqual(bubbles(), [false, false]);
  h.until("english/hello");
  assert.deepEqual(bubbles(), [true, false]);
  h.run(2500);
  assert.deepEqual([bubbles(), h.get("english-talk-cue").hidden], [[true, false], true], "time to take in the question");
  h.until("talk/n-answer");
  assert.deepEqual([bubbles(), h.get("english-talk-cue").hidden], [[true, true], true], "the bubble comes with the voice");
  assert.match(duel(), /こたえてみよう！/);
  h.until("talk/your-turn");
  assert.deepEqual([bubbles(), h.get("english-talk-cue").hidden], [[true, true], false]);
  h.until("english/good-morning");
  assert.deepEqual(bubbles(), [true, false], "the next question starts with the teacher again");
  // 3問目からは声がない。先生が言い終えて0.8秒後に、吹き出しと番を同時に出す。
  h.until("english/how-are-you"); h.run(1700);
  assert.deepEqual([bubbles(), h.get("english-talk-cue").hidden], [[true, false], true]);
  h.run(200);
  assert.deepEqual([bubbles(), h.get("english-talk-cue").hidden], [[true, true], false], "the bubble and the child's turn start together");
});

test("the first sound waits for the audio output to wake even when start is tapped at once", () => {
  const h = harness();
  h.begin();
  h.get("english-talk-start").click();
  h.run(1100);
  assert.equal(h.spoken.length, 0);
  h.run(200);
  assert.equal(h.clips()[0], "talk/hello");
});

test("nothing advances while the quit dialog is open or another app is in front", () => {
  const h = harness();
  h.begin();
  h.get("english-talk-quit").click();
  h.run(60000);
  assert.equal(h.spoken.length, 0, "home waits");
  h.api.resume();
  h.run(5100);
  h.until("english/hello-boy");
  const heard = h.spoken.length;
  h.document.hidden = true; h.listeners.visibilitychange();
  h.run(60000);
  assert.equal(h.spoken.length, heard);
  h.document.hidden = false; h.listeners.visibilitychange();
  assert.deepEqual([h.get("english-talk-action").hidden, h.get("english-talk-action").textContent], [false, "つづける"]);
  h.get("english-talk-action").click();
  h.run(1300);
  assert.equal(h.clips().at(-1), "english/hello-boy", "repeats the interrupted sound");
  assert.equal(h.get("english-talk-action").hidden, true);
  h.get("english-talk-quit").click();
  h.api.resume(); h.api.quit();
  h.run(60000);
  assert.deepEqual([h.counts.quit, h.counts.complete, h.open.at(-1)], [1, 0, false]);
});

test("a silent recording asks for one tap and then never blocks the lesson", () => {
  const h = harness();
  h.begin();
  h.control.fail = 2;
  h.run(5100);
  assert.equal(h.get("english-talk-action").hidden, false);
  h.get("english-talk-action").click();
  h.run(1200 + 1400 + 2100);
  assert.equal(h.clips().at(-1), "english/hello", "moves on after the second failure");
});

test("the back arrow returns to the start of the question, then to the one before", () => {
  const h = harness(), back = () => h.get("english-talk-back").click();
  h.begin();
  h.run(5100);
  assert.equal(h.get("english-talk-back").hidden, true, "hidden on the first question");
  h.until("english/good-morning-boy");
  back(); h.run(10);
  assert.equal(h.clips().at(-1), "talk/good-morning");
  back(); h.run(10);
  assert.equal(h.clips().at(-1), "talk/hello");
  h.until("talk/n-more");
  back(); h.run(10);
  assert.equal(h.clips().at(-1), "english/good-morning", "previous conversation");
});

test("MQ-109: the chosen answers are noted, and whether the child chose or the time ran out", () => {
  for (const chosen of [true, false]) {
    const h = harness(), notes = [];
    h.begin({ log:{ mark() {}, note:entry => notes.push(plain(entry)) } });
    if (chosen) {
      h.until("talk/n-choose"); h.run(1100);
      h.get("english-talk-screen").querySelectorAll(".et-answer")[2].click();
    }
    h.run(600000);
    assert.equal(h.counts.complete, 1);
    assert.deepEqual(notes.map(({ problem, answer = "" }) => problem + "=" + answer), ["HELLO=HELLO", "GOOD-MORNING=GOOD-MORNING", chosen ? "HOW-ARE-YOU=NOT-SO-GOOD" : "HOW-ARE-YOU=IM-GREAT", "NICE-TO-MEET-YOU=NICE-TO-MEET-YOU-TOO", "TALK="]);
    assert.equal(notes[2].auto, !chosen);
    assert.ok(notes.every(({ outcome }) => outcome === "p"));
  }
});

test("every sound and picture is shipped, prepared in advance, and none is unused", () => {
  const used = new Set(), drawn = new Set(), add = steps => steps.forEach(s => [s.clip, s.chime].filter(Boolean).forEach(x => used.add(x)));
  for (const lessonId of ["1-1", "1-2"]) {
    const h = harness();
    h.begin({ lessonId });
    for (let q = 0; q < 4; q++) for (const screen of ["choose", "answer"]) add(h.api.build(screen, q));
    add(h.api.build("talk"));
    for (const clip of used) if (lessonId === "1-1") assert.ok(h.prepared().includes(clip), clip);
    h.run(600000);
    assert.equal(h.counts.complete, 1);
    for (const clip of h.clips()) assert.ok(h.prepared().includes(clip), `${lessonId}: ${clip}`);
    assert.deepEqual([...h.pictures.fetched].sort(), [...h.pictures.shown].sort(), `${lessonId}: pictures loaded in advance`);
    h.pictures.shown.forEach(name => drawn.add(name));
    assert.deepEqual(h.saving, [], "nothing is saved from the first screen to the last");
  }
  for (const praise of ["good-job", "great", "you-did-it", "nice-work"]) add(harness().api.build("done", 0, [], [praise, "", ""]));
  for (const clip of used) assert.ok(fs.statSync(path.join(root, "assets/audio", clip + ".mp3")).size > 3000, clip);
  assert.deepEqual(fs.readdirSync(path.join(root, "assets/audio/talk")).map(f => "talk/" + f.replace(".mp3", "")).sort(), [...used].filter(x => x.startsWith("talk/")).sort());
  assert.deepEqual([...drawn].sort(), fs.readdirSync(path.join(root, "assets/ui/english-talk")).sort());
});

test("MQ-225: the second lesson runs by the same rules, and the first one is unchanged after it", () => {
  const h = harness(), notes = [], log = { mark() {}, note:entry => notes.push(plain(entry)) };
  h.begin({ lessonId:"1-2", title:"あいさつ 1-2", log });
  assert.match(h.get("english-talk-body").innerHTML, /あいさつ 1-2/);
  const once = ["english/youre-welcome-boy", "まねしてみよう！", 300];
  assert.deepEqual(kinds(h.api.build("choose", 0)), ["talk/thank-you", 2100, "english/thank-you", 2000]);
  assert.deepEqual(kinds(h.api.build("answer", 0)), ["talk/youre-welcome-boy", 2100, ...once, ...once, ...once, 800]);
  h.until("talk/n-choose"); h.run(1100);
  h.get("english-talk-screen").querySelectorAll(".et-answer")[1].click();
  h.run(600000);
  assert.deepEqual(notes.map(({ problem, answer = "" }) => problem + "=" + answer), ["THANK-YOU=YOURE-WELCOME", "GOODBYE=SEE-YOU", "SEE-YOU-TOMORROW=SEE-YOU-TOMORROW", "HAVE-A-NICE-DAY=YOU-TOO", "TALK="]);
  assert.deepEqual([h.counts.complete, h.clips().filter(x => x === "talk/your-turn").length], [1, 4]);
  h.begin();
  h.run(5100);
  assert.equal(h.clips().at(-1), "talk/hello");
});

test("the mode is off for existing children, never writes save data, and leads to the vehicle selection", () => {
  // MQ-155: checked on the running quest list and quest counting.
  const on = { dailyTargetCounts:{ "english-talk-part1":1 } };
  const shown = shownModes(on)["english-talk-part1"];
  assert.deepEqual([shown.title, shown.detail, shown.hidden], ["えいごで おはなし", "あいさつ 1-1", false]);
  // A child whose saved settings never mention the mode does not get it.
  for (const existing of [{}, { dailyTargetCounts:{ normal:2 }, enabledModes:{ counting1:true } }]) {
    assert.equal(missionTargets(existing).parent["english-talk-part1"], 0);
    assert.equal(missionTargets(existing).child["english-talk-part1"], 0);
    assert.equal(shownModes(existing)["english-talk-part1"].hidden, true);
  }
  assert.equal(missionTargets({ enabledModes:{ "english-talk-part1":true } }).child["english-talk-part1"], 1, "turning it on offers it once a day");
  // MQ-225: the second lesson is its own mode, with its own count. Turning the first one on does not turn it on.
  assert.deepEqual(shownModes(on)["english-talk-part1-2"].hidden, true);
  const second = shownModes({ dailyTargetCounts:{ "english-talk-part1-2":1 } });
  assert.deepEqual([second["english-talk-part1-2"].detail, second["english-talk-part1-2"].hidden, second["english-talk-part1"].hidden], ["あいさつ 1-2", false, true]);
  // Finishing the talk counts the round for this mode, then opens the vehicle selection.
  const talk = { start:(options) => { talk.options = options; return Promise.resolve(); }, begin() {}, quit() {} };
  loadModeRuntime({ real:["startEnglishTalkMode"], spies:["openPhonicsRewardSelection"], settings:on, globals:() => ({ windowProperties:{ MQEnglishTalk:talk } }) }, (runtime) => {
    talk.options = null;
    runtime.tap("english-talk-part1");
    assert.equal(typeof talk.options?.onComplete, "function", "the tap starts the talk");
    assert.deepEqual([talk.options.lessonId, talk.options.title], ["1-1", "あいさつ 1-1"]);
    assert.deepEqual(plain(runtime.get("activeMissionAttempt")), { mode:"english-talk-part1", date:"2026-01-15", profileId:"profile-1" });
    runtime.events.length = 0;
    talk.options.onComplete();
    assert.deepEqual(runtime.events, [["save-mission", { "english-talk-part1":1 }], ["openPhonicsRewardSelection"]], "counted first, then the selection");
  });
});

test("the friends that cheer at the end are the child's own vehicles and buddies, and choosing them changes nothing", () => {
  const friendsOf = (progress) => {
    const child = Object.freeze({ rewardProgress:Object.freeze(progress.map(entry => Object.freeze(entry))) }); // a write to the child's record would throw
    const app = runApp({ take:["englishTalkFriends", "vehicles", "collectionDisplayOrder", "isRestingVehicle", "activeVehicles", "rarityConfig", "vehicleArtworkPath", "vehicleProgress", "emptyVehicleProgress"], page:false, globals:() => ({ state:child, windowProperties:loadVehicleScripts() }) });
    assert.deepEqual(app.autoNames, []);
    return plain(app.get("englishTalkFriends")());
  };
  const vehicle = stem => `./assets/collection/01_vehicle/${stem}_vehicle.webp`, none = { discovered:false }, met = { discovered:true, stage:2 };
  assert.deepEqual(friendsOf([]), ["01_patrol_car", "02_fire_engine", "03_ambulance"].map(vehicle), "no vehicle yet: the first three");
  assert.deepEqual(friendsOf([none, met, none, { ...met, hatched:true }]), [vehicle("02_fire_engine"), vehicle("04_delivery_truck"), loadVehicleScripts().BuddyHatch.get(3).src]);
});
