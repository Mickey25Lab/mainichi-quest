const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync("dist/scripts/level-up-celebration.js","utf8");
const settle=()=>new Promise(resolve=>setImmediate(resolve));

function setup(){
  const elements={},timers=[],images=[],shown={before:[],after:[]};
  const $=id=>elements[id]??={hidden:true,style:{setProperty(name,value){this[name]=value;}},replaceChildren(...pieces){this.pieces=pieces;},classes:new Set(),classList:{add:name=>elements[id].classes.add(name),remove:name=>elements[id].classes.delete(name)}};
  const context={console,Promise,document:{createElement:()=>({style:{}}),fonts:{load:async()=>[]}},setTimeout:callback=>timers.push(callback)};
  context.window=context;
  context.MQAvatarBlink={createBlinker:()=>({})};
  context.MQPlayerAvatar={frontPath:(person,level)=>`${person}-${level}`,createView:(image,blinker)=>(...args)=>shown[blinker?"after":"before"].push(args)};
  vm.runInNewContext(source,context);
  const screen=context.MQLevelUpCelebration.create({$,title:level=>`称号${level}`,createImage:()=>{const image={};images.push(image);return image;}});
  return {screen,$,timers,images,shown,playing:()=>$("level-up-overlay").classes.has("is-playing")};
}

test("前の姿と新しい姿、レベル、称号を出す",()=>{
  const {screen,$,shown,images}=setup();
  screen.prepare({previous:14,current:16,person:"Sumire"});
  assert.deepEqual(["level-up-from","level-up-to"].map(id=>$(id).textContent),["Level 14","16"]);
  assert.deepEqual(["level-up-old-title","level-up-new-title"].map(id=>$(id).innerHTML),["称号14","称号16"]);
  assert.equal($("level-up-new-title").style["--letters"],"4");
  assert.deepEqual(shown,{before:[["Sumire",14]],after:[["Sumire",16]]});
  assert.deepEqual(images.map(image=>image.src),["Sumire-14","Sumire-16"]);
});

test("動きは絵がそろってから始め、絵が届かなくても待ち時間の上限で始める",async()=>{
  for(const late of [false,true]){
    const {screen,$,timers,images,playing}=setup();
    screen.prepare({previous:1,current:2,person:"Minato"});screen.open();await settle();
    assert.equal($("level-up-overlay").hidden,false);
    assert.equal(playing(),false);
    if(late)timers[0]();else {images[0].onload();images[1].onerror();}
    await settle();
    assert.equal(playing(),true);
  }
});

test("閉じた後に絵が届いても動きを始めず、絵とまばたきを止める",async()=>{
  const {screen,$,images,shown,playing}=setup();
  screen.prepare({previous:1,current:2,person:"Minato"});screen.open();screen.close();
  images.forEach(image=>image.onload());await settle();
  assert.equal(playing(),false);
  assert.equal($("level-up-overlay").hidden,true);
  assert.deepEqual([shown.before.at(-1),shown.after.at(-1)],[[null],[null]]);
});

test("QAの再生は本番と同じ画面を開き、QAモード中でも出て、お祝いしたレベルを記録しない",()=>{
  const {loadFlowRuntime}=require("./quest-flow-helper.cjs");
  const play=qaEnabled=>loadFlowRuntime({real:["playLevelUpSample","openPendingLevelCelebration","closeLevelCelebration","pendingLevelCelebration","levelFanfareDeferred"],
    globals:({events,store})=>{store.qaState={qaEnabled};store.getLevelAcknowledged=()=>15;store.setLevelAcknowledged=level=>events.push(["acknowledged",level]);
      return {preloadFanfareSounds:()=>new Promise(()=>{}),playFanfareSound(){},closeAdminPanel(){},levelUpCelebration:{prepare:({previous,current})=>events.push(["prepare",previous,current]),open:()=>events.push(["open"]),close:()=>events.push(["close"])}};},
    windowProperties:{MQPlayerAvatar:{personOf:()=>"Minato"}}},({get,set,events,document})=>{
      document.getElementById("level-up-overlay").hidden=true;
      get("playLevelUpSample")(16);
      get("closeLevelCelebration")();
      set("pendingLevelCelebration",{previous:15,current:16});
      get("closeLevelCelebration")();
      return JSON.parse(JSON.stringify(events));
    });
  for(const qaEnabled of [false,true])assert.deepEqual(play(qaEnabled),[["prepare",15,16],["open"],["close"],["acknowledged",16],["close"]]);
});
