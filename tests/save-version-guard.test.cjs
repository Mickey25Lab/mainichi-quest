// MQ-168：保存が新しい版のアプリで書かれていたら、この版は書き込まず、アプリを新しくする。
const test = require("node:test");
const assert = require("node:assert/strict");
const { createProfileStorage, isNewerSave, keys, SCHEMA_VERSION, getSaveFailureDiagnostics } = require("../dist/scripts/profile-storage.js");
const { createGuard } = require("../dist/scripts/save-version-guard.js");

function memory(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k), map };
}
function played() {
  const storage = memory();
  const store = createProfileStorage(storage);
  store.createProfile("そら", { initialModeIds: ["counting1"] });
  return { storage, store };
}
const withVersion = (storage, schemaVersion) => {
  const registry = JSON.parse(storage.getItem(keys.profiles));
  if (schemaVersion === undefined) delete registry.schemaVersion; else registry.schemaVersion = schemaVersion;
  storage.setItem(keys.profiles, JSON.stringify(registry));
};

test("今の番号・番号なし・こわれた番号の保存は、これまでどおり読めて、書ける", () => {
  for (const version of [SCHEMA_VERSION, undefined, 0, -1, "2", 1.5, null, {}]) {
    const { storage, store } = played();
    withVersion(storage, version);
    assert.equal(isNewerSave(storage), false, String(version));
    assert.equal(store.isNewerSave(), false);
    const [profile] = store.listProfiles();
    store.setDisplayName(profile.profileId, "うみ");
    assert.equal(store.listProfiles()[0].displayName, "うみ");
    assert.equal(JSON.parse(storage.getItem(keys.profiles)).schemaVersion, SCHEMA_VERSION);
  }
  assert.equal(isNewerSave(memory()), false, "保存がない");
  assert.equal(isNewerSave(memory({ [keys.profiles]: "{こわれた" })), false);
});

test("今の番号の保存は、書き直しても1文字も変わらない", () => {
  const { storage, store } = played();
  store.putProfile(store.listProfiles()[0]); // 初回の書き直しで、足りない項目が補われる（前からの動き）
  const before = storage.getItem(keys.profiles);
  store.putProfile(store.listProfiles()[0]);
  assert.equal(storage.getItem(keys.profiles), before);
  assert.equal(JSON.parse(before).schemaVersion, SCHEMA_VERSION);
});

test("新しい版の保存には、どの操作でも書き込まない。読むことはできる", () => {
  const { storage, store } = played();
  const [profile] = store.listProfiles();
  store.setActiveProfile(profile.profileId);
  withVersion(storage, SCHEMA_VERSION + 1);
  const before = storage.getItem(keys.profiles);
  const failures = getSaveFailureDiagnostics().length;
  assert.equal(store.isNewerSave(), true);
  assert.equal(store.listProfiles()[0].displayName, "そら");
  const vehicles = (n) => Array.from({ length: 20 }, (_, i) => ({ discovered: i < n, friendship: 0, friendly: false, stage: 1, energy: 0, masterMedal: false }));
  const writes = {
    setDisplayName: () => store.setDisplayName(profile.profileId, "うみ"),
    putProfile: () => store.putProfile({ ...profile, freePlayEnabled: true }),
    createProfile: () => store.createProfile("もう1人", { initialModeIds: ["counting1"] }),
    initializePointLedger: () => store.initializePointLedger(vehicles(0)),
    commitRewardProgressWithPoints: () => store.commitRewardProgressWithPoints(vehicles(3)),
    appendAcquisitionHistory: () => store.appendAcquisitionHistory({ vehicleId: "car-1", acquisitionType: "discover", mode: "counting1" }),
    setIncubator: () => store.setIncubator({ slots: [] }),
    deleteProfile: () => store.deleteProfile?.(profile.profileId) ?? (() => { throw Object.assign(new Error("x"), { code: "newer_save" }); })()
  };
  for (const [name, write] of Object.entries(writes)) {
    assert.throws(write, { code: "newer_save" }, name);
    assert.equal(storage.getItem(keys.profiles), before, `${name}: 保存は1文字も変わらない`);
  }
  assert.equal(getSaveFailureDiagnostics().length, failures, "「保存できなかった」の記録には残さない");
});

function guardWith({ newer, byReload = false }) {
  const calls = [];
  let run = null;
  const guard = createGuard({
    isNewer: typeof newer === "function" ? newer : () => newer,
    arrivedByReload: () => byReload,
    show: (mode) => calls.push(`show:${mode}`),
    reload: () => calls.push("reload"),
    defer: (task) => { run = task; }
  });
  return { guard, calls, later: () => run?.() };
}

test("起動時に新しい版の保存を見つけたら、知らせてから読み込み直す", () => {
  const { guard, calls, later } = guardWith({ newer: true });
  assert.equal(guard.check({ atStartup: true }), true);
  assert.deepEqual(calls, ["show:updating"]);
  later();
  assert.deepEqual(calls, ["show:updating", "reload"]);
  assert.equal(guard.isBlocked(), true);
  // 何度確かめても、読み込み直しは1回だけ。
  guard.check({ atStartup: true });
  guard.update();
  assert.deepEqual(calls, ["show:updating", "reload"]);
});

test("読み込み直しても古いままなら、繰り返さずに、ボタンで試してもらう", () => {
  const { guard, calls, later } = guardWith({ newer: true, byReload: true });
  guard.check({ atStartup: true });
  later();
  assert.deepEqual(calls, ["show:ask"]);
});

test("遊んでいる途中で見つけたとき（ほかの画面・クラウド）は、読み込み直しで開いた画面でも読み込み直す", () => {
  const { guard, calls, later } = guardWith({ newer: true, byReload: true });
  guard.check();
  later();
  assert.deepEqual(calls, ["show:updating", "reload"]);
  const cloud = guardWith({ newer: false, byReload: true });
  cloud.guard.update();
  cloud.later();
  assert.deepEqual(cloud.calls, ["show:updating", "reload"]);
});

test("今の版の保存では何も出さない。確かめられないときも、遊びを止めない", () => {
  const same = guardWith({ newer: false });
  assert.equal(same.guard.check({ atStartup: true }), false);
  assert.deepEqual(same.calls, []);
  const broken = guardWith({ newer: () => { throw new Error("storage is unavailable"); } });
  assert.equal(broken.guard.check({ atStartup: true }), false);
  assert.deepEqual(broken.calls, []);
});
