const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { createProfileStorage } = require("../dist/scripts/profile-storage.js");
const source = readFileSync(require.resolve("../dist/app.js"), "utf8");
function section(start, end) {
  const offset = source.indexOf(start);
  assert.ok(offset >= 0 && source.indexOf(end, offset) > offset);
  return source.slice(offset, source.indexOf(end, offset));
}
const { normalizeVehicleProgress, chargeMedalOrEgg, activeEnergy, requiredEnergyForProgress, isFused, isBeastEnergyFull, seedLegacyBeastEnergy } =
  Function(section("function emptyVehicleProgress()", "function loadRewardProgress()") +
    section("const energyRequirementsByStage =", "function energyStageForRequired") +
    section("function chargeMedalOrEgg(", "function eggReward(") +
    "return { normalizeVehicleProgress, chargeMedalOrEgg, activeEnergy, requiredEnergyForProgress, isFused, isBeastEnergyFull, seedLegacyBeastEnergy };")();
const egg = { discovered:true, friendship:5, friendly:true, stage:5, energy:199, masterMedal:true, egg:true };
test("hatch starts a separate empty 300 gauge; crossing once discards overflow", () => {
  const p = {...egg};
  assert.equal(chargeMedalOrEgg(p,8).hatched,true);
  assert.equal(p.energy,200);
  assert.equal(activeEnergy(p),0);
  assert.equal(requiredEnergyForProgress(p),300);
  assert.deepEqual(normalizeVehicleProgress(p),p);
  for (const n of [295,299]) {
    const next = {...p};
    assert.equal(chargeMedalOrEgg(next,n).fused,false);
    const restored = normalizeVehicleProgress(next);
    assert.equal(activeEnergy(restored),n);
    assert.equal(chargeMedalOrEgg(restored,n===295 ? 8 : 1).fused,true);
    assert.equal(restored.fusionEnergy,300);
    assert.equal(activeEnergy(restored),0);
    assert.equal(requiredEnergyForProgress(restored),1000);
    assert.deepEqual(normalizeVehicleProgress(restored),restored);
    assert.ok(isFused(normalizeVehicleProgress(restored)));
    assert.equal(chargeMedalOrEgg(restored,12).fused,false);
    assert.equal(activeEnergy(restored),12);
    assert.equal(restored.fusionEnergy,300);
    assert.equal(restored.energy,200);
  }
});
const beast = { ...egg, energy:200, hatched:true, fusionEnergy:300 };
test("MQ-131: Beast energy grows to 1000, survives reload, and stops there without evolving", () => {
  let p = normalizeVehicleProgress({...beast,beastEnergy:990});
  assert.equal(isBeastEnergyFull(p),false);
  const gain = chargeMedalOrEgg(p,15);
  assert.deepEqual([gain.fused,gain.hatched,gain.acquired,gain.appliedEnergy,gain.required],[false,false,false,1000,1000]);
  p = normalizeVehicleProgress(p);
  assert.equal(activeEnergy(p),1000);
  assert.ok(isBeastEnergyFull(p) && isFused(p));
  chargeMedalOrEgg(p,50);
  assert.equal(activeEnergy(p),1000);
  // A buddy can never carry Beast energy.
  assert.equal(normalizeVehicleProgress({...beast,fusionEnergy:299,beastEnergy:500}).beastEnergy,undefined);
});
test("MQ-131: the legacy delivery-truck Beast is seeded to 13 exactly once", () => {
  const make = truck => Array.from({length:20},(_,i)=>normalizeVehicleProgress(i===3 ? truck : i===7 ? beast : egg));
  const p = make(beast), others = JSON.stringify(p.filter((_,i)=>i!==3));
  assert.equal(seedLegacyBeastEnergy(p),true);
  assert.deepEqual([activeEnergy(p[3]),requiredEnergyForProgress(p[3]),p[3].fusionEnergy],[13,1000,300]);
  assert.equal(JSON.stringify(p.filter((_,i)=>i!==3)),others);
  chargeMedalOrEgg(p[3],15);
  const reloaded = p.map(normalizeVehicleProgress);
  assert.equal(seedLegacyBeastEnergy(reloaded),false);
  assert.equal(activeEnergy(reloaded[3]),28);
  for (const truck of [{...beast,fusionEnergy:299},{...beast,beastEnergy:0},egg,null]) {
    const q = make(truck), before = JSON.stringify(q);
    assert.equal(seedLegacyBeastEnergy(q),false);
    assert.equal(JSON.stringify(q),before);
  }
  assert.match(source,/!qaProgressModeEnabled\(\) && seedLegacyBeastEnergy\(state\.rewardProgress\)\) profileStore\.setRewardProgress/);
});
test("MQ-131: Beast energy counts as points and a fused vehicle leaves the incubator at 0/1000", () => {
  const s = createProfileStorage({ getItem:()=>null, setItem(){}, removeItem(){} });
  assert.equal(s.calculateVehiclePointValue({...beast,beastEnergy:13})-s.calculateVehiclePointValue(beast),13);
  const I = require("../dist/scripts/incubator.js");
  const p = Array.from({length:20},()=>({...beast,fusionEnergy:299}));
  const result = I.distribute({unlocked:1,targets:[3]},p,10);
  assert.equal(result.rewards[0].kind,"fusion");
  assert.equal(activeEnergy(result.progress[3]),0);
  assert.equal(result.state.targets[0],null);
});
test("existing buddy retains egg points and gains fusion points only once, per profile", () => {
  const data = new Map();
  const memory = { getItem:k=>data.get(k)??null, setItem:(k,v)=>data.set(k,String(v)), removeItem:k=>data.delete(k) };
  const s = createProfileStorage(memory);
  s.createProfile("A");
  const p = {...egg,energy:200,hatched:true};
  s.setRewardProgress([p]);
  const baseline = s.initializePointLedger([p]).total;
  chargeMedalOrEgg(p,310);
  for (let i=0;i<2;i++) assert.equal(s.commitRewardProgressWithPoints([p]).total,baseline+300);
  assert.ok(isFused(createProfileStorage(memory).getRewardProgress()[0]));
  s.createProfile("B");
  assert.equal(s.getRewardProgress(),null);
});
test("295 + 8 time allocation commits once and retains the other 19 vehicles", () => {
  const data = new Map();
  const s = createProfileStorage({ getItem:k=>data.get(k)??null, setItem:(k,v)=>data.set(k,String(v)), removeItem:k=>data.delete(k) });
  s.createProfile("A");
  const before = Array.from({length:20},()=>({...egg,energy:200,hatched:true,fusionEnergy:295}));
  s.setRewardProgress(before);
  const baseline = s.initializePointLedger(before).total;
  s.creditTimeEnergy(8,"bonus");
  s.beginTimeEnergyAllocation("fusion",Date.now()+30000);
  const locked = s.lockTimeEnergyVehicle("fusion",0);
  const next = before.map(normalizeVehicleProgress);
  assert.ok(chargeMedalOrEgg(next[0],locked.amount).fused);
  assert.ok(s.commitTimeEnergyAllocation("fusion",next,before[0]));
  assert.equal(s.commitTimeEnergyAllocation("fusion",next,before[0]),false);
  assert.deepEqual(s.getRewardProgress().slice(1),before.slice(1));
  assert.equal(s.getPointLedger().total,baseline+5);
  assert.equal(s.getTimeEnergy().balance,0);
});

test("QA and rewards use the same Canvas animation and four existing images for every stable ID", async () => {
  const window = { MQProfileStorage: { createProfileStorage: () => ({}) } };
  Function("window", readFileSync(require.resolve("../dist/scripts/buddy-hatch.js"), "utf8"))(window);
  const calls = [];
  window.BeastFusion = { play: config => calls.push(config) };
  const { playFusion, order } = Function("window", `
    const $=()=>null, audioContext=()=>{}, decodeAudio=()=>{},
      stopBackgroundMusic=()=>{}, startBackgroundMusic=()=>{};
    ${section("const rarityConfig =", "  const collectionDisplayOrder")}
  ` +
    source.match(/const collectionDisplayOrder = .*;/)[0] +
    section("function vehicleRarityBadge", "function setupTimeEnergyQaControls") +
    section("function beastPath", "function energyStageForProgress") +
    section("function equippedSuperRobotArtworkPath", "function eggArtworkPath") +
    "return { playFusion, order:collectionDisplayOrder };")(window);
  assert.equal(new Set(order).size,20);
  for (const id of order) {
    await playFusion(id);
    const { urls, rarity } = calls.at(-1);
    assert.match(rarity.stars,/^★{1,4}$/);
    assert.equal(rarity.label,["ノーマル","スペシャル","レア","スーパーレア"][rarity.stars.length-1]);
    assert.equal(urls.length,4);
    for (const url of urls) {
      assert.ok(url.split("/").pop().startsWith(String(id+1).padStart(2,"0")+"_"));
      assert.ok(readFileSync(require.resolve("../dist/"+url)).length>0);
    }
  }
  assert.match(source,/playFusion\(Number\(picker.value\)\)/);
  assert.match(source,/playFusion\(vehicleIndex, keepLastPicture\)/);
});

test("MQ-125: every acquisition movie receives the rarity, drawn as two centred rows", () => {
  assert.match(source,/BuddyHatch\.play\([^\n]*vehicleRarityBadge\(vehicleIndex\)/);
  assert.match(source,/AcquisitionMovie\.play\(\{[^\n]*rarity:vehicleRarityBadge\(vehicleIndex\)/);
  const window = {};
  Function("window", readFileSync(require.resolve("../dist/scripts/rarity-badge.js"), "utf8"))(window);
  const texts = [];
  const c = new Proxy({}, { get:(o,k)=> k in o ? o[k]
    : k==="measureText" ? text=>({width:text.length*parseFloat(o.font.split(" ")[1])})
    : k==="fillText" ? (text,x,y)=>texts.push({text,x,y,align:o.textAlign}) : ()=>{} });
  for (const [label,stars] of [["ノーマル","★"],["スーパーレア","★★★★"]]) {
    texts.length = 0;
    window.RarityBadge.draw(c,{label,stars},10,20,100);
    const find = text => texts.find(item => item.text===text);
    assert.equal(find(label).x,find(stars).x);
    assert.equal(find(stars).align,"center");
    assert.ok(find(label).y < find(stars).y);
    assert.ok(find("レア度").y > find(label).y && find("レア度").y < find(stars).y);
  }
  texts.length = 0;
  window.RarityBadge.draw(c,undefined,0,0,100);
  assert.equal(texts.length,0);
});
