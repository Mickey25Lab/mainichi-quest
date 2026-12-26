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
