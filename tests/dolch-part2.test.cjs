const test=require("node:test");
const assert=require("node:assert/strict");
const { loadModeSelect, startOf, shownModes } = require("./mode-select-helper.cjs");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const words=read("dist/scripts/phonics-words.js");
const engine=read("dist/scripts/dolch-test.js");
const css=read("dist/scripts/dolch-test.css");
const app=read("dist/app.js");
const html=read("dist/index.html");
const expected=["POT","FROG","FOX","ANT","MUG","MASK","JAM","HAT","BAG","CUP","PEN","DRUM","TENT","BUS","DAD","MOM"];

test("Part 2 vocabulary has the 16 approved unique nouns, with MUG and TENT instead of BUG and FLAG",()=>{
 const data=words.split("const part2Vocabulary = [")[1].split("];")[0];
 const actual=[...data.matchAll(/word:"([A-Z]+)"/g)].map(x=>x[1]);
 assert.deepEqual(actual,expected);
 assert.ok(!actual.includes("TOP"));
 assert.match(words,/getPart2Vocabulary: \(\) => part2Vocabulary\.map/);
 for(const word of expected){
  const svg=read("dist/assets/ui/phonics-words/"+word.toLowerCase()+".svg");
  assert.match(svg,/<svg\b/,"meaning illustration for "+word);
 }
});
test("Part 2 uses the same 4x4 grid card dimensions and unified test controls",()=>{
 assert.match(css,/#dolch-test-screen\[data-part="part2"\] \.dt-grid\{grid-template-columns:repeat\(4,var\(--dt-card-width\)\);grid-template-rows:repeat\(4,var\(--dt-card-height\)\);gap:0;padding:0;justify-content:space-evenly;align-content:space-evenly\}/);
 assert.match(css,/#dolch-test-screen\[data-part="part2"\] \.dt-card img\{display:block;flex:none;width:126px;height:96px/);
 assert.match(css,/#dolch-test-screen\[data-part="part2"\] \.dt-jp\{display:flex;flex:none/);
 assert.match(engine,/part==="part2"\?window.MQPhonicsWords.getPart2Vocabulary\(\)/);
 assert.match(engine,/part==="part2"\?16:12/);
 assert.match(engine,/part==="part2"\?"\.part2":""/);
 assert.match(engine,/meaningReady:prepareMeaning\(vocab\)/);
 assert.match(engine,/return prepareEnglishFonts\(vocab\)/);
});
test("Part 2 is offered between Parts 1 and 3",()=>{
 const buttons=loadModeSelect().markup;
 const one=buttons.indexOf('id="mode-select-dolch-basic"');
 const two=buttons.indexOf('id="mode-select-dolch-part2"');
 const three=buttons.indexOf('id="mode-select-dolch-part3"');
 assert.ok(one>0&&one<two&&two<three);
 // MQ-155: the name the child really sees on the quest list.
 const shown=shownModes({dailyTargetCounts:{"dolch-part2":1}})["dolch-part2"];
 assert.deepEqual([shown.title,shown.detail,shown.hidden],["えいごのことば","パート２　きほんの名詞　16 words",false]);
 assert.equal(startOf("dolch-part2"),"word-lesson");
});
