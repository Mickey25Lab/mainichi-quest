// MQ-145：乗り物の台数が変わっても、保存済みの育成データを失わない。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const profileStorage = require("../dist/scripts/profile-storage.js");
const { createProfileStorage, keys } = profileStorage;

const source = fs.readFileSync(path.join(__dirname, "../dist/app.js"), "utf8");
function slice(from, to) {
  const begin = source.indexOf(from);
  const end = source.indexOf(to, begin);
  assert.ok(begin >= 0 && end > begin, `app.js has ${from.trim()}`);
  return source.slice(begin, end);
}
const loadSource = slice("  function emptyVehicleProgress()", "  // Unfinished rounds modify only")
  + slice("  function syncCollectionFromRewardProgress()", "  function vehicleProgress(")
  + slice("  function loadCollection()", "  function saveCollection()");

class MemoryStorage {
  constructor() { this.items = new Map(); }
  getItem(key) { return this.items.has(key) ? this.items.get(key) : null; }
  setItem(key, value) { this.items.set(key, String(value)); }
  removeItem(key) { this.items.delete(key); }
}
const empty = () => ({ discovered:false, friendship:0, friendly:false, stage:1, energy:0, masterMedal:false });
// 1台ごとに違う、育成済みの架空データ。
const grown = (count) => Array.from({ length:count }, (_, i) => (i % 4 === 3 ? empty()
  : { discovered:true, friendship:5, friendly:true, stage:2 + (i % 4), energy:i + 1, masterMedal:false }));
const stagesOf = (progress) => progress.map((item) => (item.discovered ? item.stage - 1 : 0));

function savedProfile(progress, { withLedger = true } = {}) {
  const storage = new MemoryStorage();
  const store = createProfileStorage(storage);
  store.createProfile("tester");
  if (progress) {
    store.setRewardProgress(progress);
    store.setCollectionStages(stagesOf(progress));
    if (withLedger) store.initializePointLedger(progress);
  }
  return storage;
}
const raw = (storage) => JSON.parse(storage.getItem(keys.profiles)).profiles[0];

// app.js の読み込み処理を、実際の保存コードにつないで動かす。
function openApp(storage, vehicleCount) {
  const store = createProfileStorage(storage);
  const context = vm.createContext({
    vehicles: Array.from({ length:vehicleCount }, (_, i) => ({ stem:`v${i}` })),
    state: { rewardProgress: [], collection: [] },
    profileStore: store,
    window: { MQProfileStorage: profileStorage },
    incubatorPending: null,
    qaProgressModeEnabled: () => false,
    saveCollection() { store.setCollectionStages(context.state.collection); }
  });
  vm.runInContext(loadSource, context);
  vm.runInContext("loadRewardProgress()", context);
  return { store, state: context.state, run: (code) => vm.runInContext(code, context) };
}
const plain = (value) => JSON.parse(JSON.stringify(value));

test("20台の保存を20台の版で開くと、これまでどおり読めて、保存しても変わらない", () => {
  const progress = grown(20);
  const storage = savedProfile(progress);
  const before = storage.getItem(keys.profiles);
  const app = openApp(storage, 20);
  assert.deepEqual(plain(app.state.rewardProgress), progress);
  assert.deepEqual(plain(app.state.collection), stagesOf(progress));
  app.store.commitRewardProgressWithPoints(app.state.rewardProgress);
  assert.deepEqual(raw(storage).progress.rewardProgressPhase1, progress);
  assert.deepEqual(raw(storage).collection.stages, stagesOf(progress));
  assert.deepEqual(raw(storage).pointLedger, JSON.parse(before).profiles[0].pointLedger);
});

test("20台の保存を23台の版で開くと、20台はそのまま残り、増えた3台はまだ出会っていない状態になる", () => {
  const progress = grown(20);
  const storage = savedProfile(progress);
  const points = raw(storage).pointLedger.total;
  const app = openApp(storage, 23);
  assert.equal(app.state.rewardProgress.length, 23);
  assert.deepEqual(plain(app.state.rewardProgress.slice(0, 20)), progress);
  assert.deepEqual(plain(app.state.rewardProgress.slice(20)), [empty(), empty(), empty()]);
  // 読んだだけでは、育成データを書き換えない。
  assert.deepEqual(raw(storage).progress.rewardProgressPhase1, progress);

  app.store.commitRewardProgressWithPoints(app.state.rewardProgress);
  const saved = raw(storage);
  assert.deepEqual(saved.progress.rewardProgressPhase1.slice(0, 20), progress);
  assert.deepEqual(saved.progress.rewardProgressPhase1.slice(20), [empty(), empty(), empty()]);
  assert.deepEqual(saved.collection.stages, [...stagesOf(progress), 0, 0, 0]);
  assert.equal(saved.pointLedger.total, points, "増えた台数だけではポイントは変わらない");

  // 増えた乗り物を育てると、その分だけポイントが増える。
  const next = plain(app.state.rewardProgress);
  next[21] = { discovered:true, friendship:0, friendly:false, stage:2, energy:0, masterMedal:false };
  app.store.commitRewardProgressWithPoints(next);
  assert.equal(raw(storage).pointLedger.total, points + 5);
  assert.deepEqual(raw(storage).progress.rewardProgressPhase1.slice(0, 20), progress);
});

test("育成データがなく、昔のコレクション段階だけがある保存も、台数が増えた版で引き継ぐ", () => {
  const storage = savedProfile(null);
  const stages = [2, 0, 5, 1, ...Array(16).fill(0)];
  createProfileStorage(storage).setCollectionStages(stages);
  const app = openApp(storage, 21);
  assert.equal(app.state.rewardProgress.length, 21);
  assert.deepEqual(plain(app.state.collection), [...stages, 0]);
  assert.equal(app.state.rewardProgress[2].masterMedal, true);
  assert.deepEqual(plain(app.state.rewardProgress[20]), empty());
});

test("23台の保存を20台の版で開いて保存しても、知らない3台は失われない", () => {
  const progress = grown(23);
  progress[22] = { discovered:true, friendship:5, friendly:true, stage:5, energy:200, masterMedal:true, egg:true, hatched:true, futureField:"keep" };
  const storage = savedProfile(progress);
  const points = raw(storage).pointLedger.total;
  const app = openApp(storage, 20);
  assert.equal(app.state.rewardProgress.length, 20);
  assert.deepEqual(plain(app.state.rewardProgress), progress.slice(0, 20));
  assert.equal(app.state.collection.length, 20);
  // 開いた直後（コレクション段階の同期の後）も、末尾は元のまま。
  assert.deepEqual(raw(storage).collection.stages, stagesOf(progress));
  assert.deepEqual(raw(storage).progress.rewardProgressPhase1, progress);

  // 古い版が20台分だけを、あらゆる保存経路で保存する。
  const played = plain(app.state.rewardProgress);
  played[0].energy += 7;
  app.store.commitRewardProgressWithPoints(played);
  app.store.setRewardProgress(played);
  app.state.rewardProgress = played;
  app.run("syncCollectionFromRewardProgress()");
  let saved = raw(storage);
  assert.deepEqual(saved.progress.rewardProgressPhase1, [...played, ...progress.slice(20)]);
  assert.deepEqual(saved.collection.stages, stagesOf(progress));
  assert.deepEqual(saved.pointLedger.observedProgress.slice(20), progress.slice(20));
  assert.equal(saved.pointLedger.total, points + 7);

  // タイムエナジーの確定でも同じ。
  app.store.creditTimeEnergy(8, "gain");
  app.store.beginTimeEnergyAllocation("allocation-1", Date.now() + 30000);
  app.store.lockTimeEnergyVehicle("allocation-1", 1);
  const charged = plain(played);
  charged[1].energy += 8;
  assert.equal(app.store.commitTimeEnergyAllocation("allocation-1", charged, played[1]), true);
  saved = raw(storage);
  assert.deepEqual(saved.progress.rewardProgressPhase1, [...charged, ...progress.slice(20)]);
  assert.deepEqual(saved.pointLedger.observedProgress.slice(20), progress.slice(20));

  // 新しい版に戻ると、23台すべてが元どおり読め、ポイントは二重に増えない。
  const total = saved.pointLedger.total;
  const newer = openApp(storage, 23);
  assert.deepEqual(plain(newer.state.rewardProgress.slice(20, 22)), progress.slice(20, 22));
  assert.equal(newer.state.rewardProgress[22].hatched, true);
  newer.store.commitRewardProgressWithPoints(raw(storage).progress.rewardProgressPhase1);
  assert.equal(raw(storage).pointLedger.total, total);
  assert.equal(raw(storage).progress.rewardProgressPhase1[22].futureField, "keep");
});

test("タイムエナジーは、台数が増えた直後でも、増えた乗り物にも配れる", () => {
  const progress = grown(20);
  const storage = savedProfile(progress);
  const app = openApp(storage, 21);
  app.store.creditTimeEnergy(8, "gain");
  app.store.beginTimeEnergyAllocation("allocation-1", Date.now() + 30000);
  app.store.lockTimeEnergyVehicle("allocation-1", 20);
  const next = plain(app.state.rewardProgress);
  next[20] = { discovered:true, friendship:5, friendly:true, stage:2, energy:8, masterMedal:false };
  // 対象以外の乗り物を変えた保存は、これまでどおり受け付けない。
  const tampered = plain(next);
  tampered[3].energy += 1;
  assert.throws(() => app.store.commitTimeEnergyAllocation("allocation-1", tampered, empty()), /unrelated vehicle progress changed/);
  assert.deepEqual(raw(storage).progress.rewardProgressPhase1, progress);
  assert.equal(app.store.commitTimeEnergyAllocation("allocation-1", next, empty()), true);
  assert.deepEqual(raw(storage).progress.rewardProgressPhase1, [...progress, next[20]]);
  assert.equal(app.store.getTimeEnergy().balance, 0);
});

test("壊れた保存内容は受け付けず、保存済みのデータを上書きしない", () => {
  const progress = grown(20);
  const storage = savedProfile(progress);
  const store = createProfileStorage(storage);
  store.creditTimeEnergy(8, "gain");
  store.beginTimeEnergyAllocation("allocation-1", Date.now() + 30000);
  assert.throws(() => store.lockTimeEnergyVehicle("allocation-1", -1), /invalid vehicle/);
  assert.throws(() => store.lockTimeEnergyVehicle("allocation-1", 1000), /invalid vehicle/);
  assert.throws(() => store.lockTimeEnergyVehicle("allocation-1", 1.5), /invalid vehicle/);
  store.lockTimeEnergyVehicle("allocation-1", 19);
  const before = storage.getItem(keys.profiles);
  const tooMany = Array.from({ length:201 }, empty);
  const withHole = grown(20); withHole[4] = null;
  const tooShortForTarget = grown(19);
  for (const bad of [null, undefined, "x", {}, [], tooMany, withHole, tooShortForTarget]) {
    assert.throws(() => store.commitTimeEnergyAllocation("allocation-1", bad));
    assert.equal(storage.getItem(keys.profiles), before);
  }
  assert.throws(() => store.commitRewardProgressWithPoints(null));
  assert.throws(() => store.commitRewardProgressWithPoints({ length:20 }));
  assert.equal(storage.getItem(keys.profiles), before);
  // 配列でない保存内容は、読み込んでも育成データとして使わない。
  const app = openApp(storage, 20);
  assert.deepEqual(plain(app.state.rewardProgress), progress);
});

test("壊れた要素が混じった保存も、読める乗り物はそのまま読む", () => {
  const progress = grown(20);
  const storage = savedProfile(progress);
  const registry = JSON.parse(storage.getItem(keys.profiles));
  registry.profiles[0].progress.rewardProgressPhase1[5] = "broken";
  storage.setItem(keys.profiles, JSON.stringify(registry));
  const app = openApp(storage, 20);
  assert.deepEqual(plain(app.state.rewardProgress[5]), empty());
  assert.deepEqual(plain(app.state.rewardProgress.filter((_, i) => i !== 5)), progress.filter((_, i) => i !== 5));
});

test("コレクションの並び順は、20番以降の乗り物も保存できる", () => {
  const storage = savedProfile(grown(20));
  const store = createProfileStorage(storage);
  store.setCollectionSceneOrder({ vehicle:[20, 3, 22, 1000, -1, 1.5] });
  store.setCollectionManualOrder("vehicle", { order:[22, 20, 3, 1000], sequence:1 });
  const reloaded = createProfileStorage(storage);
  assert.deepEqual(reloaded.getCollectionSceneOrder().vehicle, [20, 3, 22]);
  assert.deepEqual(reloaded.getCollectionManualOrder().vehicle.order, [22, 20, 3]);
});
