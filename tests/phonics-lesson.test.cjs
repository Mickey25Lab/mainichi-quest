// MQ-157：「フォニックスでよんでみよう」を、本物のコードで最初から最後まで動かす。
// 声と時計だけを代役にする。声は、鳴らした場所（clip）と時刻を記録し、決まった長さで終わる。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadWordPage } = require("./word-page-helper.cjs");

const root = path.resolve(__dirname, "..");
const voiceMs = 400;

async function open({ canSkip = false, fails = () => false, begin = true } = {}) {
  const page = loadWordPage({ scripts:["scripts/phonics-words.js", "scripts/english-talk-art.js", "scripts/phonics-lesson.js"] });
  const { window } = page, clips = [], notes = [], prepared = new Set(), counts = { complete:0, quit:0, quitAsked:0, open:null }, shown = [];
  let pending = 0;
  window.MQEnglishVoice = {
    keepOpen(on) { counts.open = on; },
    prepare(list, options) { assert.equal(options.clip, true); for (const clip of list) prepared.add(clip); },
    stop() { window.clearTimeout(pending); },
    speak(text, on) {
      this.stop();
      clips.push({ clip:on.clip, at:page.now });
      assert.equal(on.recordedOnly, true, "the device voice would read the letter's name");
      if (fails(on.clip)) { on.onerror(); return; }
      on.onstart?.(voiceMs);
      pending = window.setTimeout(() => on.onend?.(), voiceMs);
    }
  };
  const log = { note:entry => notes.push(entry), mark() {} };
  const lesson = window.MQPhonicsLesson, id = name => page.get("phonics-lesson-" + name);
  await lesson.start({ log, canSkip, show:screen => shown.push(screen), onComplete() { counts.complete++; }, onQuit() { counts.quit++; }, onQuitRequest() { counts.quitAsked++; lesson.pause(); } });
  if (begin) lesson.begin();
  await page.flush();
  const title = () => id("title").textContent, tiles = () => id("letters").children;
  return {
    page, lesson, id, clips, notes, prepared, counts, shown, title, tiles, run:page.run,
    word:() => [0, 1, 2].map(i => id("small-" + i).textContent).join(""),
    lit:() => tiles().map((tile, i) => /is-lit/.test(tile.className) ? i : -1).filter(i => i >= 0),
    // 題名が変わるまで進める。
    async until(text, limit = 60000) {
      for (let spent = 0; !title().includes(text); spent += 50) { assert.ok(spent < limit, `${text} comes (now: ${title()})`); await page.run(50); }
    }
  };
}
const names = list => list.map(({ clip }) => clip.replace("phonics/", ""));

test("1語目は1文字ずつから、2語目からはボールの場面から始まり、5語で終わる", async () => {
  const h = await open(), words = [], scenes = [];
  assert.deepEqual(h.shown, ["phonics-words-screen"]);
  for (let i = 0; i < 6000 && !h.counts.complete; i++) {
    const key = h.id("count").textContent + h.title();
    if (h.title() && scenes.at(-1) !== key) scenes.push(key);
    if (words.at(-1) !== h.word()) words.push(h.word());
    await h.run(50);
  }
  assert.equal(h.counts.complete, 1);
  assert.deepEqual([...words].sort(), ["box", "cat", "dog", "pig", "sun"]);
  const later = ["ゆっくり つなげるよ", "ボールに あわせて いってみよう", "つなげると なんて よむかな？", "こたえを きいて まねしてね", "よめたね！"];
  assert.deepEqual(scenes, ["もじの おとを きいて まねしてね", ...later].map(x => "1 / 5" + x).concat([2, 3, 4, 5].flatMap(n => later.map(x => n + " / 5" + x))));
  // 声。案内は1語目だけ。2語目からは「なんて読むかな？」と「読めたね！」だけにする。
  const heard = names(h.clips), answer = word => [...word, word, ...word, word];
  const [first, ...rest] = words;
  assert.deepEqual(heard, [
    "guide-letters", ...[...first].flatMap(x => [x, x]), "guide-link", ...first, "guide-ball", "guide-read", "guide-touch", "talk/your-turn", "guide-answer", ...answer(first), "guide-praise",
    ...rest.flatMap(word => [...word, "guide-read", "talk/your-turn", ...answer(word), "guide-praise"]), "guide-cheer"
  ]);
  // 日本語の意味は声で言わない。使う声は、始める前に全部読み込み、配信ファイルにある。
  for (const { clip } of h.clips) assert.ok(h.prepared.has(clip), clip);
  for (const clip of h.prepared) assert.ok(fs.statSync(path.join(root, "dist/assets/audio", clip + ".mp3")).size > 3000, clip);
  assert.deepEqual(h.notes.map(({ problem, outcome }) => [problem, outcome]), words.map(word => [word.toUpperCase(), "p"]));
  assert.equal(h.counts.open, false);
});

test("配信するフォニックスの音は、全部どこかで使う", async () => {
  const h = await open();
  const files = fs.readdirSync(path.join(root, "dist/assets/audio/phonics")).map(file => "phonics/" + file.replace(".mp3", ""));
  assert.deepEqual(files.sort(), [...h.prepared].filter(clip => clip.startsWith("phonics/")).sort());
});

test("自分で読む時間は、文字を押しても戻らず、案内の途中なら残りの案内をやめる", async () => {
  const h = await open();
  await h.until("なんて よむかな");
  assert.equal(h.id("time").hidden, false);
  assert.match(h.id("letters").className, /is-joined/, "the letters are joined before the question");
  assert.equal(h.id("action").textContent, "こたえを きく");
  await h.run(300);
  assert.equal(names(h.clips).at(-1), "guide-read");
  h.tiles()[1].click();
  const tapped = h.page.now;
  await h.page.flush();
  assert.equal(names(h.clips).at(-1), h.word()[1]);
  assert.deepEqual(h.lit(), [1]);
  for (let i = 0; i < 4; i++) { await h.run(1200); h.tiles()[i % 3].click(); }
  await h.until("こたえを");
  assert.ok(Math.abs(h.page.now - tapped - 5600) <= 100, "5.6 seconds from the first tap, however often the letters are tapped: " + (h.page.now - tapped));
  // ほかの場面では、文字を押しても鳴らない。
  const count = h.clips.length;
  h.tiles()[0].click();
  assert.equal(h.clips.length, count);
});

test("「こたえを きく」で、すぐ答えに進む", async () => {
  const h = await open();
  await h.until("なんて よむかな");
  await h.run(300);
  h.id("action").click();
  await h.page.flush();
  assert.equal(h.title(), "こたえを きいて まねしてね");
});

test("答え合わせでは、まねする番にもカードがお手本と同じ順に光り、絵は単語の声と同時に出る", async () => {
  const h = await open();
  await h.until("こたえを");
  const turn = [], model = [];
  let pictureAt = null;
  for (let i = 0; i < 1000 && h.title().startsWith("こたえを"); i++) {
    const whole = /is-lit/.test(h.id("letters").className), state = whole ? "全部" : h.lit().join(""), list = /is-turn/.test(h.id("cue").className) ? turn : model;
    if (state && list.at(-1) !== state) list.push(state);
    if (pictureAt === null && !h.id("picture").hidden) pictureAt = names(h.clips).at(-1);
    await h.run(20);
  }
  const order = ["0", "1", "2", "全部"];
  assert.deepEqual(model, [...order, ...order]);
  assert.deepEqual(turn, [...order, ...order]);
  assert.equal(pictureAt, h.word());
});

test("ボールは最後の文字に着いて終わる。自分で言う番は音を鳴らさない", async () => {
  const h = await open();
  await h.until("ボールに");
  const before = h.clips.length;
  await h.until("なんて よむかな");
  assert.deepEqual(names(h.clips.slice(before)).filter(clip => clip !== "guide-read"), ["guide-ball"].slice(before && names(h.clips)[before - 1] === "guide-ball" ? 1 : 0));
  assert.equal(h.id("ball").style.transform, "translateX(568px)");
});

test("戻る矢印は1つ前の場面へ。最初の場面には出さず、読んだ記録は増やさない", async () => {
  const h = await open();
  assert.equal(h.id("back").hidden, true);
  assert.equal(h.id("skip").hidden, true, "the developer's arrow stays off in production");
  await h.until("よめたね");
  assert.equal(h.notes.length, 1);
  h.id("back").click();
  await h.run(300);
  assert.equal(h.title(), "こたえを きいて まねしてね");
  await h.until("よめたね");
  assert.equal(h.notes.length, 1);
  // 2語目の最初から戻ると、1語目の「よめたね！」へ。
  await h.until("ゆっくり");
  assert.equal(h.id("count").textContent, "2 / 5");
  h.id("back").click();
  await h.run(300);
  assert.deepEqual([h.id("count").textContent, h.title()], ["1 / 5", "よめたね！"]);
});

test("確認用の進む矢印は、飛ばした後の学習の記録を残さず、最後の画面では消える", async () => {
  const h = await open({ canSkip:true });
  for (let i = 0; i < 60 && !h.id("skip").hidden; i++) { h.id("skip").click(); await h.page.flush(); }
  await h.run(3000);
  assert.deepEqual([h.id("count").textContent, h.title(), h.id("action").textContent], ["5 / 5", "よめたね！", "おわる"]);
  assert.deepEqual([h.id("quit").hidden, h.id("back").hidden, h.id("cheer").hidden], [true, false, false]);
  assert.deepEqual(h.notes, []);
  h.id("action").click();
  await h.run(60000);
  assert.equal(h.counts.complete, 1);
});

test("別のアプリに移ると止まり、「つづける」で同じ場面の最初から始まる", async () => {
  const h = await open();
  await h.until("ゆっくり");
  await h.run(300);
  h.page.listeners.window.blur.forEach(fn => fn());
  const count = h.clips.length;
  await h.run(60000);
  assert.equal(h.clips.length, count);
  assert.equal(h.id("action").textContent, "つづける");
  h.id("action").click();
  await h.run(1000);
  assert.equal(h.clips.length, count, "the sound output needs time to wake");
  await h.run(400);
  assert.equal(names(h.clips).at(-1), "guide-link");
});

test("×の確認中は止まり、続ければ同じ場面から、やめれば終わる", async () => {
  const h = await open();
  await h.until("ボールに");
  h.id("quit").click();
  assert.equal(h.counts.quitAsked, 1);
  const count = h.clips.length;
  h.id("back").click(); h.id("action").click();
  await h.run(60000);
  assert.equal(h.clips.length, count);
  h.lesson.resume();
  await h.run(300);
  assert.equal(h.title(), "ボールに あわせて いってみよう");
  h.id("quit").click();
  h.lesson.resume(); h.lesson.quit();
  await h.run(60000);
  assert.deepEqual([h.counts.quit, h.counts.complete, h.counts.open], [1, 0, false]);
});

test("音が出ないときは一度「つづける」で待ち、もう一度だめなら最後まで進む", async () => {
  const h = await open({ fails:() => true });
  await h.run(3000);
  assert.equal(h.id("action").textContent, "つづける");
  for (let i = 0; i < 400 && !h.counts.complete; i++) { if (h.id("action").textContent === "つづける") h.id("action").click(); await h.run(1000); }
  assert.equal(h.counts.complete, 1);
});

test("文字の書体がそろうまで、始めずに待つ", async () => {
  const page = loadWordPage({ fonts:"manual", scripts:["scripts/phonics-words.js", "scripts/english-talk-art.js", "scripts/phonics-lesson.js"] });
  page.window.MQEnglishVoice = { keepOpen() {}, prepare() {}, stop() {}, speak() {} };
  let ready = false;
  void page.window.MQPhonicsLesson.start({ show() {}, onComplete() {}, onQuit() {} }).then(() => { ready = true; });
  await page.flush();
  assert.deepEqual(page.fontLoads.map(({ spec }) => spec), ['700 128px "Mique English"', '400 78px "Mique Cheer"']);
  assert.equal(ready, false);
  await page.releaseFonts();
  assert.equal(ready, true);
});
