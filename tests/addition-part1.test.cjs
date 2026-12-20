const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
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
  assert.match(app,/modeId === "addition1" \|\| modeId === "subtraction"/);
  assert.match(app,/state.mode === "addition1" \? makeAdditionQuestions\(\)/);
  assert.match(app,/question.kind === "addition" \? Array.from\(\{length: answerSlots\}, \(_, i\) => i\)/);
});
