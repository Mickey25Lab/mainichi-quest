const test = require("node:test");
const assert = require("node:assert/strict");
const { startOf, loadModeSelect, tapStarts, shownModes } = require("./mode-select-helper.cjs");
const { loadWordPage, WORD_SCRIPTS } = require("./word-page-helper.cjs");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.resolve(__dirname,"../dist/index.html"),"utf8");
const css = fs.readFileSync(path.resolve(__dirname,"../dist/scripts/dolch-test.css"),"utf8");

// MQ-155 (step 4): what the test does is checked by running the real scripts on a stand-in page
// (tests/word-page-helper.cjs), not by reading the text of dolch-test.js. Only the look that
// lives in dolch-test.css is still read as text.
const sorted = list => [...list].sort();
const texts = node => node.children.map(glyph => glyph.textContent).join("");

test("reading and test are one mode per part, with no separate test entry",async()=>{
  // MQ-155: checked on the running mode table and quest list, not on the text of app.js.
  const shown = shownModes({ dailyTargetCounts:{ "dolch-basic":1 } })["dolch-basic"];
  assert.deepEqual([shown.title, shown.detail], ["えいごのことば", "パート１　きほんの名詞　12 words"]);
  assert.equal(startOf("dolch-basic"),"word-lesson");
  assert.deepEqual(tapStarts("dolch-basic"), ["startWordLessonMode", "dolch-basic"], "must pass mode ID, not PointerEvent");
  assert.deepEqual(loadModeSelect().definitions.map(mode => mode.id).filter(id => /^dolch-[a-z0-9]+-test$/.test(id)), []);
  assert.deepEqual(loadModeSelect().buttons.map(button => button.mode).filter(id => /^dolch-[a-z0-9]+-test$/.test(id)), []);
  assert.doesNotMatch(html,/data-mode="dolch-[a-z0-9]+-test"/);
  // The page's own scripts, run in the page's order, give a lesson that hands over to the test.
  const h = loadWordPage({ scripts:[...WORD_SCRIPTS, "scripts/word-lesson.js"], fonts:"manual" }), shownScreens = [];
  void h.lesson.start({ part:"part1", profileId:"kid", today:"2026-01-05", show:screen => shownScreens.push(screen), onComplete(){}, onQuit(){}, sample:{ rounds:3, testFirstOn:"sample" } });
  h.lesson.begin();
  await h.flush();
  assert.equal(h.cards().length,12,"the lesson started the test");
  assert.deepEqual(shownScreens,[],"the test screen waits for its fonts and pictures");
  await h.releaseFonts();
  assert.deepEqual(shownScreens,["dolch-test-screen"],"shown once the exact fonts are ready");
});

test("a lesson that was closed while the test was getting ready never shows the test screen",async()=>{
  const h = loadWordPage({ scripts:[...WORD_SCRIPTS, "scripts/word-lesson.js"], fonts:"manual" }), shownScreens = [];
  let quits = 0;
  void h.lesson.start({ part:"part1", profileId:"kid", today:"2026-01-05", show:screen => shownScreens.push(screen), onComplete(){}, onQuit(){ quits++; }, sample:{ rounds:3, testFirstOn:"sample" } });
  h.lesson.begin();
  h.lesson.quit();
  await h.releaseFonts();
  assert.equal(quits,1);
  assert.deepEqual(shownScreens,[]);
});

test("12 nouns use existing lesson vocabulary without duplicating the source",async()=>{
  const h = loadWordPage(), items = h.vocabulary().map(item => item.word);
  assert.equal(items.length,12);
  assert.equal(new Set(items).size,12);
  assert.ok(!items.includes("MEN"));
  // The word list hands out copies: changing one does not change the lesson.
  h.words.getBasicVocabulary()[0].word = "CHANGED";
  assert.deepEqual(h.vocabulary().map(item => item.word),items);
  h.start();
  assert.deepEqual(sorted(h.order()),sorted(items),"the test asks the words of the lesson's own list");
  // Spelling cards, meaning cards and the questions are each shuffled on their own.
  const spelling = h.order(), first = h.asked();
  assert.notDeepEqual(spelling,items,"the spelling cards are shuffled");
  h.answer(first);await h.advance();
  const meaning = h.order();
  assert.deepEqual(sorted(meaning),sorted(items));
  assert.notDeepEqual(meaning,items,"the meaning cards are shuffled");
  assert.notDeepEqual(meaning,spelling,"the two boards do not share one order");
  // A word that was answered is used up on both boards; each word is asked exactly once.
  const asked = [first];
  h.answer(first);await h.advance();
  assert.deepEqual([h.card(first).disabled,h.card(first).className],[true,"dt-card dt-used"]);
  assert.deepEqual(h.cards().filter(card => card.disabled).map(card => card.dataset.word),[first]);
  h.answer(first);await h.advance();
  assert.equal(h.get("dolch-test-progress").textContent,"2 / 12","a used card cannot be answered again");
  while (h.get("dolch-test-summary").hidden) {
    const word = h.asked();
    asked.push(word);
    h.answer(word);await h.advance();
    assert.deepEqual([h.card(first).disabled,h.card(first).className],[true,"dt-card dt-used"],"still used up on the meaning board");
    h.answer(word);await h.advance();
  }
  assert.deepEqual(sorted(asked),sorted(items));
  assert.notDeepEqual(asked,items,"the questions are shuffled");
});

test("each part needs exactly its number of different words, or the test does not start",()=>{
  for (const [part, getter, count] of [["part1","getBasicVocabulary",12],["part2","getPart2Vocabulary",16],["part3","getPart3Vocabulary",20]]) {
    const h = loadWordPage(), real = h.words, list = h.vocabulary(part);
    assert.equal(list.length,count,part);
    const withList = words => { h.window.MQPhonicsWords = { ...real, [getter]:() => words.map(item => ({ ...item })) }; };
    withList(list.slice(1));
    assert.throws(() => h.start("short",part), new RegExp(count + " unique nouns required"), part + ": one word short");
    withList([...list.slice(1), list[1]]);
    assert.throws(() => h.start("twice",part), new RegExp(count + " unique nouns required"), part + ": one word twice");
    assert.equal(h.spoken.length,0,"nothing is read out");
    withList(list);
    h.start("whole",part);
    assert.deepEqual([h.cards().length,h.get("dolch-test-progress").textContent,h.get("dolch-test-screen").dataset.part],[count,"1 / " + count,part]);
  }
});

test("test uses first-attempt grading, separate errors per word/step, and 3 speech repetitions",async()=>{
  const profile = "ゆう 1/2", key = "mq.dolch-test.v1." + encodeURIComponent(profile);
  const h = loadWordPage(), items = h.vocabulary().map(item => item.word);
  assert.equal(h.api.historyKey(profile,"part1"),key,"the profile name is made safe for a storage key");
  h.start(profile);
  const first = h.asked(), [wrongA, wrongB] = items.filter(word => word !== first);
  // Spelling: two wrong cards, then the right one. Meaning: one wrong card, then the right one.
  h.answer(wrongA);
  assert.deepEqual(h.mark(wrongA),["dt-card-mark dt-no"],"the wrong mark is on the tapped card");
  await h.run(499);
  assert.deepEqual(h.mark(wrongA),["dt-card-mark dt-no"],"the mark stays for half a second");
  await h.run(1);
  assert.deepEqual(h.mark(wrongA),[],"and is then taken off");
  assert.equal(h.get("dolch-test-word").hidden,true,"a wrong answer stays on the spelling step");
  h.answer(wrongB);await h.advance();
  h.answer(first);
  assert.deepEqual(h.mark(first),["dt-card-mark dt-ok"]);
  await h.advance();
  assert.equal(h.get("dolch-test-word").hidden,false,"the right answer moves on to the meaning");
  h.answer(wrongA);await h.advance();
  assert.equal(h.get("dolch-test-progress").textContent,"1 / 12");
  h.answer(first);await h.advance();
  assert.equal(h.get("dolch-test-progress").textContent,"2 / 12");
  await h.answerAll();
  // Only a first-try answer scores, and the two steps are counted apart.
  assert.equal(h.get("dolch-test-score-spelling").textContent,"11 / 12");
  assert.equal(h.get("dolch-test-score-meaning").textContent,"11 / 12");
  assert.deepEqual([...h.storage.keys()],[key]);
  const record = h.saved(key), run = record.runs[0];
  assert.deepEqual([record.version,record.runs.length,run.english,run.meaning],[1,1,11,11]);
  // The mistakes are kept against the word that was asked, not the card that was tapped.
  assert.deepEqual(run.mistakes[first],{spelling:2,meaning:1});
  assert.deepEqual(Object.values(run.mistakes).filter(item => item.spelling || item.meaning).length,1);
  assert.deepEqual(record.words[first],{sessions:1,spellingWrong:2,meaningWrong:1,spellingFirstTry:0,meaningFirstTry:0});
  assert.deepEqual(record.words[wrongA],{sessions:1,spellingWrong:0,meaningWrong:0,spellingFirstTry:1,meaningFirstTry:1});
  assert.deepEqual(sorted(Object.keys(record.words)),sorted(items));
  // A second test adds to the same record; the first run stays as it was.
  h.get("dolch-test-finish").click();
  assert.equal(h.counts.complete,1);
  h.start(profile);
  await h.answerAll();
  const later = h.saved(key);
  assert.deepEqual(later.runs[0],run);
  assert.deepEqual([later.runs.length,later.runs[1].english,later.runs[1].meaning],[2,12,12]);
  assert.deepEqual(later.words[first],{sessions:2,spellingWrong:2,meaningWrong:1,spellingFirstTry:1,meaningFirstTry:1});
});

test("the word is read three times with a pause between, starts by itself, and can be heard again",async()=>{
  const h = loadWordPage();
  h.start();
  assert.equal(h.has("dolch-test-listen"),false,"no manual start action");
  assert.equal(h.spoken.length,1,"playback starts at session start");
  assert.equal(h.cards().filter(card => card.disabled).length,0);
  const first = h.asked(), replay = h.get("dolch-test-replay");
  replay.click();
  assert.equal(h.spoken.length,1,"もういちどきく is off while the word is being read");
  h.endSpeech();
  await h.run(799);
  assert.equal(h.spoken.length,1,"the pause is 0.8 seconds");
  await h.run(1);
  assert.equal(h.spoken.length,2);
  h.endSpeech();await h.run(800);
  assert.equal(h.spoken.length,3);
  assert.equal(replay.disabled,true);
  h.endSpeech();await h.run(5000);
  assert.equal(h.spoken.length,3,"three readings, not more");
  assert.deepEqual(h.spoken.map(item => item.text.toUpperCase()),[first,first,first]);
  assert.equal(replay.disabled,false);
  replay.click();
  assert.equal(h.spoken.length,4,"もういちどきく reads it again");
  await h.finishThree();
  assert.deepEqual(h.spoken.slice(3).map(item => item.text.toUpperCase()),[first,first,first]);
  assert.equal(replay.disabled,false);
});

test("an answer cuts the reading short; the next reading starts by itself",async()=>{
  const h = loadWordPage();
  h.start();
  const first = h.asked(), wrong = h.vocabulary().map(item => item.word).find(word => word !== first);
  h.endSpeech(); // The second reading is due in 0.8 seconds.
  const before = h.canceled.count;
  h.answer(wrong);
  assert.ok(h.canceled.count > before,"wrong answers cancel speech too");
  assert.equal(h.get("dolch-test-replay").disabled,true,"nothing can be tapped while the mark shows");
  assert.ok(h.cards().every(card => card.disabled));
  await h.advance();
  assert.equal(h.spoken.length,2,"wrong answers restart spoken word");
  assert.equal(h.asked(),first);
  await h.run(800);
  assert.equal(h.spoken.length,2,"the reading that was cut short does not go on");
  const beforeRight = h.canceled.count;
  h.answer(first);
  assert.ok(h.canceled.count > beforeRight,"speech is stopped on a right answer");
  await h.advance();
  assert.equal(h.spoken.length,3,"the meaning step reads the word again");
  assert.equal(h.asked(),first);
  h.answer(first);await h.advance();
  assert.equal(h.spoken.length,4,"next spelling word auto-plays");
  assert.notEqual(h.asked(),first);
  await h.finishThree();
  assert.equal(h.spoken.length,6,"and is read three times");
});

test("the test speaks through the shared voice and asks it to get every word ready",()=>{
  const h = loadWordPage(), prepared = [], said = [];
  h.window.MQEnglishVoice = { prepare:words => prepared.push([...words]), speak:word => said.push(word), stop(){} };
  h.start();
  assert.deepEqual(prepared.map(sorted),[sorted(h.vocabulary().map(item => item.word))]);
  assert.equal(said.length,1,"plays the shared recordings");
  assert.ok(h.vocabulary().some(item => item.word === said[0]));
});

test("the look of the marks and the meaning step",()=>{
  assert.match(css,/#ec343d/);
  assert.match(css,/#197de2/);
  assert.match(css,/\.dt-stage \.dt-word\{background:#197de2;border:none/);
  assert.match(css,/\.dt-stage>\.dt-white \.dt-summary\{[^}]*background:transparent/);
});

test("3x4 Part 1 layout has Part 3-sized cards and shared board",()=>{
  assert.match(css,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(css,/grid-template-rows:repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(css,/#dolch-test-screen\[data-part="part1"\] \.dt-grid\{grid-template-columns:repeat\(4,var\(--dt-card-width\)\);grid-template-rows:repeat\(3,var\(--dt-card-height\)\);gap:0;padding:0;justify-content:space-evenly;align-content:space-evenly\}/);
  assert.match(css,/\.dt-jp\{[^}]*white-space:nowrap/);
  assert.match(css,/\.dt-ruby-base\{display:inline-block;color:#132b50;visibility:visible/);
  assert.match(css,/\.dt-card\[data-word="TOP"\] \.dt-jp\{display:block;font-size:27px/);
  assert.match(css,/\.dt-card img\{flex:none;width:75px/);
  assert.match(css,/\.dt-stage \.dt-word\{[^}]*width:calc\(\(1180px - 24px - 27px\) \/ 4\)/);
  assert.match(css,/#dolch-test-replay\{[^}]*width:280px/);
  assert.match(css,/#dolch-test-replay\{position:absolute;left:50%;bottom:58px;/);
  assert.match(css,/#dolch-test-screen \.topbar\{position:absolute;z-index:7;top:14px;left:42px;right:42px;height:60\.8px\}/);
  assert.match(css,/#dolch-test-screen \.progress-badge\{left:0;width:166px;height:60\.8px\}/);
  assert.match(css,/#dolch-test-screen \.elapsed-time\{right:81px;height:60\.8px\}/);
});

test("the cards and the word in focus are built letter by letter; the screen has its clock",async()=>{
  const h = loadWordPage();
  assert.deepEqual([h.get("dolch-test-time").className,h.get("dolch-test-time").textContent],["elapsed-time","0秒"]);
  assert.equal(h.get("dolch-test-screen").parent.id,"app","the test screen is added to the app");
  h.start();
  await h.run(61000);
  assert.equal(h.get("dolch-test-time").textContent,"1分1秒");
  // Spelling card: small letters above capitals.
  const cat = h.card("CAT");
  assert.deepEqual(cat.children.map(node => [node.className,texts(node)]),[["dt-lower","cat"],["dt-upper","CAT"]]);
  // Q, t and y are drawn in the second alphabet font.
  assert.deepEqual(cat.children[0].children.map(glyph => glyph.className),["dt-glyph","dt-glyph","dt-glyph dt-jost"]);
  assert.deepEqual(cat.children[1].children.map(glyph => glyph.className),["dt-glyph","dt-glyph","dt-glyph"]);
  const first = h.asked();
  h.answer(first);await h.advance();
  const focus = h.get("dolch-test-word");
  assert.deepEqual(focus.children.map(node => [node.className,texts(node)]),[["dt-focus-upper",first],["dt-focus-lower",first.toLowerCase()]]);
  // Meaning card: the Japanese with its reading, then the picture.
  const man = h.card("MAN");
  assert.deepEqual(man.children.map(node => [node.tagName,node.className]),[["SPAN","dt-jp"],["IMG",""]]);
  const ruby = (base,reading) => '<span class="dt-inline-ruby"><span class="dt-ruby-base">'+base+'</span><span class="dt-ruby-reading">'+reading+'</span></span>';
  assert.equal(man.children[0].innerHTML,'<span class="dt-jp-lines">'+ruby("男","おとこ")+ruby("の","　")+ruby("人","ひと")+'</span>',"の gets an empty reading so the three stay on one line");
  assert.equal(h.card("BED").children[0].innerHTML,'<span class="dt-jp-lines">ベッド</span>');
  // The next word replaces the word in focus.
  h.answer(first);await h.advance();
  const second = h.asked();
  h.answer(second);await h.advance();
  assert.deepEqual(focus.children.map(texts),[second,second.toLowerCase()]);
});

test("Part 1 and Part 3 wait for exact fonts and complete meaning artwork before displaying",async()=>{
  for (const part of ["part1","part3"]) {
    const h = loadWordPage({ fonts:"manual", stylesheet:"manual", pictures:"manual" }), list = h.vocabulary(part);
    let ready = false;
    void h.start("fonts",part).then(() => { ready = true; });
    await h.flush();
    // The Japanese fonts are asked for at once, with the letters the meanings use.
    const japanese = h.fontLoads.filter(load => load.spec.includes("Noto Sans JP"));
    assert.deepEqual(japanese.map(load => load.spec),['800 29px "Noto Sans JP"','600 11px "Noto Sans JP"']);
    for (const load of japanese) for (const item of list) assert.ok(load.text.includes(item.meaning.replace(/<[^>]*>/g,"")),item.word);
    assert.equal(h.fontLoads.length,2,"the alphabet fonts wait for their stylesheet");
    await h.loadStylesheets();
    const alphabet = h.fontLoads.slice(2);
    assert.deepEqual(alphabet.map(load => load.spec),['700 60px "Andika"','700 26px "Andika"','700 56px "Andika"','700 60px "Jost"','700 26px "Jost"']);
    for (const load of alphabet.slice(0,3)) for (const item of list) assert.ok(load.text.includes(item.word) && load.text.includes(item.word.toLowerCase()),item.word);
    assert.deepEqual(alphabet.slice(3).map(load => load.text),["Q t y","Q t y"]);
    assert.equal(ready,false,"start() is not ready before the fonts are");
    // One picture per word is fetched and decoded ahead of the meaning step.
    assert.deepEqual(sorted(h.images.map(image => image.src)),sorted(list.map(item => "./assets/ui/phonics-words/"+item.word.toLowerCase()+".svg")));
    assert.ok(h.images.every(image => image.decodeAsked));
    for (const image of h.images) assert.ok(fs.existsSync(path.resolve(__dirname,"../dist",image.src)),image.src);
    // A right spelling answer does not turn the cards over until the pictures and fonts are complete.
    const first = h.asked();
    h.answer(first);await h.advance();await h.run(3000);
    assert.equal(h.get("dolch-test-word").hidden,true,"still the spelling cards");
    assert.deepEqual(h.mark(first),["dt-card-mark dt-ok"]);
    assert.ok(h.cards().every(card => card.disabled),"and nothing can be tapped meanwhile");
    await h.releasePictures();
    assert.equal(h.get("dolch-test-word").hidden,true,"the pictures alone are not enough");
    await h.releaseFonts();
    assert.equal(ready,true);
    assert.equal(h.get("dolch-test-word").hidden,false,"the meaning cards appear");
    assert.deepEqual(h.mark(first),[]);
    assert.equal(h.cards().filter(card => card.disabled).length,0);
  }
});

test("a picture that cannot be decoded, or a browser without decode, does not hold the test",async()=>{
  const broken = loadWordPage({ pictures:"fail" });
  broken.start();
  let first = broken.asked();
  broken.answer(first);await broken.advance();
  assert.equal(broken.get("dolch-test-word").hidden,false);

  const old = loadWordPage({ pictures:"legacy" });
  old.start();
  first = old.asked();
  old.answer(first);await old.advance();
  assert.equal(old.get("dolch-test-word").hidden,true,"waits for the pictures to load");
  old.images.forEach((image,index) => { if (index % 2) image.onload(); else image.onerror(); });
  await old.flush();
  assert.equal(old.get("dolch-test-word").hidden,false,"a picture that failed to load counts as finished");
});

test("pictures that arrive after the test was left do not move the next test",async()=>{
  const h = loadWordPage({ pictures:"manual" });
  h.start("first");
  h.answer(h.asked());await h.advance();
  h.api.quit();
  assert.equal(h.counts.quit,1);
  h.start("second");
  const board = h.order();
  await h.releasePictures();
  assert.equal(h.get("dolch-test-word").hidden,true);
  assert.equal(h.get("dolch-test-progress").textContent,"1 / 12");
  assert.deepEqual(h.order(),board);
  assert.deepEqual(h.cards().flatMap(card => h.mark(card.dataset.word)),[]);
});
