// MQ-154：保存に失敗したとき、いつ・どの操作で・どんな種類の失敗かを記録する。画面は変えず、失敗はこれまでどおり呼び出し元に伝わる。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const api = require("../dist/scripts/profile-storage.js");
const { createProfileStorage, keys, saveFailureStorageKey } = api;

class MemoryStorage {
  constructor(seed = {}) { this.values = new Map(Object.entries(seed)); this.failKeys = new Set(); this.failAll = false; }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) {
    if (this.failAll || this.failKeys.has(key)) {
      const error = new Error(`Setting the value of '${key}' exceeded the quota.`);
      error.name = "QuotaExceededError";
      throw error;
    }
    this.values.set(key, String(value));
  }
  removeItem(key) { this.values.delete(key); }
}
const CHILD_NAME = "すみれ";
function makeStore(storage) {
  let id = 0;
  return createProfileStorage(storage, {
    randomUUID: () => `profile-${++id}`,
    now: () => new Date(Date.UTC(2026, 11, 30, 1, 2, 3))
  });
}
function readyStore() {
  const storage = new MemoryStorage();
  const store = makeStore(storage);
  store.createProfile(CHILD_NAME);
  store.setBestTime(4321);
  return { storage, store };
}
function quietly(run) {
  const original = console.warn;
  const warnings = [];
  console.warn = (...args) => { warnings.push(args); };
  try { run(); } finally { console.warn = original; }
  return warnings;
}

test("保存に失敗すると、いつ・どの操作かが記録され、失敗は呼び出し元に伝わる", () => {
  const { storage, store } = readyStore();
  const before = storage.getItem(keys.profiles);
  storage.failKeys.add(keys.profiles);
  let thrown = null;
  const warnings = quietly(() => {
    try { store.setBestTime(1234); } catch (error) { thrown = error; }
  });
  assert.ok(thrown, "保存の失敗が呼び出し元に伝わる");
  assert.equal(thrown.name, "QuotaExceededError");
  assert.equal(storage.getItem(keys.profiles), before, "保存済みのデータは変わらない");
  assert.equal(store.getBestTime(), 4321);

  const records = store.getSaveFailureDiagnostics();
  assert.equal(records.length, 1);
  assert.deepEqual(Object.keys(records[0]).sort(), ["bytes", "errorMessage", "errorName", "operation", "target", "ts"]);
  assert.equal(records[0].ts, "2026-12-30T01:02:03.000Z");
  assert.equal(records[0].operation, "setBestTime");
  assert.equal(records[0].target, "profiles");
  assert.equal(records[0].errorName, "QuotaExceededError");
  assert.ok(records[0].bytes > 0);
  assert.equal(warnings.length, 1, "失敗1回につき警告は1回");
  assert.deepEqual(JSON.parse(storage.getItem(saveFailureStorageKey)), records, "別のキーにも控えが残る");
  assert.deepEqual(store.getStoredSaveFailureDiagnostics(), records);
  assert.deepEqual(api.getSaveFailureDiagnostics().slice(-1), records, "ファイル全体の一覧からも読める");
});

test("失敗した操作ごとに、操作の名前が記録される", () => {
  const { storage, store } = readyStore();
  storage.failKeys.add(keys.profiles);
  storage.failKeys.add(keys.qaState);
  quietly(() => {
    assert.throws(() => store.setCollectionStages([1, 2]), { name: "QuotaExceededError" });
    assert.throws(() => store.setRecentVehicles([0]), { name: "QuotaExceededError" });
    assert.throws(() => store.setDailyMission({ date: "2026-12-30", completedCounts: {} }), { name: "QuotaExceededError" });
    assert.throws(() => store.setActiveQaState({ progressMode: true }), { name: "QuotaExceededError" });
  });
  assert.deepEqual(store.getSaveFailureDiagnostics().map((entry) => [entry.operation, entry.target]), [
    ["setCollectionStages", "profiles"], ["setRecentVehicles", "profiles"], ["setDailyMission", "profiles"], ["setActiveQaState", "qaState"]
  ]);
});

test("記録は直近20件までにとどめる", () => {
  const { storage, store } = readyStore();
  storage.failKeys.add(keys.profiles);
  quietly(() => {
    for (let index = 0; index < 30; index += 1) assert.throws(() => store.setBestTime(1000 + index));
  });
  assert.equal(store.getSaveFailureDiagnostics().length, 20);
  assert.equal(JSON.parse(storage.getItem(saveFailureStorageKey)).length, 20);
  assert.ok(api.getSaveFailureDiagnostics().length <= 20);
  assert.ok(storage.getItem(saveFailureStorageKey).length < 8000, "控えは小さい");
});

test("控えの保存にも失敗しても、記録は残り、元の失敗がそのまま伝わる", () => {
  const { storage, store } = readyStore();
  const before = storage.getItem(keys.profiles);
  storage.failAll = true;
  let thrown = null;
  quietly(() => {
    try { store.setBestTime(1234); } catch (error) { thrown = error; }
  });
  assert.equal(thrown.name, "QuotaExceededError");
  assert.match(thrown.message, /profiles-v1/, "控えの失敗ではなく、元の保存の失敗が伝わる");
  assert.equal(store.getSaveFailureDiagnostics().length, 1);
  assert.equal(storage.getItem(saveFailureStorageKey), null);
  assert.equal(storage.getItem(keys.profiles), before);
});

test("控えが壊れていても、console が使えなくても、記録で落ちない", () => {
  const { storage, store } = readyStore();
  storage.values.set(saveFailureStorageKey, "{こわれた");
  storage.failKeys.add(keys.profiles);
  const original = console.warn;
  console.warn = () => { throw new Error("console broken"); };
  try {
    assert.throws(() => store.setBestTime(1234), { name: "QuotaExceededError" });
  } finally { console.warn = original; }
  assert.equal(store.getSaveFailureDiagnostics().length, 1);
  assert.equal(JSON.parse(storage.getItem(saveFailureStorageKey)).length, 1);
});

test("記録に、子どもの名前や学習の内容を書かない", () => {
  const { storage, store } = readyStore();
  storage.failKeys.add(keys.profiles);
  quietly(() => {
    assert.throws(() => store.setDisplayName(store.getActiveProfileId(), "あたらしいなまえ"));
    assert.throws(() => store.setCollectionStages([5, 4, 3]));
  });
  const text = JSON.stringify(store.getSaveFailureDiagnostics()) + storage.getItem(saveFailureStorageKey);
  assert.ok(!text.includes(CHILD_NAME));
  assert.ok(!text.includes("あたらしいなまえ"));
  assert.ok(!text.includes("profile-1"), "プロフィールIDも書かない");
  assert.ok(!text.includes("displayName"));
});

test("保存に成功している間は、何も記録せず、控えのキーも作らない", () => {
  const { storage, store } = readyStore();
  store.setCollectionStages([1]);
  assert.deepEqual(store.getSaveFailureDiagnostics(), []);
  assert.deepEqual(store.getStoredSaveFailureDiagnostics(), []);
  assert.equal(storage.getItem(saveFailureStorageKey), null);
});

test("控えのキーは、プロフィールの保存キーと別で、端末間の移行やクラウド同期の対象に入らない", () => {
  assert.equal(typeof saveFailureStorageKey, "string");
  assert.ok(!Object.values(keys).includes(saveFailureStorageKey));
  assert.ok(!Object.values(api.legacyKeys).includes(saveFailureStorageKey));
  // 端末間の移行は "warizan-robot:" で始まるキーをすべて運ぶ。
  assert.ok(!saveFailureStorageKey.startsWith("warizan-robot:"));
  const read = (file) => fs.readFileSync(path.join(__dirname, "..", "dist", "scripts", file), "utf8");
  assert.equal(require("../dist/scripts/storage-keys.js").APP_PREFIX, "warizan-robot:");
  for (const file of ["family-sync.js", "profile-transfer.js", "family-account.js"]) {
    assert.ok(!read(file).includes("save-failure"), `${file} は控えを扱わない`);
  }
});
