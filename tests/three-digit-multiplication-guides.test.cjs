const test = require("node:test");
const assert = require("node:assert/strict");
const { loadModeSelect, startOf, questionSourceOf, missionTargets } = require("./mode-select-helper.cjs");
const { questionMaker } = require("./play-panel-helper.cjs");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const css = fs.readFileSync(path.join(root, "dist/styles.css"), "utf8");

test("guided 3x2 uses five unique questions and the guided 2x2 digit restrictions", () => {
  const generator = questionMaker("makeThreeDigitGuidedMultiplicationQuestions");
  for (let run = 0; run < 100; run++) {
    const questions = generator();
    assert.equal(questions.length, 5);
    assert.equal(new Set(questions.map(q => q.id)).size, 5);
    for (const q of questions) {
      assert.equal(String(q.multiplicand).length, 3);
      assert.match(String(q.multiplicand), /^[1-5][0-5][0-5]$/);
      assert.match(String(q.multiplier), /^[1-5][1-5]$/);
      assert.notEqual(Math.floor(q.multiplier / 10), q.multiplier % 10);
      assert.equal(q.partial1, q.multiplicand * (q.multiplier % 10));
      assert.equal(q.partial2, q.multiplicand * Math.floor(q.multiplier / 10));
      assert.equal(q.product, q.multiplicand * q.multiplier);
    }
  }
});

test("guided 3x2 is wired into the shared worksheet and parent mode settings", () => {
  // MQ-155: a round really takes its questions from the 3-digit maker, and the
  // mode is off for a child whose saved settings never mention it.
  assert.deepEqual(questionSourceOf("multiplication3x2"), ["makeThreeDigitGuidedMultiplicationQuestions"]);
  for (const existing of [{}, { dailyTargetCounts:{ multiplication2x2:2 }, enabledModes:{ normal:true } }]) {
    const targets = missionTargets(existing);
    assert.equal(targets.parent.multiplication3x2, 0);
    assert.equal(targets.child.multiplication3x2, 0);
  }
  assert.equal(missionTargets({ dailyTargetCounts:{ multiplication3x2:2 } }).child.multiplication3x2, 2);
  assert.equal(startOf("multiplication3x2"), "game");
  const buttons = loadModeSelect().markup;
  assert.match(buttons, /id="mode-select-multiplication-3x2"/);
  // Kept as text: CSS layout, which nothing runs outside a browser.
  assert.match(css, /\.multiplication-2x2-panel\.is-three-digit/);
  assert.match(css, /grid-template-columns:repeat\(5, var\(--multiplication-2x2-column\)\)/);
  assert.match(css, /\.multiplication-2x2-operation-guide\[data-stage="tens"\]::before/);
  assert.match(css, /\.multiplication-2x2-panel\.is-three-digit \.multiplication-2x2-operator \{ grid-column:2; \}/);
  assert.ok(buttons.indexOf('id="mode-select-multiplication-2x2-zero"') < buttons.indexOf('id="mode-select-multiplication-3x2"'));
  const order = loadModeSelect().definitions.map((mode) => mode.id);
  assert.ok(order.indexOf("multiplication2x2-zero") >= 0 && order.indexOf("multiplication2x2-zero") < order.indexOf("multiplication3x2"));
});
