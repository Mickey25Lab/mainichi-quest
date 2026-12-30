const test=require("node:test");
const assert=require("node:assert/strict");
const { loadModeSelect, startOf, shownModes } = require("./mode-select-helper.cjs");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const words=read("dist/scripts/phonics-words.js");
const testJs=read("dist/scripts/dolch-test.js");
const testCss=read("dist/scripts/dolch-test.css");
const app=read("dist/app.js");
const html=read("dist/index.html");
const expected=["CRAB","SAND","PRINT","HAM","NUT","PLANT","MAP","DESK","LAMP","FAN","PAN","GIFT","STAMP","FLAG","KID","MAT","TOP","BUG","WEB","MEN"];

test("Part 3 has precisely the 20 approved, unique nouns and a scalable illustration per word",()=>{
 const part=words.split("const part3Vocabulary = [")[1].split("];")[0];
 const actual=[...part.matchAll(/word:"([A-Z]+)"/g)].map(x=>x[1]);
 actual.splice(16,0,"TOP"); // The existing TOP word definition is reused, but TOP is excluded from Part 1.
 assert.deepEqual(actual,expected);
 assert.match(part,/topVocabulary/);
 assert.match(part,/\{word:"PRINT",label:"プリント",meaning:"プリント"\}/);
 assert.doesNotMatch(part,/word:"MUD"/);
 assert.match(words,/getPart3Vocabulary: \(\) => part3Vocabulary.map/);
 expected.forEach(word=>{
  const svg=read("dist/assets/ui/phonics-words/"+word.toLowerCase()+".svg");
  // PLANT reuses the unedited 36x36 Twemoji; every other word is drawn at 256x256.
  const size=word==="PLANT"?36:256;
  assert.ok(svg.includes(`viewBox="0 0 ${size} ${size}"`),word);
  assert.match(svg,/<svg\b/,word);
 });
 assert.match(testCss,/#dolch-test-screen\[data-part="part3"\] \.dt-card img\{[^}]*object-fit:contain/);
});
test("Part 3 shares the updated 12-word Part 1 test engine and limits geometry changes to the card grid",()=>{
 // MQ-155: the name the child really sees on the quest list.
 const shown=shownModes({dailyTargetCounts:{"dolch-part3":1}})["dolch-part3"];
 assert.deepEqual([shown.title,shown.detail,shown.hidden],["えいごのことば","パート３　きほんの名詞　20 words",false]);
 assert.match(loadModeSelect().markup,/id="mode-select-dolch-part3"[^>]*data-mode="dolch-part3"/);
 assert.equal(startOf("dolch-part3"),"word-lesson");
 assert.match(testJs,/const vocab=part==="part3"\?window.MQPhonicsWords.getPart3Vocabulary\(\):part==="part2"\?window.MQPhonicsWords.getPart2Vocabulary\(\):window.MQPhonicsWords.getBasicVocabulary\(\)/);
 assert.match(testJs,/const count=part==="part3"\?20:part==="part2"\?16:12/);
 assert.match(testJs,/\$\("dolch-test-screen"\)\.dataset\.part=part/);
 assert.match(testCss,/#dolch-test-screen\[data-part="part3"\] \.dt-grid\{grid-template-columns:repeat\(5,minmax\(0,1fr\)\);grid-template-rows:repeat\(4,minmax\(0,1fr\)\)\}/);
 for(const id of ["dolch-test-progress","dolch-test-time","dolch-test-quit","dolch-test-replay"])assert.match(testJs,new RegExp('id="'+id+'"'));
 assert.doesNotMatch(testCss,/#dolch-test-screen\[data-part="part3"\] (?:\.topbar|\.progress-badge|\.elapsed-time|#dolch-test-replay|#dolch-test-quit)/);
 assert.ok(testJs.includes("historyKey(s.profileId,s.part)"));
 assert.ok(testCss.includes('.dt-stage>.dt-white{display:block;box-sizing:border-box;z-index:2;left:50%;top:98px;transform:translateX(-50%);width:calc(100% - 84px);'));
 assert.ok(testCss.includes('#dolch-test-screen[data-part="part3"] .dt-card:has(.dt-jp){display:flex;flex-direction:column;align-items:center;justify-content:space-between'));
 assert.ok(testCss.includes('#dolch-test-screen[data-part="part3"] .dt-card img{display:block;flex:none;width:126px;height:96px'));
 assert.ok(words.includes('{word:"TOP",label:"いちばん上",meaning:"いちばん<ruby>上<rt>うえ</rt></ruby>"}'));
});
