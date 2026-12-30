const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { questionSourceOf, missionTargets } = require("./mode-select-helper.cjs");
const { runApp, plain } = require("./app-runtime-helper.cjs");
const app = fs.readFileSync(require("node:path").join(__dirname,"../dist/app.js"),"utf8");
const extract = name => app.slice(app.indexOf("  function "+name+"("),app.indexOf("\n  function ",app.indexOf("  function "+name+"(")+1));
test("addition part 1: ten unique positive pairs with sum at most ten", () => {
  const generate = new Function(extract("shuffle")+ "\n"+extract("makeAdditionQuestions")+"\nreturn makeAdditionQuestions;")();
  for(let i=0;i<100;i++){
    const q=generate();
    assert.equal(q.length,10);
    assert.equal(new Set(q.map(x=>x.multiplicand+"+"+x.multiplier)).size,10);
    for(const x of q){assert.ok(x.multiplicand>=1 && x.multiplier>=1);assert.equal(x.quotient,x.multiplicand+x.multiplier);assert.ok(x.quotient<=10);assert.equal(x.remainder,0);}
  }
});
test("addition mode uses existing calculation input and defaults off",()=>{
  // MQ-155: both parts are off for a child whose saved settings never mention
  // them, and a round takes its questions from the basic-arithmetic maker for
  // the mode being played.
  for (const existing of [{}, { dailyTargetCounts:{ normal:2 }, enabledModes:{ counting1:true } }]) {
    const targets = missionTargets(existing);
    for (const id of ["addition1", "addition2"]) { assert.equal(targets.parent[id], 0, id); assert.equal(targets.child[id], 0, id); }
  }
  assert.equal(missionTargets({ enabledModes:{ addition1:true } }).child.addition1, 1);
  for (const id of ["addition1", "addition2", "subtraction1", "subtraction2"]) assert.deepEqual(questionSourceOf(id), ["makeBasicArithmeticQuestions", id]);
  // The answer boxes of these modes are filled from the left, as the sum is
  // read aloud; column subtraction is filled from the ones place. The real
  // setup from app.js runs on the stand-in page (tests/app-runtime-helper.cjs).
  const answerSetup = (question) => runApp({ take:["$", "setupMultiplication", "multiplicationInputOrder", "makeMultiplicationDigits"], globals:() => ({ state:{} }) }, (running) => {
    running.context.__question = JSON.stringify(question);
    running.get("setupMultiplication(JSON.parse(__question))");
    const panel = running.document.getElementById("multiplication-panel");
    return { order:plain(running.get("state.multiplication.inputOrder")), boxes:running.document.getElementById("multiplication-answer-row").children.length, sign:panel.querySelector(".multiplication-operator").textContent };
  });
  assert.deepEqual(answerSetup({ kind:"addition", multiplicand:7, multiplier:8, product:15 }), { order:[0, 1], boxes:2, sign:"+" });
  assert.deepEqual(answerSetup({ kind:"addition", multiplicand:3, multiplier:4, product:7 }), { order:[0], boxes:1, sign:"+" });
  assert.deepEqual(answerSetup({ kind:"basic-subtraction", multiplicand:19, multiplier:7, product:12 }), { order:[0, 1], boxes:2, sign:"−" });
  assert.deepEqual(answerSetup({ kind:"subtraction", multiplicand:52, multiplier:7, product:45 }), { order:[1, 0], boxes:2, sign:"−" });
});

test("three additional basic arithmetic modes obey bounds and unique equations",()=>{
 const generate=new Function(extract("shuffle")+"\n"+extract("makeAdditionQuestions")+"\n"+extract("makeBasicArithmeticQuestions")+"\nreturn makeBasicArithmeticQuestions;")();
 for(const mode of ["addition2","subtraction1","subtraction2"]) for(let i=0;i<100;i++){
 const q=generate(mode); assert.equal(q.length,10); assert.equal(new Set(q.map(x=>x.multiplicand+":"+x.multiplier)).size,10);
 for(const x of q){assert.ok(x.multiplicand>=1 && x.multiplier>=1);assert.equal(x.remainder,0);if(mode==="addition2"){assert.equal(x.quotient,x.multiplicand+x.multiplier);assert.ok(x.quotient>=6 && x.quotient<=19);}else{assert.equal(x.quotient,x.multiplicand-x.multiplier);assert.ok(x.quotient>=1 && x.multiplicand<=(mode==="subtraction1"?10:19));}}
 }
});

test("MQ-53: only horizontal arithmetic removes answer borders and matches equation font",()=>{
 const css=fs.readFileSync(require("node:path").join(__dirname,"../dist/styles.css"),"utf8");
 assert.match(css,/\.multiplication-panel\.is-horizontal-arithmetic \.multiplication-answer-slot\s*\{\s*font-size:96px; border:0; background:transparent; box-shadow:none;/);
 assert.match(css,/\.multiplication-panel\.is-horizontal-arithmetic \.multiplication-answer-slot\.is-active\s*\{\s*background:transparent; box-shadow:none;/);
});

test("MQ-53: correct circle is behind arithmetic content only",()=>{
 const css=fs.readFileSync(require("node:path").join(__dirname,"../dist/styles.css"),"utf8");
 assert.match(css,/\.question-answer-card\.correct:not\(\.number-card-mode\):not\(\.counting-mode\) \.answer-mark \{ z-index:0; \}/);
 assert.match(css,/\.question-answer-card\.correct :is\(\.long-division-panel,\.multiplication-panel,\.multiplication-2x2-panel,\.multiplication-2x2-sum-operator\) \{ z-index:1; \}/);
});
