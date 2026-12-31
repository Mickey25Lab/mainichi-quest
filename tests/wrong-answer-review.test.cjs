const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { runApp, plain } = require("./app-runtime-helper.cjs");
const { loadPlayPanel, columnQuestion, twoDigitQuestion, questionMaker, sweepingRandom, standardLayout } = require("./play-panel-helper.cjs");

// Kept as text: CSS. Nothing applies it outside a browser.
const css = fs.readFileSync(path.join(__dirname, "../dist/styles.css"), "utf8");

// MQ-155 (step 3): the review of a wrong answer is checked by playing it.
// The real code of dist/app.js shows a question, takes the key presses, grades
// them and runs the review on the stand-in page (tests/play-panel-helper.cjs).
// Time is moved by hand, so the ten seconds take no time here.
const sums = () => [columnQuestion("multiplication", 12, 3, 36, "a"), columnQuestion("multiplication", 21, 4, 84, "b"), columnQuestion("multiplication", 11, 5, 55, "c")];
const el = (panel, id) => { const found = panel.document.getElementById(id); assert.ok(found, `${id} is missing from the page`); return found; };
const calls = (panel, name) => panel.spies[name].calls.length;
// 12 × 3 answered 35: the ones place is written first.
const answerWrongly = (panel) => panel.press(5, 3);

test("incorrect arithmetic stays visible for 10 seconds and can be skipped", async () => {
  // Left alone, the wrong answer and its correction stay for exactly ten seconds.
  await loadPlayPanel({}, async (panel) => {
    const countdown = el(panel, "wrong-answer-countdown"), next = el(panel, "wrong-answer-next"), card = el(panel, "question-answer-card"), keypad = el(panel, "keypad");
    assert.equal(next.tagName, "BUTTON");
    assert.equal(next.textContent, "つぎへ");
    await panel.start("multiplication", sums());
    assert.deepEqual([countdown.hidden, next.hidden], [true, true], "nothing of the review shows while the child is answering");
    answerWrongly(panel);
    assert.ok(card.classList.contains("wrong"));
    assert.equal(keypad.getAttribute("aria-busy"), "true", "the number keys are locked");
    assert.deepEqual([countdown.hidden, countdown.textContent], [false, "あと 10 秒"]);
    assert.ok(keypad.classList.contains("is-reviewing-wrong-answer"));
    assert.equal(next.hidden, true, "つぎへ waits until the large × has been seen");
    assert.equal(calls(panel, "playWrongSound"), 1);
    // The large × is shown for half a second, then makes way for the correction.
    panel.elapse(499);
    assert.deepEqual([card.classList.contains("wrong-mark-hidden"), next.hidden], [false, true]);
    panel.elapse(1);
    assert.deepEqual([card.classList.contains("wrong-mark-hidden"), next.hidden], [true, false]);
    // The countdown follows the clock.
    panel.elapse(4500);
    assert.equal(countdown.textContent, "あと 5 秒");
    panel.elapse(4999);
    assert.deepEqual([countdown.hidden, countdown.textContent, calls(panel, "advance")], [false, "あと 1 秒", 0], "one millisecond before ten seconds the review is still on");
    assert.equal(plain(panel.state("transitioning")), true);
    panel.elapse(1);
    assert.deepEqual([countdown.hidden, countdown.textContent, next.hidden], [true, "あと 0 秒", true]);
    assert.deepEqual([keypad.classList.contains("is-reviewing-wrong-answer"), card.classList.contains("wrong-mark-hidden")], [false, false]);
    await panel.settle();
    assert.equal(calls(panel, "advance"), 1, "the round goes on");
    assert.deepEqual(panel.pendingTimers(), [], "nothing of the review is left running");
    panel.elapse(20000);
    await panel.settle();
    assert.equal(calls(panel, "advance"), 1);
  });
  // つぎへ ends the review at once, and only once.
  await loadPlayPanel({}, async (panel) => {
    await panel.start("multiplication", sums());
    answerWrongly(panel);
    panel.elapse(3000);
    assert.equal(el(panel, "wrong-answer-countdown").textContent, "あと 7 秒");
    panel.tapNext();
    assert.deepEqual([el(panel, "wrong-answer-countdown").hidden, el(panel, "wrong-answer-next").hidden], [true, true]);
    await panel.settle();
    assert.equal(calls(panel, "advance"), 1);
    panel.tapNext();
    panel.elapse(20000);
    await panel.settle();
    assert.equal(calls(panel, "advance"), 1, "neither a second tap nor the old timers move the round again");
  });
  // A right answer is not reviewed.
  await loadPlayPanel({}, async (panel) => {
    await panel.start("multiplication", sums());
    panel.press(6, 3);
    assert.ok(el(panel, "question-answer-card").classList.contains("correct"));
    assert.deepEqual([el(panel, "wrong-answer-countdown").hidden, calls(panel, "playWrongSound"), calls(panel, "playSimpleCorrectSound")], [true, 0, 1]);
    assert.equal(panel.pendingTimers().includes(10000), false);
  });
  // Number cards have nothing to correct: half a second of ×, then on.
  await loadPlayPanel({}, async (panel) => {
    await panel.start("numbercards", [{ kind:"numbercards", id:"n1", quotient:3, remainder:0 }, { kind:"numbercards", id:"n2", quotient:4, remainder:0 }]);
    panel.get("judge")({ quotient:9, remainder:0, usedRemainder:false });
    assert.ok(el(panel, "question-answer-card").classList.contains("wrong"));
    assert.equal(el(panel, "wrong-answer-countdown").hidden, true);
    assert.deepEqual(panel.pendingTimers(), [500]);
    panel.elapse(499);
    assert.equal(calls(panel, "advance"), 0);
    panel.elapse(1);
    assert.equal(calls(panel, "advance"), 1);
  });
});

test("review controls preserve fixed canvas alignment and corrections are not clipped", async () => {
  assert.match(css, /left:741px; \/\* same left edge as the keypad \*\//);
  assert.match(css, /width:173px; \/\* MQ-117: fits あと 10 秒 on one line/);
  assert.match(css, /height:var\(--play-corner-control-height\)/);
  assert.match(css, /question-answer-card\.wrong \{ z-index:20; \}/);
  assert.match(css, /keypad\[aria-busy="true"\] \.wrong-answer-next:not\(\[hidden\]\)/);
  assert.match(css, /pointer-events:auto;/);
  // What the child sees of one wrong box: the entered digit crossed out in the
  // box, and the right digit in red on the play stage itself (outside the
  // panel, which would cut it off), exactly where the box's own correction was.
  const corrections = (panel) => panel.onStage(".multiplication-correction-overlay").map((overlay) => ({
    digit:overlay.textContent, on:overlay.parentElement.id, left:overlay.style.left, top:overlay.style.top,
    font:[overlay.style.fontSize, overlay.style.lineHeight, overlay.style.fontWeight]
  }));
  const font = ["61px", "67px", "800"];
  // 24 × 13 = 72 + 24(0) = 312, the total answered 314.
  await loadPlayPanel({}, async (panel) => {
    standardLayout(panel);
    await panel.start("multiplication2x2", [twoDigitQuestion(24, 13), twoDigitQuestion(31, 12)]);
    panel.press(2, 7); panel.elapse(760); panel.press(4, 2); panel.elapse(760);
    assert.equal(panel.onStage(".multiplication-correction-overlay").length, 0);
    panel.press(4, 1, 3);
    // The third box of the total row: left 372, top 290 → its correction at left 374 (28 wide), top 330.
    // On the stage (half size, origin 100/50): centre (374 + 14 − 100) × 2 = 576, top (330 − 50) × 2 = 560.
    assert.deepEqual(corrections(panel), [{ digit:"2", on:"play-stage", left:"576px", top:"560px", font }]);
    const wrongBox = panel.slots("multiplication-2x2-total")[2];
    assert.equal(wrongBox.querySelectorAll(".incorrect-digit-correction").length, 0, "the box's own correction is replaced by the one on the stage");
    assert.deepEqual([wrongBox.querySelector(".incorrect-digit").textContent, wrongBox.querySelectorAll(".incorrect-digit-cross").length, wrongBox.classList.contains("has-digit-correction")], ["4", 1, true]);
    assert.deepEqual(panel.slots("multiplication-2x2-total").slice(0, 2).map((slot) => [slot.textContent, slot.classList.contains("has-digit-correction")]), [["3", false], ["1", false]], "right digits are left alone");
    // The corrections stay through the review and are cleared when the next question takes over.
    panel.tapNext();
    assert.equal(corrections(panel).length, 1);
    await panel.start("multiplication2x2", [twoDigitQuestion(24, 13), twoDigitQuestion(31, 12)], { index:1 });
    assert.equal(corrections(panel).length, 0);
  });
  // A wrong digit in a partial product is corrected with that row's digit.
  await loadPlayPanel({}, async (panel) => {
    standardLayout(panel);
    await panel.start("multiplication2x2-unguided", [twoDigitQuestion(24, 13), twoDigitQuestion(31, 12)]);
    panel.press(2, 8); panel.elapse(760); panel.press(4, 2); panel.elapse(760); panel.press(2, 1, 3);
    // First row answered 82 for 72: its first box (left 300, top 200) → correction at 302/240 → (302 + 14 − 100) × 2 = 432, (240 − 50) × 2 = 380.
    assert.deepEqual(corrections(panel), [{ digit:"7", on:"play-stage", left:"432px", top:"380px", font }]);
  });
  // 49 × 50 has one answer row only; the two rows that are not shown get no correction.
  await loadPlayPanel({}, async (panel) => {
    standardLayout(panel);
    await panel.start("multiplication2x2-zero", [twoDigitQuestion(49, 50), twoDigitQuestion(31, 12)]);
    panel.press(0, 5, 2, 5);
    assert.deepEqual(panel.slots("multiplication-2x2-partial-1").map((slot) => slot.querySelector(".incorrect-digit")?.textContent ?? slot.textContent), ["2", "5", "5", "0"]);
    // 2450 answered 2550: the second box (left 336, top 200) → 338/240 → (338 + 14 − 100) × 2 = 504.
    assert.deepEqual(corrections(panel), [{ digit:"4", on:"play-stage", left:"504px", top:"380px", font }]);
  });
  // One-row column sums (here 12 × 3 answered 35) are corrected the same way.
  await loadPlayPanel({}, async (panel) => {
    standardLayout(panel);
    await panel.start("multiplication", sums());
    answerWrongly(panel);
    // Second answer box: left 336, top 190 → correction at 338/230 → (338 + 14 − 100) × 2 = 504, (230 − 50) × 2 = 360.
    assert.deepEqual(corrections(panel), [{ digit:"6", on:"play-stage", left:"504px", top:"360px", font }]);
    assert.equal(panel.slots("multiplication-answer-row")[1].querySelectorAll(".incorrect-digit-correction").length, 0);
  });
});

test("zero-ones multiplier never generates ×10", () => {
  const make = questionMaker("makeTwoDigitMultiplicationQuestions", { random:sweepingRandom() });
  const zeroMultipliers = new Set(), otherOnes = new Set(), otherTens = new Set();
  for (let run = 0; run < 300; run += 1) {
    make(false, true).forEach((question, index) => {
      if (index === 0 || index === 3) zeroMultipliers.add(question.multiplier);
      else { otherOnes.add(question.multiplier % 10); otherTens.add(Math.floor(question.multiplier / 10)); }
    });
  }
  // The random numbers used here reach both ends of every range.
  assert.deepEqual([...zeroMultipliers].sort((a, b) => a - b), [20, 30, 40, 50], "×0 questions use 20 to 50, never 10");
  assert.deepEqual([...otherOnes].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual([...otherTens].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test("vehicle transition notice appears during correction review, not after next tap", async () => {
  const notice = (panel) => el(panel, "incorrect-next-vehicle-notice");
  // The notice and the next vehicle's pictures are prepared while the child
  // reads the correction; つぎへ then moves on as soon as they are ready.
  const gate = {};
  await loadPlayPanel({ spyResult:(name) => name === "prepareQuestionVisuals" ? (question, ahead) => ahead ? new Promise((resolve) => { gate.open = () => resolve({ question, hasCharacter:false }); }) : Promise.resolve({ question, hasCharacter:false }) : undefined }, async (panel) => {
    const questions = sums();
    await panel.start("multiplication", questions);
    const preparedBefore = calls(panel, "prepareQuestionVisuals");
    answerWrongly(panel);
    panel.elapse(499);
    assert.deepEqual([notice(panel).hidden, calls(panel, "startNextVehicleChallenge")], [true, 0]);
    panel.elapse(1);
    assert.deepEqual([notice(panel).hidden, calls(panel, "startNextVehicleChallenge")], [false, 1]);
    assert.deepEqual(panel.spies.assignQuestionVisualContext.calls.slice(-1).map(([question]) => question.id), ["b"]);
    assert.deepEqual(panel.spies.prepareQuestionVisuals.calls.slice(preparedBefore).map(([question, ahead]) => [question.id, ahead]), [["b", true]], "the next question's pictures are loaded ahead");
    panel.elapse(2000);
    panel.tapNext();
    await panel.settle();
    assert.equal(notice(panel).hidden, false);
    assert.equal(calls(panel, "advance"), 0, "the round waits for the pictures");
    assert.deepEqual(panel.pendingTimers(), [], "no extra hold of the notice after つぎへ");
    gate.open();
    await panel.settle();
    assert.equal(calls(panel, "advance"), 1);
    assert.deepEqual([calls(panel, "startNextVehicleChallenge"), calls(panel, "prepareQuestionVisuals") - preparedBefore], [1, 1], "the next vehicle is prepared once, not again after the tap");
    assert.equal(panel.state("preparedNextQuestionVisual.question.id"), "b", "the loaded pictures are kept for the next question");
    assert.equal(calls(panel, "pauseGameTimer"), 1);
  });
  // A tap before the × has faded prepares the same things on the way out.
  await loadPlayPanel({}, async (panel) => {
    await panel.start("multiplication", sums());
    answerWrongly(panel);
    panel.elapse(200);
    panel.tapNext();
    assert.deepEqual([notice(panel).hidden, calls(panel, "startNextVehicleChallenge")], [false, 1]);
    await panel.settle();
    assert.deepEqual([calls(panel, "advance"), calls(panel, "startNextVehicleChallenge")], [1, 1]);
    assert.deepEqual(panel.pendingTimers(), []);
  });
  // After the last question of the round, and in the second-chance round, there is no next vehicle.
  for (const [options, label] of [[{ index:2 }, "last question"], [{ phase:"retry" }, "retry round"]]) {
    await loadPlayPanel({}, async (panel) => {
      await panel.start("multiplication", sums(), options);
      panel.press(...(options.index === 2 ? [4, 5] : [5, 3]));
      assert.ok(el(panel, "question-answer-card").classList.contains("wrong"), label);
      panel.elapse(500);
      assert.deepEqual([notice(panel).hidden, calls(panel, "startNextVehicleChallenge"), el(panel, "wrong-answer-next").hidden], [true, 0, false], label);
      panel.tapNext();
      await panel.settle();
      assert.deepEqual([notice(panel).hidden, calls(panel, "startNextVehicleChallenge"), calls(panel, "advance")], [true, 0, 1], label);
    });
  }
});

test("guided addition sign is bold and has no jewel glow", () => {
  const first = css.indexOf(".multiplication-2x2-sum-operator {");
  assert.ok(first >= 0);
  const rule = css.slice(first, css.indexOf("}", first));
  assert.ok(rule.includes("font-size:0;"));
  assert.ok(rule.includes("color:#48d9ff;"));
  assert.ok(css.includes(".multiplication-2x2-sum-operator::before { width:48px; height:9px; }"));
  assert.ok(css.includes(".multiplication-2x2-sum-operator::after { width:9px; height:48px; }"));
  assert.ok(rule.includes("text-shadow:none;"));
  assert.ok(rule.includes("filter:none;"));
});

test("addition-error bubble chooses rightmost matching column, never covers digits", async () => {
  const findIndex = runApp({ take:["findMultiplicationInsteadOfAdditionIndex"], page:false }, (app) => app.get("findMultiplicationInsteadOfAdditionIndex"));
  const model = (upper, lower, expected, entered, specialZero = false) => ({
    specialZero,
    rows: [
      {cells: upper.split(""), value: upper},
      {cells: lower.split(""), value: lower},
      {cells: entered.split(""), value: expected}
    ]
  });
  // The tens column has 2+4=6, but the child entered 2×4=8.
  assert.equal(findIndex(model("24", "34", "364", "384")), 1);
  // Tens column: 3 + 6 = 9, but 3 × 6 = 18 and the child entered 8.
  assert.equal(findIndex(model("36", "66", "696", "686")), 1);
  // Both tens and hundreds suggest 3 × 6 = 18; show one bubble at the rightmost.
  assert.equal(findIndex(model("336", "66", "996", "886")), 1);
  // Both tens and hundreds columns look multiplied: show only the rightmost.
  assert.equal(findIndex(model("222", "44", "662", "882")), 1);
  assert.equal(findIndex(model("24", "34", "364", "364")), -1);
  assert.equal(findIndex(model("24", "34", "364", "374")), -1);
  assert.equal(findIndex(model("24", "34", "364", "384", true)), -1);
  // On the screen: 24 × 13 = 72 + 24(0) = 312. In the tens column 7 + 4 = 11,
  // but 7 × 4 = 28: a child who multiplies writes 8 there.
  const bubbles = (panel) => panel.onStage(".multiplication-addition-hint").map((bubble) => ({
    text:bubble.textContent, role:bubble.getAttribute("role"), on:bubble.parentElement.id,
    width:bubble.style.width, left:bubble.style.left, top:bubble.style.top, tip:bubble.style["--addition-tip-x"]
  }));
  const answerTotal = async (digits, mode = "multiplication2x2") => loadPlayPanel({}, async (panel) => {
    standardLayout(panel);
    await panel.start(mode, [twoDigitQuestion(24, 13), twoDigitQuestion(31, 12)]);
    panel.press(2, 7); panel.elapse(760); panel.press(4, 2); panel.elapse(760);
    panel.press(...digits);
    assert.ok(el(panel, "question-answer-card").classList.contains("wrong"));
    return bubbles(panel);
  });
  // 382: the middle box of the total row is at left 336 (32 wide), bottom 326.
  // Width: 80% of the keypad, 200 × 2 × 0.8 = 320. Tip under the box's centre: (336 + 16 − 100) × 2 = 504,
  // so the bubble starts at 504 − 160 = 344. Top: (326 − 50) × 2 + 110 = 662, below the digits.
  assert.deepEqual(await answerTotal([2, 8, 3]), [{ text:"かけざんしちゃってない？", role:"note", on:"play-stage", width:"320px", left:"344px", top:"662px", tip:"160px" }]);
  assert.deepEqual(await answerTotal([2, 8, 3], "multiplication2x2-unguided"), [{ text:"かけざんしちゃってない？", role:"note", on:"play-stage", width:"320px", left:"344px", top:"662px", tip:"160px" }]);
  // A wrong total that is not this slip gets the correction only.
  assert.deepEqual(await answerTotal([2, 2, 3]), []);
  assert.ok(css.includes(".play-screen .multiplication-addition-hint::before"));
  assert.ok(css.includes(".play-screen .multiplication-addition-hint {"));
});

test("subtraction review explains borrowing across an original zero only", async () => {
  const hint = runApp({ take:["subtractionZeroBorrowHint"], page:false }, (app) => (a, b) => plain(app.get("subtractionZeroBorrowHint")(a, b)));
  for (const [a,b,before,after] of [[8005,1238,"800","799"],[503,315,"50","49"],[800,367,"80","79"],[3405,128,"340","339"],[5000,1534,"500","499"],[105,76,"10","9"],[5028,364,"50","49"]]) {
    const result = hint(a,b);
    assert.equal(result.before,before);
    assert.equal(result.after,after);
  }
  for (const [a,b] of [[503,213],[83,47],[1205,104],[503,303]]) assert.equal(hint(a,b),null);
  const bubbles = (panel) => panel.onStage(".subtraction-borrow-hint").map((bubble) => ({
    text:bubble.textContent, className:bubble.className, role:bubble.getAttribute("role"), width:bubble.style.width, left:bubble.style.left, top:bubble.style.top, tip:bubble.style["--addition-tip-x"]
  }));
  const highlighted = (panel) => el(panel, "multiplication-multiplicand").children.map((digit) => digit.classList.contains("is-borrow-highlight"));
  // 503 − 315 = 188, answered 189 (written from the ones place).
  await loadPlayPanel({}, async (panel) => {
    standardLayout(panel);
    await panel.start("subtraction", [columnQuestion("subtraction", 503, 315, 188, "s1"), columnQuestion("subtraction", 83, 47, 36, "s2")]);
    panel.press(9, 8, 1);
    panel.elapse(499);
    assert.deepEqual([bubbles(panel), highlighted(panel)], [[], [false, false, false]], "the hint comes with the correction, after the ×");
    panel.elapse(1);
    // "50" is the first two digits: left 300 to right 368, top 100. Tip at their middle: (334 − 100) × 2 = 468;
    // width 320, so left 308. The bubble (60 high → 120 on the stage) sits 22 above them: (100 − 50) × 2 − 120 − 22 = −42.
    assert.deepEqual(bubbles(panel), [{ text:"1を かりたから 50 → 49", className:"multiplication-addition-hint subtraction-borrow-hint", role:"note", width:"320px", left:"308px", top:"-42px", tip:"160px" }]);
    assert.deepEqual(highlighted(panel), [true, true, false]);
    // Leaving the review takes the hint away again.
    panel.tapNext();
    assert.deepEqual([bubbles(panel), highlighted(panel)], [[], [false, false, false]]);
  });
  // Whatever ends the review (here: the next question, a new round, quitting) clears the hint.
  await loadPlayPanel({}, async (panel) => {
    standardLayout(panel);
    await panel.start("subtraction", [columnQuestion("subtraction", 503, 315, 188, "s1"), columnQuestion("subtraction", 83, 47, 36, "s2")]);
    panel.press(9, 8, 1);
    panel.elapse(500);
    assert.equal(bubbles(panel).length, 1);
    panel.get("cancelWrongAnswerReview")();
    assert.deepEqual([bubbles(panel), highlighted(panel)], [[], [false, false, false]]);
  });
  // No borrowing across a zero: no hint. 83 − 47 = 36, answered 37.
  await loadPlayPanel({}, async (panel) => {
    standardLayout(panel);
    await panel.start("subtraction", [columnQuestion("subtraction", 83, 47, 36, "s2"), columnQuestion("subtraction", 503, 315, 188, "s1")]);
    panel.press(7, 3);
    panel.elapse(500);
    assert.deepEqual([bubbles(panel), highlighted(panel)], [[], [false, false]]);
  });
  // Only ひき算ひっ算 explains borrowing: the same numbers in the one-line subtraction get no hint.
  await loadPlayPanel({}, async (panel) => {
    standardLayout(panel);
    await panel.start("subtraction2", [columnQuestion("basic-subtraction", 503, 315, 188, "s1"), columnQuestion("basic-subtraction", 83, 47, 36, "s2")]);
    panel.press(1, 8, 9);
    assert.ok(el(panel, "question-answer-card").classList.contains("wrong"));
    panel.elapse(500);
    assert.deepEqual([bubbles(panel), highlighted(panel)], [[], [false, false, false]]);
  });
  assert.match(css,/\.multiplication-multiplicand \.is-borrow-highlight/);
});
