const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { createProfileStorage } = require("../dist/scripts/profile-storage.js");
const { runApp, namesReachedFrom } = require("./app-runtime-helper.cjs");
const { loadGarage, newVehicle, medalVehicle, buddyVehicle, plain } = require("./garage-helper.cjs");
const growth = ["normalizeVehicleProgress", "chargeMedalOrEgg", "activeEnergy", "requiredEnergyForProgress", "isFused", "isBeastEnergyFull"];
const { normalizeVehicleProgress, chargeMedalOrEgg, activeEnergy, requiredEnergyForProgress, isFused, isBeastEnergyFull } =
  runApp({ take:namesReachedFrom(growth) }, (app) => Object.fromEntries(growth.map((name) => [name, (...args) => {
    // What the app answers is made of its own objects; compare it as plain data.
    const result = app.get(name)(...args);
    return result && typeof result === "object" ? plain(result) : result;
  }])));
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
test("MQ-131: saved Beast energy survives storage reload unchanged; an unsaved gauge starts at 0", async () => {
  const data = new Map();
  const memory = { getItem:k=>data.get(k)??null, setItem:(k,v)=>data.set(k,String(v)), removeItem:k=>data.delete(k) };
  const s = createProfileStorage(memory);
  s.createProfile("A");
  const p = Array.from({length:20},(_,i)=>normalizeVehicleProgress(i===3 ? {...beast,beastEnergy:13} : egg));
  chargeMedalOrEgg(p[3],15);
  s.setRewardProgress(p);
  const reloaded = createProfileStorage(memory).getRewardProgress().map(normalizeVehicleProgress);
  assert.deepEqual(reloaded,p);
  assert.deepEqual([activeEnergy(reloaded[3]),requiredEnergyForProgress(reloaded[3]),reloaded[3].fusionEnergy],[28,1000,300]);
  assert.equal(activeEnergy(normalizeVehicleProgress(beast)),0);
  // The app itself, too, opens such a record at 0 and writes nothing into it.
  await loadGarage({ saved:{ 0:buddyVehicle(300) } }, (garage) => {
    assert.equal(garage.card(0).querySelector(".collection-card-energy").getAttribute("aria-label"), "エネルギー 0 / 1000");
    assert.equal(garage.onDisk().progress[0].beastEnergy, undefined);
  });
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

// MQ-155 (step 7): the movies the app asks for. Each one is noted with what it was given, and ends at once.
function watchMovies(garage) {
  const calls = [];
  garage.window.BeastFusion = { play:async (asked) => { calls.push({ movie:"fusion", ...asked }); } };
  garage.window.BuddyHatch = { ...garage.window.BuddyHatch, play:async (index, name, eggPath, audioContext, decodeAudio, rarity, retainFrame) => { calls.push({ movie:"hatch", index, name, rarity, retainFrame }); } };
  return calls;
}
const rarityLabels = ["ノーマル","スペシャル","レア","スーパーレア"];
const rarityOf = (garage, index) => { const { rarityLabel:label, rarityStars:stars } = garage.vehicles[index]; return { label, stars }; };

test("QA and rewards use the same Canvas animation and four existing images for every stable ID", async () => {
  await loadGarage({ closed:true, entries:["playFusion", "setupTimeEnergyQaControls"] }, async (garage) => {
    const calls = watchMovies(garage), order = plain(garage.get("collectionDisplayOrder"));
    assert.equal(new Set(order).size,20);
    for (const id of order) {
      await garage.get("playFusion")(id);
      const { urls, rarity } = calls.at(-1);
      assert.match(rarity.stars,/^★{1,4}$/);
      assert.equal(rarity.label,rarityLabels[rarity.stars.length-1]);
      assert.equal(urls.length,4);
      for (const url of urls) {
        assert.ok(url.split("/").pop().startsWith(String(id+1).padStart(2,"0")+"_"));
        assert.ok(readFileSync(require.resolve("../dist/"+url)).length>0);
      }
    }
    // The developer's tool plays the vehicle that was picked, and only in the QA mode.
    calls.length = 0;
    garage.store.setActiveQaState({ qaEnabled:true });
    garage.get("setupTimeEnergyQaControls")();
    const made = (id) => garage.document.getElementById(id) || garage.created.find((element) => element.id === id);
    made("qa-fusion-vehicle").value = "7";
    const button = garage.created.find((element) => element.tagName === "BUTTON" && element.textContent.includes("ビースト合体"));
    button.click();
    assert.deepEqual(calls.map((call) => [call.movie, call.name]), [["fusion", garage.vehicles[7].nameJa]]);
    made("qa-scenarios").hidden = true;
    button.click();
    assert.equal(calls.length, 1);
  });
  // The last point of the buddy's gauge leads to the same movie, which hands over its last picture.
  await loadGarage({ saved:{ 4:buddyVehicle(299) }, closed:true }, async (garage) => {
    const calls = watchMovies(garage);
    await garage.round({ vehicle:4, questions:1 });
    garage.answer();
    await garage.passUntil(() => calls.length === 1, 5000, "the fusion");
    assert.deepEqual([calls[0].movie, calls[0].name, typeof calls[0].retainFrame], ["fusion", garage.vehicles[4].nameJa, "function"]);
  });
});

test("MQ-125: every acquisition movie receives the rarity, drawn as two centred rows", async () => {
  // The first vehicle of each rarity is found, hatches a buddy and becomes a beast.
  const { vehicles } = require("../dist/scripts/vehicle-master.js");
  const firsts = [...new Set(vehicles.map((vehicle) => vehicle.rarity))].map((rarity) => vehicles.find((vehicle) => vehicle.rarity === rarity).index);
  assert.equal(firsts.length, 4);
  for (const index of firsts) for (const [movie, before] of [["acquisition", newVehicle()], ["hatch", { ...medalVehicle(199), egg:true }], ["fusion", buddyVehicle(299)]]) {
    await loadGarage({ saved:{ [index]:before }, closed:true }, async (garage) => {
      const calls = watchMovies(garage);
      await garage.round({ vehicle:index, questions:1 });
      garage.answer();
      await garage.passUntil(() => calls.length + garage.movies.length === 1, 5000, movie);
      const [asked] = [...calls, ...garage.movies];
      assert.equal(asked.movie ?? "acquisition", movie);
      assert.deepEqual(plain(asked.rarity), rarityOf(garage, index), `${movie} of vehicle ${index}`);
    });
  }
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
