// えいごのことばテスト：本物の音声・単語・テストの部品を、代わりのページの上で動かして確かめる。
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadWordPage } = require("./word-page-helper.cjs");

// MQ-155: the page runs the real word list, so the words are the ones the child gets.
function harness(){
 const h=loadWordPage();
 h.nouns=h.vocabulary();
 return h;
}

test("test renders twelve distinct cards; audio unlocks them; spelling and meaning have independent scores",async()=>{
 const h=harness();h.start();
 assert.equal(h.get("dolch-test-progress").textContent,"1 / 12");
 assert.equal(h.cards().length,12);
 assert.equal(h.cards().filter(b=>b.disabled).length,0,"answer cards active as soon as mode starts");
 assert.equal(h.get("dolch-test-replay").hidden,false,"replay visible while audio plays");
 assert.equal(h.get("dolch-test-replay").disabled,true,"replay inactive while playing");
 assert.equal(h.spoken.length,1);
 assert.equal(h.spoken[0].pitch,1.2);
 const first=h.spoken[0].text.toUpperCase();
 assert.equal(h.cards().filter(b=>b.disabled).length,0);
 const wrong=h.nouns.find(v=>v.word!==first).word;
 h.answer(wrong);
 assert.equal(h.canceled.count>0,true,"wrong answer cancels existing audio");
 assert.ok(h.cards().find(b=>b.dataset.word===wrong).children.at(-1).className.includes("dt-card-mark dt-no"),"wrong mark is on the selected card");
 await h.advance();
 assert.equal(h.spoken.length,2,"wrong answer automatically replays three times");
 assert.equal(h.get("dolch-test-progress").textContent,"1 / 12");
 h.answer(first);
 assert.ok(h.cards().find(b=>b.dataset.word===first).children.at(-1).className.includes("dt-card-mark dt-ok"),"correct mark is on selected card");
 await h.advance();
 assert.equal(h.get("dolch-test-word").hidden,false);
 assert.equal(h.canceled.count>0,true,"speech is stopped on correct spelling");
 assert.equal(h.spoken.length,3,"meaning stage automatically speaks the word again");
 assert.equal(h.spoken[2].text.toUpperCase(),first);
 assert.equal(h.cards().find(b=>b.dataset.word===first).children.at(-1).className.includes("dt-card-mark"),false,"previous mark cleared on phase change");
 const meaningCard=h.cards().find(b=>b.dataset.word===first);
 const meaningImage=meaningCard.children.find(c=>c.src);
 h.spoken[h.spoken.length-1].onend();
 assert.equal(h.cards().find(b=>b.dataset.word===first),meaningCard,"speech ending preserves meaning card node");
 assert.equal(meaningCard.children.find(c=>c.src),meaningImage,"speech ending preserves decoded image node");
 h.answer(first);await h.advance();
 assert.equal(h.get("dolch-test-progress").textContent,"2 / 12");
 assert.equal(h.spoken.length,4,"next question starts speech automatically without a listen button");
 assert.equal(h.cards().find(b=>b.dataset.word===first).disabled,true);
 for(let i=1;i<12;i++){
  assert.equal(h.get("dolch-test-replay").hidden,false);
  const word=h.spoken[h.spoken.length-1].text.toUpperCase();
  h.answer(word);await h.advance();
  h.answer(word);await h.advance();
 }
 assert.equal(h.get("dolch-test-summary").hidden,false);
 assert.equal(h.get("dolch-test-score-spelling").textContent,"11 / 12");
 assert.equal(h.get("dolch-test-score-meaning").textContent,"12 / 12");
 const record=JSON.parse(h.storage.get("mq.dolch-test.v1.one"));
 assert.equal(record.runs.length,1);
 assert.equal(record.words[first].spellingWrong,1);
 assert.equal(record.words[first].meaningWrong,0);
 h.get("dolch-test-finish").click();
 assert.equal(h.counts.complete,1);
});

test("meaning cards keep kanji base glyphs and do not blink when wrong answers replay",async()=>{
 const h=harness();h.start("kanji-check");
 const first=h.spoken[0].text.toUpperCase();
 h.answer(first);await h.advance();
 const board=h.get("dolch-test-board");
 for(const [word,base] of [["MAN","男"],["NEST","鳥"],["BOX","箱"]]){
  const card=board.children.find(x=>x.dataset.word===word);
  assert.ok(card,"meaning card "+word);
  assert.ok(card.children[0].innerHTML.includes('dt-ruby-base">'+base+'</span>'),"kanji is a visible base span");
  assert.ok(!card.children[0].innerHTML.includes("<ruby>"),"no native ruby element remains");
 }
 const wrong=h.nouns.find(v=>v.word!==first).word;
 const card=board.children.find(x=>x.dataset.word===wrong);
 const icon=card.children.find(x=>x.src);
 const before=h.spoken.length;
 h.answer(wrong);
 assert.equal(h.cards().find(x=>x.dataset.word===wrong),card,"wrong answer keeps meaning card DOM");
 assert.ok(h.canceled.count>=2,"wrong meaning selection cancels current TTS");
 await h.advance();
 assert.equal(h.spoken.length,before+1,"wrong meaning selection restarts pronunciation after 500ms");
 assert.equal(h.cards().find(x=>x.dataset.word===wrong),card,"replay preserves card element");
 assert.equal(card.children.find(x=>x.src),icon,"replay preserves the image node");
});

test("quitting does not store an incomplete test or invoke reward completion",async()=>{
 const h=harness();h.start("child-two");
 h.get("dolch-test-quit").click();
 assert.equal(h.counts.quit,1);
 assert.equal(h.counts.complete,0);
 assert.equal(h.storage.size,0);
});

test("Part 3 reuses the exact Part 1 test flow with twenty distinct cards and separate score history",async()=>{
 const h=harness();h.start("part3-check","part3");
 assert.equal(h.get("dolch-test-screen").dataset.part,"part3");
 assert.equal(h.get("dolch-test-progress").textContent,"1 / 20");
 assert.equal(h.cards().length,20);
 assert.equal(new Set(h.cards().map(c=>c.dataset.word)).size,20);
 assert.ok(h.cards().every(c=>!c.className.includes("dt-last")));
 assert.equal(h.spoken[0].pitch,1.2);
 const first=h.spoken[0].text.toUpperCase();
 h.answer(first);await h.advance();
 const top=h.cards().find(c=>c.dataset.word==="TOP");
 assert.ok(top,"the existing TOP card is reused");
 assert.ok(top.children[0].innerHTML.includes("いちばん"));
 assert.ok(!top.children[0].innerHTML.includes("てっぺん"));
 assert.ok(top.children[0].innerHTML.includes('dt-ruby-base">上</span>'),"TOP retains visible kanji");
 const url=top.children.find(c=>c.src).src;
 assert.ok(url.endsWith("/top.svg"));
 for(let i=0;i<20;i++){
  const word=h.spoken[h.spoken.length-1].text.toUpperCase();
  if(i!==0){h.answer(word);await h.advance();}
  h.answer(word);await h.advance();
 }
 assert.equal(h.get("dolch-test-summary").hidden,false);
 assert.equal(h.get("dolch-test-score-spelling").textContent,"20 / 20");
 assert.equal(h.get("dolch-test-score-meaning").textContent,"20 / 20");
 const record=JSON.parse(h.storage.get("mq.dolch-test.v1.part3-check.part3"));
 assert.equal(record.runs.length,1);
 assert.equal(Object.keys(record.words).length,20);
 assert.equal(h.storage.has("mq.dolch-test.v1.part3-check"),false,"Part 1 score history is untouched");
});

test("Part 2 runs the same spelling/meaning sequence and stores scores separately",async()=>{
 const h=harness();h.start("part2-check","part2");
 assert.equal(h.get("dolch-test-screen").dataset.part,"part2");
 assert.equal(h.get("dolch-test-progress").textContent,"1 / 16");
 assert.equal(h.cards().length,16);
 assert.equal(new Set(h.cards().map(c=>c.dataset.word)).size,16);
 assert.ok(h.cards().some(c=>c.dataset.word==="POT"));
 assert.ok(!h.cards().some(c=>c.dataset.word==="TOP"));
 for(let i=0;i<16;i++){
  const word=h.spoken[h.spoken.length-1].text.toUpperCase();
  h.answer(word);await h.advance();
  h.answer(word);await h.advance();
 }
 assert.equal(h.get("dolch-test-summary").hidden,false);
 assert.equal(h.get("dolch-test-score-spelling").textContent,"16 / 16");
 assert.equal(h.get("dolch-test-score-meaning").textContent,"16 / 16");
 const record=JSON.parse(h.storage.get("mq.dolch-test.v1.part2-check.part2"));
 assert.equal(record.runs.length,1);
 assert.equal(Object.keys(record.words).length,16);
 assert.equal(h.storage.has("mq.dolch-test.v1.part2-check"),false);
 assert.equal(h.storage.has("mq.dolch-test.v1.part2-check.part3"),false);
});

test("MQ-117: quit asks first, and the elapsed time stands still while asking",async()=>{
 const h=harness();let asked=0,quit=0;
 h.api.start({profileId:"ask",onComplete(){},onQuit(){quit++;},onQuitRequest(){asked++;h.api.pause();}});
 await h.run(5000);
 assert.equal(h.get("dolch-test-time").textContent,"5秒","the clock on the screen counts the seconds");
 h.get("dolch-test-quit").click();
 assert.equal(asked,1);assert.equal(quit,0,"the lesson stays open until the child confirms");
 await h.run(60000);
 assert.equal(h.get("dolch-test-time").textContent,"5秒","stands still while asking");
 h.api.resume();
 assert.equal(h.get("dolch-test-time").textContent,"5秒");
 await h.run(2000);
 assert.equal(h.get("dolch-test-time").textContent,"7秒","goes on from where it stopped");
 h.api.quit();assert.equal(quit,1);
});
