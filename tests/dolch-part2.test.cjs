const test=require("node:test");
const assert=require("node:assert/strict");
const { loadModeSelect, startOf, shownModes } = require("./mode-select-helper.cjs");
const { loadWordPage } = require("./word-page-helper.cjs");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
// Kept as text: CSS. Nothing applies it outside a browser.
const css=read("dist/scripts/dolch-test.css");
const expected=["POT","FROG","FOX","ANT","MUG","MASK","JAM","HAT","BAG","CUP","PEN","DRUM","TENT","BUS","DAD","MOM"];
const sorted=list=>[...list].sort();

test("Part 2 vocabulary has the 16 approved unique nouns, with MUG and TENT instead of BUG and FLAG",()=>{
 // MQ-155: the list the real word script hands out, not the text of the script.
 const h=loadWordPage(),actual=h.vocabulary("part2").map(item=>item.word);
 assert.deepEqual(actual,expected);
 assert.ok(!actual.includes("TOP"));
 h.words.getPart2Vocabulary()[0].word="CHANGED";
 assert.deepEqual(h.vocabulary("part2").map(item=>item.word),expected,"the list hands out copies");
 for(const word of expected){
  // Kept as text: the picture file itself.
  const svg=read("dist/assets/ui/phonics-words/"+word.toLowerCase()+".svg");
  assert.match(svg,/<svg\b/,"meaning illustration for "+word);
 }
});
test("Part 2 uses the same 4x4 grid card dimensions and unified test controls",async()=>{
 assert.match(css,/#dolch-test-screen\[data-part="part2"\] \.dt-grid\{grid-template-columns:repeat\(4,var\(--dt-card-width\)\);grid-template-rows:repeat\(4,var\(--dt-card-height\)\);gap:0;padding:0;justify-content:space-evenly;align-content:space-evenly\}/);
 assert.match(css,/#dolch-test-screen\[data-part="part2"\] \.dt-card img\{display:block;flex:none;width:126px;height:96px/);
 assert.match(css,/#dolch-test-screen\[data-part="part2"\] \.dt-jp\{display:flex;flex:none/);
 // MQ-155: the real test, started for Part 2 on a stand-in page.
 const h=loadWordPage({fonts:"manual",pictures:"manual"});
 let ready=false;
 void h.start("kid","part2").then(()=>{ready=true;});
 await h.flush();
 // The grid above is chosen by the part written on the screen.
 assert.equal(h.get("dolch-test-screen").dataset.part,"part2");
 assert.deepEqual(sorted(h.order()),sorted(expected),"the 16 cards are the Part 2 words");
 assert.equal(h.get("dolch-test-progress").textContent,"1 / 16");
 // Fonts and pictures are prepared for the Part 2 words.
 for(const load of h.fontLoads.filter(item=>item.spec.includes("Mique English")))for(const word of expected)assert.ok(load.text.includes(word)&&load.text.includes(word.toLowerCase()),word);
 assert.equal(h.fontLoads.filter(item=>item.spec.includes("Mique English")).length,1);
 assert.deepEqual(sorted(h.images.map(image=>image.src)),sorted(expected.map(word=>"./assets/ui/phonics-words/"+word.toLowerCase()+".svg")));
 const first=h.asked();
 h.answer(first);await h.advance();
 assert.equal(h.get("dolch-test-word").hidden,true,"the meaning cards wait for their pictures");
 assert.equal(ready,false);
 await h.releasePictures();await h.releaseFonts();
 assert.equal(ready,true,"start() reports when the alphabet fonts are ready");
 assert.equal(h.get("dolch-test-word").hidden,false);
 assert.deepEqual(sorted(h.order()),sorted(expected));
 // The result is kept under Part 2's own key.
 assert.equal(h.api.historyKey("kid","part2"),"mq.dolch-test.v1.kid.part2");
 await h.answerAll();
 assert.deepEqual([...h.storage.keys()],["mq.dolch-test.v1.kid.part2"]);
 assert.deepEqual(sorted(Object.keys(h.saved("mq.dolch-test.v1.kid.part2").words)),sorted(expected));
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
