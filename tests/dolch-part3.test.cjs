const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const words=read("dist/scripts/phonics-words.js");
const testJs=read("dist/scripts/dolch-test.js");
const testCss=read("dist/scripts/dolch-test.css");
const app=read("dist/app.js");
const html=read("dist/index.html");
const expected=["CRAB","SAND","MUD","HAM","NUT","PLANT","MAP","DESK","LAMP","FAN","PAN","GIFT","STAMP","TENT","KID","MAT","TOP","MUG","WEB","MEN"];

test("Part 3 has precisely the 20 approved, unique nouns and a 256x256 illustration per word",()=>{
 const part=words.split("const part3Vocabulary = [")[1].split("];")[0];
 const actual=[...part.matchAll(/word:"([A-Z]+)"/g)].map(x=>x[1]);
 actual.splice(16,0,"TOP"); // The same existing Part 1 object, rather than a duplicate.
 assert.deepEqual(actual,expected);
 assert.match(part,/basicVocabulary.find\(item => item.word === "TOP"\)/);
 assert.match(words,/getPart3Vocabulary: \(\) => part3Vocabulary.map/);
 expected.forEach(word=>{
  const svg=read("dist/assets/ui/phonics-words/"+word.toLowerCase()+".svg");
  assert.match(svg,/viewBox="0 0 256 256"/,word);
  assert.match(svg,/<svg\b/,word);
 });
});
test("Part 3 uses the original 13-word test engine and limits geometry changes to the card grid",()=>{
 assert.match(app,/id:"dolch-part3-test", label:"えいごのことばテスト", detail:"パート３　きほんの名詞　20 words"/);
 assert.match(html,/id="mode-select-dolch-part3-test"[^>]*data-mode="dolch-part3-test"/);
 assert.match(app,/startDolchTestMode\("dolch-part3-test"\)/);
 assert.match(testJs,/const vocab=part==="part3"\?window.MQPhonicsWords.getPart3Vocabulary\(\):window.MQPhonicsWords.getBasicVocabulary\(\)/);
 assert.match(testJs,/const count=part==="part3"\?20:13/);
 assert.match(testJs,/\$\("dolch-test-screen"\)\.dataset\.part=part/);
 assert.match(testCss,/#dolch-test-screen\[data-part="part3"\] \.dt-grid\{grid-template-columns:repeat\(5,minmax\(0,1fr\)\);grid-template-rows:repeat\(4,minmax\(0,1fr\)\)\}/);
 for(const id of ["dolch-test-progress","dolch-test-time","dolch-test-quit","dolch-test-replay"])assert.match(testJs,new RegExp('id="'+id+'"'));
 assert.doesNotMatch(testCss,/#dolch-test-screen\[data-part="part3"\] (?:\.topbar|\.progress-badge|\.elapsed-time|#dolch-test-replay|#dolch-test-quit)/);
 assert.match(testJs,/historyKey\\(s.profileId,s.part\\)/);
 assert.match(testCss,/#dolch-test-screen\\[data-part="part3"\\] \\.dt-stage>\\.dt-white\\{width:calc\\(100% - 84px\\)\\}/);
 assert.match(testCss,/#dolch-test-screen\\[data-part="part3"\\] \\.dt-card:has\\(\\.dt-jp\\)\\{display:flex;flex-direction:column;align-items:center;justify-content:space-between/);
 assert.match(testCss,/#dolch-test-screen\\[data-part="part3"\\] \\.dt-card img\\{display:block;flex:none;width:126px;height:96px/);
 assert.match(words,/\\{word:"TOP",label:"いちばん上",meaning:"いちばん<ruby>上<rt>うえ<\\/rt><\\/ruby>"\\}/);
});
