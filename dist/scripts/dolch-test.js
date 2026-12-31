(() => {
"use strict";
const $=id=>document.getElementById(id);
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
let state=null, timer=0, stepTimer=0, speechDelay=0, speechToken=0;
function stopSpeech(){speechToken++;clearTimeout(speechDelay);speechDelay=0;window.MQEnglishVoice.stop();}
function stop(){stopSpeech();clearInterval(timer);clearTimeout(stepTimer);timer=stepTimer=0;}
function glyphs(word){const node=document.createElement("span");for(const ch of word){const span=document.createElement("span");span.className="dt-glyph"+(["Q","t","y"].includes(ch)?" dt-jost":"");span.textContent=ch;node.append(span);}return node;}
// Expand native ruby into explicit reading + base spans for stable iPad Safari glyph painting.
function meaningMarkup(markup){
 const aligned=markup.replace(/<\/ruby>の<ruby>/g,'</ruby><ruby>の<rt>　</rt></ruby><ruby>');
 return '<span class="dt-jp-lines">' + aligned.replace(/<ruby>([^<]+)<rt>([^<]*)<\/rt><\/ruby>/g,(_,base,reading)=>
  '<span class="dt-inline-ruby"><span class="dt-ruby-base">'+base+'</span><span class="dt-ruby-reading">'+reading+'</span></span>') + '</span>';
}

// Load the actual alphabet stylesheet before asking FontFaceSet for the exact glyphs.
// The images and Japanese ruby are also prepared offscreen before the meaning phase.
async function prepareEnglishFonts(vocab){
 try{
  await window.MQPhonicsWords.alphabetFontsReady;
  const fonts=document.fonts;
  if(!fonts)return;
  const alphabet=vocab.map(item=>item.word+" "+item.word.toLowerCase()).join(" ");
  await Promise.all([
   fonts.load('700 60px "Andika"',alphabet),
   fonts.load('700 26px "Andika"',alphabet),
   fonts.load('700 56px "Andika"',alphabet),
   fonts.load('700 60px "Jost"',"Q t y"),
   fonts.load('700 26px "Jost"',"Q t y")
  ]);
  await fonts.ready;
 }catch(error){console.warn("Dolch alphabet font preparation failed",error);}
}
function prepareMeaning(vocab){
 const images=vocab.map(item=>{
  const image=new Image();
  image.src="./assets/ui/phonics-words/"+item.word.toLowerCase()+".svg";
  return image.decode?image.decode().catch(()=>{}):new Promise(resolve=>{
   image.onload=resolve;image.onerror=resolve;
   if(image.complete)resolve();
  });
 });
 const japanese=(vocab.map(item=>item.meaning.replace(/<[^>]*>/g,"")).join(" "));
 const fonts=(async()=>{
  try{
   if(!document.fonts)return;
   await Promise.all([
    document.fonts.load('800 29px "Noto Sans JP"',japanese),
    document.fonts.load('600 11px "Noto Sans JP"',japanese)
   ]);
   await document.fonts.ready;
  }catch(error){console.warn("Dolch Japanese font preparation failed",error);}
 })();
 return Promise.all([...images,fonts]);
}
// While the quit confirmation is open (pausedAt set) the elapsed time stands still.
function elapsedSeconds(){return Math.floor(((state.pausedAt||Date.now())-state.started)/1000);}
function pause(){if(!state||state.pausedAt)return;state.pausedAt=Date.now();if(state.phase==="result")clearTimeout(stepTimer);}
function resume(){if(!state||!state.pausedAt)return;state.started+=Date.now()-state.pausedAt;state.pausedAt=0;if(state.phase==="result")armFinish();else clock();}
// 結果画面のボタンが押されないときは、autoMs 後に自動で進む。確認中と、別のアプリを見ている間は進まない。
function armFinish(){clearTimeout(stepTimer);stepTimer=0;if(state?.autoMs)stepTimer=setTimeout(()=>{if(document.hidden)armFinish();else pressFinish();},state.autoMs);}
function pressFinish(){if(!state||state.phase!=="result")return;const callback=state.onComplete;stop();state=null;callback();}
function clock(){if(!state)return;let t=elapsedSeconds();$("dolch-test-time").textContent=(t>=60?Math.floor(t/60)+"分"+t%60+"秒":t+"秒");}
function render(){
 if(!state)return;
 const s=state,meaning=s.phase==="meaning",result=s.phase==="result",grid=$("dolch-test-board");
 $("dolch-test-progress").textContent=(result?s.words.length:s.index+1)+" / "+s.words.length;
 $("dolch-test-word").hidden=!meaning;
 $("dolch-test-board").hidden=result;
 $("dolch-test-replay").hidden=result;
 $("dolch-test-replay").disabled=s.speaking||s.locked;
 const viewKey=s.index+":"+s.phase;
 // Preserve decoded images and Japanese text across speech and feedback changes.
 if(s.viewKey===viewKey){
  for(const button of grid.children){
   const used=s.done.has(button.dataset.word);
   button.disabled=s.locked||used||(!meaning&&!s.heard);
   button.className="dt-card"+(used?" dt-used":"");
  }
  return;
 }
 s.viewKey=viewKey;
 if(meaning){const focus=$("dolch-test-word");focus.replaceChildren();const up=glyphs(s.words[s.index].word),low=glyphs(s.words[s.index].word.toLowerCase());up.className="dt-focus-upper";low.className="dt-focus-lower";focus.append(up,low);}
 grid.replaceChildren();
 const deck=meaning?s.meaningOrder:s.spellingOrder;
 deck.forEach((item,i)=>{
  const b=document.createElement("button");b.type="button";b.className="dt-card"+(s.done.has(item.word)?" dt-used":"");
  b.dataset.word=item.word;
  
  b.disabled=s.locked||s.done.has(item.word)||(!meaning&&!s.heard);
  if(meaning){const label=document.createElement("span");label.className="dt-jp";label.innerHTML=meaningMarkup(item.meaning);const image=document.createElement("img");image.alt="";image.src="./assets/ui/phonics-words/"+item.word.toLowerCase()+".svg";b.append(label,image);}
  else{const lower=glyphs(item.word.toLowerCase()),upper=glyphs(item.word);lower.className="dt-lower";upper.className="dt-upper";b.append(lower,upper);}
  b.addEventListener("click",()=>choose(item.word));grid.append(b);
 });
}
function speakThree({first=false}={}){
 const s=state;if(!s||s.phase==="result"||s.locked||s.speaking||(!first&&s.phase==="spelling"&&!s.heard))return;
 if(first){if(s.heard||s.phase!=="spelling")return;s.heard=true;}
 s.speaking=true;render();
 stopSpeech();const token=speechToken,current=s.words[s.index];let count=0;
 const utter=()=>{
  if(state!==s||token!==speechToken||s.words[s.index]!==current)return;
  window.MQEnglishVoice.speak(current.word,{
   onend(){if(state!==s||token!==speechToken)return;if(++count<3)speechDelay=setTimeout(utter,800);else{s.speaking=false;render();}},
   onerror(){if(state!==s||token!==speechToken)return;s.speaking=false;render();}
  });
 };utter();
}
function replay(){if(state&&!state.speaking&&!state.locked)state.replayed=true;speakThree();}
function beep(ok){
 try{
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  const ctx=beep.ctx||(beep.ctx=new C());
  const notes=ok?[[620,0,.12],[880,.07,.15]]:[[170,0,.4]];
  for(const [hz,delay,len] of notes){const o=ctx.createOscillator(),g=ctx.createGain();o.type=ok?"sine":"sawtooth";o.frequency.value=hz;
   g.gain.setValueAtTime(.0001,ctx.currentTime+delay);g.gain.exponentialRampToValueAtTime(.048,ctx.currentTime+delay+.015);
   g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+delay+len);o.connect(g);g.connect(ctx.destination);o.start(ctx.currentTime+delay);o.stop(ctx.currentTime+delay+len+.02);
  }
 }catch(_){}
}
function readHistory(id,part){try{const v=JSON.parse(localStorage.getItem(historyKey(id,part)));if(v&&v.version===1&&Array.isArray(v.runs))return v;}catch(_){}return{version:1,runs:[],words:{}};}
function historyKey(id,part){return "mq.dolch-test.v1."+encodeURIComponent(id)+(part==="part3"?".part3":part==="part2"?".part2":"");}
// MQ-154：保存の失敗を記録する。記録の部品がなくても、記録で失敗しても、テストはそのまま続く。
function noteSaveFailure(key,value,error){try{let storage=null;try{storage=localStorage;}catch(_){}window.MQProfileStorage?.recordSaveFailure?.({operation:"dolchPersist",target:"dolchHistory",key,value,error,storage});}catch(_){}}
function persist(){
 const s=state,h=readHistory(s.profileId,s.part),run={at:new Date().toISOString(),english:s.score.spelling,meaning:s.score.meaning,seconds:elapsedSeconds(),mistakes:s.mistakes,...(s.day?{lesson:true,day:s.day}:{}),...(s.testFirst?{testFirst:true}:{})};
 if(!s.record)return run;
 h.runs.push(run);for(const word of s.words){const k=word.word,v=h.words[k]||{sessions:0,spellingWrong:0,meaningWrong:0,spellingFirstTry:0,meaningFirstTry:0};v.sessions++;v.spellingWrong+=s.mistakes[k].spelling;v.meaningWrong+=s.mistakes[k].meaning;if(!s.mistakes[k].spelling)v.spellingFirstTry++;if(!s.mistakes[k].meaning)v.meaningFirstTry++;h.words[k]=v;}
 let key,value;
 try{key=historyKey(s.profileId,s.part);value=JSON.stringify(h);localStorage.setItem(key,value);}catch(e){console.warn("Could not save Dolch test results",e);noteSaveFailure(key,value,e);}
 return run;
}
function finish(){
 stop();const run=persist(),extra=state.onResult?.(run)||{};state.phase="result";state.autoMs=extra.autoMs||0;render();armFinish();
 const total=state.words.length,{spelling,meaning}=state.score,perfect=spelling===total&&meaning===total;
 $("dolch-test-title").textContent=extra.title||(perfect?"ぜんぶ せいかい！":Math.min(spelling,meaning)>=total*.8?"すごい！ あと すこし！":"さいごまで がんばったね！");
 $("dolch-test-finish").textContent=extra.action||"のりものをそだてる";
 for(const [name,score] of [["spelling",spelling],["meaning",meaning]]){
  $("dolch-test-score-"+name).textContent=score+" / "+total;
  $("dolch-test-ring-"+name).setAttribute("style","--score:"+(score/total));
  $("dolch-test-ring-"+name).className="dt-ring dt-ring-"+name+(score===total?" is-full":"");
 }
 $("dolch-test-goal").hidden=!extra.goal;
 $("dolch-test-goal-text").textContent=extra.goal||"";
 [1,2].forEach(day=>{$("dolch-test-stamp-"+day).className="dt-stamp"+(extra.days>=day?" is-done":"");});
 $("dolch-test-confetti").innerHTML=perfect||extra.party?confetti():"";
 $("dolch-test-summary").hidden=false;
}
function confetti(){
 const colors=["#ffc21f","#24a8ff","#ff7d6b","#46c98b"];
 return Array.from({length:36},(_,i)=>'<i style="left:'+(i*37%100)+"%;background:"+colors[i%4]+";--turn:"+(i*83%360)+"deg;--delay:"+(i*i%17*.08).toFixed(2)+'s"></i>').join("");
}
function choose(word){
 const s=state;if(!s||s.locked||s.phase==="result"||(s.phase==="spelling"&&!s.heard)||s.done.has(word))return;
 const phase=s.phase,ok=word===s.words[s.index].word;
 // MQ-109：何を聞かれ、何を選んだか。/e は英語、/m は意味。
 s.log?.note({problem:s.words[s.index].word+(phase==="spelling"?"/e":"/m"),answer:word,outcome:ok?"o":"x",replayed:s.replayed});
 if(ok){if(s.mistakes[word][phase]===0)s.score[phase]++;}
 else s.mistakes[s.words[s.index].word][phase]++;
 // Cancel whatever is being spoken on both correct and wrong answers.
 stopSpeech();s.speaking=false;
 s.locked=true;render();beep(ok);
 const selected=[...$("dolch-test-board").children].find(button=>button.dataset.word===word);
 const mark=document.createElement("span");mark.className="dt-card-mark "+(ok?"dt-ok":"dt-no");mark.setAttribute("aria-hidden","true");if(selected)selected.append(mark);
 stepTimer=setTimeout(async()=>{stepTimer=0;if(state!==s)return;if(ok&&phase==="spelling")await s.meaningReady;if(state!==s)return;mark.remove();if(ok){if(phase==="spelling")s.phase="meaning";else{s.done.add(word);if(s.index===s.words.length-1){finish();return;}s.index++;s.phase="spelling";s.heard=false;}}s.locked=false;render();if(ok){s.replayed=false;s.log?.mark();}if(!ok)speakThree();else if(phase==="spelling")speakThree();else speakThree({first:true});},500);
}
function quit(){if(!state)return;const callback=state.onQuit;stop();state=null;callback();}
function requestQuit(){if(!state)return;if(state.onQuitRequest)state.onQuitRequest();else quit();}
function start({profileId,onComplete,onQuit,onQuitRequest,onResult,day,record=true,testFirst=false,leadMs=0,part="part1",log=null}){
 stop();const vocab=part==="part3"?window.MQPhonicsWords.getPart3Vocabulary():part==="part2"?window.MQPhonicsWords.getPart2Vocabulary():window.MQPhonicsWords.getBasicVocabulary();
 const count=part==="part3"?20:part==="part2"?16:12;
 if(vocab.length!==count||new Set(vocab.map(v=>v.word)).size!==count)throw Error(count+" unique nouns required");
 $("dolch-test-screen").dataset.part=part;
 const words=shuffle(vocab),mistakes={};words.forEach(v=>mistakes[v.word]={spelling:0,meaning:0});
 state={words,part,spellingOrder:shuffle(vocab),meaningOrder:shuffle(vocab),meaningReady:prepareMeaning(vocab),index:0,phase:"spelling",heard:false,speaking:false,locked:false,done:new Set(),mistakes,score:{spelling:0,meaning:0},profileId:String(profileId),started:Date.now(),pausedAt:0,onComplete,onQuit,onQuitRequest,onResult,day,record,testFirst,log,replayed:false};
 log?.mark();
 window.MQEnglishVoice.prepare(words.map(v=>v.word));
 $("dolch-test-summary").hidden=true;render();clock();timer=setInterval(clock,1000);
 // Start speech in the same user gesture that selected the test mode (iPad Safari).
 // leadMs があるときは、端末の音声出力が起きるまで待つ。
 if(leadMs)speechDelay=setTimeout(()=>speakThree({first:true}),leadMs);else speakThree({first:true});
 return prepareEnglishFonts(vocab);
}
const screen=document.createElement("section");screen.id="dolch-test-screen";screen.className="screen phonics-intro-screen";screen.setAttribute("aria-label","えいごのことばテスト");
screen.innerHTML='<div class="dt-stage"><img class="dt-background" id="dolch-test-background" alt=""><div class="phonics-intro-card dt-white"><div id="dolch-test-board" class="dt-grid"></div><div id="dolch-test-summary" class="dt-summary" hidden><div id="dolch-test-confetti" class="dt-confetti" aria-hidden="true"></div><h2 id="dolch-test-title"></h2><div class="dt-rings"><div id="dolch-test-ring-spelling"><b>えいご</b><span id="dolch-test-score-spelling"></span></div><div id="dolch-test-ring-meaning"><b>いみ</b><span id="dolch-test-score-meaning"></span></div></div><div id="dolch-test-goal" class="dt-goal" hidden><div id="dolch-test-stamp-1" class="dt-stamp">1日め</div><div id="dolch-test-stamp-2" class="dt-stamp">2日め</div><p id="dolch-test-goal-text"></p></div><button id="dolch-test-finish" type="button">のりものをそだてる</button></div></div><button class="lesson-close collection-close-icon" id="dolch-test-quit" type="button" aria-label="やめる"><span aria-hidden="true"></span></button><header class="topbar"><div class="progress-badge"><span id="dolch-test-progress">1 / 12</span></div><div class="elapsed-time" id="dolch-test-time">0秒</div></header><div id="dolch-test-word" class="dt-word" hidden></div><button id="dolch-test-replay" type="button" hidden>もういちどきく</button></div>';
document.getElementById("app").append(screen);
$("dolch-test-replay").addEventListener("click",replay);$("dolch-test-quit").addEventListener("click",requestQuit);
$("dolch-test-finish").addEventListener("click",pressFinish);
window.MQDolchTest=Object.freeze({start,quit,pause,resume,readHistory,historyKey});
})();