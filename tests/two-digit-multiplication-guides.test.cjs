const test = require("node:test");
const assert = require("node:assert/strict");
const { loadModeSelect, shownModes, questionSourceOf } = require("./mode-select-helper.cjs");
const { loadPlayPanel, twoDigitQuestion, questionMaker } = require("./play-panel-helper.cjs");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const css = fs.readFileSync(path.join(root, "dist/styles.css"), "utf8");

// MQ-155 (step 3): the real question maker and the real 2x2 answer panel of
// dist/app.js run (tests/play-panel-helper.cjs). Only the look in styles.css is
// read as text: colours, sizes and places of the guides, which nothing runs
// outside a browser.
function loadTwoDigitQuestionGenerator() {
  return questionMaker("makeTwoDigitMultiplicationQuestions");
}
const el = (panel, id) => { const found = panel.document.getElementById(id); assert.ok(found, `${id} is missing from the page`); return found; };
// What the child sees of the guides: the coloured backgrounds behind the digits
// being multiplied (and which pair they mark), the "one place left" guide, the + sign.
const guides = (panel) => {
  const operation = el(panel, "multiplication-2x2-operation-guide");
  return { operands:operation.hidden ? null : operation.dataset.stage, shift:!el(panel, "multiplication-2x2-shift-guide").hidden, plus:!el(panel, "multiplication-2x2-sum-operator").hidden };
};
const row = (panel, id) => panel.slots(id).map((slot) => slot.textContent).join("|");
const activeBox = (panel) => ["multiplication-2x2-partial-1", "multiplication-2x2-partial-2", "multiplication-2x2-total"].flatMap((id, rowIndex) => panel.slots(id).map((slot, index) => slot.classList.contains("is-active") ? [rowIndex, index] : null).filter(Boolean));
const twoQuestions = (multiplicand, multiplier) => [twoDigitQuestion(multiplicand, multiplier), twoDigitQuestion(31, 12)];

test("guided 2x2 questions never use a repeated tens/ones multiplier digit", () => {
  const makeQuestions = loadTwoDigitQuestionGenerator();
  for (let run = 0; run < 40; run += 1) {
    const questions = makeQuestions();
    assert.equal(questions.length, 5);
    assert.equal(new Set(questions.map((question) => `${question.multiplicand}*${question.multiplier}`)).size, 5);
    questions.forEach((question) => {
      assert.notEqual(Math.floor(question.multiplier / 10), question.multiplier % 10);
    });
  }
});

function assertGeneratedQuestionSet(questions, { maxDigit }) {
  assert.equal(questions.length, 5);
  assert.equal(new Set(questions.map((question) => `${question.multiplicand}*${question.multiplier}`)).size, 5);
  questions.forEach((question) => {
    const multiplierTens = Math.floor(question.multiplier / 10);
    const multiplierOnes = question.multiplier % 10;
    assert.ok(question.multiplicand >= 10 && question.multiplicand <= maxDigit * 10 + maxDigit);
    assert.ok(multiplierTens >= 1 && multiplierTens <= maxDigit);
    assert.ok(multiplierOnes >= 1 && multiplierOnes <= maxDigit);
    assert.notEqual(multiplierTens, multiplierOnes);
    assert.equal(question.partial1, question.multiplicand * multiplierOnes);
    assert.equal(question.partial2, question.multiplicand * multiplierTens);
    assert.equal(question.product, question.multiplicand * question.multiplier);
  });
}

test("guided and unguided 2x2 question sets keep their own ranges and calculation steps", () => {
  const makeQuestions = loadTwoDigitQuestionGenerator();
  for (let run = 0; run < 40; run += 1) {
    assertGeneratedQuestionSet(makeQuestions(), { maxDigit: 5 });
    assertGeneratedQuestionSet(makeQuestions(true), { maxDigit: 6 });
  }
});

test("the operand guide uses independent upper and lower backgrounds in the 2x2 panel", async () => {
  // 24 × 13: first row 72 (24 × 3), second row 24 (24 × 1, one place left), total 312.
  await loadPlayPanel({}, async (panel) => {
    assert.equal(el(panel, "multiplication-2x2-operation-guide").parentElement.id, "multiplication-2x2-panel");
    await panel.start("multiplication2x2", twoQuestions(24, 13));
    assert.deepEqual(guides(panel), { operands:"ones", shift:false, plus:false }, "first the ones digit of the multiplier is marked");
    panel.press(2);
    assert.deepEqual(guides(panel), { operands:"ones", shift:false, plus:false });
    panel.press(7);
    // MQ-54: between the rows the upper background stays while the lower one changes digit.
    assert.deepEqual(guides(panel), { operands:"between", shift:false, plus:false });
    panel.elapse(759);
    assert.deepEqual(guides(panel), { operands:"between", shift:false, plus:false });
    panel.elapse(1);
    assert.deepEqual(guides(panel), { operands:"tens", shift:true, plus:false }, "then the tens digit, with the one-place-left guide");
    panel.press(4);
    assert.deepEqual(guides(panel), { operands:"tens", shift:true, plus:false });
    panel.press(2);
    assert.deepEqual(guides(panel), { operands:null, shift:true, plus:false }, "both products are written: nothing is multiplied any more");
    // The total cannot be started before the + sign is there.
    panel.press(9);
    assert.equal(row(panel, "multiplication-2x2-total"), "||");
    panel.elapse(760);
    assert.deepEqual(guides(panel), { operands:null, shift:true, plus:true });
    panel.press(2, 1, 3);
    assert.equal(row(panel, "multiplication-2x2-total"), "3|1|2");
    assert.ok(el(panel, "question-answer-card").classList.contains("correct"));
    assert.equal(panel.spies.playWrongSound.calls.length, 0);
  });
  // The + sign is put one column (76) left of the second row, at its middle height.
  await loadPlayPanel({}, async (panel) => {
    Object.assign(el(panel, "multiplication-2x2-panel"), { offsetLeft:40, offsetTop:30 });
    Object.assign(el(panel, "multiplication-2x2-partial-2"), { offsetLeft:200, offsetTop:150, offsetHeight:64 });
    await panel.start("multiplication2x2", twoQuestions(24, 13));
    panel.press(2, 7); panel.elapse(760); panel.press(4, 2); panel.elapse(760);
    const plus = el(panel, "multiplication-2x2-sum-operator");
    assert.deepEqual([plus.hidden, plus.style.left, plus.style.top], [false, "164px", "212px"]);
  });
  // A wrong first row is marked at once and the guide stays on it.
  await loadPlayPanel({}, async (panel) => {
    await panel.start("multiplication2x2", twoQuestions(24, 13));
    panel.press(2, 8);
    assert.deepEqual(guides(panel), { operands:"ones", shift:false, plus:false });
    assert.ok(el(panel, "multiplication-2x2-partial-1").classList.contains("is-step-wrong"));
    assert.deepEqual(panel.slots("multiplication-2x2-partial-1").map((slot) => slot.classList.contains("is-step-wrong-digit")), [true, false]);
    assert.deepEqual([panel.spies.playWrongSound.calls.length, panel.state("current.stepCorrectionUsed"), panel.state("current.progressPenalty")], [1, true, true]);
  });
  // Without guides (その2) none of them ever shows.
  await loadPlayPanel({}, async (panel) => {
    await panel.start("multiplication2x2-unguided", twoQuestions(24, 13));
    const seen = [guides(panel)];
    panel.press(2, 7); seen.push(guides(panel)); panel.elapse(760); seen.push(guides(panel));
    panel.press(4, 2); seen.push(guides(panel)); panel.elapse(760); seen.push(guides(panel));
    assert.deepEqual(seen, Array(5).fill({ operands:null, shift:false, plus:false }));
  });
  assert.match(css, /\.multiplication-2x2-operation-guide/);
  assert.match(css, /data-stage="ones"/);
  assert.match(css, /data-stage="tens"/);
  assert.match(css, /--operation-guide-radius:14px/);
  assert.match(css, /\.multiplication-2x2-sum-operator/);
});

test("the obsolete upper gray multiplication cross is not rendered", async () => {
  // Nothing is ever drawn on the digits of the problem: they stay as they were first written.
  await loadPlayPanel({}, async (panel) => {
    await panel.start("multiplication2x2", twoQuestions(24, 13));
    const problem = () => ["multiplication-2x2-multiplicand", "multiplication-2x2-multiplier"].map((id) => el(panel, id).innerHTML);
    const written = [[2, 4], [1, 3]].map((digits) => digits.map((digit) => `<span class="multiplication-problem-digit">${digit}</span>`).join(""));
    assert.deepEqual(problem(), written);
    for (const digit of [2, 7, 4, 2, 2, 1, 3]) { panel.press(digit); assert.deepEqual(problem(), written); panel.elapse(760); assert.deepEqual(problem(), written); }
  });
  assert.match(css, /\.multiplication-2x2-shift-guide/);
});

test("zero mode places a zero in lower multiplier only in questions 2 and 4", () => {
  const makeQuestions = loadTwoDigitQuestionGenerator();
  for (let run = 0; run < 100; run += 1) {
    const questions = makeQuestions(false, true);
    assert.equal(questions.length, 5);
    assert.equal(new Set(questions.map((question) => question.id)).size, 5);
    questions.forEach((question, index) => {
      assert.ok(question.multiplicand >= 10 && question.multiplicand <= 99);
      assert.ok(question.multiplier >= 10 && question.multiplier <= 99);
      assert.equal(question.multiplier % 10 === 0, index === 0 || index === 3);
      assert.equal(question.partial1, question.multiplicand * (question.multiplier % 10));
      assert.equal(question.partial2, question.multiplicand * Math.floor(question.multiplier / 10));
      assert.equal(question.product, question.multiplicand * question.multiplier);
    });
  }
});
test("zero mode has a separate label and immediate correction for zero-only step", async () => {
  // MQ-155: the name the child really sees, and where a round gets its questions.
  const shown = shownModes({ dailyTargetCounts:{ "multiplication2x2-zero":1 } })["multiplication2x2-zero"];
  assert.deepEqual([shown.title, shown.detail, shown.hidden], ["かけ算ひっ算", "2けた×2けた その3（2段目に0あり）", false]);
  assert.match(loadModeSelect().markup, /id="mode-select-multiplication-2x2-zero"/);
  assert.deepEqual(questionSourceOf("multiplication2x2-zero"), ["makeTwoDigitMultiplicationQuestions", false, true], "unguided:false, zero:true");
  // 49 × 50 in the zero mode: the 0 of the ones place is written first, alone.
  await loadPlayPanel({}, async (panel) => {
    await panel.start("multiplication2x2-zero", twoQuestions(49, 50));
    const first = () => panel.slots("multiplication-2x2-partial-1")[3];
    assert.ok(el(panel, "multiplication-2x2-panel").classList.contains("is-zero-single-row"));
    assert.ok(el(panel, "multiplication-2x2-multiplier").children[1].classList.contains("is-special-zero"), "the 0 of the multiplier is marked");
    assert.deepEqual(activeBox(panel), [[0, 3]]);
    assert.ok(first().classList.contains("is-special-zero"));
    assert.equal(guides(panel).operands, null, "no guide before the 0 is written");
    // Any other digit is refused at once: nothing is written, the box turns wrong, and it counts as help.
    for (const digit of [5, 1]) {
      panel.press(digit);
      assert.deepEqual([first().textContent, first().classList.contains("is-special-zero-wrong"), first().classList.contains("is-step-wrong-digit")], ["", true, true], `a ${digit} is not accepted`);
      assert.deepEqual(activeBox(panel), [[0, 3]]);
    }
    assert.deepEqual([panel.spies.playWrongSound.calls.length, panel.spies.playSimpleCorrectSound.calls.length, panel.state("current.stepCorrectionUsed"), panel.state("current.progressPenalty")], [2, 0, true, true]);
    assert.equal(first().querySelectorAll(".multiplication-2x2-row-sparkles").length, 0);
    // The 0 is confirmed on the spot, with the sparkle on that one box.
    panel.press(0);
    assert.deepEqual([first().textContent, first().classList.contains("is-special-zero-wrong")], ["0", false]);
    assert.equal(first().querySelectorAll(".multiplication-2x2-row-sparkles").length, 1);
    assert.equal(el(panel, "multiplication-2x2-panel").querySelectorAll(".multiplication-2x2-row-sparkles").length, 1);
    assert.equal(panel.spies.playSimpleCorrectSound.calls.length, 1);
    assert.equal(guides(panel).operands, "tens", "from here the tens digit is multiplied");
    panel.elapse(760);
    assert.equal(first().querySelectorAll(".multiplication-2x2-row-sparkles").length, 0, "the sparkle is taken away again");
  });
  // The same numbers in the other 2x2 modes, and a multiplier without 0 in the zero mode, use the ordinary three rows.
  for (const [mode, multiplier] of [["multiplication2x2", 50], ["multiplication2x2-unguided", 50], ["multiplication2x2-zero", 53]]) {
    await loadPlayPanel({}, async (panel) => {
      await panel.start(mode, twoQuestions(49, multiplier));
      assert.equal(el(panel, "multiplication-2x2-panel").classList.contains("is-zero-single-row"), false, mode);
      assert.equal(panel.slots("multiplication-2x2-partial-1").length, String(49 * (multiplier % 10)).length, mode);
      assert.equal(guides(panel).operands, mode === "multiplication2x2" ? "ones" : null, mode);
      panel.press(7);
      assert.equal(panel.slots("multiplication-2x2-partial-1").slice(-1)[0].textContent, "7", `${mode}: any digit can be written first`);
    });
  }
});

test("zero multiplier uses a single row and grades the rest only after all digits are entered", async () => {
  // 49 × 50 = 2450 on one row: the 0 first, then 5 × 9 = 45 → write 5, then 5 × 4 + 4 = 24 written 2, 4.
  const play = (digits, body) => loadPlayPanel({}, async (panel) => {
    await panel.start("multiplication2x2-zero", twoQuestions(49, 50));
    assert.deepEqual([panel.slots("multiplication-2x2-partial-1").length, el(panel, "multiplication-2x2-partial-1").style.gridColumn], [4, "1 / 5"], "the single row is as wide as the whole answer");
    const order = [];
    for (const digit of digits) { order.push(activeBox(panel)[0]); panel.press(digit); }
    return body(panel, order);
  });
  await play([0, 5, 2, 4], (panel, order) => {
    assert.deepEqual(order, [[0, 3], [0, 2], [0, 0], [0, 1]]);
    assert.equal(row(panel, "multiplication-2x2-partial-1"), "2|4|5|0");
    assert.deepEqual([row(panel, "multiplication-2x2-partial-2").replace(/\|/g, ""), row(panel, "multiplication-2x2-total").replace(/\|/g, "")], ["", ""], "the other two rows are never written");
    assert.ok(el(panel, "question-answer-card").classList.contains("correct"), "the single row alone decides");
    assert.equal(panel.state("current.resultType"), "self_correct");
  });
  // A wrong digit after the 0 is not marked while the row is being written, only when it is complete.
  await play([0, 6, 2], (panel) => {
    assert.equal(panel.spies.playWrongSound.calls.length, 0);
    assert.equal(el(panel, "multiplication-2x2-partial-1").classList.contains("is-step-wrong"), false);
    assert.equal(panel.slots("multiplication-2x2-partial-1").some((slot) => slot.classList.contains("is-step-wrong-digit")), false);
    assert.equal(panel.state("transitioning"), false);
    assert.equal(panel.state("current.stepCorrectionUsed") ?? false, false);
    panel.press(4);
    assert.ok(el(panel, "question-answer-card").classList.contains("wrong"));
    assert.deepEqual([panel.spies.playWrongSound.calls.length, panel.state("current.resultType")], [1, "self_wrong"]);
  });
  assert.match(css, /is-zero-single-row #multiplication-2x2-partial-2/);
  assert.match(css, /is-zero-single-row #multiplication-2x2-total/);
  assert.match(css, /is-zero-single-row \.multiplication-2x2-bar-sum/);
});

test("zero mode keeps the ordinary final multiplication left-to-right digit block", async () => {
  // 49×50: initial 0, then 5, then 2→4 (45 is written 4 then 5, final 20 starts with 2).
  // 49×53 in the same mode keeps the ordinary order: 147 as 7, then 1→4; 245 as 5, then 2→4; the total from the right.
  const orderOf = (multiplier) => loadPlayPanel({}, async (panel) => {
    await panel.start("multiplication2x2-zero", twoQuestions(49, multiplier));
    // The box that is waiting for a digit, before each key press, until every box is filled.
    const order = [];
    for (let box = activeBox(panel)[0]; box && order.length < 20; box = activeBox(panel)[0]) { order.push(box); panel.press(multiplier === 50 && order.length === 1 ? 0 : 1); }
    return order;
  });
  assert.deepEqual(await orderOf(50), [[0, 3], [0, 2], [0, 0], [0, 1]]);
  assert.deepEqual(await orderOf(53), [[0, 2], [0, 0], [0, 1], [1, 2], [1, 0], [1, 1], [2, 3], [2, 2], [2, 1], [2, 0]]);
});

 test("MQ-54: upper and lower guide backgrounds have separate colors and rounded shapes", () => {
  assert.match(css, /height:54px;\s*background:#c7edff;\s*border-radius:var\(--operation-guide-radius\)/);
  assert.match(css, /height:54px;\s*background:#64b5ec;\s*border-radius:var\(--operation-guide-radius\)/);
});

test("MQ-54: upper guide remains visible during row transition", async () => {
 // The guide is on the screen in each of its three stages; see also the first guide test.
 await loadPlayPanel({}, async (panel) => {
  await panel.start("multiplication2x2", twoQuestions(24, 13));
  const visible = [guides(panel).operands];
  panel.press(2, 7); visible.push(guides(panel).operands);
  panel.elapse(760); visible.push(guides(panel).operands);
  assert.deepEqual(visible, ["ones", "between", "tens"]);
 });
 assert.match(css,/data-stage="between"\]::before/);
 assert.doesNotMatch(css,/data-stage="between"\]::after/);
});
