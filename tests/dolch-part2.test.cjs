const test=require("node:test");
const assert=require("node:assert/strict");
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
test("Part 2 is offered between Parts 1 and 3, with independent parent mode controls",()=>{
 const one=html.indexOf('id="mode-select-dolch-test"');
 const two=html.indexOf('id="mode-select-dolch-part2-test"');
 const three=html.indexOf('id="mode-select-dolch-part3-test"');
 assert.ok(one>0&&one<two&&two<three);
 assert.match(app,/id:"dolch-part2-test", label:"えいごのことばテスト", detail:"パート２　きほんの名詞　16 words"/);
 assert.match(app,/startDolchTestMode\("dolch-part2-test"\)/);
 assert.match(app,/modeId === "dolch-part2-test" \? "part2"/);
 assert.match(app,/modeId === "dolch-part2-test" \|\| modeId === "dolch-part3-test"/);
});
