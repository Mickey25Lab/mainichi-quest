// MQ-220：2つのワールドの育成の記録を、混ざらず、消えずに保存する。実在の子どもの記録は使わない。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createProfileStorage, keys, WORLDS, WORLD_FIELDS, WORLD_PROGRESS_FIELDS } = require("../dist/scripts/profile-storage.js");

const TODAY = "2027-01-02";
function device(seed = null) {
  const map = new Map(seed ? [...seed.map] : []);
  const storage = { map, getItem:(key) => map.get(key) ?? null, setItem:(key, value) => map.set(key, String(value)), removeItem:(key) => map.delete(key) };
  let time = 0, id = 0;
  const open = (world) => {
    const store = createProfileStorage(storage, { now:() => new Date(Date.UTC(2027, 0, 2, 0, 0, time++)), randomUUID:() => `child-${++id}` });
    if (world) store.setWorld(world);
    return store;
  };
  return { storage, open, text:() => map.get(keys.profiles), saved:(index = 0) => JSON.parse(map.get(keys.profiles)).profiles[index] };
}
const list = (length, met, energy = 7) => Array.from({ length }, (_, index) => ({ discovered:index < met, friendship:index < met ? 5 : 0, friendly:index < met, stage:index < met ? 3 : 1, energy:index < met ? energy : 0, masterMedal:false }));
// 育成の記録を、画面と同じ部品の呼び方でひととおり書く。
function grow(store, length, met) {
  store.initializePointLedger(store.getRewardProgress() ?? list(length, 0));
  store.commitRewardProgressWithPoints(list(length, met), { incubator:{ unlocked:met } });
  store.setCollectionStages(list(length, met).map((item) => item.stage));
  store.setRecentVehicles([met - 1]);
  store.appendAcquisitionHistory({ vehicleId:`v-${length}-${met}`, acquisitionType:"vehicle", mode:"normal" });
  store.creditTimeEnergy(met, `e-${length}-${met}`);
  store.setLevelAcknowledged(1);
  store.awardEnergyCapsulesThroughLevel(1 + met);
  store.setCollectionCategorySeen(["vehicle"]);
  store.setCollectionManualOrder("vehicle", { order:[met, 0], sequence:met });
  store.setCollectionSceneOrder({ vehicle:[met] });
}
const read = (store) => ({
  progress:store.getRewardProgress(), stages:store.getCollectionStages(), recent:store.getRecentVehicles(), history:store.getAcquisitionHistory(), ledger:store.getPointLedger(),
  time:store.getTimeEnergy(), level:store.getLevelAcknowledged(), capsules:store.getEnergyCapsuleCount(), incubator:store.getIncubator(),
  seen:store.getCollectionCategorySeen(), manual:store.getCollectionManualOrder(), scene:store.getCollectionSceneOrder()
});

test("ワールドを選ばないアプリでは、何も変わらない：入れ物を作らず、読むものも書くものもロボットワールドの記録", () => {
  const d = device(), store = d.open();
  store.createProfile("そら");
  assert.equal(store.getWorld(), "robot");
  grow(store, 23, 4);
  assert.equal("worlds" in d.saved(), false);
  assert.equal(d.saved().progress.rewardProgressPhase1.length, 23);
  assert.throws(() => store.setWorld("moon"), /unknown world/);
  assert.equal(store.getWorld(), "robot");
});

test("プリンセスワールドは空から始まり、どちらで遊んでも、もう片方は1文字も変わらない", () => {
  const d = device(), robot = d.open(), princess = d.open("princess");
  robot.createProfile("そら");
  grow(robot, 23, 4);
  const robotBefore = read(robot), savedBefore = d.saved();
  const empty = read(princess);
  assert.deepEqual([empty.progress, empty.stages, empty.recent, empty.history, empty.ledger, empty.level, empty.capsules, empty.incubator], [null, null, [], [], null, null, 0, null]);
  assert.deepEqual(empty.time, { balance:0, allocation:null, completed:[] });
  grow(princess, 20, 2);
  assert.deepEqual(read(robot), robotBefore);
  const { worlds, updatedAt, ...rest } = d.saved(), { updatedAt:_, ...restBefore } = savedBefore;
  assert.equal(JSON.stringify(rest), JSON.stringify(restBefore), "前からの場所は、並びも中身も変わらない");
  assert.deepEqual(Object.keys(worlds), ["princess"]);
  const princessBefore = read(princess);
  assert.equal(princessBefore.progress.length, 20);
  assert.deepEqual([princessBefore.capsules, princessBefore.recent], [2, [1]]);
  grow(robot, 23, 6);
  assert.deepEqual(read(princess), princessBefore);
  // 開き直しても同じ。
  assert.deepEqual(read(d.open("princess")), princessBefore);
  assert.equal(read(d.open()).progress.filter((item) => item.discovered).length, 6);
});

test("エネルギーの割り当て・カプセル・ボーナスも、遊んでいるワールドの記録だけを変える", () => {
  const d = device(), robot = d.open(), princess = d.open("princess");
  robot.createProfile("そら");
  grow(robot, 23, 3); grow(princess, 20, 3);
  const before = read(robot);
  princess.beginTimeEnergyAllocation("a", 9e12);
  princess.lockTimeEnergyVehicle("a", 1);
  const next = princess.getRewardProgress(), points = princess.getPointLedger().total;
  next[1].energy += 3;
  assert.equal(princess.commitTimeEnergyAllocation("a", next), true);
  assert.equal(princess.consumeEnergyCapsule(), true);
  princess.commitRewardProgressWithPoints(next, { questBonusClaimDate:TODAY });
  assert.deepEqual([princess.getPointLedger().total - points, princess.getTimeEnergy().balance, princess.getEnergyCapsuleCount()], [3, 0, 2]);
  assert.deepEqual(read(robot), before);
  // 毎日のボーナスは、2つのワールドで1日1回。
  assert.equal(robot.getQuestBonusClaimDate(), TODAY);
  assert.throws(() => robot.commitRewardProgressWithPoints(before.progress, { questBonusClaimDate:TODAY }), /already claimed/);
  assert.deepEqual(read(robot), before);
});

test("学習・今日のクエスト・おうちクエスト・クリスタルの光は共通。合体の記録だけはワールドごと", () => {
  const d = device(), robot = d.open(), princess = d.open("princess");
  const id = robot.createProfile("そら").profileId;
  princess.setDailyMission({ date:TODAY, completedCounts:{ normal:1 } });
  princess.setBestTime(5000);
  princess.setProfileLearningSettings(id, { enabledModes:{ normal:true }, dailyTargetCounts:{ normal:2 }, freePlayEnabled:true });
  princess.setTopCollectionLastUsedJst(TODAY);
  princess.updateHomeQuests(id, () => ({ state:{ on:true } }));
  princess.setFusionLab({ invited:true, lights:3, lastLightDate:TODAY });
  assert.equal("worlds" in d.saved(), false, "共通の記録だけでは、入れ物を作らない");
  assert.deepEqual([robot.getDailyMission().completedCounts, robot.getBestTime(), robot.getProfileLearningSettings(id).freePlayEnabled, robot.getTopCollectionLastUsedJst(), robot.getHomeQuests(id)],
    [{ normal:1 }, 5000, true, TODAY, { on:true }]);
  // ロボットで光らせた続きが、プリンセスで光る。
  assert.deepEqual(robot.getFusionLab(), { invited:true, lights:3, lastLightDate:TODAY });
  robot.setFusionLab({ ...robot.getFusionLab(), lights:7 });
  princess.setFusionLab({ ...princess.getFusionLab(), lights:0, lastLightDate:null, fusions:[{ main:"01", sub:"02", date:TODAY }] });
  assert.deepEqual(robot.getFusionLab(), { invited:true, lights:0, lastLightDate:null });
  robot.setFusionLab({ ...robot.getFusionLab(), fusions:[{ main:"08", sub:"09", date:TODAY }] });
  assert.equal(princess.getFusionLab().fusions[0].main, "01");
  assert.equal(robot.getFusionLab().fusions[0].main, "08");
  // 合体研究所の記録を空にしても、もう片方の合体の記録は残る。
  princess.setFusionLab(null);
  assert.equal(robot.getFusionLab().fusions[0].main, "08");
});

test("きょうだいの記録と、プリンセスワールドの知らない項目は変えない", () => {
  const d = device(), robot = d.open(), princess = d.open("princess");
  const sora = robot.createProfile("そら").profileId;
  robot.createProfile("うみ");
  grow(robot, 23, 5);
  robot.setActiveProfile(sora);
  grow(princess, 20, 2);
  const registry = JSON.parse(d.text());
  registry.profiles[0].worlds.princess.future = { a:1 };
  registry.profiles[0].worlds.princess.progress.futureProgress = [1];
  registry.profiles[0].worlds.moon = { pointLedger:{ total:5 } };
  d.storage.setItem(keys.profiles, JSON.stringify(registry));
  const sister = JSON.stringify(d.saved(1));
  princess.setRecentVehicles([3]);
  robot.setRecentVehicles([4]);
  const { princess:own, moon } = d.saved().worlds;
  assert.deepEqual([own.future, own.progress.futureProgress, own.progress.recentVehicles, moon], [{ a:1 }, [1], [3], { pointLedger:{ total:5 } }]);
  assert.equal(JSON.stringify(d.saved(1)), sister);
});

test("保存に失敗したら、どちらのワールドも前のまま", () => {
  const d = device(), robot = d.open(), princess = d.open("princess");
  robot.createProfile("そら");
  grow(robot, 23, 2); grow(princess, 20, 2);
  const before = d.text(), setItem = d.storage.setItem, warn = console.warn;
  d.storage.setItem = () => { throw new Error("full"); };
  console.warn = () => {};
  try { assert.throws(() => princess.commitRewardProgressWithPoints(list(20, 9)), /full/); } finally { d.storage.setItem = setItem; console.warn = warn; }
  assert.equal(d.text(), before);
});

// 前の版（この変更より前の profile-storage.js）に戻しても、両方の記録が残る。前の版は worlds を「知らない項目」として残す（MQ-151）。
test("ワールドを知らない読み書き（前の版と同じ扱い）でも、プリンセスの記録は残る", () => {
  const d = device(), robot = d.open(), princess = d.open("princess");
  robot.createProfile("そら");
  grow(robot, 23, 2); grow(princess, 20, 2);
  const own = JSON.stringify(d.saved().worlds);
  grow(robot, 23, 8);
  robot.putProfile(robot.listProfiles()[0]);
  assert.equal(JSON.stringify(d.saved().worlds), own);
});

test("育成の項目を増やしたら、ワールドごとか共通かを決める", () => {
  const d = device();
  d.open().createProfile("そら");
  const shared = ["profileId", "displayName", "createdAt", "updatedAt", "progress", "bestRecords", "enabledModes", "energyMultipliers", "dailyTargetCounts", "freePlayEnabled", "freePlayEnergyMode"];
  const sharedProgress = ["topCollectionLastUsedJst", "openingMovieLastPlayedJst", "collectionGuideLastShownJst", "capsulePowerUpShownJst", "vehicleNewsShownJst", "dailyMission", "questBonusClaimDate", "legacyHistory", "legacyRanking", "fusionLab", "homeQuests"];
  const source = fs.readFileSync(path.join(__dirname, "../dist/scripts/profile-storage.js"), "utf8");
  const normalize = source.slice(source.indexOf("function normalizeProfile("), source.indexOf("const ROBOT_WORLD"));
  const named = (pattern) => [...normalize.matchAll(pattern)].map((match) => match[1]);
  const top = new Set([...Object.keys(d.saved()), ...named(/\bprofile\.(\w+)\b(?!\()/g)]), progress = new Set([...Object.keys(d.saved().progress), ...named(/\bprofile\.progress\.(\w+)/g)]);
  const undecided = (names, ...lists) => [...names].filter((name) => lists.flat().filter((item) => item === name).length !== 1);
  assert.deepEqual(undecided(top, shared, WORLD_FIELDS), [], "profile-storage.js の WORLD_FIELDS か、このテストの shared に足す");
  assert.deepEqual(undecided(progress, sharedProgress, WORLD_PROGRESS_FIELDS), [], "WORLD_PROGRESS_FIELDS か、このテストの sharedProgress に足す");
  assert.deepEqual([...WORLDS], ["robot", "princess"]);
});
