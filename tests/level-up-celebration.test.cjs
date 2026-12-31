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
  screen.prepare({previous:14,current:16,points:12700,person:"Sumire"});
  assert.deepEqual(["level-up-from","level-up-to"].map(id=>$(id).textContent),["Level 14","16"]);
  assert.deepEqual(["level-up-reason","level-up-old-title","level-up-new-title"].map(id=>$(id).innerHTML),["<b>12700</b>ポイント たまった！","称号14","称号16"]);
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
  const play=qaEnabled=>loadFlowRuntime({real:["playLevelUpSample","openPendingLevelCelebration","playLevelCelebrationSounds","closeLevelCelebration","pendingLevelCelebration","levelFanfareDeferred"],
    globals:({events,store})=>{store.qaState={qaEnabled};store.getLevelAcknowledged=()=>15;store.setLevelAcknowledged=level=>events.push(["acknowledged",level]);
      return {levelSystem:{requiredPoints:()=>100},loadLevelUpSound:()=>new Promise(()=>{}),setBackgroundMusicSilent(){},preloadFanfareSounds:()=>new Promise(()=>{}),playFanfareSound(){},closeAdminPanel(){},levelUpCelebration:{prepare:({previous,current})=>events.push(["prepare",previous,current]),open:()=>events.push(["open"]),close:()=>events.push(["close"])}};},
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

// MQ-184：特別な曲は動きに、ファンファーレはカプセルに合わせる。
// late … 音を鳴らせるようになるまでの時間（ミリ秒）。capsules … もらったカプセルの数。broken … 曲を読めない
async function sounds({late=0,capsules=1,broken=false,closeAt=null}={},check){
  const {loadFlowRuntime}=require("./quest-flow-helper.cjs");
  const timers=[];
  await loadFlowRuntime({real:["openPendingLevelCelebration","playLevelCelebrationSounds","closeLevelCelebration","pendingLevelCelebration","levelFanfareDeferred"],
    globals:({events,store,clock})=>{timers.length=0;store.getLevelAcknowledged=()=>15;store.setLevelAcknowledged=()=>{};
      const node=()=>({gain:{},connect:next=>next});
      const context={state:late?"suspended":"running",resume:async()=>{clock.now+=late;context.state="running";},createGain:node,
        createBufferSource:()=>({...node(),start:(_,offset)=>events.push(["music",offset]),stop:()=>events.push(["stop"])})};
      return {audioContext:()=>context,loadLevelUpSound:async()=>broken?null:{duration:6.9},setBackgroundMusicSilent:on=>events.push(["silent",on]),preloadFanfareSounds:async()=>[],playFanfareSound:()=>events.push(["fanfare"]),
        levelUpCelebration:{open:async()=>{},close:()=>events.push(["close"])}};},
    windowProperties:{MQLevelUpCelebration:{capsuleAt:6600},setTimeout:(callback,wait)=>timers.push([callback,wait])}},async({get,set,events,document})=>{
      const overlay=document.getElementById("level-up-overlay");overlay.hidden=true;
      set("pendingLevelCelebration",{previous:15,current:16,awardedCapsules:capsules});
      get("openPendingLevelCelebration")();
      overlay.hidden=false;
      await settle();await settle();
      const waits=timers.map(timer=>timer[1]).sort((a,b)=>a-b);
      if(closeAt==="before")get("closeLevelCelebration")();
      timers.sort((a,b)=>a[1]-b[1]).forEach(timer=>timer[0]());
      if(closeAt!=="before")get("closeLevelCelebration")();
      check(JSON.parse(JSON.stringify(events)).filter(event=>["music","stop","fanfare","silent"].includes(event[0])),waits);
    });
}
test("特別な曲は動きの始まりから、ファンファーレはカプセルが出る時に鳴る",()=>sounds({},(events,waits)=>{
  assert.deepEqual(events,[["silent",true],["music",0],["fanfare"],["silent",false],["stop"],["silent",false]]);
  // BGMは、曲とファンファーレの両方が終わってから戻す。
  assert.deepEqual(waits,[6600,9000]);
}));
test("カプセルがない時は、特別な曲だけを鳴らす",()=>sounds({capsules:0},(events,waits)=>{assert.deepEqual(events,[["silent",true],["music",0],["silent",false],["stop"],["silent",false]]);assert.deepEqual(waits,[6900]);}));
test("音を鳴らせるのが遅れたら、その場面から曲を合わせる",async()=>{
  await sounds({late:2000},(events,waits)=>{assert.deepEqual(events[1],["music",2]);assert.deepEqual(waits,[4600,7000]);});
  await sounds({late:9000},(events,waits)=>{assert.deepEqual(events,[["silent",true],["fanfare"],["silent",false],["silent",false]]);assert.deepEqual(waits,[0,2400]);});
});
test("曲を読めない時は、ファンファーレを鳴らす",()=>sounds({broken:true},events=>assert.deepEqual(events,[["silent",true],["fanfare"],["silent",false],["silent",false]])));
test("カプセルの前に閉じたら、曲を止め、ファンファーレを鳴らさない",()=>sounds({closeAt:"before"},events=>assert.deepEqual(events,[["silent",true],["music",0],["stop"],["silent",false]])));
test("ファンファーレの時刻は、カプセルが出る動きと同じ",()=>{
  const at=Number(source.match(/CAPSULE_AT = (\d+)/)[1])/1000;
  assert.match(fs.readFileSync("dist/styles.css","utf8"),new RegExp(`\\.level-up-capsule-award \\{ animation:[^}]* ${at}s both`));
});
