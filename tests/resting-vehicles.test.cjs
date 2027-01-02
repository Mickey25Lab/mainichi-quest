// MQ-62: three vehicles rest (sightseeing bus, watering truck, tank lorry). A child sees nothing of
// them, and everything raised on them stays in the save, ready for the day they come back.
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadGarage, friendVehicle, medalVehicle, buddyVehicle, beastVehicle, plain } = require("./garage-helper.cjs");
const { loadRewardFlow } = require("./reward-flow-helper.cjs");
const { createProfileStorage } = require("../dist/scripts/profile-storage.js");

const TANK = 11, WATERING = 12, SIGHTSEEING = 14, resting = [TANK, WATERING, SIGHTSEEING];
const memory = () => { const texts = {}; return { texts, getItem:(key) => texts[key] ?? null, setItem:(key, value) => { texts[key] = String(value); }, removeItem:(key) => { delete texts[key]; } }; };
// The save of a child who played the version with 20 vehicles: 20 entries, the three grown far.
function oldSave(change = {}) {
  const storage = memory(), store = createProfileStorage(storage);
  store.createProfile("テスト");
  const list = Array.from({ length:20 }, (_, index) => change[index] || friendVehicle(3, 5));
  Object.assign(list, { [TANK]:beastVehicle(123), [WATERING]:buddyVehicle(77), [SIGHTSEEING]:medalVehicle(41) });
  store.setRewardProgress(list);
  store.initializePointLedger(list);
  store.setIncubator({ unlocked:3, announced:3, seen:{ [WATERING]:{ hatched:true, energy:70 } }, targets:[WATERING, null, null] });
  store.setVehicleNewsShownJst(null);
  return { storage:storage.texts, list, points:store.getPointLedger().total };
}
const kept = (list) => resting.map((index) => list[index]);

test("the garage shows the 20 vehicles of today, and no page, count or arrow leads to a resting one", async () => {
  const { storage, list } = oldSave({ 0:medalVehicle(3), 1:beastVehicle(5) });
  await loadGarage({ storage, entries:["moveVehicleDetail", "capsuleEligibleIndexes", "englishTalkFriends"], spies:["renderVehicleDetail"] }, async (garage) => {
    const cards = garage.document.querySelectorAll("#collection-grid .collection-card").map((card) => garage.vehicles[Number(card.dataset.vehicle)].nameJa);
    assert.deepEqual(cards, ["パトカー", "消防車", "救急車", "ごみ収集車", "宅配車", "白バイ", "幼稚園バス", "レッカー車", "タクシー", "郵便車",
      "ミキサー車", "ショベルカー", "ブルドーザー", "クレーン車", "ロードローラー", "フォーミュラカー", "レーシングバイク", "スノーモービル", "ヘリコプター", "ジェット機"]);
    assert.equal(garage.el("medal-count").textContent, "2 / 20", "the medal of a resting vehicle is not counted");
    for (const category of garage.tabs().filter((name) => name !== "summary")) {
      garage.tab(category);
      const seen = [];
      for (let page = 0; page < Math.max(1, garage.pages().count); page += 1) { seen.push(...garage.order()); if (garage.pages().count > 1) await garage.swipe(900, 500); }
      assert.deepEqual(seen.filter((index) => resting.includes(index)), [], category);
      assert.ok(seen.length, category);
    }
    assert.ok([20, 21, 22].every((index) => !garage.state.rewardProgress[index].discovered), "the new ones have not been met");
    assert.ok(garage.get("capsuleEligibleIndexes")().every((index) => !resting.includes(index)));
    assert.ok(garage.get("englishTalkFriends")().every((file) => !/\/1[235]_/.test(file)));
    // Once round with the arrow of the vehicle page.
    garage.state.detailVehicleIndex = 0;
    const round = Array.from({ length:20 }, () => { garage.get("moveVehicleDetail")(1); return garage.state.detailVehicleIndex; });
    assert.deepEqual([new Set(round).size, round.at(-1), round.some((index) => resting.includes(index))], [20, 0, false]);
    garage.get("moveVehicleDetail")(-1);
    assert.equal(garage.state.detailVehicleIndex, 19);
    assert.deepEqual(kept(garage.onDisk().progress), kept(list), "looking changes nothing");
  });
});

test("a page whose only owner rests is not offered", async () => {
  const { storage } = oldSave();
  await loadGarage({ storage }, (garage) => assert.deepEqual(garage.tabs(), ["summary", "vehicle", "robot"]));
});

test("rounds, and putting vehicles in order by hand, leave the record, the points and the place of the resting ones as they were", async () => {
  const { storage, list, points } = oldSave();
  let after = null;
  await loadRewardFlow({ storage }, async (flow) => {
    for (let round = 0; round < 3; round += 1) {
      await flow.round({ vehicle:round, questions:1 });
      flow.answer();
      await flow.passUntil(() => flow.state.phase === "result", 8000, "the end of the round");
      await flow.pass(300);
      flow.get("endToModeSelect")();
      await flow.pass(300);
    }
    const saved = flow.onDisk();
    assert.equal(saved.progress.length, 23);
    assert.deepEqual(kept(saved.progress), kept(list));
    assert.ok(saved.points > points, "points only grow");
    assert.ok(saved.progress.slice(0, 20).every((entry, index) => resting.includes(index) || entry.energy >= list[index].energy));
    after = flow.storedTexts();
  });
  await loadGarage({ storage:after, before:(garage) => garage.store.setCollectionManualOrder("vehicle", { order:[...Array(20).keys()], sequence:0 }) }, async (garage) => {
    garage.tab("vehicle");
    const [held, target] = [garage.order()[0], garage.order()[4]];
    garage.touch("pointerdown", { vehicle:held });
    await garage.pass(450);
    garage.touch("pointerup", { vehicle:target });
    const order = garage.store.getCollectionManualOrder().vehicle.order;
    assert.deepEqual([order.length, order.filter((index) => resting.includes(index))], [20, resting]);
    assert.deepEqual(kept(garage.onDisk().progress), kept(list));
  });
});

test("an incubator that held a resting buddy is free for another one, and the buddy keeps its energy", async () => {
  const { storage, list } = oldSave({ 2:buddyVehicle(10) });
  await loadRewardFlow({ storage, entries:["incubatorState"] }, (flow) => {
    const model = plain(flow.get("incubatorState")());
    assert.deepEqual([model.unlocked, model.targets], [3, [null, null, null]]);
    assert.deepEqual(model.seen[WATERING], { hatched:true, energy:70 });
    assert.deepEqual(kept(flow.onDisk().progress), kept(list));
  });
});

test("a child who has met only resting vehicles can still receive a bonus", async () => {
  const none = { discovered:false, friendship:0, friendly:false, stage:1, energy:0, masterMedal:false };
  const { storage, list } = oldSave(Object.fromEntries(Array.from({ length:20 }, (_, index) => [index, none])));
  await loadRewardFlow({ storage, entries:["seedPatrolCarForPhonicsRewardIfNeeded", "randomPhonicsRewardVehicleIndex"] }, (flow) => {
    flow.get("seedPatrolCarForPhonicsRewardIfNeeded")();
    assert.equal(flow.state.rewardProgress[0].discovered, true);
    assert.equal(flow.get("randomPhonicsRewardVehicleIndex")(), 0);
    assert.deepEqual(kept(flow.onDisk().progress), kept(list));
  });
});

test("the notice of the new vehicles is due once for a child from before, and never for a new one", () => {
  const { storage } = oldSave(), box = memory();
  Object.assign(box.texts, storage);
  const store = createProfileStorage(box), old = store.getActiveProfileId();
  assert.equal(store.getVehicleNewsShownJst(), null);
  const before = store.getActiveProfile().progress.rewardProgressPhase1;
  store.setVehicleNewsShownJst("2027-01-05");
  assert.deepEqual([createProfileStorage(box).getVehicleNewsShownJst(), createProfileStorage(box).getRewardProgress()], ["2027-01-05", before]);
  store.createProfile("あたらしい こ");
  assert.match(store.getVehicleNewsShownJst(), /^\d{4}-\d\d-\d\d$/);
  store.setActiveProfile(old);
  store.resetActiveProfileData();
  assert.ok(store.getVehicleNewsShownJst(), "after a fresh start there is nothing old to explain");
});
