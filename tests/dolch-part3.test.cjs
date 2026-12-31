const test=require("node:test");
const assert=require("node:assert/strict");
const { loadModeSelect, startOf, shownModes } = require("./mode-select-helper.cjs");
const { loadWordPage } = require("./word-page-helper.cjs");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
// Kept as text: CSS. Nothing applies it outside a browser.
const testCss=read("dist/scripts/dolch-test.css");
const expected=["CRAB","SAND","PRINT","HAM","NUT","PLANT","MAP","DESK","LAMP","FAN","PAN","GIFT","STAMP","FLAG","KID","MAT","TOP","BUG","WEB","MEN"];
const sorted=list=>[...list].sort();

test("Part 3 has precisely the 20 approved, unique nouns and a scalable illustration per word",()=>{
 // MQ-155: the list the real word script hands out, not the text of the script.
 const h=loadWordPage(),list=h.vocabulary("part3");
 assert.deepEqual(list.map(item=>item.word),expected); // MUD is not in it; TOP is, and Part 1 no longer has it.
 assert.ok(!h.vocabulary("part1").some(item=>item.word==="TOP"));
 assert.deepEqual(list.find(item=>item.word==="PRINT"),{word:"PRINT",label:"プリント",meaning:"プリント"});
 assert.deepEqual(list[16],{word:"TOP",label:"いちばん上",meaning:"いちばん<ruby>上<rt>うえ</rt></ruby>"});
 h.words.getPart3Vocabulary()[16].meaning="CHANGED";
 assert.deepEqual(h.vocabulary("part3"),list,"the list hands out copies, TOP included");
 expected.forEach(word=>{
  // Kept as text: the picture file itself.
  const svg=read("dist/assets/ui/phonics-words/"+word.toLowerCase()+".svg");
  assert.ok(svg.includes('viewBox="0 0 256 256"'),word);
  assert.match(svg,/<svg\b/,word);
 });
 assert.match(testCss,/#dolch-test-screen\[data-part="part3"\] \.dt-card img\{[^}]*object-fit:contain/);
});
test("Part 3 shares the updated 12-word Part 1 test engine and limits geometry changes to the card grid",async()=>{
 // MQ-155: the name the child really sees on the quest list.
 const shown=shownModes({dailyTargetCounts:{"dolch-part3":1}})["dolch-part3"];
 assert.deepEqual([shown.title,shown.detail,shown.hidden],["えいごのことば","パート３　きほんの名詞　20 words",false]);
 assert.match(loadModeSelect().markup,/id="mode-select-dolch-part3"[^>]*data-mode="dolch-part3"/);
 assert.equal(startOf("dolch-part3"),"word-lesson");
 // MQ-155: the real test, started for each part on the same stand-in page. One screen serves them all.
 const h=loadWordPage(),controls=["dolch-test-progress","dolch-test-time","dolch-test-quit","dolch-test-replay"].map(id=>h.get(id));
 for(const [part,count] of [["part1",12],["part2",16],["part3",20]]){
  h.start("kid",part);
  assert.equal(h.get("dolch-test-screen").dataset.part,part,"the part on the screen picks the grid");
  assert.deepEqual(sorted(h.order()),sorted(h.vocabulary(part).map(item=>item.word)));
  assert.deepEqual([h.cards().length,h.get("dolch-test-progress").textContent],[count,"1 / "+count]);
  assert.deepEqual(["dolch-test-progress","dolch-test-time","dolch-test-quit","dolch-test-replay"].map(id=>h.get(id)),controls,"the same controls");
  h.api.quit();
 }
 assert.equal(h.storage.size,0);
 // The Part 3 result goes under Part 3's own key.
 h.start("kid","part3");
 assert.deepEqual(sorted(h.order()),sorted(expected));
 await h.answerAll();
 assert.equal(h.api.historyKey("kid","part3"),"mq.dolch-test.v1.kid.part3");
 assert.deepEqual([...h.storage.keys()],["mq.dolch-test.v1.kid.part3"]);
 assert.deepEqual(sorted(Object.keys(h.saved("mq.dolch-test.v1.kid.part3").words)),sorted(expected));
 // The part can be told apart when reading back, too.
 assert.equal(h.api.readHistory("kid","part3").runs.length,1);
 assert.equal(h.api.readHistory("kid","part1").runs.length,0);
 assert.match(testCss,/#dolch-test-screen\[data-part="part3"\] \.dt-grid\{grid-template-columns:repeat\(5,minmax\(0,1fr\)\);grid-template-rows:repeat\(4,minmax\(0,1fr\)\)\}/);
 assert.doesNotMatch(testCss,/#dolch-test-screen\[data-part="part3"\] (?:\.topbar|\.progress-badge|\.elapsed-time|#dolch-test-replay|#dolch-test-quit)/);
 assert.ok(testCss.includes('.dt-stage>.dt-white{display:block;box-sizing:border-box;z-index:2;left:50%;top:98px;transform:translateX(-50%);width:calc(100% - 84px);'));
 assert.ok(testCss.includes('#dolch-test-screen[data-part="part3"] .dt-card:has(.dt-jp){display:flex;flex-direction:column;align-items:center;justify-content:space-between'));
 assert.ok(testCss.includes('#dolch-test-screen[data-part="part3"] .dt-card img{display:block;flex:none;width:126px;height:96px'));
});
