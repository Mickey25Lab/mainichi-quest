const test=require("node:test");const assert=require("node:assert/strict");const fs=require("node:fs");const levels=require("../dist/scripts/level-system.js");const {createProfileStorage}=require("../dist/scripts/profile-storage.js");
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};}
test("thresholds, profiles and exact display units",()=>{assert.deepEqual(levels.thresholds,[0,100,400,900,1600,2900,4200,5800,7500,9300]);assert.equal(levels.requiredPoints(11),11300);assert.equal(levels.requiredPoints(50),89300);assert.equal(levels.levelAt(2772),5);assert.equal(levels.levelAt(1528),4);assert.equal(levels.levelAt(99),1);assert.equal(levels.levelAt(100),2);assert.equal(levels.formatPoints(2772),"2772");assert.equal(levels.formatPoints(12700),"1万2700");assert.equal(levels.formatPoints(10000),"1万");assert.equal(levels.titles.length,50);assert.match(levels.titleHtml(5),/旅人<rt>たびびと<\/rt>/);});
test("level acknowledgment persists per profile and is cleared on reset",()=>{const p=createProfileStorage(storage());p.createProfile("A");assert.equal(p.getLevelAcknowledged(),null);p.setLevelAcknowledged(5);assert.equal(p.getLevelAcknowledged(),5);p.createProfile("B");assert.equal(p.getLevelAcknowledged(),null);p.setLevelAcknowledged(4);let first=p.listProfiles().find(x=>x.displayName==="A");p.setActiveProfile(first.profileId);assert.equal(p.getLevelAcknowledged(),5);p.resetActiveProfileData();assert.equal(p.getLevelAcknowledged(),null);});
test("startup celebration uses existing fanfare and waits until next launch",()=>{const app=fs.readFileSync("dist/app.js","utf8"),html=fs.readFileSync("dist/index.html","utf8");assert.match(app,/mique-startup-finished/);assert.match(app,/playFanfareSound\(\)/);assert.match(app,/getLevelAcknowledged/);assert.match(app,/setLevelAcknowledged/);assert.match(html,/id="level-up-overlay"/);assert.match(html,/id="top-level-value"/);});

test("all 50 titles use ruby for every kanji and never display reading parentheses",()=>{
  for(let level=1;level<=50;level++){
    const html=levels.titleHtml(level);
    assert.doesNotMatch(html,/[（）]/,`level ${level}: parenthesized reading`);
    assert.equal(html.replace(/<ruby>(.*?)<rt>.*?<\/rt><\/ruby>/g,"$1"),levels.title(level),`level ${level}: visible title must match`);
    assert.doesNotMatch(html.replace(/<ruby>.*?<\/ruby>/g,""),/[一-龯々ヶ]/,`level ${level}: unannotated kanji`);
  }
  assert.match(levels.titleHtml(1),/<ruby>見習い<rt>みならい<\/rt><\/ruby>/);
  assert.match(levels.titleHtml(3),/<ruby>友だち<rt>ともだち<\/rt><\/ruby>/);
  assert.match(levels.titleHtml(22),/<ruby>使い<rt>つかい<\/rt><\/ruby>/);
});

test("only level 6 starts at 2900 points; all other thresholds stay fixed",()=>{assert.equal(levels.requiredPoints(5),1600);assert.equal(levels.requiredPoints(6),2900);assert.equal(levels.requiredPoints(7),4200);assert.equal(levels.levelAt(2899),5);assert.equal(levels.levelAt(2900),6);});
test("returning to TOP prepares and opens level-up after initial loader",()=>{const app=fs.readFileSync("dist/app.js","utf8");assert.match(app,/if \(id === "start-screen" && gameInitialized\) \{\s*prepareLevelCelebration\(\)/);assert.match(app,/startup-loader"\)\?\.hidden\) openPendingLevelCelebration\(\)/);});


test("capsules: one per new level, no duplicates, separate profiles, and reset",()=>{
  const store=createProfileStorage(storage());
  store.createProfile("A");
  // Existing installations first baseline their already-acknowledged level.
  store.setLevelAcknowledged(4);
  assert.equal(store.awardEnergyCapsulesThroughLevel(5),1);
  assert.equal(store.awardEnergyCapsulesThroughLevel(5),0);
  assert.equal(store.awardEnergyCapsulesThroughLevel(7),2);
  assert.equal(store.getEnergyCapsuleCount(),3);
  assert.equal(store.consumeEnergyCapsule(),true);
  assert.equal(store.getEnergyCapsuleCount(),2);
  const a=store.getActiveProfileId();
  store.createProfile("B");
  assert.equal(store.getEnergyCapsuleCount(),0);
  assert.equal(store.awardEnergyCapsulesThroughLevel(10),0);
  assert.equal(store.getEnergyCapsuleCount(),0);
  store.setActiveProfile(a);
  assert.equal(store.getEnergyCapsuleCount(),2);
  store.resetActiveProfileData();
  assert.equal(store.getEnergyCapsuleCount(),0);
  assert.equal(store.awardEnergyCapsulesThroughLevel(1),0);
});
test("capsules: pending levels count and no inventory underflow",()=>{
  const store=createProfileStorage(storage());
  store.createProfile("A");
  store.setLevelAcknowledged(2);
  assert.equal(store.awardEnergyCapsulesThroughLevel(4),2);
  assert.equal(store.awardEnergyCapsulesThroughLevel(4),0);
  assert.equal(store.consumeEnergyCapsule(),true);
  assert.equal(store.consumeEnergyCapsule(),true);
  assert.equal(store.consumeEnergyCapsule(),false);
  assert.equal(store.getEnergyCapsuleCount(),0);
});
test("capsule UI is connected without introducing image dependencies",()=>{
  const app=fs.readFileSync("dist/app.js","utf8"),html=fs.readFileSync("dist/index.html","utf8");
  assert.match(app,/function startCapsuleSelection/);
  assert.match(app,/capsuleChoiceDeadline = Date.now\(\) \+ 30000/);
  assert.match(app,/profileStore\.awardEnergyCapsulesThroughLevel\(current\)/);
  assert.match(app,/consumeEnergyCapsule: capsuleSpendPending/);
  assert.match(html,/id="collection-item-button"/);
  assert.match(html,/好きなのりものにエネルギーを20チャージ！/);
});

test("capsule spending is atomic with reward progress persistence",()=>{
  const store=createProfileStorage(storage());
  store.createProfile("A");
  const initial=[{discovered:true,friendly:true,friendship:5,stage:2,energy:0,masterMedal:false}];
  store.setRewardProgress(initial);
  store.initializePointLedger(initial);
  store.setLevelAcknowledged(1);
  assert.equal(store.awardEnergyCapsulesThroughLevel(2),1);
  const improved=[{...initial[0],energy:20}];
  store.commitRewardProgressWithPoints(improved,{consumeEnergyCapsule:true});
  assert.equal(store.getEnergyCapsuleCount(),0);
  assert.equal(store.getRewardProgress()[0].energy,20);
  assert.throws(()=>store.commitRewardProgressWithPoints([{...initial[0],energy:30}],{consumeEnergyCapsule:true}),/no energy capsule/);
  assert.equal(store.getRewardProgress()[0].energy,20);
});

test("capsule selection reuses garage cards and phonics-style confirmation",()=>{
  const app=fs.readFileSync("dist/app.js","utf8"),html=fs.readFileSync("dist/index.html","utf8"),css=fs.readFileSync("dist/styles.css","utf8");
  assert.match(html,/id="collection-item-select-start"/);
  assert.match(html,/class="answer-confirm-card quit-confirm-card collection-capsule-intro"/);
  assert.match(html,/id="collection-capsule-time"/);
  assert.doesNotMatch(html,/id="collection-item-targets"/);
  assert.match(app,/function beginCapsuleVehicleChoice/);
  assert.match(app,/setCollectionCategory\("summary"\)/);
  assert.match(app,/capsuleDisabled = capsuleSelecting/);
  assert.match(app,/if \(capsuleSelecting\) \{ if \(capsuleEligibleIndexes\(\)\.includes\(vehicleIndex\)\) useCapsuleOnVehicle\(vehicleIndex\); \}/);
  assert.match(css,/\.collection-card\.is-capsule-disabled/);
});

test("次のレベルまで80%以上の時だけ、残りのポイントを返す",()=>{
  // Lv12は13,300、Lv13は15,300（Kimiの指示書の判定例）。
  for(const [points,left] of [[13300,null],[14300,null],[14899,null],[14900,400],[15120,180],[15299,1],[15300,null],[0,null],[79,null],[80,20],[89299,1],[89300,null],[200000,null]])assert.equal(levels.remainingWhenNear(points),left,String(points));
  for(let level=1;level<50;level++){const from=levels.requiredPoints(level),to=levels.requiredPoints(level+1),at=Math.ceil(from+(to-from)*.8);assert.equal(levels.remainingWhenNear(at),to-at);assert.equal(levels.remainingWhenNear(at-1),null);}
});

test("次のレベルまでの残りと進みは、到達ポイントの定義から計算する（MQ-142）",()=>{
  assert.deepEqual(levels.progress(20850),{level:15,next:{level:16,goal:21300,remaining:450,ratio:.775}});
  assert.deepEqual(levels.progress(19300).next,{level:16,goal:21300,remaining:2000,ratio:0}); // 到達した直後
  assert.equal(levels.progress(21299).next.remaining,1);
  assert.deepEqual(levels.progress(21300),{level:16,next:{level:17,goal:23300,remaining:2000,ratio:0}});
  assert.deepEqual(levels.progress(undefined),{level:1,next:{level:2,goal:100,remaining:100,ratio:0}});
  assert.equal(levels.progress(89299).level,49);
  for(const points of [89300,1e7])assert.deepEqual(levels.progress(points),{level:50,next:null});
  // 到達ポイントが欠けている、または順番がおかしい時は、割合を出さない。
  for(const broken of [()=>undefined,()=>NaN,()=>500,(level)=>-level])assert.equal(levels.progress(20850,broken).next,null);
});
