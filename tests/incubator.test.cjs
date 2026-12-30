const test=require("node:test");const assert=require("node:assert/strict");const m=require("../dist/scripts/incubator.js");
const progress=(count)=>Array.from({length:20},(_,i)=>i<count?{egg:true,energy:0}:{});
test("unlock thresholds and no unlock on startup",()=>{for(const [n,k] of [[1,0],[2,1],[4,1],[5,2],[9,2],[10,3]])assert.equal(m.unlock(null,progress(n),true).unlocked,k);assert.equal(m.unlock(null,progress(10),false).unlocked,0);});
test("independent allocation and duplicate exclusion",()=>{const p=progress(10);let s=m.unlock(null,p,true);s=m.select(s,0,0,p);s=m.select(s,1,0,p);assert.equal(s.targets[1],null);s=m.select(s,1,1,p);s=m.select(s,2,2,p);const r=m.distribute(s,p,109);assert.deepEqual(r.progress.slice(0,3).map(x=>x.energy),[10,21,32]);assert.equal(p[0].energy,0);});
test("hatch retains assignment without carryover; fusion releases",()=>{const p=progress(2);p[0].energy=199;let s=m.select(m.unlock(null,p,true),0,0,p);let r=m.distribute(s,p,100);assert.equal(r.progress[0].energy,200);assert.equal(r.progress[0].hatched,true);assert.equal(r.state.targets[0],0);assert.equal(r.rewards[0].kind,"buddy");assert.equal(r.progress[0].fusionEnergy||0,0);const next=m.distribute(r.state,r.progress,100);assert.equal(next.progress[0].fusionEnergy,10);assert.equal(next.state.targets[0],0);r.progress[0].fusionEnergy=299;s=r.state;r=m.distribute(s,r.progress,100);assert.equal(r.progress[0].fusionEnergy,300);assert.equal(r.rewards[0].kind,"fusion");assert.equal(r.state.targets[0],null);});

test("normal hatch retains a previously selected egg until fusion",()=>{const p=progress(2);const s=m.select(m.unlock(null,p,true),0,0,p);const next=p.map(x=>({...x}));next[0].hatched=true;assert.equal(m.reconcile(s,p,next).targets[0],0);next[0].fusionEnergy=300;assert.equal(m.reconcile(s,p,next).targets[0],null);});

const {createProfileStorage}=require("../dist/scripts/profile-storage.js");
class MemoryStorage { constructor(){this.data=new Map()} getItem(k){return this.data.get(k)??null} setItem(k,v){this.data.set(k,String(v))} removeItem(k){this.data.delete(k)} }
test("incubator state survives reload and is isolated by profile and QA",()=>{
  const storage=new MemoryStorage(), store=createProfileStorage(storage), a=store.createProfile("A");
  const p=progress(5), model=m.select(m.unlock(null,p,true),0,0,p);
  store.commitRewardProgressWithPoints(p,{incubator:model});
  const reloaded=createProfileStorage(storage);
  assert.deepEqual(reloaded.getIncubator(),model);
  reloaded.setActiveQaState({qaEnabled:true,incubator:m.unlock(null,progress(10),true)});
  assert.equal(reloaded.getActiveQaState().incubator.unlocked,3);
  assert.equal(reloaded.getIncubator().unlocked,2);
  reloaded.setActiveQaState({});
  reloaded.createProfile("B");
  assert.equal(reloaded.getIncubator(),null);
  reloaded.setActiveProfile(a.profileId);
  assert.deepEqual(reloaded.getIncubator(),model);
});
test("time-energy allocation persists slot unlock and cannot repeat",()=>{
  const storage=new MemoryStorage(),store=createProfileStorage(storage);store.createProfile("A");
  const p=progress(2).map(x=>({...x,discovered:true,friendly:true,masterMedal:true,stage:5,energy:x.energy||0}));
  store.setRewardProgress(p);
  store.creditTimeEnergy(1,"incubator-test-energy");
  store.beginTimeEnergyAllocation("incubator-test",Date.now()+30000);
  store.lockTimeEnergyVehicle("incubator-test",0);
  const next=p.map(x=>({...x}));next[0].energy=1;
  const model=m.unlock(null,next,true);
  assert.equal(store.commitTimeEnergyAllocation("incubator-test",next,p[0],{incubator:model}),true);
  const fresh=createProfileStorage(storage);
  assert.equal(fresh.getTimeEnergy().balance,0);
  assert.equal(fresh.getRewardProgress()[0].energy,1);
  assert.equal(fresh.getIncubator().unlocked,1);
  assert.equal(fresh.commitTimeEnergyAllocation("incubator-test",next,p[0],{incubator:model}),false);
});

test("simultaneous completions retain slot order for pre-movie highlights",()=>{const q=m.qaScenario("incubator-growth");const r=m.distribute(q.state,q.progress,100);assert.deepEqual(r.rewards.map(x=>[x.incubatorSlot,x.vehicleIndex,x.kind]),[[0,1,"buddy"],[1,2,"fusion"],[2,3,"buddy"]]);assert.deepEqual(r.state.targets,[1,null,3]);assert.equal(r.progress[1].hatched,true);assert.equal(r.progress[2].fusionEnergy,300);assert.equal(r.progress[3].hatched,true);assert.deepEqual(q.state.targets,[1,2,3]);});

test("MQ-94 previous view, independent targets, legacy and stage change",()=>{const p=progress(3);p[0].energy=196;p[1].energy=198;let s=m.select(m.select(m.unlock(null,progress(5),true),0,0,p),1,1,p);s=m.remember(s,p);p[0].energy=199;p[1].hatched=true;p[1].fusionEnergy=2;assert.equal(m.previousEnergy(s,0,p[0]),196);assert.equal(m.previousEnergy(s,1,p[1]),0);assert.equal(m.previousEnergy(m.normalize({unlocked:1,targets:[0]}),0,p[0]),null);assert.equal(m.previousEnergy(m.remember(s,p),0,p[0]),null);assert.equal(m.previousEnergy(s,2,p[2]),null);});
test("MQ-94 view history persists without modifying reward data",()=>{const storage=new MemoryStorage(),store=createProfileStorage(storage);const a=store.createProfile("A");const p=progress(2);p[0].energy=196;const s=m.remember(m.select(m.unlock(null,p,true),0,0,p),p);store.commitRewardProgressWithPoints(p,{incubator:s});const fresh=createProfileStorage(storage);assert.equal(m.normalize(fresh.getIncubator()).seen[0].energy,196);fresh.createProfile("B");assert.equal(fresh.getIncubator(),null);fresh.setActiveProfile(a.profileId);assert.equal(m.normalize(fresh.getIncubator()).seen[0].energy,196);assert.equal(fresh.getRewardProgress()[0].energy,196);});
test("MQ-94 only unseen incubator energy appears, including across rounds",()=>{
  const p=progress(10);
  p[0]={egg:true,hatched:true,energy:200,fusionEnergy:0};
  const model=m.select(m.unlock(null,p,true),2,0,p);
  const learned=p.map(x=>({...x}));
  learned[0].fusionEnergy=22;
  const s=m.reconcile(model,p,learned);
  assert.equal(m.previousEnergy(s,0,learned[0]),null);
  const r=m.distribute(s,learned,10);
  assert.equal(r.progress[0].fusionEnergy,25);
  assert.equal(m.previousEnergy(r.state,0,r.progress[0]),22);
  const charged=r.progress.map(x=>({...x}));
  charged[0].fusionEnergy+=5;
  const next=m.reconcile(r.state,r.progress,charged);
  assert.equal(m.previousEnergy(next,0,charged[0]),27);
  assert.equal(m.previousEnergy(m.remember(next,charged),0,charged[0]),null);
});

// MQ-145：乗り物の台数が変わっても、インキュベーターの保存内容を失わない。
const eggs=(count,length)=>Array.from({length},(_,i)=>i<count?{egg:true,energy:0}:{});
test("MQ-145 20台の保存は、これまでと同じ形で読める",()=>{
  const p=progress(10);p[3].energy=150;
  let s=m.unlock(null,p,true);
  s=m.remember(m.select(m.select(m.select(s,0,0,p),1,19,p),2,3,p),p);
  assert.deepEqual(s.targets,[0,null,3]);
  s=m.select(s,1,9,p);
  const saved=JSON.parse(JSON.stringify(s));
  assert.deepEqual(m.normalize(saved),saved);
  assert.deepEqual(m.reconcile(saved,p,p).targets,[0,9,3]);
  assert.deepEqual(m.normalize({unlocked:3,announced:3,targets:[19,0,5],seen:{"0":{hatched:false,energy:200},"19":{hatched:true,energy:300}}}),
    {unlocked:3,announced:3,targets:[19,0,5],seen:{"0":{hatched:false,energy:200},"19":{hatched:true,energy:300}}});
  for(const key of ["incubator-key","incubator-blue","incubator-purple","incubator-gold","incubator-all","incubator-growth"]){
    const q=m.qaScenario(key);assert.equal(q.progress.length,20);assert.deepEqual(m.normalize(q.state),q.state);
  }
});
test("MQ-145 20番以降の乗り物も、セットと表示の記録を読める",()=>{
  const s=m.normalize({unlocked:3,announced:3,targets:[20,999,57],seen:{"20":{hatched:false,energy:120},"199":{hatched:true,energy:300},"999":{hatched:false,energy:0}}});
  assert.deepEqual(s.targets,[20,999,57]);
  assert.deepEqual(s.seen,{"20":{hatched:false,energy:120},"199":{hatched:true,energy:300},"999":{hatched:false,energy:0}});
});
test("MQ-145 形の壊れた番号は、これまでどおり受け付けない",()=>{
  for(const bad of [-1,1.5,1000,5000,"3","20",null,undefined,NaN,Infinity,true,{},[2]]){
    assert.deepEqual(m.normalize({unlocked:3,targets:[bad,4,bad]}).targets,[null,4,null],String(bad));
  }
  assert.deepEqual(m.normalize({unlocked:3,targets:[25,25,25]}).targets,[25,null,null]);
  assert.deepEqual(m.normalize({unlocked:1,targets:[25,26,27]}).targets,[25,null,null]);
  const ok={hatched:false,energy:10};
  const seen=m.normalize({unlocked:3,seen:{"-1":ok,"1.5":ok,"1000":ok,"01":ok,"020":ok,"abc":ok,"":ok,"1e2":ok," 5":ok,
    "21":{hatched:"yes",energy:10},"22":{hatched:false,energy:201},"23":{hatched:true,energy:301},"24":{hatched:false,energy:-1},"25":{hatched:false,energy:1.5},"26":null,"27":ok}}).seen;
  assert.deepEqual(seen,{"27":ok});
});
test("MQ-145 乗り物が21台に増えても、以前のセットは残り、21台目もセットして育てられる",()=>{
  const storage=new MemoryStorage(),store=createProfileStorage(storage);store.createProfile("A");
  const old=progress(10);old[2].energy=40;
  const before=m.remember(m.select(m.select(m.unlock(null,old,true),0,2,old),1,5,old),old);
  store.commitRewardProgressWithPoints(old,{incubator:before});
  // 21台の版で開く。21台目はまだ出会っていない。
  const grown=[...createProfileStorage(storage).getRewardProgress(),{}];
  assert.deepEqual(m.normalize(createProfileStorage(storage).getIncubator()),before);
  assert.deepEqual(m.reconcile(before,grown,grown).targets,[2,5,null]);
  grown[20]={egg:true,energy:190};
  let s=m.select(before,2,20,grown);
  assert.deepEqual(s.targets,[2,5,20]);
  const r=m.distribute(s,grown,100);
  assert.equal(r.progress[20].energy,200);assert.equal(r.progress[20].hatched,true);
  assert.deepEqual(r.rewards.map(x=>[x.vehicleIndex,x.kind,x.incubatorSlot]),[[20,"buddy",2]]);
  store.commitRewardProgressWithPoints(r.progress,{incubator:m.remember(r.state,r.progress)});
  const fresh=createProfileStorage(storage);
  const loaded=m.normalize(fresh.getIncubator());
  assert.deepEqual(loaded.targets,[2,5,20]);
  assert.deepEqual(loaded.seen["20"],{hatched:true,energy:0});
  assert.equal(fresh.getRewardProgress()[20].hatched,true);
});
test("MQ-145 23台の版の保存を20台の版で開いて遊んでも、知らない乗り物のセットと記録は失われない",()=>{
  const storage=new MemoryStorage(),store=createProfileStorage(storage);store.createProfile("A");
  const full=eggs(10,23).map(x=>({discovered:true,friendly:true,masterMedal:true,stage:5,energy:0,...x}));
  full[21]={...full[21],egg:true,energy:150};full[22]={...full[22],egg:true,hatched:true,energy:200,fusionEnergy:40};
  let newer=m.select(m.select(m.select(m.unlock(null,full,true),0,21,full),1,3,full),2,22,full);
  newer=m.remember(newer,full);
  assert.deepEqual(newer.targets,[21,3,22]);
  store.commitRewardProgressWithPoints(full,{incubator:newer});
  const unknownSeen={"21":{hatched:false,energy:150},"22":{hatched:true,energy:40}};

  // 20台の版。育成状況は20台分だけを見る。
  const old=createProfileStorage(storage);
  const p=old.getRewardProgress().slice(0,20);
  let s=m.normalize(old.getIncubator());
  assert.deepEqual(s,newer);
  // 問題プレイ：知っている乗り物だけが育ち、知らない乗り物は読まず、変えない。
  const learned=p.map(x=>({...x}));learned[0].energy=30;
  s=m.reconcile(s,p,learned);
  const r=m.distribute(s,learned,100);
  assert.deepEqual(r.state.targets,[21,3,22]);
  assert.equal(r.progress.length,20);
  assert.equal(r.progress[3].energy,20);
  assert.deepEqual(r.rewards,[]);
  s=m.remember(m.unlock(r.state,r.progress,true),r.progress);
  old.commitRewardProgressWithPoints(r.progress,{incubator:s});
  // セットの入れ替え：ほかの装置の、知らない乗り物はそのまま。
  s=m.select(m.normalize(old.getIncubator()),1,4,r.progress);
  old.setIncubator(s);
  // タイムエナジーの確定。
  old.creditTimeEnergy(5,"mq145-incubator");
  old.beginTimeEnergyAllocation("mq145-incubator",Date.now()+30000);
  old.lockTimeEnergyVehicle("mq145-incubator",4);
  const charged=r.progress.map(x=>({...x}));charged[4].energy+=5;
  s=m.unlock(m.reconcile(m.normalize(old.getIncubator()),r.progress,charged),charged,true);
  assert.equal(old.commitTimeEnergyAllocation("mq145-incubator",charged,r.progress[4],{incubator:s}),true);

  // 23台の版に戻る。
  const back=createProfileStorage(storage);
  const saved=m.normalize(back.getIncubator());
  assert.deepEqual(saved.targets,[21,4,22]);
  assert.deepEqual(saved.seen["21"],unknownSeen["21"]);
  assert.deepEqual(saved.seen["22"],unknownSeen["22"]);
  const all=back.getRewardProgress();
  assert.equal(all.length,23);
  assert.deepEqual(all.slice(20),full.slice(20));
  const again=m.distribute(m.reconcile(saved,all,all),all,100);
  assert.equal(again.progress[21].energy,160);
  assert.equal(again.progress[22].fusionEnergy,70);
  assert.equal(m.previousEnergy(again.state,21,again.progress[21]),150);
});
test("MQ-145 この版が知っている乗り物が育成できなくなったら、これまでどおり装置から外す",()=>{
  const p=progress(3);
  const s=m.select(m.select(m.unlock(null,progress(5),true),0,0,p),1,1,p);
  const next=p.map(x=>({...x}));next[0]={};next[1]={egg:true,hatched:true,fusionEnergy:300};
  assert.deepEqual(m.reconcile(s,p,next).targets,[null,null,null]);
  assert.deepEqual(m.distribute(s,next,100).state.targets,[null,null,null]);
  // 知らない乗り物は選べない。
  assert.deepEqual(m.select(s,0,25,p).targets,s.targets);
});
