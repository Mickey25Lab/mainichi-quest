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
    "collectionGuideLastShownJst", "dailyMission", "questBonusClaimDate", "timeEnergy", "collectionSceneOrder", "collectionManualOrder",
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
