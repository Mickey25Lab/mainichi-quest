// MQ-154（第2歩）：profile-storage.js を通らない保存の失敗も、同じ一覧に記録する。
// 画面と呼び出し元の動きは変えない。記録の部品がなくても、それぞれの部品はこれまでどおり動く。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const api = require("../dist/scripts/profile-storage.js");
const vehicleRequest = require("../dist/scripts/vehicle-request.js");
const avatar = require("../dist/scripts/player-avatar.js");
const { createFamilySync } = require("../dist/scripts/family-sync.js");
const { createProfileStorage, saveFailureStorageKey } = api;

const CHILD_ID = "kodomo-no-id-123";
const FIELDS = ["bytes", "errorMessage", "errorName", "operation", "target", "ts"];

// ブラウザと同じように、失敗の説明に保存キーを入れる。
class MemoryStorage {
  constructor(seed = {}) { this.values = new Map(Object.entries(seed)); this.fail = () => false; }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) {
    if (this.fail(key)) {
      const error = new Error(`Failed to execute 'setItem' on 'Storage': Setting the value of '${key}' exceeded the quota.`);
      error.name = "QuotaExceededError";
      throw error;
    }
    this.values.set(key, String(value));
  }
  removeItem(key) { this.values.delete(key); }
}
const failing = (match, seed) => Object.assign(new MemoryStorage(seed), { fail: (key) => key !== saveFailureStorageKey && match(key) });
function quietly(run) {
  const original = console.warn;
  console.warn = () => {};
  try { return run(); } finally { console.warn = original; }
}
async function quietlyAsync(run) {
  const original = console.warn;
  console.warn = () => {};
  try { return await run(); } finally { console.warn = original; }
}
const count = () => api.getSaveFailureDiagnostics().length;
const last = () => api.getSaveFailureDiagnostics().at(-1);
const stored = (storage) => JSON.parse(storage.getItem(saveFailureStorageKey) || "[]");
// 記録の部品がない状態（部品を単独で読み込んだとき）にする。
function withoutRecorder(run) {
  const saved = globalThis.MQProfileStorage;
  delete globalThis.MQProfileStorage;
  const restore = () => { globalThis.MQProfileStorage = saved; };
  let result;
  try { result = run(); } catch (error) { restore(); throw error; }
  if (result && typeof result.then === "function") return result.finally(restore);
  restore();
  return result;
}
function assertNothingPersonal(text, extra = []) {
  for (const word of [CHILD_ID, "すみれ", "mq.dolch-test", "mq-family:", "maique:", "displayName", ...extra]) {
    assert.ok(!text.includes(word), `記録に「${word}」を書かない`);
  }
}

test("記録の入口：決まった名前だけを受け取り、保存キーと値は残さない", () => {
  const storage = new MemoryStorage();
  const key = `mq.dolch-test.v1.${CHILD_ID}`;
  const error = Object.assign(new Error(`Setting the value of '${key}' exceeded the quota.`), { name: "QuotaExceededError" });
  quietly(() => api.recordSaveFailure({ operation: "dolchPersist", target: "dolchHistory", key, value: `{"name":"すみれ"}`, error, storage }));
  const entry = last();
  assert.deepEqual(Object.keys(entry).sort(), FIELDS);
  assert.equal(entry.operation, "dolchPersist");
  assert.equal(entry.target, "dolchHistory");
  assert.equal(entry.errorName, "QuotaExceededError");
  assert.equal(entry.errorMessage, "Setting the value of '[key]' exceeded the quota.");
  assert.equal(entry.bytes, 14);
  assert.match(entry.ts, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(stored(storage), [entry], "プロフィールの保存と同じ控えのキーに残る");
  assertNothingPersonal(JSON.stringify(entry) + storage.getItem(saveFailureStorageKey));

  // 名前の代わりに保存キーを渡されても、そのまま書かない。
  quietly(() => api.recordSaveFailure({ operation: key, target: key, key, value: "x", error, storage }));
  assert.equal(last().target, "other");
  assert.equal(last().operation, "unknown");
  // 長い説明の途中でキーが切れても、キーの一部が残らない。
  const long = Object.assign(new Error("x".repeat(150) + key), { name: "QuotaExceededError" });
  quietly(() => api.recordSaveFailure({ operation: "dolchPersist", target: "dolchHistory", key, value: "x", error: long, storage }));
  assert.ok(last().errorMessage.length <= 160);
  assertNothingPersonal(JSON.stringify(api.getSaveFailureDiagnostics()) + storage.getItem(saveFailureStorageKey));
});

test("記録の入口：何を渡されても例外を投げず、storage がなければ控えを作らない", () => {
  const broken = { getItem() { throw new Error("no storage"); }, setItem() { throw new Error("no storage"); } };
  const hostile = { get name() { throw new Error("name"); }, get message() { throw new Error("message"); } };
  const original = console.warn;
  console.warn = () => { throw new Error("console broken"); };
  try {
    const before = count();
    for (const detail of [undefined, null, 1, "x", {}, { operation: {}, target: [], key: 5, value: {}, error: hostile, storage: broken }]) {
      assert.doesNotThrow(() => api.recordSaveFailure(detail));
    }
    assert.ok(count() > before || count() === 20);
  } finally { console.warn = original; }
  const storage = new MemoryStorage();
  quietly(() => api.recordSaveFailure({ operation: "importProfiles", target: "transfer", key: "k", value: "v", error: new Error("e") }));
  assert.equal(last().target, "transfer");
  assert.equal(storage.getItem(saveFailureStorageKey), null);
  assert.ok(count() <= 20, "直近20件まで");
});

test("のりもののリクエスト：失敗を記録し、同じ失敗をそのまま伝える", () => {
  const selected = vehicleRequest.master.slice(0, 2).map((item) => item.id);
  const ballot = { profileId: CHILD_ID, date: "2026-12-30", selected };
  for (const [operation, key, run] of [
    ["markPending", "maique:vehicle-request-pending-v1", (storage) => vehicleRequest.markPending(storage, ballot)],
    ["record", "maique:vehicle-requests-v1", (storage) => vehicleRequest.record(storage, ballot)]
  ]) {
    const storage = failing((name) => name === key);
    let thrown = null;
    quietly(() => { try { run(storage); } catch (error) { thrown = error; } });
    assert.equal(thrown?.name, "QuotaExceededError", `${operation} の失敗が呼び出し元に伝わる`);
    assert.match(thrown.message, new RegExp(key), "記録のために、元の失敗を書き換えない");
    assert.equal(storage.getItem(key), null);
    assert.deepEqual([last().operation, last().target], [operation, "vehicleRequest"]);
    assert.ok(last().bytes > 0);
    assert.deepEqual(stored(storage), [last()]);
    assertNothingPersonal(JSON.stringify(last()), selected);

    const before = count();
    withoutRecorder(() => {
      assert.throws(() => run(storage), { name: "QuotaExceededError" }, "記録の部品がなくても、同じ失敗が伝わる");
      const working = new MemoryStorage();
      run(working);
      assert.ok(working.getItem(key), "記録の部品がなくても保存できる");
    });
    assert.equal(count(), before);
  }
  // 保存できている間は、何も記録しない。
  const storage = new MemoryStorage();
  const before = count();
  assert.equal(vehicleRequest.record(storage, ballot), true);
  vehicleRequest.markPending(storage, ballot);
  assert.equal(count(), before);
  assert.equal(storage.getItem(saveFailureStorageKey), null);
});

test("アバターの性別：失敗を記録し、同じ失敗をそのまま伝える", () => {
  const storage = failing((key) => key === avatar.GENDERS_KEY);
  let thrown = null;
  quietly(() => { try { avatar.rememberGenders(storage, { [CHILD_ID]: "girl" }); } catch (error) { thrown = error; } });
  assert.equal(thrown?.name, "QuotaExceededError");
  assert.equal(storage.getItem(avatar.GENDERS_KEY), null);
  assert.deepEqual([last().operation, last().target], ["rememberGenders", "avatar"]);
  assert.deepEqual(stored(storage), [last()]);
  assertNothingPersonal(JSON.stringify(last()), ["girl", "genders"]);

  const before = count();
  withoutRecorder(() => {
    assert.throws(() => avatar.rememberGenders(storage, { [CHILD_ID]: "girl" }), { name: "QuotaExceededError" });
    const working = new MemoryStorage();
    assert.equal(avatar.rememberGenders(working, { [CHILD_ID]: "girl" }), true);
    assert.equal(avatar.rememberGenders(working, { [CHILD_ID]: "girl" }), false);
  });
  assert.equal(count(), before);
});

// --- クラウドへの控え（family-sync.js）。サーバーの代わりに、最後に受け取った記録を返すだけの相手を使う。 ---
const USER_ID = "user-id-456";
const progress = (n) => Array.from({ length: 20 }, (_, i) => ({ discovered: i < n, friendship: i < n ? 5 : 0, friendly: i < n, stage: 1, energy: 0, masterMedal: false }));
function fakeCloud() {
  const cloud = { save: null, calls: [] };
  cloud.api = async (method, _path, body) => {
    cloud.calls.push(method);
    if (method === "PUT") cloud.save = { version: (cloud.save?.version ?? 0) + 1, savedAt: 1, profile: JSON.parse(JSON.stringify(body.profile)) };
    return { save: cloud.save && JSON.parse(JSON.stringify(cloud.save)) };
  };
  return cloud;
}
function device(cloud, storage = new MemoryStorage()) {
  const store = createProfileStorage(storage);
  const links = {};
  const sync = createFamilySync({ storage, createStore: createProfileStorage, readLinks: () => links, api: cloud.api, now: () => 1 });
  return { storage, store, links, sync, link: (id) => { links[USER_ID] = id; } };
}
// 家庭アカウントができる前からの記録。英単語テストと、のりものの希望も含む。
function oldRecords(d) {
  const { profileId } = d.store.createProfile("すみれ", { initialModeIds: ["counting1"] });
  d.store.setActiveProfile(profileId);
  d.store.initializePointLedger(progress(0));
  d.store.commitRewardProgressWithPoints(progress(6));
  d.storage.setItem(`mq.dolch-test.v1.${encodeURIComponent(profileId)}.part2`, JSON.stringify({ version: 1, runs: [{ score: 9 }], words: {} }));
  d.storage.setItem("maique:vehicle-requests-v1", JSON.stringify([{ profileId, date: "2026-12-01", selected: ["a"] }]));
  return profileId;
}
const createPlayer = (name, target) => target.createProfile(name, { initialModeIds: ["counting1"] });

test("クラウドへの控え：端末への保存の失敗を記録し、同じ失敗をそのまま伝える", async () => {
  await quietlyAsync(async () => {
    // 引き継ぐ前の控えを保存できない → クラウドへ送らずに止まる（これまでどおり）。
    const cloud = fakeCloud();
    const a = device(cloud);
    const profileId = oldRecords(a);
    const kept = a.storage.getItem(a.store.keys.profiles);
    a.storage.fail = (key) => key.startsWith("mq-family:adopt-backup-v1:");
    await assert.rejects(a.sync.adopt(USER_ID, profileId, a.link), { name: "QuotaExceededError" });
    assert.deepEqual(cloud.calls, [], "控えを保存できなければ、クラウドへ送らない");
    assert.deepEqual(a.links, {});
    assert.equal(a.storage.getItem(a.store.keys.profiles), kept, "端末の記録は変わらない");
    assert.deepEqual([last().operation, last().target], ["adoptBackup", "familySync"]);
    assert.deepEqual(stored(a.storage), [last()]);
    assertNothingPersonal(JSON.stringify(last()), [profileId, USER_ID]);

    // 送った後の状態を保存できない。
    a.storage.fail = (key) => key === "mq-family:sync-v1";
    await assert.rejects(a.sync.adopt(USER_ID, profileId, a.link), { name: "QuotaExceededError" });
    assert.deepEqual([last().operation, last().target], ["setUserState", "familySync"]);
    assertNothingPersonal(JSON.stringify(last()), [profileId, USER_ID]);
    a.storage.fail = () => false;
    await a.sync.adopt(USER_ID, profileId, a.link);
    assert.equal(a.storage.getItem(a.store.keys.profiles), kept);

    // 控え（失敗の記録）は、クラウドへ送る記録に入らない。
    assert.ok(a.storage.getItem(saveFailureStorageKey));
    const sent = JSON.stringify(cloud.save);
    for (const word of ["save-failure", "adoptBackup", "QuotaExceededError", "errorName"]) assert.ok(!sent.includes(word), `クラウドへ「${word}」を送らない`);

    // 新しい端末で、英単語テストの記録・のりものの希望を書き戻せない。
    for (const [operation, match] of [
      ["restoreDolch", (key) => key.startsWith("mq.dolch-test.v1.")],
      ["restoreVehicleRequests", (key) => key === "maique:vehicle-requests-v1"]
    ]) {
      const b = device(cloud, failing(match));
      await assert.rejects(b.sync.moveHere(USER_ID, "すみれ", createPlayer, b.link), { name: "QuotaExceededError" });
      assert.deepEqual(b.links, {}, "書き戻せなければ、子どもと対応させない");
      assert.deepEqual([last().operation, last().target], [operation, "familySync"]);
      assert.deepEqual(stored(b.storage), [last()]);
      assertNothingPersonal(JSON.stringify(last()), [profileId, USER_ID]);
    }

    // クラウドのほうが新しいとき、置き換える前の控えを保存できない → 置き換えずに止まる。
    cloud.save = { ...cloud.save, version: cloud.save.version + 1, profile: { ...cloud.save.profile, energyCapsuleCount: 99 } };
    a.storage.fail = (key) => key.startsWith("mq-family:backup-v1:");
    await assert.rejects(a.sync.moveHere(USER_ID, "すみれ", createPlayer, a.link), { name: "QuotaExceededError" });
    assert.equal(a.storage.getItem(a.store.keys.profiles), kept, "控えを保存できなければ、端末の記録を置き換えない");
    assert.deepEqual([last().operation, last().target], ["moveHereBackup", "familySync"]);
    assertNothingPersonal(JSON.stringify(api.getSaveFailureDiagnostics()) + a.storage.getItem(saveFailureStorageKey), [profileId, USER_ID]);
  });
});

test("クラウドへの控え：記録の部品がなくても、同じ失敗が伝わり、成功時は何も記録しない", async () => {
  const cloud = fakeCloud();
  const a = device(cloud);
  const profileId = oldRecords(a);
  const before = count();
  await withoutRecorder(async () => {
    a.storage.fail = (key) => key.startsWith("mq-family:adopt-backup-v1:");
    await assert.rejects(a.sync.adopt(USER_ID, profileId, a.link), { name: "QuotaExceededError" });
    assert.deepEqual(cloud.calls, []);
    a.storage.fail = () => false;
    await a.sync.adopt(USER_ID, profileId, a.link);
  });
  assert.deepEqual(a.links, { [USER_ID]: profileId });
  const b = device(cloud);
  await b.sync.moveHere(USER_ID, "すみれ", createPlayer, b.link);
  assert.equal(count(), before);
  assert.equal(a.storage.getItem(saveFailureStorageKey), null);
  assert.equal(b.storage.getItem(saveFailureStorageKey), null);
});

// --- 英単語テストと、えいごのことば。画面の代わりに、最小の部品で動かす（tests/word-lesson.test.cjs と同じやり方）。 ---
const read = (file) => fs.readFileSync(path.resolve(__dirname, "../dist/scripts", file), "utf8");
const lessonSource = read("word-lesson.js"), dolchSource = read("dolch-test.js");
const WORDS = ["AA", "BB", "CC", "DD", "EE", "FF", "GG", "HH", "II", "JJ", "KK", "LL"];
function lessonHarness({ storage, recorder }) {
  const els = new Map(), timers = new Map(), spoken = [], warnings = [];
  const counts = { complete: 0, results: 0 };
  let id = 0, now = 0, voice = null;
  class El {
    constructor() { Object.assign(this, { children: [], handlers: {}, dataset: {}, hidden: false, disabled: false, className: "", textContent: "", innerHTML: "" }); }
    append(...nodes) { nodes.forEach((node) => { node.parent = this; this.children.push(node); }); }
    replaceChildren(...nodes) { this.children = nodes; }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter((node) => node !== this); }
    addEventListener(name, fn) { this.handlers[name] = fn; }
    setAttribute(name, value) { this[name] = value; }
    style = {};
    click() { if (!this.disabled) this.handlers.click?.(); }
    decode() { return Promise.resolve(); }
  }
  const setTimeout = (fn, ms) => { timers.set(++id, { fn, at: now + ms }); return id; };
  const clearTimeout = (key) => timers.delete(key);
  const document = {
    hidden: false, createElement: () => new El(), addEventListener() {},
    getElementById(key) { if (!els.has(key)) els.set(key, new El()); return els.get(key); }
  };
  const vocabulary = () => WORDS.map((word) => ({ word, label: word, meaning: word }));
  const window = {
    MQStorageKeys: require("../dist/scripts/storage-keys.js"),
    setTimeout, clearTimeout, addEventListener() {},
    MQPhonicsWords: {
      alphabetFontsReady: Promise.resolve(), prepareReadingFonts: () => Promise.resolve(), appendSpelledWord() {}, shuffle: (items) => [...items],
      getBasicVocabulary: vocabulary, getPart2Vocabulary: vocabulary, getPart3Vocabulary: vocabulary
    },
    MQEnglishVoice: {
      prepare() {}, keepOpen() {}, stop() { if (voice) timers.delete(voice); voice = null; },
      speak(word, handlers) {
        this.stop();
        if (!handlers.japanese) spoken.push(word);
        voice = setTimeout(() => { voice = null; handlers.onend?.(); }, 500);
      }
    }
  };
  if (recorder) window.MQProfileStorage = recorder;
  const sandbox = {
    window, document, localStorage: storage, navigator: {}, console: { ...console, warn: (...args) => warnings.push(args) },
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {},
    Image: class extends El {}, Date: class extends Date { static now() { return now; } }
  };
  vm.createContext(sandbox);
  vm.runInContext("Math.random = () => .999;", sandbox);
  vm.runInContext(dolchSource, sandbox);
  vm.runInContext(lessonSource, sandbox);
  const get = (key) => document.getElementById(key), flush = () => new Promise((resolve) => setImmediate(resolve));
  async function run(ms) {
    const end = now + ms;
    for (;;) {
      const next = [...timers].filter(([, timer]) => timer.at <= end).sort((x, y) => x[1].at - y[1].at)[0];
      if (!next) break;
      now = next[1].at;
      timers.delete(next[0]);
      next[1].fn();
      await flush();
    }
    now = end;
  }
  return {
    get, run, counts, warnings, window,
    async lessonRound(today) {
      await window.MQWordLesson.start({ profileId: CHILD_ID, today, show() {}, onComplete: () => counts.complete++, onQuit() {}, onQuitRequest() {} });
      window.MQWordLesson.begin();
      await run(300000);
    },
    async dolchTest() {
      window.MQDolchTest.start({ profileId: CHILD_ID, onComplete: () => counts.complete++, onQuit() {}, onResult: () => { counts.results++; } });
      const card = (word) => get("dolch-test-board").children.find((item) => item.dataset.word === word);
      for (let index = 0; index < WORDS.length; index++) {
        const word = spoken.at(-1);
        card(word).click(); await run(500);
        card(word).click(); await run(500);
      }
    }
  };
}
const dolchKeyOf = (id) => `mq.dolch-test.v1.${encodeURIComponent(id)}`;

test("えいごのことば：保存に失敗しても学習は最後まで進み、失敗が記録される", async () => {
  const storage = failing((key) => key.startsWith("mq.dolch-test.v1."));
  const h = lessonHarness({ storage, recorder: api });
  await quietlyAsync(() => h.lessonRound("2026-12-30"));
  assert.equal(h.counts.complete, 1, "保存できなくても、学習は終わりまで進む");
  assert.equal(storage.getItem(dolchKeyOf(CHILD_ID)), null);
  assert.ok(h.warnings.some(([text]) => text === "Could not save word lesson progress"), "これまでの警告もそのまま出る");
  assert.deepEqual([last().operation, last().target], ["updateLesson", "wordLesson"]);
  assert.ok(last().bytes > 0);
  assert.equal(stored(storage).at(-1).target, "wordLesson");
  assertNothingPersonal(JSON.stringify(api.getSaveFailureDiagnostics().filter((entry) => entry.target === "wordLesson")) + storage.getItem(saveFailureStorageKey));

  // 記録の部品がなくても、同じように進む。
  const before = count();
  const alone = lessonHarness({ storage: failing((key) => key.startsWith("mq.dolch-test.v1.")) });
  await alone.lessonRound("2026-12-30");
  assert.equal(alone.counts.complete, 1);
  assert.ok(alone.warnings.some(([text]) => text === "Could not save word lesson progress"));
  assert.equal(count(), before);

  // 保存できている間は、何も記録しない。
  const working = new MemoryStorage();
  const ok = lessonHarness({ storage: working, recorder: api });
  await ok.lessonRound("2026-12-30");
  assert.deepEqual(JSON.parse(working.getItem(dolchKeyOf(CHILD_ID))).lesson, { rounds: 1 });
  assert.equal(count(), before);
  assert.equal(working.getItem(saveFailureStorageKey), null);
});

test("英単語テスト：結果を保存できなくても結果の画面まで進み、失敗が記録される", async () => {
  const storage = failing((key) => key.startsWith("mq.dolch-test.v1."));
  const h = lessonHarness({ storage, recorder: api });
  await quietlyAsync(() => h.dolchTest());
  assert.equal(h.counts.results, 1, "保存できなくても、結果の画面まで進む");
  assert.equal(h.get("dolch-test-score-spelling").textContent, "12 / 12");
  assert.equal(storage.getItem(dolchKeyOf(CHILD_ID)), null);
  assert.equal(h.warnings.filter(([text]) => text === "Could not save Dolch test results").length, 1, "これまでの警告もそのまま出る");
  assert.deepEqual([last().operation, last().target], ["dolchPersist", "dolchHistory"]);
  assert.ok(last().bytes > 0);
  assert.equal(stored(storage).at(-1).target, "dolchHistory");
  assertNothingPersonal(JSON.stringify(api.getSaveFailureDiagnostics().filter((entry) => entry.target === "dolchHistory")) + storage.getItem(saveFailureStorageKey), WORDS.map((word) => `"${word}"`));

  const before = count();
  const alone = lessonHarness({ storage: failing((key) => key.startsWith("mq.dolch-test.v1.")) });
  await alone.dolchTest();
  assert.equal(alone.counts.results, 1);
  assert.equal(alone.get("dolch-test-score-spelling").textContent, "12 / 12");
  assert.equal(alone.warnings.filter(([text]) => text === "Could not save Dolch test results").length, 1);
  assert.equal(count(), before);

  const working = new MemoryStorage();
  const ok = lessonHarness({ storage: working, recorder: api });
  await ok.dolchTest();
  assert.equal(JSON.parse(working.getItem(dolchKeyOf(CHILD_ID))).runs.length, 1);
  assert.equal(count(), before);
  assert.equal(working.getItem(saveFailureStorageKey), null);
});

test("新しく記録する部品は、控えのキーを自分では扱わず、保存キーや値を名前として渡さない", () => {
  const labels = {
    "dolch-test.js": ["dolchHistory"], "learning-records.js": ["learningRecords"], "word-lesson.js": ["wordLesson"], "vehicle-request.js": ["vehicleRequest"], "player-avatar.js": ["avatar"],
    "family-account.js": ["familyAccount"], "family-sync.js": ["familySync"], "profile-transfer.js": ["transfer"],
    "player-delete.js": ["playerDelete"] // MQ-160
  };
  for (const [file, expected] of Object.entries(labels)) {
    const source = read(file);
    assert.ok(!source.includes("save-failure"), `${file} は控えのキーを直接扱わない`);
    const targets = [...source.matchAll(/recordSaveFailure\?\.\(\{[^}]*?target: ?"([^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual([...new Set(targets)], expected, `${file} は決まった名前で記録する`);
  }
});
