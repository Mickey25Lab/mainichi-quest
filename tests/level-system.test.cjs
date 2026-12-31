const test=require("node:test");const assert=require("node:assert/strict");const fs=require("node:fs");const levels=require("../dist/scripts/level-system.js");const {createProfileStorage}=require("../dist/scripts/profile-storage.js");
const {loadRewardFlow}=require("./reward-flow-helper.cjs");
const {loadGarage,metVehicle,friendVehicle,medalVehicle}=require("./garage-helper.cjs");
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};}
test("thresholds, profiles and exact display units",()=>{assert.deepEqual(levels.thresholds,[0,100,400,900,1600,2900,4200,5800,7500,9300]);assert.equal(levels.requiredPoints(11),11300);assert.equal(levels.requiredPoints(50),89300);assert.equal(levels.levelAt(2772),5);assert.equal(levels.levelAt(1528),4);assert.equal(levels.levelAt(99),1);assert.equal(levels.levelAt(100),2);assert.equal(levels.formatPoints(2772),"2772");assert.equal(levels.formatPoints(12700),"1万2700");assert.equal(levels.formatPoints(10000),"1万");assert.equal(levels.titles.length,50);assert.match(levels.titleHtml(5),/旅人<rt>たびびと<\/rt>/);});
test("level acknowledgment persists per profile and is cleared on reset",()=>{const p=createProfileStorage(storage());p.createProfile("A");assert.equal(p.getLevelAcknowledged(),null);p.setLevelAcknowledged(5);assert.equal(p.getLevelAcknowledged(),5);p.createProfile("B");assert.equal(p.getLevelAcknowledged(),null);p.setLevelAcknowledged(4);let first=p.listProfiles().find(x=>x.displayName==="A");p.setActiveProfile(first.profileId);assert.equal(p.getLevelAcknowledged(),5);p.resetActiveProfileData();assert.equal(p.getLevelAcknowledged(),null);});

// MQ-155（第7歩）：トップ画面のお祝いは、本物の app.js を動かして、画面・音・保存を見る。
// 起動（initializeGameForActiveProfile）から始める。絵の動きは level-up-celebration.test.cjs が確かめる。
// acknowledged … お祝いが済んでいるレベル。sound … 音の状態（"suspended" は、指でさわるまで鳴らせない iPad）
function home({acknowledged,sound="running",storage=null},body){
  const context={state:sound,resume:()=>new Promise(()=>{})};
  return loadRewardFlow({saved:{0:medalVehicle(),1:friendVehicle(4)},storage,entries:["initializeGameForActiveProfile","openPendingLevelCelebration","closeLevelCelebration","gameInitialized"],
    startup:["openPendingLevelCelebration","closeLevelCelebration"],spies:["levelUpCelebration","audioContext","seedPreviewQaProgressPreset","schedulePlayStageSize"],spyResult:name=>name==="audioContext"?context:undefined,
    globals:({window})=>{const overlay=()=>window.document.getElementById("level-up-overlay");return {levelUpCelebration:{prepare(){},open:()=>{overlay().hidden=false;},close:()=>{overlay().hidden=true;}}};}},async flow=>{
    const {el,store,spies}=flow,level=levels.levelAt(store.getPointLedger().total);
    if(acknowledged)store.setLevelAcknowledged(acknowledged(level));
    el("startup-loader").hidden=false;
    flow.get("showScreen")("start-screen");
    flow.get("initializeGameForActiveProfile")();
    const finishLoading=async()=>{el("startup-loader").hidden=true;flow.fire("mique-startup-finished");await flow.settle();};
    return body({...flow,level,finishLoading,shown:()=>!el("level-up-overlay").hidden,fanfares:()=>spies.playFanfareSound.calls.length});
  });
}
test("startup celebration uses existing fanfare and waits until next launch",async()=>{
  let texts;
  await home({acknowledged:level=>level-2},async({el,store,level,shown,fanfares,finishLoading,settle,storedTexts})=>{
    assert.ok(level>2);
    assert.equal(el("top-level-value").hidden,false);
    assert.equal(el("top-level-number").textContent,String(level));
    // 読み込みの間は、出さず、鳴らさない。
    await settle();
    assert.deepEqual([shown(),fanfares()],[false,0]);
    await finishLoading();
    assert.deepEqual([shown(),fanfares()],[true,1]);
    assert.equal(store.getLevelAcknowledged(),level-2,"見終わるまで、済みにしない");
    assert.deepEqual([el("level-up-capsule-award").hidden,el("level-up-capsule-award").textContent,store.getEnergyCapsuleCount()],[false,"エネルギーカプセル\n2こ ゲット！",2]);
    el("level-up-close").click();
    assert.deepEqual([shown(),fanfares(),store.getLevelAcknowledged()],[false,1,level]);
    texts=storedTexts();
  });
  // 次の起動では、同じお祝いを出さない。カプセルも増やさない。
  await home({storage:texts},async({store,shown,fanfares,finishLoading})=>{
    await finishLoading();
    assert.deepEqual([shown(),fanfares(),store.getEnergyCapsuleCount()],[false,0,2]);
  });
  // 見ている途中でアプリを閉じたら、次の起動でもう一度出す。
  await home({acknowledged:level=>level-1},async({finishLoading,storedTexts})=>{await finishLoading();texts=storedTexts();});
  await home({storage:texts},async({store,shown,finishLoading})=>{await finishLoading();assert.deepEqual([shown(),store.getEnergyCapsuleCount()],[true,1]);});
  // 初めて入れた時のポイントは出発点で、レベルアップではない。
  await home({acknowledged:null},async({store,level,shown,fanfares,finishLoading})=>{
    await finishLoading();
    assert.deepEqual([shown(),fanfares(),store.getLevelAcknowledged(),store.getEnergyCapsuleCount()],[false,0,level,0]);
  });
  // さわるまで音を鳴らせない時は、とじるボタンの指で鳴らす。
  await home({acknowledged:level=>level-1,sound:"suspended"},async({el,shown,fanfares,finishLoading})=>{
    await finishLoading();
    assert.deepEqual([shown(),fanfares()],[true,0]);
    el("level-up-close").click();
    assert.deepEqual([shown(),fanfares()],[false,1]);
  });
});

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
test("returning to TOP prepares and opens level-up after initial loader",async()=>{
  await home({acknowledged:level=>level},async({el,get,store,state,level,shown,fanfares,finishLoading,settle})=>{
    const visit=async screen=>{get("showScreen")(screen);await settle();};
    await visit("start-screen");
    await finishLoading();
    await visit("mode-select-screen");
    // 遊んでいる間に、次のレベルへ届いた。
    const progress=JSON.parse(JSON.stringify(state.rewardProgress));
    for(let index=2;levels.levelAt(store.getPointLedger().total)===level;index++){progress[index]=medalVehicle();store.commitRewardProgressWithPoints(progress);}
    const reached=levels.levelAt(store.getPointLedger().total);
    await visit("mode-select-screen");
    assert.deepEqual([shown(),fanfares()],[false,0],"トップ画面へもどるまで出さない");
    // 読み込みの覆いがまだある時は、覆いがとれてから出す。
    el("startup-loader").hidden=false;
    await visit("start-screen");
    assert.equal(shown(),false);
    await finishLoading();
    assert.deepEqual([shown(),fanfares()],[true,1]);
    el("level-up-close").click();
    assert.equal(store.getLevelAcknowledged(),reached);
    // 覆いがなければ、アプリを開き直さなくても、もどった時に出す。
    store.setLevelAcknowledged(level);
    await visit("mode-select-screen");await visit("start-screen");
    assert.deepEqual([shown(),fanfares(),el("top-level-number").textContent],[true,2,String(reached)]);
  });
});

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
// カプセルを2個持って、秘密基地に入る。1台目と3台目は仲よし、2台目はまだ、4台目は未発見。
const saved={0:friendVehicle(2,3),1:metVehicle(2),2:friendVehicle(3,45)};
const capsules=count=>({store})=>{if(count){store.setLevelAcknowledged(1);store.awardEnergyCapsulesThroughLevel(1+count);}};
const withCapsules=(body,count=2)=>loadGarage({saved,before:capsules(count)},garage=>{
  const {el,store}=garage;
  return body({...garage,
    choosing:()=>el("collection-screen").classList.contains("is-capsule-select"),
    energy:index=>store.getRewardProgress()[index].energy,
    choose(){el("collection-item-button").click();el("collection-item-use").click();el("collection-item-select-start").click();}});
});
test("capsule UI is connected without introducing image dependencies",async()=>{
  await withCapsules(async({el,store,choose,choosing,energy,pass,state,clock})=>{
    assert.equal(el("collection-item-count").textContent,"2");
    el("collection-item-button").click();
    assert.deepEqual([el("collection-item-dialog").hidden,el("collection-item-panel").hidden,el("collection-item-target-panel").hidden],[false,false,true]);
    assert.ok(el("collection-item-panel").textContent.includes("すきな のりものに エネルギーを 20 チャージ！"));
    el("collection-item-back").click();
    assert.equal(el("collection-item-dialog").hidden,true);
    await pass(10000);
    const left=state.collectionDeadline-clock.now;
    choose();
    // 30秒えらばなければ、仲よしのどれかに使う。その間、秘密基地の60秒は止まる。
    assert.deepEqual([choosing(),el("collection-seconds").textContent],[true,"30"]);
    await pass(29000);
    assert.deepEqual([choosing(),el("collection-seconds").textContent,store.getEnergyCapsuleCount(),energy(0),energy(2)],[true,"1",2,3,45]);
    await pass(1000);
    assert.deepEqual([choosing(),store.getEnergyCapsuleCount()],[false,1]);
    // 45に20をたすと50をこえて、次の段階へ進む。
    assert.deepEqual([energy(0)===23,energy(2)!==45].filter(Boolean).length,1,"使ったのは1台だけ");
    assert.ok(left<=50000&&left>49000);
  });
  await withCapsules(async({el,choosing})=>{
    assert.deepEqual([el("collection-item-count").textContent,el("collection-item-use").disabled],["0",true]);
    el("collection-item-button").click();el("collection-item-use").click();
    assert.deepEqual([el("collection-item-target-panel").hidden,choosing()],[true,false],"1個もなければ、えらべない");
  },0);
});

// MQ-170：カプセルの量は、使った時のレベルで決まる。
const capsule=require("../dist/scripts/energy-capsule.js");
test("カプセルは、レベル4まで20、レベル5からレベルの5倍",()=>{
  assert.deepEqual([1,2,3,4,5,6,14,30,50].map(capsule.amount),[20,20,20,20,25,30,70,150,250]);
  for(let level=1;level<=50;level++){
    if(level>1)assert.ok(capsule.amount(level)>=capsule.amount(level-1),"レベルが上がって減ることはない");
    const shown=capsule.chartLevels(level);
    assert.ok(shown.length===4&&shown.includes(level)&&new Set(shown).size===4,`level ${level}: ${shown}`);
    assert.deepEqual(shown,[...shown].sort((a,b)=>a-b));
  }
  assert.deepEqual([5,6,8,15,18,46,47,50].map(capsule.chartLevels),[[5,6,7,10],[6,7,8,10],[8,9,10,20],[15,16,17,20],[18,19,20,30],[46,47,48,50],[47,48,49,50],[47,48,49,50]]);
});
test("使った時のレベルの量がたまり、画面の数字と一致する",async()=>{
  // カプセルは低いレベルの時に手に入れた。使う時はもっと高い。
  const strong=Object.fromEntries(Array.from({length:12},(_,index)=>[index,medalVehicle(100+index)]));
  await loadGarage({saved:strong,before:capsules(2)},async({el,store,card,pass})=>{
    const level=levels.levelAt(store.getPointLedger().total),amount=level*5;
    assert.ok(level>5);
    el("collection-item-button").click();
    assert.ok(el("collection-item-panel").textContent.includes(`エネルギーを ${amount} チャージ！`));
    assert.ok(el("collection-item-rule").textContent.includes(`きみの レベルの 5ばいレベル ${level} × 5 ＝ ${amount}`));
    el("collection-item-use").click();
    assert.ok(el("collection-item-target-panel").textContent.includes(`エネルギーを ${amount} チャージ！`));
    el("collection-item-select-start").click();card(3).click();
    assert.equal(store.getRewardProgress()[3].energy,103+amount);
    assert.ok(el("collection-item-toast").textContent.endsWith(`エネルギーを${amount}チャージ！`));
    assert.equal(store.getEnergyCapsuleCount(),1);
    await pass(2000);
  });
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

test("capsule selection reuses garage cards and phonics-style confirmation",async()=>{
  await withCapsules(async({el,document,store,tab,card,choose,choosing,energy,pass,state,clock,active})=>{
    tab("vehicle");
    await pass(5000);
    const left=state.collectionDeadline-clock.now;
    // 確かめの画面は、ほかの確かめと同じカード。やめると、アイテムへもどり、時計も続きから動く。
    el("collection-item-button").click();el("collection-item-use").click();
    const confirm=el("collection-item-target-panel");
    assert.deepEqual([confirm.hidden,confirm.classList.contains("answer-confirm-card"),confirm.classList.contains("quit-confirm-card")],[false,true,true]);
    await pass(20000);
    el("collection-item-cancel").click();
    assert.deepEqual([confirm.hidden,el("collection-item-panel").hidden,state.collectionDeadline-clock.now,store.getEnergyCapsuleCount()],[true,false,left,2]);
    // えらぶ画面は、秘密基地のカードそのもの。仲よしの乗り物だけがえらべる。
    choose();
    assert.deepEqual([choosing(),active(),el("collection-grid").hidden,el("collection-category-scene").hidden],[true,["collection-screen"],false,true]);
    assert.equal(document.getElementById("collection-item-targets")===null,true);
    assert.equal(el("collection-header-title").textContent,"どののりものにチャージする？");
    const cards=document.querySelectorAll("#collection-grid .collection-card");
    assert.equal(cards.length,20);
    assert.deepEqual(cards.filter(item=>!item.classList.contains("is-capsule-disabled")).map(item=>Number(item.dataset.vehicle)).sort(),[0,2]);
    assert.deepEqual(cards.filter(item=>item.disabled).length,18);
    for(const other of [1,3]){card(other).click();assert.deepEqual([choosing(),store.getEnergyCapsuleCount(),active()],[true,2,["collection-screen"]]);}
    // 仲よしのカードをさわると、その乗り物に20。くわしい画面へは進まない。
    card(0).click();
    assert.deepEqual([choosing(),energy(0),energy(2),store.getEnergyCapsuleCount(),active()],[false,23,45,1,["collection-screen"]]);
    assert.deepEqual([el("collection-item-toast").hidden,el("collection-item-count").textContent],[false,"1"]);
    assert.equal(document.querySelectorAll("#collection-grid .is-capsule-disabled").length,0);
    await pass(2000);
    assert.equal(el("collection-item-toast").hidden,true);
    assert.equal(state.collectionDeadline-clock.now,left,"残り時間は、えらぶ前の続きから");
    assert.equal(store.getEnergyCapsuleCount(),1);
  });
  // Kept as text: CSS. Nothing applies it outside a browser.
  assert.match(fs.readFileSync("dist/styles.css","utf8"),/\.collection-card\.is-capsule-disabled/);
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

// MQ-170：レベル5からのカプセルのお知らせ。レベルアップの画面の後か、「はじめる」の後のモード選択で、1人に1回だけ出す。
const newsFlow=(options,body)=>loadRewardFlow({entries:["initializeGameForActiveProfile","openPendingLevelCelebration","closeLevelCelebration","gameInitialized","playLevelUpSample","openModeSelect"],startup:["openPendingLevelCelebration","closeLevelCelebration"],
  spies:["levelUpCelebration","audioContext","seedPreviewQaProgressPreset","schedulePlayStageSize","closeAdminPanel","renderModeSelectMission","preparePhonicsYoutubePlayback"],spyResult:name=>name==="audioContext"?{state:"running"}:undefined,
  globals:({window})=>{const overlay=()=>window.document.getElementById("level-up-overlay");return {levelUpCelebration:{prepare(){},open:()=>{overlay().hidden=false;},close:()=>{overlay().hidden=true;}}};},...options},async flow=>{
  const {document,store,el}=flow,make=document.createElement;
  document.createElement=tag=>{const e=make(tag);if(tag==="dialog"){e.open=false;e.showModal=()=>{e.open=true;};e.close=()=>{e.open=false;};}return e;};
  const news=()=>document.querySelector(".capsule-news");
  return body({...flow,news,level:levels.levelAt(store.getPointLedger().total),
    async launch(){el("startup-loader").hidden=false;flow.get("showScreen")("start-screen");flow.get("initializeGameForActiveProfile")();el("startup-loader").hidden=true;flow.fire("mique-startup-finished");await flow.settle();},
    async begin(){assert.equal(news(),null,"トップ画面では出さない");flow.get("openModeSelect")();await flow.settle();assert.ok(el("mode-select-screen").classList.contains("active"));},
    async press(){const button=news().querySelector("button");button.onclick();await flow.settle();}});
});
const strongPlayer=Object.fromEntries(Array.from({length:12},(_,index)=>[index,medalVehicle()]));
test("カプセルのお知らせは、レベルアップの画面の後に出て、最後まで見た子にはもう出ない",async()=>{
  let texts;
  await newsFlow({saved:strongPlayer},async({el,store,level,news,launch,press,storedTexts})=>{
    assert.ok(level>5);
    store.setLevelAcknowledged(level-1);
    await launch();
    assert.deepEqual([el("level-up-overlay").hidden,news()],[false,null]);
    el("level-up-close").click();
    assert.ok(news().open&&news().textContent.includes(String(level*5)));
    await press();
    assert.equal(store.getCapsulePowerUpShownJst(),null,"途中で閉じたら、次にもう一度出す");
    texts=storedTexts();
    const count=store.getEnergyCapsuleCount();
    await press();
    assert.ok(news().textContent.includes("プレゼント"),"レベル6以上の子には1こプレゼントする");
    assert.deepEqual([Boolean(store.getCapsulePowerUpShownJst()),store.getEnergyCapsuleCount()],[true,count+1]);
    await press();
    assert.deepEqual([news(),store.getEnergyCapsuleCount()],[null,count+1]);
  });
  // 1ページ目だけ見て閉じた次の起動。レベルアップがなくても出る。見終えたら、もどって来ても出ない。
  await newsFlow({storage:texts},async({news,launch,begin,press,get,settle})=>{
    await launch();await begin();
    assert.ok(news().open);
    await press();await press();await press();
    get("showScreen")("start-screen");await settle();await begin();
    assert.equal(news(),null);
  });
});
test("カプセルのお知らせは、レベル4まで・QAモード・ほかのダイアログの間は出ない。再生は記録しない",async()=>{
  await newsFlow({saved:{0:friendVehicle(3,5)}},async({level,news,launch,begin})=>{assert.ok(level<5);await launch();await begin();assert.equal(news(),null);});
  await newsFlow({saved:strongPlayer},async({store,news,launch,begin})=>{store.setActiveQaState({qaEnabled:true});await launch();await begin();assert.equal(news(),null);});
  await newsFlow({saved:strongPlayer},async({el,news,launch,begin})=>{el("save-failure-notice").hidden=false;await launch();await begin();assert.equal(news(),null);});
  await newsFlow({saved:strongPlayer},async({el,get,store,news,launch,press})=>{
    store.setActiveQaState({qaEnabled:true});await launch();
    get("playLevelUpSample")(9);el("level-up-close").click();assert.equal(news(),null);
    get("playLevelUpSample")(5);el("level-up-close").click();assert.ok(news().textContent.includes("25"));
    await press();await press();
    assert.deepEqual([news(),store.getCapsulePowerUpShownJst(),store.getEnergyCapsuleCount()],[null,null,0]);
  });
});
