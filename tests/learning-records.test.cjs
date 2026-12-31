// MQ-109：学習の記録。部品の動きと、算数の画面・英語の各モードから残る内容を確かめる。
const test = require("node:test");
const assert = require("node:assert/strict");
const records = require("../dist/scripts/learning-records.js");
const profileStorage = require("../dist/scripts/profile-storage.js");
const { loadWordPage, WORD_SCRIPTS } = require("./word-page-helper.cjs");
const { loadPlayPanel, columnQuestion, twoDigitQuestion, standardLayout } = require("./play-panel-helper.cjs");

function memory() {
  const map = new Map();
  return { map, full:false, getItem:(key) => map.get(key) ?? null, setItem(key, value) { if (this.full) throw new Error("QuotaExceededError"); map.set(key, String(value)); } };
}
const one = (extra = {}) => ({ mode:"subtraction2", startedAt:1798676254, problem:"13-7", answer:"5", outcome:"x", seconds:4.4, ...extra });

test("式・答え・正誤・秒・ヒントなどが、そのまま読み出せる", () => {
  const storage = memory();
  assert.equal(records.add(storage, "kid", one()), true);
  records.add(storage, "kid", one({ answer:"6", outcome:"o", hint:true, corrected:true, review:true }));
  records.add(storage, "kid", one({ mode:"normal", startedAt:1798676999, problem:"47/5", answer:"9r2", outcome:"o", seconds:NaN }));
  records.add(storage, "kid", one({ mode:"normal", startedAt:1798676999, problem:"48/5", answer:"", outcome:"a" }));
  records.add(storage, "kid", one({ mode:"numbercards", startedAt:1798677999, problem:"1~10", step:4, answer:"6" }));
  assert.deepEqual(JSON.parse(storage.getItem(records.keyOf("kid"))).rounds[0], "subtraction2 1798676254 13-7=5x4 13-7=6o4hsr");
  const [first, second, third] = records.read(storage, "kid");
  assert.deepEqual([first.mode, first.startedAt, first.answers.length, second.answers.length], ["subtraction2", 1798676254, 2, 2]);
  assert.deepEqual(first.answers[0], { problem:"13-7", step:null, answer:"5", outcome:"x", seconds:4, hint:false, corrected:false, review:false, replayed:false, auto:false });
  assert.deepEqual(first.answers[1], { problem:"13-7", step:null, answer:"6", outcome:"o", seconds:4, hint:true, corrected:true, review:true, replayed:false, auto:false });
  assert.deepEqual([second.answers[0].answer, second.answers[0].seconds], ["9r2", null]);
  assert.deepEqual([second.answers[1].answer, second.answers[1].outcome], ["", "a"]);
  assert.deepEqual([third.answers[0].problem, third.answers[0].step, third.answers[0].answer], ["1~10", 4, "6"]);
});

test("最後まで終えた回だけに、何問中何問と時間が付く", () => {
  const storage = memory();
  records.add(storage, "kid", one());
  assert.equal(records.read(storage, "kid")[0].result, null);
  records.finish(storage, "kid", { mode:"subtraction2", startedAt:1798676254, correct:9, total:10, seconds:94.6, totalSeconds:132.2 });
  const [round] = records.read(storage, "kid");
  assert.deepEqual(round.result, { correct:9, total:10, seconds:94, totalSeconds:132 });
  assert.equal(round.answers.length, 1);
});

test("子どもごとに分かれ、ほかの保存には触れない", () => {
  const storage = memory();
  storage.setItem("warizan-robot:profiles-v1", "そのまま");
  records.add(storage, "a/1", one());
  records.add(storage, "b", one({ answer:"6", outcome:"o" }));
  assert.equal(records.read(storage, "a/1")[0].answers[0].answer, "5");
  assert.equal(records.read(storage, "b")[0].answers[0].answer, "6");
  assert.deepEqual(records.read(storage, "c"), []);
  assert.equal(storage.getItem("warizan-robot:profiles-v1"), "そのまま");
  assert.equal(records.add(storage, null, one()), false);
  assert.equal(storage.map.size, 3);
});

test("読めない記録と、新しい版の記録は上書きしない", () => {
  for (const raw of ["{こわれた", JSON.stringify({ version:2, rounds:["x"] }), "null"]) {
    const storage = memory();
    storage.setItem(records.keyOf("kid"), raw);
    assert.equal(records.add(storage, "kid", one()), false);
    assert.equal(storage.getItem(records.keyOf("kid")), raw);
    assert.deepEqual(records.read(storage, "kid"), []);
  }
  const storage = memory();
  storage.setItem(records.keyOf("kid"), JSON.stringify({ version:1, rounds:[], later:"残す" }));
  records.add(storage, "kid", one());
  assert.equal(JSON.parse(storage.getItem(records.keyOf("kid"))).later, "残す");
});

test("上限を超えたら、古い回から落とし、新しい記録は必ず残る", () => {
  const storage = memory();
  const rounds = Array.from({ length:3000 }, (_, index) => `subtraction2 ${1000 + index} ` + Array.from({ length:10 }, () => "13-7=6o4").join(" "));
  storage.setItem(records.keyOf("kid"), JSON.stringify({ version:1, rounds }));
  records.add(storage, "kid", one({ startedAt:9999 }));
  const text = storage.getItem(records.keyOf("kid"));
  assert.ok(text.length <= records.MAX_CHARS && text.length > records.MAX_CHARS - 300, String(text.length));
  const kept = records.read(storage, "kid");
  assert.equal(kept.at(-1).startedAt, 9999);
  assert.equal(kept.at(-2).startedAt, 3999);
  assert.ok(kept[0].startedAt > 1000);
});

test("保存できなくても例外を出さず、失敗を記録する（名前や中身は書かない）", () => {
  const storage = memory();
  records.add(storage, "kid", one());
  storage.full = true;
  globalThis.MQProfileStorage = profileStorage;
  const warn = console.warn;
  console.warn = () => {};
  try { assert.equal(records.add(storage, "kid", one()), false); } finally { console.warn = warn; delete globalThis.MQProfileStorage; }
  const entry = profileStorage.getSaveFailureDiagnostics().at(-1);
  assert.deepEqual([entry.operation, entry.target], ["addLearningRecord", "learningRecords"]);
  assert.ok(!JSON.stringify(entry).includes("13-7") && !JSON.stringify(entry).includes("kid"));
  assert.equal(records.read(storage, "kid")[0].answers.length, 1);
});

test("英語の1回：時計は最初の mark から。止まっている間は数えず、終わった後は書き足さない", () => {
  const storage = memory();
  let now = 5_000_000;
  const run = records.begin(storage, "kid", "phonics-part-1", () => now);
  run.pause("hidden"); now += 9000; run.resume("hidden");
  assert.equal(storage.map.size, 0, "始まる前は何も残さない");
  run.mark();
  now += 4000;
  run.pause("video"); run.pause("hidden"); now += 60000; run.resume("video"); now += 60000; run.resume("hidden"); run.resume("hidden");
  now += 3000;
  run.note({ problem:"A-1", outcome:"p" });
  run.mark();
  now += 2000;
  assert.equal(run.finish(), true);
  assert.deepEqual([run.quit(), run.note({ problem:"A-2", outcome:"p" }), run.finish()], [false, false, false]);
  assert.deepEqual(JSON.parse(storage.getItem(records.keyOf("kid"))).rounds, ["phonics-part-1 5009 A-1=p7 #0/0,9,9"]);
  const [round] = records.read(storage, "kid");
  assert.deepEqual([round.result.total, round.quitSeconds, round.answers[0].problem, round.answers[0].outcome], [0, null, "A-1", "p"]);
});

test("英語の1回：やめたときは時間が残る。始まる前にやめた回は残さない。失敗しても例外を出さない", () => {
  const storage = memory();
  let now = 1000;
  assert.equal(records.begin(storage, "kid", "phonics-words", () => now).quit(), false);
  assert.equal(storage.map.size, 0);
  const run = records.begin(storage, "kid", "phonics-words", () => now);
  run.mark(); now += 12500; run.pause("confirm"); now += 5000; run.quit();
  const [round] = records.read(storage, "kid");
  assert.deepEqual([round.result, round.quitSeconds, round.answers], [null, 12, []]);
  const error = console.error;
  console.error = () => {};
  try { assert.equal(records.begin({ getItem() { throw new Error("blocked"); } }, "kid", "phonics-words").note({ problem:"MAP", outcome:"p" }), false); } finally { console.error = error; }
});

// ---- 英語の各モードから ----
const LESSON = [...WORD_SCRIPTS, "scripts/word-lesson.js"];
function englishRun(page, mode) {
  const storage = memory(), run = records.begin(storage, "one", mode, () => page.now);
  return { run, last:() => records.read(storage, "one").at(-1), lines:() => JSON.parse(storage.getItem(records.keyOf("one"))).rounds };
}

test("えいごのことばのテスト：英語と意味それぞれで、選んだまちがいと秒数、聞き直しが残る", async () => {
  const page = loadWordPage(), log = englishRun(page, "dolch-basic");
  page.start("one", "part1", { log:log.run });
  const word = page.asked(), other = page.vocabulary().find((item) => item.word !== word).word;
  await page.run(2000);
  page.answer(other); await page.advance();
  await page.finishThree();
  page.get("dolch-test-replay").click();
  page.answer(word); await page.advance();
  await page.run(1000);
  page.answer(word); await page.advance();
  assert.deepEqual(log.last().answers.map(({ problem, answer, outcome, seconds, replayed }) => [problem, answer, outcome, seconds, replayed]),
    [[word + "/e", other, "x", 2, false], [word + "/e", word, "o", 4, true], [word + "/m", word, "o", 1, false]]);
});

test("えいごのことば：まねした言葉と回数、テストの正解数が残る", async () => {
  const key = "mq.dolch-test.v1.one";
  const page = loadWordPage({ scripts:LESSON, store:{ [key]:JSON.stringify({ version:1, runs:[], words:{}, lesson:{ rounds:3 } }) } });
  const log = englishRun(page, "dolch-basic");
  let result, heard = 0;
  // 声が1つ終わるごとに、まねする時間まで進める。
  const listen = async () => { if (page.spoken.length > heard) { heard = page.spoken.length; page.spoken.at(-1).onend(); } await page.run(500); };
  await page.lesson.start({ profileId:"one", today:"2026-01-05", show() {}, onQuit() {}, onComplete:(value) => { result = value; }, log:log.run });
  page.lesson.begin();
  for (let i = 0; i < 400 && page.get("word-lesson-action").textContent !== "はじめる"; i++) await listen();
  assert.equal(log.last().answers.length, 12);
  assert.ok(log.last().answers.every(({ answer, outcome, seconds }) => answer === "1" && outcome === "p" && seconds >= 2));
  page.get("word-lesson-action").click();
  const word = page.asked();
  page.answer(page.vocabulary().find((item) => item.word !== word).word); await page.advance();
  await page.answerAll();
  page.get("dolch-test-finish").click();
  for (let i = 0; i < 100 && !result; i++) await listen();
  assert.deepEqual([result.correct, result.total], [23, 24]);
  log.run.finish(result);
  const { answers, result:saved } = log.last();
  assert.deepEqual([saved.correct, saved.total, saved.totalSeconds > saved.seconds], [23, 24, true]);
  assert.deepEqual([answers.length, answers.at(-1).problem, answers.at(-1).answer], [12 + 25 + 1, word, "3"]);
});

test("フォニックスでよんでみよう：読んだ言葉が、読んだ順に残る", async () => {
  const page = loadWordPage(), log = englishRun(page, "phonics-words");
  let done = false;
  log.run.mark();
  await page.words.start({ onComplete() { done = true; }, onQuit() {}, log:log.run });
  const read = [];
  for (let i = 0; i < 100 && !done; i++) {
    if (page.get("phonics-words-action").textContent === "いえたよ") read.push(page.asked());
    page.get("phonics-words-action").click();
    await page.run(1000);
  }
  assert.equal(done, true);
  assert.ok(read.length >= 5);
  assert.deepEqual(log.last().answers.map(({ problem, outcome }) => [problem, outcome]), read.map((word) => [word, "p"]));
});

// ---- 算数の問題の画面から ----
const division = (dividend, divisor) => ({ dividend, divisor, quotient:Math.floor(dividend / divisor), remainder:dividend % divisor });
function play(options, body) {
  const storage = memory();
  const key = records.keyOf("profile-1");
  return loadPlayPanel({
    ...options,
    windowProperties:{ MQLearningRecords:records, localStorage:storage }
  }, (panel) => {
    storage.map.clear();
    panel.set("state.roundStartedAt", 1000);
    return body({ ...panel, answers:() => records.read(storage, "profile-1").flatMap((round) => round.answers),
      results:() => records.read(storage, "profile-1").map((round) => round.result),
      lines:() => JSON.parse(storage.getItem(key) ?? '{"rounds":[]}').rounds });
  });
}

test("横の式：まちがいと復習の正解が、答えた順に残る", () => play({}, async (panel) => {
  standardLayout(panel);
  await panel.start("subtraction2", [columnQuestion("basic-subtraction", 13, 7, 6)]);
  panel.elapse(4000);
  panel.press(5);
  await panel.start("subtraction2", [columnQuestion("basic-subtraction", 13, 7, 6)], { phase:"retry" });
  panel.press(6);
  assert.deepEqual(panel.lines(), ["subtraction2 1000 13-7=5x4 13-7=6o0r"]);
}));

test("筆算：右から入れた数字が、書いたとおりの答えになる", () => play({}, async (panel) => {
  standardLayout(panel);
  await panel.start("subtraction", [columnQuestion("subtraction", 84, 16, 68)]);
  panel.press(2, 7);
  assert.deepEqual(panel.lines(), ["subtraction 1000 84-16=72x0"]);
}));

test("2けた×2けた：途中の段のまちがいと、3段の答えが残る", () => play({}, async (panel) => {
  standardLayout(panel);
  await panel.start("multiplication2x2-unguided", [twoDigitQuestion(12, 34)]);
  panel.press(9, 4);              // 1段目 12×4=48 を 49 とまちがえる
  assert.deepEqual(panel.answers().map(({ problem, step, answer, outcome }) => [problem, step, answer, outcome]), [["12*34", 1, "49", "x"]]);
  panel.get("clearInput()"); panel.get("clearInput()");
  panel.press(8, 4);
  panel.elapse(800);
  panel.press(6, 3);              // 2段目 12×3=36
  panel.elapse(800);
  panel.press(8, 1, 4);           // 合計 408 を 418 とまちがえる
  const last = panel.answers().at(-1);
  assert.deepEqual([last.step, last.answer, last.outcome, last.corrected], [null, "48/36/418", "x", true]);
}));

test("わり算：商とあまりが残る。答えを見たときも残る", () => play({ real:["renderInput", "revealAnswer", "chooseNoRemainder", "chooseRemainder"], spies:["renderRevealedAnswer", "updateAnswerAssistanceHighlight", "enqueueReview"] }, async (panel) => {
  await panel.start("normal", [division(47, 5)]);
  panel.press(9);
  panel.get("chooseRemainder()");
  panel.press(3);
  await panel.start("normal", [division(47, 5)]);
  panel.press(9);
  panel.get("chooseNoRemainder()");
  await panel.start("normal", [division(47, 5)]);
  panel.get("revealAnswer()");
  assert.deepEqual(panel.answers().map(({ problem, answer, outcome }) => [problem, answer, outcome]), [["47/5", "9r3", "x"], ["47/5", "9", "x"], ["47/5", "", "a"]]);
}));

test("かずかぞえ・すうじあつめ：まちがえて選んだ数字が残る", () => play({ real:["inputCountingAnswer", "chooseNumberCard", "completeNumberCardQuestion"], spies:["playNumberCardCorrectSound"] }, async (panel) => {
  await panel.start("counting2", [{ kind:"counting", value:7, quotient:7, remainder:0 }]);
  panel.get("inputCountingAnswer(6)");
  panel.elapse(3000);
  panel.get("inputCountingAnswer(7)");
  await panel.start("numbercards", [{ kind:"numbercards", id:"n", range:2 }]);
  panel.get("state.numberCards = { range:2, nextNumber:1 }");
  panel.get("chooseNumberCard(2)"); panel.get("chooseNumberCard(1)"); panel.get("chooseNumberCard(2)");
  assert.deepEqual(panel.answers().map(({ problem, step, answer, outcome }) => [problem, step, answer, outcome]),
    [["7", null, "6", "x"], ["7", null, "7", "o"], ["1~2", 1, "2", "x"], ["1~2", null, "", "o"]]);
}));

test("1回を終えると、1回で自力正解した数と、復習の前まで・復習も含めた時間が残る", () => play({ real:["advance", "recordMathRound", "getElapsedTime"], spies:["finishRound", "showFixedScreenWhenReady", "scheduleRetryAutoStart"] }, async (panel) => {
  standardLayout(panel);
  await panel.start("subtraction2", [columnQuestion("basic-subtraction", 13, 7, 6), columnQuestion("basic-subtraction", 8, 7, 1), columnQuestion("basic-subtraction", 9, 7, 2), columnQuestion("basic-subtraction", 9, 5, 4)], { index:3 });
  panel.get("Object.assign(state.questions[0], { resultType:'self_correct' }); Object.assign(state.questions[1], { resultType:'hint_correct' }); Object.assign(state.questions[2], { resultType:'self_correct', hadWrong:true })");
  panel.get("state.startedAt = performance.now() || 1; state.pausedTimerMs = 0; state.timerPaused = false; state.missed = [state.questions[3]]");
  panel.press(3);
  panel.elapse(60000);
  assert.equal(panel.state("phase"), "retry", "the wrong answer is reviewed before the round ends");
  const first = panel.state("initialElapsedMs");
  assert.ok(first >= 9900 && first <= 60000, String(first));
  panel.set("state.finalElapsedMs", first + 25000);
  panel.get("recordMathRound()");
  const { correct, total, seconds, totalSeconds } = panel.results()[0];
  assert.deepEqual([correct, total, totalSeconds - seconds], [1, 4, 25]);
}));

test("途中でやめた回には、やめるまでの時間が残る", () => play({ real:["recordMathQuit", "getElapsedTime"] }, async (panel) => {
  standardLayout(panel);
  await panel.start("subtraction2", [columnQuestion("basic-subtraction", 13, 7, 6)]);
  panel.get("state.startedAt = performance.now() || 1; state.pausedTimerMs = 0; state.timerPaused = false");
  panel.elapse(8500);
  panel.get("recordMathQuit()");
  assert.deepEqual(panel.lines(), ["subtraction2 1000 !8"]);
  assert.deepEqual(panel.results(), [null]);
}));

test("QAモードの間は残さない", () => play({}, async (panel) => {
  standardLayout(panel);
  panel.store.qaState = { qaEnabled:true };
  await panel.start("subtraction2", [columnQuestion("basic-subtraction", 13, 7, 6)]);
  panel.press(6);
  assert.deepEqual(panel.lines(), []);
}));
