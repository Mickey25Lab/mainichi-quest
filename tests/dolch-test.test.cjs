const test = require("node:test");
const assert = require("node:assert/strict");
const { startOf, loadModeSelect, tapStarts, shownModes } = require("./mode-select-helper.cjs");
const fs = require("node:fs");
const path = require("node:path");
const app = fs.readFileSync(path.resolve(__dirname,"../dist/app.js"),"utf8");
const html = fs.readFileSync(path.resolve(__dirname,"../dist/index.html"),"utf8");
const lesson = fs.readFileSync(path.resolve(__dirname,"../dist/scripts/phonics-words.js"),"utf8");
const source = fs.readFileSync(path.resolve(__dirname,"../dist/scripts/dolch-test.js"),"utf8");
const css = fs.readFileSync(path.resolve(__dirname,"../dist/scripts/dolch-test.css"),"utf8");

test("reading and test are one mode per part, with no separate test entry",()=>{
  // MQ-155: checked on the running mode table and quest list, not on the text of app.js.
  const shown = shownModes({ dailyTargetCounts:{ "dolch-basic":1 } })["dolch-basic"];
  assert.deepEqual([shown.title, shown.detail], ["えいごのことば", "パート１　きほんの名詞　12 words"]);
  assert.equal(startOf("dolch-basic"),"word-lesson");
  assert.deepEqual(tapStarts("dolch-basic"), ["startWordLessonMode", "dolch-basic"], "must pass mode ID, not PointerEvent");
  assert.deepEqual(loadModeSelect().definitions.map(mode => mode.id).filter(id => /^dolch-[a-z0-9]+-test$/.test(id)), []);
  assert.deepEqual(loadModeSelect().buttons.map(button => button.mode).filter(id => /^dolch-[a-z0-9]+-test$/.test(id)), []);
  assert.doesNotMatch(html,/data-mode="dolch-[a-z0-9]+-test"/);
  assert.match(html,/scripts\/dolch-test\.js/);
  assert.match(html,/scripts\/word-lesson\.js/);
  assert.match(lesson,/getBasicVocabulary: \(\) => basicVocabulary\.map/);
});

test("12 nouns use existing lesson vocabulary without duplicating the source",()=>{
  const items = [...lesson.slice(lesson.indexOf("const basicVocabulary = ["),lesson.indexOf("];",lesson.indexOf("const basicVocabulary = ["))).matchAll(/\{word:"([A-Z]+)"/g)].map(m=>m[1]);
  assert.equal(items.length,12);
  assert.ok(!items.includes("MEN"));
  assert.match(source,/getBasicVocabulary\(\)/);
  assert.match(source,/const count=part==="part3"\?20:part==="part2"\?16:12/);
  assert.match(source,/spellingOrder:shuffle\(vocab\),meaningOrder:shuffle\(vocab\)/);
  assert.match(source,/s\.done\.has\(item\.word\)/);
});

test("test uses first-attempt grading, separate errors per word/step, and 3 speech repetitions",()=>{
  assert.match(source,/if\(ok\)\{if\(s\.mistakes\[word\]\[phase\]===0\)s\.score\[phase\]\+\+/);
  assert.match(source,/else s\.mistakes\[s\.words\[s\.index\]\.word\]\[phase\]\+\+/);
  assert.match(source,/if\(\+\+count<3\)speechDelay=setTimeout\(utter,800\)/);
  assert.match(source,/window\.MQEnglishVoice\.speak\(current\.word,/,"plays the shared recordings");
  assert.match(source,/stopSpeech\(\);s\.speaking=false;/);
  assert.match(source,/setTimeout\(async\(\)=>\{stepTimer=0;[\s\S]*\},500\)/);
  assert.match(source,/mq\.dolch-test\.v1\./);
  assert.match(source,/function historyKey\(id,part\)\{return "mq\.dolch-test\.v1\."\+encodeURIComponent\(id\)/);
  assert.match(source,/history|spellingFirstTry/);
  assert.match(source,/dt-card-mark/);
  assert.match(source,/else if\(phase==="spelling"\)speakThree\(\)/);
  assert.match(source,/dolch-test-replay/);
  assert.doesNotMatch(source,/dolch-test-listen/,"no manual start action");
  assert.match(source,/speakThree\(\{first:true\}\);\s*return prepareEnglishFonts\(vocab\)/,"playback starts at session start");
  assert.match(source,/else speakThree\(\{first:true\}\)/,"next spelling word auto-plays");
  assert.match(css,/#ec343d/);
  assert.match(css,/#197de2/);
  assert.match(source,/stopSpeech\(\);s\.speaking=false;/,"wrong answers cancel speech too");
  assert.match(source,/if\(!ok\)speakThree\(\)/,"wrong answers restart spoken word");
  assert.match(css,/\.dt-stage \.dt-word\{background:#197de2;border:none/);
  assert.match(css,/\.dt-stage>\.dt-white \.dt-summary\{[^}]*background:transparent/);
  assert.match(source,/mark\.remove\(\);if\(ok\)/,"feedback mark clears before advancing");
});

test("3x4 Part 1 layout has Part 3-sized cards and shared board",()=>{
  assert.match(css,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(css,/grid-template-rows:repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(css,/#dolch-test-screen\[data-part="part1"\] \.dt-grid\{grid-template-columns:repeat\(4,var\(--dt-card-width\)\);grid-template-rows:repeat\(3,var\(--dt-card-height\)\);gap:0;padding:0;justify-content:space-evenly;align-content:space-evenly\}/);
  assert.match(css,/\.dt-jp\{[^}]*white-space:nowrap/);
  assert.match(source,/dt-focus-upper/);
  assert.match(source,/if\(s\.viewKey===viewKey\)/,"cards persist through speech state updates");
  assert.match(source,/mark\.remove\(\)/,"marks are removed without rerendering image");
  assert.match(source,/function meaningMarkup\(markup\)/,"custom kanji/ruby rendering");
  assert.match(source,/dt-ruby-base/);
  assert.match(css,/\.dt-ruby-base\{display:inline-block;color:#132b50;visibility:visible/);
  assert.match(source,/aligned\.replace\(\/<ruby>/);
  assert.match(source,/dt-focus-lower/);
  assert.match(css,/\.dt-card\[data-word="TOP"\] \.dt-jp\{display:block;font-size:27px/);
  assert.match(css,/\.dt-card img\{flex:none;width:75px/);
  assert.match(css,/\.dt-stage \.dt-word\{[^}]*width:calc\(\(1180px - 24px - 27px\) \/ 4\)/);
  assert.match(css,/#dolch-test-replay\{[^}]*width:280px/);
  assert.match(css,/#dolch-test-replay\{position:absolute;left:50%;bottom:58px;/);
  assert.match(source,/class="elapsed-time" id="dolch-test-time"/);
  assert.match(css,/#dolch-test-screen \.topbar\{position:absolute;z-index:7;top:14px;left:42px;right:42px;height:60\.8px\}/);
  assert.match(css,/#dolch-test-screen \.progress-badge\{left:0;width:166px;height:60\.8px\}/);
  assert.match(css,/#dolch-test-screen \.elapsed-time\{right:81px;height:60\.8px\}/);
});


test("Part 1 and Part 3 wait for exact fonts and complete meaning artwork before displaying",()=>{
  const wordLesson = fs.readFileSync(path.resolve(__dirname,"../dist/scripts/word-lesson.js"),"utf8");
  assert.match(wordLesson,/const ready = window\.MQDolchTest\.start\(/);
  assert.match(wordLesson,/ready\.then\(\(\) => \{ if \(lesson === mine && mine\.stage === "test"\) mine\.show\("dolch-test-screen"\)/);
  assert.match(source,/await window\.MQPhonicsWords\.alphabetFontsReady/);
  for(const text of ['700 60px "Andika"','700 26px "Jost"','800 29px "Noto Sans JP"','600 11px "Noto Sans JP"'])assert.ok(source.includes(text));
  assert.match(source,/image\.decode\?image\.decode\(\)/);
  assert.match(source,/meaningReady:prepareMeaning\(vocab\)/);
  assert.match(source,/if\(ok&&phase==="spelling"\)await s\.meaningReady;if\(state!==s\)return;mark\.remove\(\)/);
});
