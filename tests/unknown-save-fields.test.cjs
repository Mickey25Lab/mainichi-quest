// MQ-151：この版が知らない保存項目を、読み込んで保存し直しても失わない。
const test = require("node:test");
const assert = require("node:assert/strict");
const { createProfileStorage, keys } = require("../dist/scripts/profile-storage.js");
const { createFamilySync } = require("../dist/scripts/family-sync.js");

class MemoryStorage {
  constructor(seed = {}) { this.values = new Map(Object.entries(seed)); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}
function makeStore(storage) {
  let id = 0;
  let time = 0;
  return createProfileStorage(storage, {
    randomUUID: () => `profile-${++id}`,
    now: () => new Date(Date.UTC(2026, 11, 30, 0, 0, time++))
  });
}
const saved = (storage) => JSON.parse(storage.getItem(keys.profiles));
const vehicle = (extra = {}) => ({ discovered:true, friendship:5, friendly:true, stage:3, energy:7, masterMedal:false, ...extra });

// 新しい版が保存した、という想定の架空データ。この版が知らない項目を各階層に持つ。
function futureRegistry() {
  return {
    schemaVersion: 1,
    futureStoreField: { note: "のこす", list: [1, 2, 3] },
    profiles: [{
      profileId: "child-a",
      displayName: "すみれ",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-02T00:00:00.000Z",
      collection: { stages: [2], futureCollectionField: "c" },
      progress: {
        rewardProgressPhase1: [vehicle()],
        recentVehicles: [0],
        timeEnergy: { balance: 4, allocation: null, completed: [] },
        dailyMission: { date: "2026-12-02", completedCounts: { division: 1 } },
        futureProgressField: { nested: { deep: true }, count: 12 }
      },
      bestRecords: { bestTimeMs: 9000, futureBestField: 55 },
      acquisitionHistory: [],
      pointLedger: null,
      energyCapsuleCount: 3,
      futureProfileField: { badges: ["a", "b"], level: 2 },
      futureFlag: false,
      futureNull: null
    }, {
      profileId: "child-b",
      displayName: "みなと",
      createdAt: "2026-12-01T00:00:00.000Z",
      collection: { stages: null },
      progress: {},
      bestRecords: {},
      futureProfileField: "b-only"
    }]
  };
}

function assertFutureFieldsKept(registry) {
  const [a, b] = registry.profiles;
  assert.deepEqual(registry.futureStoreField, { note: "のこす", list: [1, 2, 3] });
  assert.deepEqual(a.futureProfileField, { badges: ["a", "b"], level: 2 });
  assert.equal(a.futureFlag, false);
  assert.equal(a.futureNull, null);
  assert.ok(Object.prototype.hasOwnProperty.call(a, "futureNull"));
  assert.deepEqual(a.progress.futureProgressField, { nested: { deep: true }, count: 12 });
  assert.equal(a.collection.futureCollectionField, "c");
  assert.equal(a.bestRecords.futureBestField, 55);
  assert.equal(b.futureProfileField, "b-only");
}

test("知らない項目は、読み込みで見えて、保存し直しても残る", () => {
  const storage = new MemoryStorage({ [keys.profiles]: JSON.stringify(futureRegistry()), [keys.activeProfileId]: "child-a" });
  const store = makeStore(storage);

  assert.deepEqual(store.getActiveProfile().futureProfileField, { badges: ["a", "b"], level: 2 });

  // ふだんの遊びで起きる保存を、いくつか通す。
  store.setBestTime(8000);
  store.setRecentVehicles([0, 0]);
  store.setRewardProgress([vehicle({ energy: 9 })]);
  store.setCollectionStages([3]);
  store.creditTimeEnergy(2, "event-1");
  store.setDailyMission({ date: "2026-12-30", completedCounts: { division: 2 } });
  store.initializePointLedger([vehicle({ energy: 9 })]);
  store.commitRewardProgressWithPoints([vehicle({ energy: 12 })]);
  store.setProfileLearningSettings("child-a", { enabledModes: { division: true } });
  store.setDisplayName("child-a", "すみれ2");
  store.appendAcquisitionHistory({ vehicleId: "v1", acquisitionType: "discover", mode: "division" });

  const after = saved(storage);
  assertFutureFieldsKept(after);
  // 知っている項目は、これまでどおり更新されている。
  const a = after.profiles[0];
  assert.equal(a.displayName, "すみれ2");
  assert.equal(a.bestRecords.bestTimeMs, 8000);
  assert.equal(a.progress.rewardProgressPhase1[0].energy, 12);
  assert.deepEqual(a.collection.stages, [3]);
  assert.equal(a.progress.timeEnergy.balance, 6);
  assert.equal(a.acquisitionHistory.length, 1);
  assert.equal(after.schemaVersion, 1);
});

test("ほかの子の保存や、プロフィールの追加でも、知らない項目は残る", () => {
  const storage = new MemoryStorage({ [keys.profiles]: JSON.stringify(futureRegistry()), [keys.activeProfileId]: "child-b" });
  const store = makeStore(storage);

  store.setBestTime(7000);
  store.createProfile("あたらしいこ");
  store.putProfile(store.listProfiles()[0]);

  const after = saved(storage);
  assertFutureFieldsKept(after);
  assert.equal(after.profiles.length, 3);
  assert.equal(after.profiles[1].bestRecords.bestTimeMs, 7000);
  // 新しく作ったプロフィールに、ほかの子の知らない項目は混ざらない。
  assert.equal("futureProfileField" in after.profiles[2], false);
});

test("知らない項目のない、これまでの保存は、まったく同じ内容で保存し直される", () => {
  const storage = new MemoryStorage();
  const store = makeStore(storage);
  store.createProfile("すみれ", { initialModeIds: ["division"] });
  store.setRewardProgress([vehicle()]);
  store.setIncubator({ slots: [null] });
  const before = storage.getItem(keys.profiles);
  const profile = store.getActiveProfile();

  // 項目の集合と並びは、この変更の前と同じ。
  assert.deepEqual(Object.keys(JSON.parse(before)), ["schemaVersion", "profiles"]);
  assert.deepEqual(Object.keys(profile), ["profileId", "displayName", "createdAt", "updatedAt", "collection", "progress", "bestRecords",
    "acquisitionHistory", "pointLedger", "levelAcknowledged", "energyCapsuleCount", "energyCapsuleAwardedLevel",
    "enabledModes", "energyMultipliers", "dailyTargetCounts", "freePlayEnabled", "freePlayEnergyMode"]);
  assert.deepEqual(Object.keys(profile.progress), ["rewardProgressPhase1", "recentVehicles", "topCollectionLastUsedJst", "openingMovieLastPlayedJst",
    "collectionGuideLastShownJst", "capsulePowerUpShownJst", "vehicleNewsShownJst", "dailyMission", "questBonusClaimDate", "timeEnergy", "collectionSceneOrder", "collectionManualOrder",
    "collectionCategorySeen", "legacyHistory", "legacyRanking", "incubator", "fusionLab"]);

  // 同じ内容を入れ直しても、保存は1文字も変わらない。
  makeStore(storage).putProfile(profile);
  assert.equal(storage.getItem(keys.profiles), before);
});

test("項目の少ない昔の保存も、これまでどおり読める", () => {
  const old = { schemaVersion: 1, profiles: [{ profileId: "old-1", displayName: " むかし  のこ ", collection: { stages: [1, 0] }, progress: { rewardProgressPhase1: [vehicle()] }, bestRecords: { bestTimeMs: "1234" } }] };
  const storage = new MemoryStorage({ [keys.profiles]: JSON.stringify(old), [keys.activeProfileId]: "old-1" });
  const store = makeStore(storage);
  const profile = store.getActiveProfile();

  assert.equal(profile.displayName, "むかし のこ");
  assert.deepEqual(profile.collection, { stages: [1, 0] });
  assert.deepEqual(profile.progress.rewardProgressPhase1, [vehicle()]);
  assert.deepEqual(profile.bestRecords, { bestTimeMs: 1234 });
  assert.equal(profile.energyCapsuleCount, 0);
  assert.equal(profile.pointLedger, null);
  assert.deepEqual(profile.progress.timeEnergy, { balance: 0, allocation: null, completed: [] });
  // 読んだだけでは保存を書き換えない。
  assert.equal(storage.getItem(keys.profiles), JSON.stringify(old));
});

test("知っている項目の確かめ方は変わらない", () => {
  const registry = { schemaVersion: 1, profiles: [{
    profileId: "child-a", displayName: "", collection: { stages: "x" },
    progress: { rewardProgressPhase1: "x", recentVehicles: 5, topCollectionLastUsedJst: 3, incubator: "bad", fusionLab: 7,
      timeEnergy: { balance: -1 }, collectionCategorySeen: ["vehicle", "nope", "vehicle"], questBonusClaimDate: 1 },
    bestRecords: { bestTimeMs: -5 },
    levelAcknowledged: 99, energyCapsuleCount: 500, energyCapsuleAwardedLevel: 0, pointLedger: { total: -1 },
    enabledModes: "bad", freePlayEnabled: "yes", freePlayEnergyMode: "weird", acquisitionHistory: "bad"
  }] };
  const storage = new MemoryStorage({ [keys.profiles]: JSON.stringify(registry), [keys.activeProfileId]: "child-a" });
  const profile = makeStore(storage).getActiveProfile();

  assert.equal(profile.displayName, "プレイヤー");
  assert.equal(profile.collection.stages, null);
  assert.equal(profile.progress.rewardProgressPhase1, null);
  assert.deepEqual(profile.progress.recentVehicles, []);
  assert.equal(profile.progress.topCollectionLastUsedJst, null);
  assert.equal(profile.progress.incubator, null);
  assert.equal(profile.progress.fusionLab, null);
  assert.equal(profile.progress.questBonusClaimDate, null);
  assert.deepEqual(profile.progress.timeEnergy, { balance: 0, allocation: null, completed: [] });
  assert.deepEqual(profile.progress.collectionCategorySeen, ["vehicle"]);
  assert.equal(profile.bestRecords.bestTimeMs, null);
  assert.equal(profile.levelAcknowledged, null);
  assert.equal(profile.energyCapsuleCount, 99);
  assert.equal(profile.energyCapsuleAwardedLevel, null);
  assert.equal(profile.pointLedger, null);
  assert.deepEqual(profile.enabledModes, {});
  assert.equal(profile.freePlayEnabled, false);
  assert.equal(profile.freePlayEnergyMode, "normal");
  assert.deepEqual(profile.acquisitionHistory, []);

  // profileId のないものは、これまでどおりプロフィールとして扱わない。
  const none = new MemoryStorage({ [keys.profiles]: JSON.stringify({ schemaVersion: 1, profiles: [{ displayName: "x", futureProfileField: 1 }, null, 3] }) });
  assert.deepEqual(makeStore(none).listProfiles(), []);
});

test("危険な名前の項目は写さない", () => {
  // JSON.parse は "__proto__" をふつうの項目として作る。
  const raw = `{"schemaVersion":1,"__proto__":{"polluted":"store"},"constructor":{"x":1},"prototype":{"x":1},"futureStoreField":{"ok":1,"__proto__":{"polluted":"deep"},"inner":[{"constructor":1,"keep":2}]},
    "profiles":[{"profileId":"child-a","displayName":"すみれ","__proto__":{"polluted":"profile"},"constructor":"c","prototype":"p",
      "collection":{"stages":null,"__proto__":{"polluted":"collection"}},
      "progress":{"__proto__":{"polluted":"progress"},"constructor":1,"futureProgressField":{"prototype":1,"keep":true}},
      "bestRecords":{"__proto__":{"polluted":"best"}},"futureProfileField":"ok"}]}`;
  const storage = new MemoryStorage({ [keys.profiles]: raw, [keys.activeProfileId]: "child-a" });
  const store = makeStore(storage);
  const profile = store.getActiveProfile();

  assert.equal(profile.polluted, undefined);
  assert.equal(profile.progress.polluted, undefined);
  assert.equal(profile.collection.polluted, undefined);
  assert.equal(profile.bestRecords.polluted, undefined);
  assert.equal(Object.getPrototypeOf(profile), Object.prototype);
  assert.equal(Object.getPrototypeOf(profile.progress), Object.prototype);
  assert.equal({}.polluted, undefined);

  store.setBestTime(1000);
  const text = storage.getItem(keys.profiles);
  assert.equal(/__proto__|"constructor"|"prototype"|polluted/.test(text), false);
  const after = JSON.parse(text);
  assert.deepEqual(after.futureStoreField, { ok: 1, inner: [{ keep: 2 }] });
  assert.deepEqual(after.profiles[0].progress.futureProgressField, { keep: true });
  assert.equal(after.profiles[0].futureProfileField, "ok");
});

test("JSON で表せない値は写さない", () => {
  const storage = new MemoryStorage();
  const store = makeStore(storage);
  const profile = store.createProfile("すみれ");
  const loop = {};
  loop.self = loop;

  store.putProfile({ ...profile, futureFn: () => 1, futureUndefined: undefined, futureLoop: loop, futureBig: 10n, futureOk: [1, "a", null] });

  const after = saved(storage).profiles[0];
  assert.deepEqual(after.futureOk, [1, "a", null]);
  for (const key of ["futureFn", "futureUndefined", "futureLoop", "futureBig"]) assert.equal(key in after, false, key);
});

test("クラウド保存を通しても、知らない項目は残る", async () => {
  // 端末A：新しい版が保存した記録を、クラウドに写す。
  const storageA = new MemoryStorage({ [keys.profiles]: JSON.stringify(futureRegistry()), [keys.activeProfileId]: "child-a" });
  let cloud = null;
  const api = async (method, route, body) => {
    if (method === "PUT") cloud = { version: (cloud?.version ?? 0) + 1, savedAt: 1, profile: JSON.parse(JSON.stringify(body.profile)) };
    return { save: cloud };
  };
  const linksA = {};
  const syncA = createFamilySync({ storage: storageA, createStore: makeStore, readLinks: () => linksA, api, now: () => 1 });
  await syncA.adopt("user-1", "child-a", (profileId) => { linksA["user-1"] = profileId; });

  assert.deepEqual(cloud.profile.futureProfileField, { badges: ["a", "b"], level: 2 });
  assert.deepEqual(cloud.profile.progress.futureProgressField, { nested: { deep: true }, count: 12 });

  // 端末B：クラウドから受け取り、遊んで、送り返す。
  const storageB = new MemoryStorage();
  const linksB = {};
  const syncB = createFamilySync({ storage: storageB, createStore: makeStore, readLinks: () => linksB, api, now: () => 2 });
  await syncB.moveHere("user-1", "すみれ", (name, store) => store.createProfile(name), (profileId) => { linksB["user-1"] = profileId; });

  const storeB = makeStore(storageB);
  storeB.setActiveProfile("child-a");
  storeB.setBestTime(5000);
  assert.equal(await syncB.save("user-1"), "saved");

  for (const profile of [saved(storageB).profiles[0], cloud.profile]) {
    assert.deepEqual(profile.futureProfileField, { badges: ["a", "b"], level: 2 });
    assert.deepEqual(profile.progress.futureProgressField, { nested: { deep: true }, count: 12 });
    assert.equal(profile.collection.futureCollectionField, "c");
    assert.equal(profile.bestRecords.futureBestField, 55);
    assert.equal(profile.bestRecords.bestTimeMs, 5000);
  }
});

// ---- MQ-151 第2段：dailyMission・timeEnergy・獲得履歴の中 ----

// 新しい版が、深い階層にも項目を増やして保存した、という想定の架空データ。
function deepFutureRegistry() {
  return {
    schemaVersion: 1,
    profiles: [{
      profileId: "child-a",
      displayName: "すみれ",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-02T00:00:00.000Z",
      collection: { stages: [2] },
      progress: {
        rewardProgressPhase1: [vehicle()],
        recentVehicles: [0],
        dailyMission: { date: "2026-12-30", completedCounts: { division: 1 }, futureMissionField: { streak: 3 }, futureMissionFlag: false },
        timeEnergy: {
          balance: 4,
          allocation: { id: "alloc-1", amount: 4, deadline: 1000, vehicleIndex: null, futureAllocationField: ["x"] },
          completed: [
            { id: "credit:old-1", amount: 2, vehicleIndex: -1, futureCompletedField: "one" },
            { id: "old-2", amount: 3, vehicleIndex: 0 },
            { id: "credit:old-3", futureFirst: 1, amount: 1, vehicleIndex: -1, futureCompletedField: { deep: [1] } }
          ],
          futureTimeEnergyField: { total: 9 }
        }
      },
      bestRecords: { bestTimeMs: 9000 },
      acquisitionHistory: [
        { eventKey: "v1:vehicle_discovered", sequence: 1, timestamp: "2026-12-01T00:00:00.000Z", mode: "division", source: "normal", vehicleId: "v1", acquisitionType: "vehicle_discovered", displayForm: "vehicle", displayStage: 2, futureHistoryField: { seen: true } },
        { eventKey: "v2:vehicle_discovered", sequence: 2, timestamp: "2026-12-01T00:00:01.000Z", mode: "division", source: "normal", vehicleId: "v2", acquisitionType: "vehicle_discovered", displayForm: null, displayStage: null },
        { eventKey: "v3:vehicle_discovered", sequence: 3, timestamp: "2026-12-01T00:00:02.000Z", mode: "division", source: "normal", vehicleId: "v3", acquisitionType: "vehicle_discovered", displayForm: null, displayStage: null, futureHistoryField: 3 }
      ],
      pointLedger: null
    }]
  };
}
function deepStore(registry = deepFutureRegistry()) {
  const storage = new MemoryStorage({ [keys.profiles]: JSON.stringify(registry), [keys.activeProfileId]: "child-a" });
  return { storage, store: makeStore(storage) };
}
const activeSaved = (storage) => saved(storage).profiles[0];

test("第2段：深い階層の知らない項目も、読み込みで見えて、ほかの保存をしても残る", () => {
  const { storage, store } = deepStore();
  const before = deepFutureRegistry().profiles[0];

  const profile = store.getActiveProfile();
  assert.deepEqual(profile.progress.dailyMission, before.progress.dailyMission);
  assert.deepEqual(profile.progress.timeEnergy, before.progress.timeEnergy);
  assert.deepEqual(profile.acquisitionHistory, before.acquisitionHistory);
  assert.deepEqual(store.getTimeEnergy(), before.progress.timeEnergy);

  // 関係のない保存と、入れ直し。
  store.setBestTime(8000);
  store.setRecentVehicles([0, 0]);
  store.putProfile(store.getActiveProfile());

  const after = activeSaved(storage);
  assert.equal(JSON.stringify(after.progress.dailyMission), JSON.stringify(before.progress.dailyMission));
  // 配列の1件の中は、項目の並びも変わらない。
  assert.equal(JSON.stringify(after.progress.timeEnergy), JSON.stringify(before.progress.timeEnergy));
  assert.equal(JSON.stringify(after.acquisitionHistory), JSON.stringify(before.acquisitionHistory));
});

test("第2段：同じ日のミッションを書き直しても、知らない項目は残る", () => {
  const { storage, store } = deepStore();

  // 画面と同じ流れ：読んで、数を増やして、書き戻す。
  const mission = store.getDailyMission();
  mission.completedCounts.division = 2;
  mission.questRewardLevel = 4;
  store.setDailyMission(mission);
  assert.deepEqual(activeSaved(storage).progress.dailyMission,
    { date: "2026-12-30", completedCounts: { division: 2 }, questRewardLevel: 4, futureMissionField: { streak: 3 }, futureMissionFlag: false });

  // 知っている項目だけを渡しても、同じ日なら保存済みの知らない項目を引き継ぐ。
  store.setDailyMission({ date: "2026-12-30", completedCounts: { division: 3 } });
  assert.deepEqual(activeSaved(storage).progress.dailyMission,
    { date: "2026-12-30", completedCounts: { division: 3 }, futureMissionField: { streak: 3 }, futureMissionFlag: false });

  // 呼び出し元が同じ名前の項目を渡したら、そちらを使う。
  store.setDailyMission({ date: "2026-12-30", completedCounts: { division: 3 }, futureMissionField: null });
  const after = activeSaved(storage).progress.dailyMission;
  assert.equal(after.futureMissionField, null);
  assert.equal(after.futureMissionFlag, false);
});

test("第2段：日付が変わったミッションには、前の日の知らない項目を持ち越さない", () => {
  const { storage, store } = deepStore();

  store.setDailyMission({ date: "2026-12-31", completedCounts: {} });
  assert.deepEqual(activeSaved(storage).progress.dailyMission, { date: "2026-12-31", completedCounts: {} });

  // 日付のない記録どうしでも持ち越さない。
  const registry = deepFutureRegistry();
  registry.profiles[0].progress.dailyMission = { date: null, completedCounts: {}, futureMissionField: 1 };
  const other = deepStore(registry);
  other.store.setDailyMission({});
  assert.deepEqual(activeSaved(other.storage).progress.dailyMission, { date: null, completedCounts: {} });
});

test("第2段：ミッションの知っている項目は、正しくない値を知らない項目として残さない", () => {
  const registry = deepFutureRegistry();
  registry.profiles[0].progress.dailyMission = { date: 20261230, completedCounts: "x", questRewardLevel: 0, futureMissionField: 1 };
  const { storage, store } = deepStore(registry);

  assert.deepEqual(store.getDailyMission(), { date: null, completedCounts: {}, futureMissionField: 1 });
  store.setDailyMission({ date: "2026-12-30", completedCounts: {}, questRewardLevel: "9" });
  assert.deepEqual(activeSaved(storage).progress.dailyMission, { date: "2026-12-30", completedCounts: {} });
});

test("第2段：時間エネルギーの操作を通しても、知らない項目は残る", () => {
  const { storage, store } = deepStore();
  const before = deepFutureRegistry().profiles[0].progress.timeEnergy;

  // 加算：全体と、進行中の割り当てと、これまでの記録の中が残る。
  assert.equal(store.creditTimeEnergy(2, "new-1"), true);
  let energy = activeSaved(storage).progress.timeEnergy;
  assert.equal(energy.balance, 6);
  assert.deepEqual(energy.futureTimeEnergyField, { total: 9 });
  assert.deepEqual(energy.allocation, before.allocation);
  assert.equal(JSON.stringify(energy.completed), JSON.stringify([...before.completed, { id: "credit:new-1", amount: 2, vehicleIndex: -1 }]));

  // 進行中の割り当てがあるあいだは、それをそのまま返す。
  assert.deepEqual(store.beginTimeEnergyAllocation("alloc-2", 2000), before.allocation);
  // 乗り物を決めても、割り当ての知らない項目は残る。
  assert.deepEqual(store.lockTimeEnergyVehicle("alloc-1", 0), { ...before.allocation, vehicleIndex: 0 });
  assert.deepEqual(activeSaved(storage).progress.timeEnergy.allocation, { ...before.allocation, vehicleIndex: 0 });

  // 確定：割り当ては役目を終えて消える。新しい記録に、割り当ての知らない項目は移さない。
  assert.equal(store.commitTimeEnergyAllocation("alloc-1", [vehicle({ energy: 11 })], vehicle()), true);
  energy = activeSaved(storage).progress.timeEnergy;
  assert.equal(energy.balance, 2);
  assert.equal(energy.allocation, null);
  assert.deepEqual(energy.futureTimeEnergyField, { total: 9 });
  assert.deepEqual(energy.completed.slice(0, 3), before.completed);
  assert.deepEqual(energy.completed.slice(3), [{ id: "credit:new-1", amount: 2, vehicleIndex: -1 }, { id: "alloc-1", amount: 4, vehicleIndex: 0 }]);

  // 次の割り当ては、前の割り当ての知らない項目を引き継がない。
  assert.deepEqual(store.beginTimeEnergyAllocation("alloc-3", 3000), { id: "alloc-3", amount: 2, deadline: 3000, vehicleIndex: null });
});

test("第2段：時間エネルギーの記録は、並びを変えず、あふれた分を戻さない", () => {
  const registry = deepFutureRegistry();
  const energy = registry.profiles[0].progress.timeEnergy;
  energy.allocation = null;
  energy.completed = Array.from({ length: 100 }, (_, i) => ({ id: `old-${i}`, amount: 1, vehicleIndex: 0, futureCompletedField: i }));
  energy.completed.splice(50, 0, { id: 5, amount: 1, vehicleIndex: 0, futureCompletedField: "bad" });
  const { storage, store } = deepStore(registry);

  store.creditTimeEnergy(1, "new-1");
  const completed = activeSaved(storage).progress.timeEnergy.completed;
  assert.equal(completed.length, 100);
  // 正しくない1件はこれまでどおり落ち、いちばん古い1件があふれる。
  assert.deepEqual(completed.slice(0, 99).map((item) => item.futureCompletedField), Array.from({ length: 99 }, (_, i) => i + 1));
  assert.deepEqual(completed[99], { id: "credit:new-1", amount: 1, vehicleIndex: -1 });
  store.setBestTime(1);
  assert.equal(JSON.stringify(activeSaved(storage).progress.timeEnergy.completed), JSON.stringify(completed));
});

test("第2段：正しくない割り当ては、これまでどおり、知らない項目ごと無いものとして扱う", () => {
  const registry = deepFutureRegistry();
  registry.profiles[0].progress.timeEnergy.allocation = { id: "alloc-1", amount: 0, deadline: 1000, futureAllocationField: 1 };
  const { store } = deepStore(registry);
  assert.equal(store.getTimeEnergy().allocation, null);
  assert.deepEqual(store.getTimeEnergy().futureTimeEnergyField, { total: 9 });
});

test("第2段：獲得履歴に足しても、これまでの1件ごとの知らない項目は残る", () => {
  const { storage, store } = deepStore();
  const before = deepFutureRegistry().profiles[0].acquisitionHistory;

  // 新しい1件は、知っている項目だけで作る。
  const added = store.appendAcquisitionHistory({ vehicleId: "v4", acquisitionType: "vehicle_discovered", mode: "division", futureHistoryField: "caller" });
  assert.equal(added.added, true);
  assert.deepEqual(Object.keys(added.record), ["eventKey", "sequence", "timestamp", "mode", "source", "vehicleId", "acquisitionType", "displayForm", "displayStage"]);
  assert.equal(added.record.sequence, 4);

  // 同じ出来事は足さず、保存済みの1件をそのまま返す。
  const again = store.appendAcquisitionHistory({ vehicleId: "v1", acquisitionType: "vehicle_discovered", mode: "phonics", futureHistoryField: "caller" });
  assert.equal(again.added, false);
  assert.deepEqual(again.record, before[0]);

  const history = activeSaved(storage).acquisitionHistory;
  assert.equal(history.length, 4);
  assert.equal(JSON.stringify(history.slice(0, 3)), JSON.stringify(before));
  assert.deepEqual(store.getAcquisitionHistory(), history);
});

test("第2段：獲得履歴の正しくない1件と重複は、これまでどおり落ち、戻らない", () => {
  const registry = deepFutureRegistry();
  const history = registry.profiles[0].acquisitionHistory;
  history.splice(1, 0, { vehicleId: "", acquisitionType: "x", mode: "division", futureHistoryField: "bad" },
    { ...history[0], futureHistoryField: "duplicate" });
  const { storage, store } = deepStore(registry);

  store.setBestTime(1);
  const after = activeSaved(storage).acquisitionHistory;
  assert.deepEqual(after.map((item) => [item.vehicleId, item.sequence, item.futureHistoryField]),
    [["v1", 1, { seen: true }], ["v2", 2, undefined], ["v3", 3, 3]]);
});

test("第2段：深い階層でも、危険な名前の項目と JSON で表せない値は写さない", () => {
  const raw = `{"schemaVersion":1,"profiles":[{"profileId":"child-a","displayName":"すみれ","collection":{"stages":null},"bestRecords":{},
    "progress":{
      "dailyMission":{"date":"2026-12-30","completedCounts":{},"__proto__":{"polluted":"mission"},"constructor":1,"futureMissionField":{"prototype":1,"keep":1}},
      "timeEnergy":{"balance":1,"__proto__":{"polluted":"energy"},"prototype":2,"futureTimeEnergyField":{"constructor":1,"keep":2},
        "allocation":{"id":"a","amount":1,"deadline":5,"vehicleIndex":null,"__proto__":{"polluted":"allocation"},"constructor":3,"futureAllocationField":3},
        "completed":[{"id":"c","amount":1,"vehicleIndex":0,"__proto__":{"polluted":"completed"},"prototype":4,"futureCompletedField":{"__proto__":{"polluted":"deep"},"keep":4}}]}},
    "acquisitionHistory":[{"vehicleId":"v1","acquisitionType":"t","mode":"division","__proto__":{"polluted":"history"},"constructor":5,"futureHistoryField":{"prototype":1,"keep":5}}]}]}`;
  const storage = new MemoryStorage({ [keys.profiles]: raw, [keys.activeProfileId]: "child-a" });
  const store = makeStore(storage);
  const profile = store.getActiveProfile();

  for (const item of [profile.progress.dailyMission, profile.progress.timeEnergy, profile.progress.timeEnergy.allocation,
    profile.progress.timeEnergy.completed[0], profile.acquisitionHistory[0]]) {
    assert.equal(item.polluted, undefined);
    assert.equal(Object.getPrototypeOf(item), Object.prototype);
  }
  assert.equal({}.polluted, undefined);

  store.setDailyMission(store.getDailyMission());
  store.creditTimeEnergy(1, "e");
  store.appendAcquisitionHistory({ vehicleId: "v2", acquisitionType: "t", mode: "division" });
  const text = storage.getItem(keys.profiles);
  assert.equal(/__proto__|"constructor"|"prototype"|polluted/.test(text), false);
  const after = JSON.parse(text).profiles[0];
  assert.deepEqual(after.progress.dailyMission.futureMissionField, { keep: 1 });
  assert.deepEqual(after.progress.timeEnergy.futureTimeEnergyField, { keep: 2 });
  assert.equal(after.progress.timeEnergy.allocation.futureAllocationField, 3);
  assert.deepEqual(after.progress.timeEnergy.completed[0], { id: "c", amount: 1, vehicleIndex: 0, futureCompletedField: { keep: 4 } });
  assert.deepEqual(after.acquisitionHistory[0].futureHistoryField, { keep: 5 });

  // JSON で表せない値。
  const loop = {};
  loop.self = loop;
  const current = store.getActiveProfile();
  current.progress.dailyMission = { ...current.progress.dailyMission, futureFn: () => 1, futureLoop: loop, futureBig: 10n };
  current.progress.timeEnergy = { ...current.progress.timeEnergy, futureFn: () => 1, futureLoop: loop,
    completed: [{ id: "c", amount: 1, vehicleIndex: 0, futureFn: () => 1, futureLoop: loop, futureOk: 1 }] };
  current.acquisitionHistory = [{ ...current.acquisitionHistory[0], futureFn: () => 1, futureBig: 10n, futureOk: 2 }];
  store.putProfile(current);
  const last = activeSaved(storage);
  assert.equal(/futureFn|futureLoop|futureBig/.test(storage.getItem(keys.profiles)), false);
  assert.deepEqual(last.progress.timeEnergy.completed, [{ id: "c", amount: 1, vehicleIndex: 0, futureOk: 1 }]);
  assert.equal(last.acquisitionHistory[0].futureOk, 2);
});

test("第2段：知らない項目のない保存は、操作を通しても、これまでと1文字も変わらない", () => {
  const storage = new MemoryStorage();
  const store = makeStore(storage);
  store.createProfile("すみれ", { initialModeIds: ["division"] });
  store.setRewardProgress([vehicle()]);
  store.setDailyMission({ date: "2026-12-30", completedCounts: { division: 1 }, questRewardLevel: 2 });
  store.creditTimeEnergy(3, "e1");
  store.beginTimeEnergyAllocation("a1", 1000);
  store.lockTimeEnergyVehicle("a1", 0);
  store.appendAcquisitionHistory({ vehicleId: "v1", acquisitionType: "vehicle_discovered", mode: "division", displayForm: "vehicle", displayStage: 2 });

  // この変更の前の版が書いていた内容と、文字どおり同じ（項目の並びを含む）。
  const profile = saved(storage).profiles[0];
  assert.equal(JSON.stringify(profile.progress.dailyMission), '{"date":"2026-12-30","completedCounts":{"division":1},"questRewardLevel":2}');
  assert.equal(JSON.stringify(profile.progress.timeEnergy),
    '{"balance":3,"allocation":{"id":"a1","amount":3,"deadline":1000,"vehicleIndex":0},"completed":[{"id":"credit:e1","amount":3,"vehicleIndex":-1}]}');
  assert.equal(JSON.stringify(profile.acquisitionHistory),
    '[{"eventKey":"v1:vehicle_discovered","sequence":1,"timestamp":"2026-12-30T00:00:06.000Z","mode":"division","source":"normal","vehicleId":"v1","acquisitionType":"vehicle_discovered","displayForm":"vehicle","displayStage":2}]');

  // 読んで入れ直しても、保存は1文字も変わらない。
  const before = storage.getItem(keys.profiles);
  makeStore(storage).putProfile(store.getActiveProfile());
  assert.equal(storage.getItem(keys.profiles), before);

  // 記録の1件は、保存されていた項目の並びのまま残る。
  const odd = JSON.parse(before);
  odd.profiles[0].progress.timeEnergy.completed = [{ vehicleIndex: -1, amount: 3, id: "credit:e1" }];
  storage.setItem(keys.profiles, JSON.stringify(odd));
  const oddBefore = JSON.stringify(odd.profiles[0].progress.timeEnergy);
  makeStore(storage).setRecentVehicles([0]);
  assert.equal(JSON.stringify(saved(storage).profiles[0].progress.timeEnergy), oddBefore);
});
