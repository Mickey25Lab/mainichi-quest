const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const app = fs.readFileSync(path.join(__dirname,"../dist/app.js"),"utf8");
const context = vm.createContext({});
for (const name of ["mergeManualCollectionOrder","moveCollectionItem","wrapCollectionPage"]) {
  const start = app.indexOf("  function " + name + "(");
  const end = app.indexOf("\n  }",start)+4;
  vm.runInContext(app.slice(start,end),context);
}
const plain = x => JSON.parse(JSON.stringify(x));
test("swap moves across pages without shifting other IDs", () => {
  const order = Array.from({length:12},(_,i)=>i);
  assert.deepEqual(plain(context.moveCollectionItem(order,10,1)),[0,10,2,3,4,5,6,7,8,9,1,11]);
  assert.deepEqual(plain(context.moveCollectionItem(order,1,10)),[0,10,2,3,4,5,6,7,8,9,1,11]);
  assert.equal(order[1],1);
  assert.deepEqual(plain(context.moveCollectionItem(order,1,1)),order);
  assert.deepEqual(plain(context.moveCollectionItem(order,1,12)),order);
  assert.deepEqual(plain(context.moveCollectionItem(order,99,1)),order);
  assert.deepEqual(plain(context.moveCollectionItem(order,2,3)),[0,1,3,2,4,5,6,7,8,9,10,11]);
});
test("manual relative order survives new discoveries and subsequent relevant acquisitions", () => {
  const manual = {order:[2,0,1],sequence:7};
  assert.deepEqual(plain(context.mergeManualCollectionOrder([0,1,2],manual,[])),[2,0,1]);
  assert.deepEqual(plain(context.mergeManualCollectionOrder([0,3,1,2],manual,[{id:3,sequence:8}])),[3,2,0,1]);
  assert.deepEqual(plain(context.mergeManualCollectionOrder([0,3,1,2],manual,[{id:3,sequence:8},{id:1,sequence:9}])),[1,3,2,0]);
  assert.deepEqual(plain(context.mergeManualCollectionOrder([0,2],manual,[])),[2,0]);
  assert.deepEqual(plain(context.mergeManualCollectionOrder([0,2],null,[])),[0,2]);
});

test("page navigation wraps in both directions", () => {
  assert.equal(context.wrapCollectionPage(-1,4),3);
  assert.equal(context.wrapCollectionPage(4,4),0);
  assert.equal(context.wrapCollectionPage(2,4),2);
});
test("drag destination requires an occupied slot without a target outline; order changes on drop", () => {
  const destination = app.slice(app.indexOf("  function updateCollectionDragDestination("),app.indexOf("  function beginCollectionDrag("));
  assert.doesNotMatch(destination,/moveCollectionItem\(/);
  assert.match(destination,/document\.elementsFromPoint/);
  assert.match(destination,/if \(!target \|\| Number\(target\.dataset\.vehicle\) === drag\.id\) return/);
  assert.doesNotMatch(destination,/is-drop-target/);
  const finish = app.slice(app.indexOf("  function finishCollectionDrag("),app.indexOf("  function collectionCategoryPageSize("));
  assert.match(finish,/drag\.order = moveCollectionItem\(drag\.order, drag\.id, drag\.destination\)/);
});

test("drag page cooldown applies to repeated paging and switching edges", () => {
  const source = app.slice(app.indexOf("  function updateCollectionDragDestination("),app.indexOf("  function beginCollectionDrag("));
  assert.match(source,/drag\.pageReadyAt = Date\.now\(\) \+ slideDuration \+ 1000/);
  assert.match(source,/setTimeout\(advance, slideDuration \+ 1000 \+ 550\)/);
  assert.match(source,/setTimeout\(advance, Math\.max\(0, drag\.pageReadyAt - Date\.now\(\)\) \+ 550\)/);
  assert.doesNotMatch(source,/setTimeout\(advance, 750\)/);
});
