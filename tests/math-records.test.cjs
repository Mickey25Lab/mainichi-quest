// MQ-109：算数の1答えごとの記録。部品の動きと、問題の画面から残る内容を確かめる。
const test = require("node:test");
const assert = require("node:assert/strict");
const records = require("../dist/scripts/math-records.js");
const profileStorage = require("../dist/scripts/profile-storage.js");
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
  assert.deepEqual(first.answers[0], { problem:"13-7", step:null, answer:"5", outcome:"x", seconds:4, hint:false, corrected:false, review:false });
  assert.deepEqual(first.answers[1], { problem:"13-7", step:null, answer:"6", outcome:"o", seconds:4, hint:true, corrected:true, review:true });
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
  assert.deepEqual([entry.operation, entry.target], ["addMathRecord", "mathRecords"]);
  assert.ok(!JSON.stringify(entry).includes("13-7") && !JSON.stringify(entry).includes("kid"));
  assert.equal(records.read(storage, "kid")[0].answers.length, 1);
});

// ---- 問題の画面から ----
const division = (dividend, divisor) => ({ dividend, divisor, quotient:Math.floor(dividend / divisor), remainder:dividend % divisor });
function play(options, body) {
  const storage = memory();
  const key = records.keyOf("profile-1");
  return loadPlayPanel({
    ...options,
    windowProperties:{ MQMathRecords:records, localStorage:storage }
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

test("QAモードの間は残さない", () => play({}, async (panel) => {
  standardLayout(panel);
  panel.store.qaState = { qaEnabled:true };
  await panel.start("subtraction2", [columnQuestion("basic-subtraction", 13, 7, 6)]);
  panel.press(6);
  assert.deepEqual(panel.lines(), []);
}));
