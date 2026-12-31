// MQ-160：プレイヤーを消す。消す子の分だけが消え、ほかの子の記録は1文字も変わらないことを確かめる。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const playerDelete = require("../dist/scripts/player-delete.js");
const { createProfileStorage } = require("../dist/scripts/profile-storage.js");
const { createPlayerDelete } = playerDelete;

const P = "warizan-robot:";
const LEGACY = ["best-time-ms", "vehicle-collection-v1", "recent-vehicles-v1", "history", "ranking", "top-collection-last-used-jst", "reward-progress-phase1-v1"].map((name) => P + name);
const dolch = (id, part = "") => `mq.dolch-test.v1.${encodeURIComponent(id)}${part}`;

// localStorage と同じ形。failOn に入れたキーへの書き込み・削除は失敗する。
function memoryStorage() {
  const map = new Map();
  const storage = {
    failOn: new Set(), writes: [],
    get length() { return map.size; },
    key: (index) => [...map.keys()][index] ?? null,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem(key, value) { if (storage.failOn.has(key)) throw new Error("QuotaExceededError"); storage.writes.push(key); map.set(key, String(value)); },
    removeItem(key) { if (storage.failOn.has(key)) throw new Error("SecurityError"); storage.writes.push(key); map.delete(key); },
    dump: () => Object.fromEntries(map)
  };
  return storage;
}

// 2人（そら・うみ）が遊んでいる端末。どちらも家庭アカウントの子どもと対応している。
function device() {
  const storage = memoryStorage();
  const store = createProfileStorage(storage);
  const sora = store.createProfile("そら");
  const umi = store.createProfile("うみ");
  store.setActiveProfile(sora.profileId);
  const [soraUser, umiUser] = ["usr_" + "a".repeat(32), "usr_" + "b".repeat(32)];
  const set = (key, value) => storage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  set(P + "bgm-enabled-v1", "false");
  set(P + "profile-qa-state-v1", { [sora.profileId]: {}, [umi.profileId]: {} });
  for (const [id, n] of [[sora.profileId, 1], [umi.profileId, 2]]) {
    set(dolch(id), { version: 1, runs: [{ n }], words: {} });
    set(dolch(id, ".part2"), { version: 1, runs: [{ n: n + 10 }], words: {} });
    set(dolch(id, ".part3"), { version: 1, runs: [{ n: n + 20 }], words: {} });
    set(P + "learning-records-v1:" + id, { version: 1, rounds: ["subtraction2 1 13-7=6o" + n] }); // MQ-109
  }
  set("maique:vehicle-requests-v1", [
    { profileId: sora.profileId, date: "2027-01-01", text: "a" }, { profileId: umi.profileId, date: "2027-01-01", text: "b" },
    { profileId: sora.profileId, date: "2027-01-02", text: "c" }, { profileId: umi.profileId, date: "2027-01-03", text: "d" }
  ]);
  set("mq-family:genders-v1", { schemaVersion: 1, genders: { [sora.profileId]: "girl", [umi.profileId]: "boy" } });
  set("mq-family:links-v1", { schemaVersion: 1, links: { [soraUser]: sora.profileId, [umiUser]: umi.profileId } });
  set("mq-family:sync-v1", { schemaVersion: 1, users: { [soraUser]: { version: 4, core: "x", sent: [] }, [umiUser]: { version: 7, core: "y", sent: [] } } });
  set("mq-family:adopting-v1", { [umi.profileId]: umiUser });
  set("mq-family:backup-v1:" + soraUser, { savedAt: 1, profile: { profileId: sora.profileId } });
  set("mq-family:backup-v1:" + umiUser, { savedAt: 2, profile: { profileId: umi.profileId } });
  set("mq-family:backup-v1:usr_" + "c".repeat(32), { savedAt: 3, profile: { profileId: sora.profileId } }); // 対応が外れた後に残った、そらの控え
  set("mq-family:adopt-backup-v1:" + sora.profileId, { savedAt: 1, profile: { profileId: sora.profileId } });
  set("mq-family:adopt-backup-v1:" + umi.profileId, { savedAt: 2, profile: { profileId: umi.profileId } });
  set("mq-001:save-failure-diagnostics-v1", []);
  storage.writes.length = 0;
  const calls = [];
  const api = async (method, path) => {
    calls.push(`${method} ${path}`);
    if (api.fail) throw Object.assign(new Error("x"), { code: api.fail });
    if (path === "account") return { account: { users: api.users ?? [] } };
    return { ok: true };
  };
  return { storage, store, sora, umi, soraUser, umiUser, calls, api, deleter: createPlayerDelete({ storage, api }) };
}
const profilesOf = (dump) => JSON.parse(dump[P + "profiles-v1"]).profiles;
const rawProfile = (dump, id) => {
  // ほかの子の1人分を、保存されている文字のまま取り出す。
  const text = dump[P + "profiles-v1"];
  const entry = JSON.stringify(profilesOf(dump).find((item) => item.profileId === id));
  assert.ok(text.includes(entry));
  return entry;
};

test("消す子の記録・共有の保存の中の分・控えがすべて消え、ほかの子の記録は1文字も変わらない", async () => {
  const d = device();
  const before = d.storage.dump();
  const result = await d.deleter.remove({ profileId: d.sora.profileId, typedName: "そら" });
  assert.deepEqual(result, { status: "deleted", cloud: true });
  assert.deepEqual(d.calls, [`DELETE users/${d.soraUser}/save`]);
  const after = d.storage.dump();

  // そらの分は、どこにも残っていない。
  const everything = JSON.stringify(after);
  assert.ok(!everything.includes(d.sora.profileId));
  assert.ok(!everything.includes(d.soraUser));
  assert.ok(!everything.includes("そら"));
  for (const key of [dolch(d.sora.profileId), dolch(d.sora.profileId, ".part2"), dolch(d.sora.profileId, ".part3"),
    "mq-family:backup-v1:" + d.soraUser, "mq-family:backup-v1:usr_" + "c".repeat(32), "mq-family:adopt-backup-v1:" + d.sora.profileId]) {
    assert.equal(Object.hasOwn(after, key), false, key);
  }
  assert.deepEqual(profilesOf(after).map((item) => item.displayName), ["うみ"]);
  assert.equal(after[P + "active-profile-id-v1"], d.umi.profileId); // 選んでいた子を消したら、残った子を選ぶ

  // うみの分は、保存されている文字のまま。
  assert.equal(rawProfile(after, d.umi.profileId), rawProfile(before, d.umi.profileId));
  for (const key of [dolch(d.umi.profileId), dolch(d.umi.profileId, ".part2"), dolch(d.umi.profileId, ".part3"),
    "mq-family:backup-v1:" + d.umiUser, "mq-family:adopt-backup-v1:" + d.umi.profileId,
    P + "bgm-enabled-v1", "mq-001:save-failure-diagnostics-v1"]) {
    assert.equal(after[key], before[key], key);
  }
  assert.equal(after["maique:vehicle-requests-v1"], JSON.stringify(JSON.parse(before["maique:vehicle-requests-v1"]).filter((row) => row.profileId === d.umi.profileId)));
  assert.equal(after["mq-family:genders-v1"], JSON.stringify({ schemaVersion: 1, genders: { [d.umi.profileId]: "boy" } }));
  assert.equal(after["mq-family:links-v1"], JSON.stringify({ schemaVersion: 1, links: { [d.umiUser]: d.umi.profileId } }));
  assert.equal(after["mq-family:sync-v1"], JSON.stringify({ schemaVersion: 1, users: { [d.umiUser]: { version: 7, core: "y", sent: [] } } }));
  assert.equal(after["mq-family:adopting-v1"], before["mq-family:adopting-v1"]);
  assert.equal(after[P + "profile-qa-state-v1"], JSON.stringify({ [d.umi.profileId]: {} }));
  // 残ったキーは、消す前からあったものだけ。新しいキーは増えない。
  assert.deepEqual(Object.keys(after).filter((key) => !Object.hasOwn(before, key)), []);
  // 残った子は、今までどおり読める。
  assert.deepEqual(d.store.listProfiles().map((item) => item.profileId), [d.umi.profileId]);
});

test("名前がちがう・入力がないときは、通信もせず、何も変わらない", async () => {
  const d = device();
  const before = JSON.stringify(d.storage.dump());
  for (const typedName of [undefined, null, "", "   ", "うみ", "そら2", "ソラ", "そ ら", 0, ["そら"], { toString: () => "そら" }]) {
    assert.deepEqual(await d.deleter.remove({ profileId: d.sora.profileId, typedName }), { status: "name_mismatch" });
  }
  assert.deepEqual(await d.deleter.remove({ profileId: d.sora.profileId }), { status: "name_mismatch" });
  assert.deepEqual(await d.deleter.remove(), { status: "not_found" });
  assert.deepEqual(await d.deleter.remove({ profileId: "no-such-player", typedName: "そら" }), { status: "not_found" });
  assert.deepEqual(d.calls, []);
  assert.deepEqual(d.storage.writes, []);
  assert.equal(JSON.stringify(d.storage.dump()), before);
  // 前後の空白だけは無視する。
  assert.equal((await d.deleter.remove({ profileId: d.sora.profileId, typedName: "  そら\n" })).status, "deleted");
});

test("消す処理は、名前の確認を通る入口（remove）からしか呼べない", () => {
  assert.deepEqual(Object.keys(playerDelete).sort(), ["createPlayerDelete", "mount"]);
  const d = device();
  assert.deepEqual(Object.keys(d.deleter).sort(), ["describe", "listPlayers", "remove"]);
  // describe と listPlayers は読むだけ。
  d.deleter.describe(d.sora.profileId); d.deleter.listPlayers();
  assert.deepEqual(d.storage.writes, []);
  // 画面のコードも、remove 以外に消す手段を持たない。ほかのスクリプトは、この部品の消す処理を呼ばない。
  const scripts = path.join(__dirname, "../dist/scripts");
  const source = fs.readFileSync(path.join(scripts, "player-delete.js"), "utf8");
  assert.equal(source.match(/\bapply\(/g).length, 2); // 定義と、remove の中の1回だけ
  assert.equal(source.match(/removeFromCloud\(/g).length, 2);
  for (const file of [...fs.readdirSync(scripts).filter((name) => name.endsWith(".js") && name !== "player-delete.js").map((name) => path.join(scripts, name)), path.join(scripts, "../app.js")]) {
    assert.ok(!fs.readFileSync(file, "utf8").includes("MQPlayerDelete"), file);
  }
  // データ移行の画面には、もう消す機能がない。
  const transfer = fs.readFileSync(path.join(scripts, "profile-transfer.js"), "utf8");
  assert.ok(!/プロフィール削除|選択したプロフィールを削除|mq-transfer-delete/.test(transfer));
});

test("クラウドを先に消す。通信できないとき・断られたときは、端末の記録を何も消さない", async () => {
  for (const [code, status] of [["offline", "offline"], ["internal_error", "offline"], [undefined, "offline"], ["not_configured", "offline"],
    ["user_suspended", "suspended"], ["user_not_found", "other_account"], ["moved", "moved"], ["signed_out", "signed_out"], ["unauthenticated", "signed_out"]]) {
    const d = device();
    d.api.fail = code ?? "something";
    const before = JSON.stringify(d.storage.dump());
    assert.deepEqual(await d.deleter.remove({ profileId: d.sora.profileId, typedName: "そら" }), { status }, String(code));
    assert.deepEqual(d.calls, [`DELETE users/${d.soraUser}/save`]);
    assert.deepEqual(d.storage.writes, []);
    assert.equal(JSON.stringify(d.storage.dump()), before);
  }
  // 通信の部品がない（つながらない）ときも、対応している子は消さない。
  const d = device();
  const offline = createPlayerDelete({ storage: d.storage });
  assert.deepEqual(await offline.remove({ profileId: d.sora.profileId, typedName: "そら" }), { status: "offline" });
  assert.deepEqual(d.storage.writes, []);
});

test("クラウドの削除が成功するまで、端末には1回も書き込まない", async () => {
  const d = device();
  let writesAtCall = null;
  const deleter = createPlayerDelete({ storage: d.storage, api: async () => { writesAtCall = d.storage.writes.length; return { ok: true }; } });
  assert.equal((await deleter.remove({ profileId: d.sora.profileId, typedName: "そら" })).status, "deleted");
  assert.equal(writesAtCall, 0);
  assert.ok(d.storage.writes.length > 0);
});

test("家庭アカウントと対応していないプレイヤーは、通信せずに端末の記録だけを消す", async () => {
  const d = device();
  d.storage.setItem("mq-family:links-v1", JSON.stringify({ schemaVersion: 1, links: { [d.umiUser]: d.umi.profileId } }));
  d.api.fail = "offline";
  assert.equal(d.deleter.describe(d.sora.profileId).linked, false);
  assert.deepEqual(await d.deleter.remove({ profileId: d.sora.profileId, typedName: "そら" }), { status: "deleted", cloud: false });
  assert.deepEqual(d.calls, []);
  assert.deepEqual(d.store.listProfiles().map((item) => item.displayName), ["うみ"]);
  // 家庭アカウントをまったく使っていない端末でも同じ。
  const plain = memoryStorage();
  const store = createProfileStorage(plain);
  const a = store.createProfile("あ"); store.createProfile("い");
  const deleter = createPlayerDelete({ storage: plain });
  assert.deepEqual(await deleter.remove({ profileId: a.profileId, typedName: "あ" }), { status: "deleted", cloud: false });
  assert.deepEqual(store.listProfiles().map((item) => item.displayName), ["い"]);
});

test("引き継ぎの途中で止まっていた子も、クラウドを先に消す", async () => {
  const d = device();
  d.storage.setItem("mq-family:links-v1", JSON.stringify({ schemaVersion: 1, links: { [d.umiUser]: d.umi.profileId } }));
  d.storage.setItem("mq-family:adopting-v1", JSON.stringify({ [d.sora.profileId]: d.soraUser, [d.umi.profileId]: d.umiUser }));
  assert.equal(d.deleter.describe(d.sora.profileId).linked, true);
  assert.deepEqual(await d.deleter.remove({ profileId: d.sora.profileId, typedName: "そら" }), { status: "deleted", cloud: true });
  assert.deepEqual(d.calls, [`DELETE users/${d.soraUser}/save`]);
  assert.equal(d.storage.getItem("mq-family:adopting-v1"), JSON.stringify({ [d.umi.profileId]: d.umiUser }));
});

test("端末の書き換えが途中で失敗したら、すべて消す前の状態に戻す", async () => {
  // 書き換えるキーのどれで失敗しても、同じ結果になる。
  const keys = Object.keys(device().storage.dump());
  let failures = 0;
  for (const index of keys.keys()) {
    const d = device();
    const failing = Object.keys(d.storage.dump())[index];
    const before = d.storage.dump();
    d.storage.failOn.add(failing);
    const result = await d.deleter.remove({ profileId: d.sora.profileId, typedName: "そら" });
    d.storage.failOn.clear();
    if (result.status === "deleted") { assert.equal(d.storage.dump()[failing], before[failing]); continue; } // 書き換えないキーだった
    failures += 1;
    assert.deepEqual(result, { status: "device_failed", cloud: true }, failing);
    assert.deepEqual(d.storage.dump(), before, failing);
  }
  assert.ok(failures >= 10);

  // 1回だけ失敗する場合は、完全に元に戻り、もう一度押せば消せる（クラウドの削除は何度呼んでも同じ）。
  const d = device();
  const before = d.storage.dump();
  const realSet = d.storage.setItem;
  let failed = false;
  d.storage.setItem = (key, value) => { if (!failed && key === "mq-family:sync-v1") { failed = true; throw new Error("QuotaExceededError"); } return realSet(key, value); };
  assert.deepEqual(await d.deleter.remove({ profileId: d.sora.profileId, typedName: "そら" }), { status: "device_failed", cloud: true });
  assert.deepEqual(d.storage.dump(), before);
  assert.deepEqual(await d.deleter.remove({ profileId: d.sora.profileId, typedName: "そら" }), { status: "deleted", cloud: true });
  assert.equal(d.calls.length, 2);
  assert.ok(!JSON.stringify(d.storage.dump()).includes(d.sora.profileId));
});

test("元に戻す書き込みまで失敗したときは、戻しきれなかったことを伝える", async () => {
  const d = device();
  const realSet = d.storage.setItem;
  let broken = false;
  // 途中の1回が失敗し、その後は書き込みがすべて失敗する（元に戻せない）。
  d.storage.setItem = (key, value) => { if (broken || key === "mq-family:sync-v1") { broken = true; throw new Error("QuotaExceededError"); } return realSet(key, value); };
  assert.deepEqual(await d.deleter.remove({ profileId: d.sora.profileId, typedName: "そら" }), { status: "device_broken", cloud: true });
});

test("書いた内容が保存されていなければ、失敗として元に戻す", async () => {
  const d = device();
  const before = d.storage.dump();
  const realRemove = d.storage.removeItem;
  d.storage.removeItem = (key) => { if (key !== dolch(d.sora.profileId, ".part3")) realRemove(key); }; // 消したふりをして消さない
  const result = await d.deleter.remove({ profileId: d.sora.profileId, typedName: "そら" });
  assert.equal(result.status, "device_failed");
  assert.deepEqual(d.storage.dump(), before);
});

test("別の端末で遊んでいる・ログインしていないときは、保護者が選んだ場合だけ、この端末の記録だけを消す", async () => {
  for (const reason of ["moved", "signed_out"]) {
    const d = device();
    const before = JSON.stringify(d.storage.dump());
    d.api.fail = reason;
    assert.deepEqual(await d.deleter.remove({ profileId: d.sora.profileId, typedName: "そら" }), { status: reason });
    assert.equal(JSON.stringify(d.storage.dump()), before);
    // 確かめ直したとき、まだ同じ状況なら、端末の記録だけを消す。クラウドを消す依頼は送らない。
    d.calls.length = 0;
    if (reason === "moved") { d.api.fail = null; d.api.users = [{ id: d.soraUser, device: "other" }, { id: d.umiUser, device: "here" }]; }
    assert.deepEqual(await d.deleter.remove({ profileId: d.sora.profileId, typedName: "そら", deviceOnly: true }), { status: "deleted", cloud: false });
    assert.deepEqual(d.calls, ["GET account"]);
    assert.ok(!JSON.stringify(d.storage.dump()).includes(d.sora.profileId));
    assert.deepEqual(d.store.listProfiles().map((item) => item.displayName), ["うみ"]);
  }
  // 状況が変わっていた（この端末で遊べる・どの端末でもない・その家庭の子ではない）・通信できないときは、消さない。
  for (const [users, fail, status] of [[[{ id: "SORA", device: "here" }], null, "changed"], [[{ id: "SORA", device: null }], null, "changed"],
    [[], null, "changed"], [[], "offline", "offline"], [[], "internal_error", "offline"]]) {
    const d = device();
    const before = JSON.stringify(d.storage.dump());
    d.api.users = users.map((user) => ({ ...user, id: d.soraUser }));
    d.api.fail = fail;
    assert.deepEqual(await d.deleter.remove({ profileId: d.sora.profileId, typedName: "そら", deviceOnly: true }), { status });
    assert.deepEqual(d.calls, ["GET account"]);
    assert.equal(JSON.stringify(d.storage.dump()), before);
  }
  // 名前の確認は、この場合も必要。
  const d = device();
  assert.deepEqual(await d.deleter.remove({ profileId: d.sora.profileId, typedName: "", deviceOnly: true }), { status: "name_mismatch" });
  assert.deepEqual(d.calls, []);
});

test("開発者ツールで記録を差し替えている間（QA）は、通信もせず、消さない", async () => {
  const d = device();
  d.store.setActiveQaState({ qaEnabled: true, backupInitialized: true });
  d.storage.writes.length = 0;
  const before = JSON.stringify(d.storage.dump());
  assert.equal(d.deleter.describe(d.sora.profileId).paused, true);
  assert.deepEqual(await d.deleter.remove({ profileId: d.sora.profileId, typedName: "そら" }), { status: "paused" });
  assert.deepEqual(await d.deleter.remove({ profileId: d.sora.profileId, typedName: "そら", deviceOnly: true }), { status: "paused" });
  assert.deepEqual(d.calls, []);
  assert.equal(JSON.stringify(d.storage.dump()), before);
  // QAの切り替え・開発者ツールの「データを消す」（リセット）は、この部品を通らず、クラウドを消す依頼を出さない。
  const app = fs.readFileSync(path.join(__dirname, "../dist/app.js"), "utf8");
  assert.ok(!/users\/[^"'`]*\/save/.test(app));
  assert.ok(!app.includes("MQPlayerDelete"));
});

test("最後の1人を消すと、アプリの保存は空に戻る。引き継いでいない古い形式の記録は残す", async () => {
  // プレイヤー機能ができる前の記録を引き継いだプレイヤーを消すと、その写しも消える（残すと、次のプレイヤーに戻ってしまう）。
  const storage = memoryStorage();
  for (const key of LEGACY) storage.setItem(key, "[1]");
  const store = createProfileStorage(storage);
  const { profile } = store.migrateLegacyProfile("そら");
  storage.setItem(P + "bgm-enabled-v1", "false");
  storage.setItem("mq-001:save-failure-diagnostics-v1", "[]");
  storage.setItem(dolch(profile.profileId), "{}");
  assert.equal(store.hasLegacyChildData(), true);
  assert.deepEqual(await createPlayerDelete({ storage }).remove({ profileId: profile.profileId, typedName: "そら" }), { status: "deleted", cloud: false });
  assert.deepEqual(storage.dump(), { "mq-001:save-failure-diagnostics-v1": "[]" });
  assert.equal(createProfileStorage(storage).hasLegacyChildData(), false);

  // 2人いるうち、引き継いだ子だけを消す場合も、写しと引き継ぎの記録が消える。
  const two = memoryStorage();
  for (const key of LEGACY) two.setItem(key, "[1]");
  const twoStore = createProfileStorage(two);
  const migrated = twoStore.migrateLegacyProfile("そら").profile;
  twoStore.createProfile("うみ");
  two.setItem(P + "bgm-enabled-v1", "false");
  assert.equal((await createPlayerDelete({ storage: two }).remove({ profileId: migrated.profileId, typedName: "そら" })).status, "deleted");
  assert.deepEqual(Object.keys(two.dump()).sort(), [P + "active-profile-id-v1", P + "bgm-enabled-v1", P + "profiles-v1"].sort());

  // 引き継いだ子ではないプレイヤーを消すときは、写しも引き継ぎの記録も変えない。
  const other = memoryStorage();
  for (const key of LEGACY) other.setItem(key, "[1]");
  const otherStore = createProfileStorage(other);
  otherStore.migrateLegacyProfile("そら");
  const umi = otherStore.createProfile("うみ");
  const before = other.dump();
  assert.equal((await createPlayerDelete({ storage: other }).remove({ profileId: umi.profileId, typedName: "うみ" })).status, "deleted");
  for (const key of [...LEGACY, P + "profile-migration-v1"]) assert.equal(other.dump()[key], before[key], key);

  // まだどのプレイヤーにも引き継いでいない古い記録は、最後の1人を消しても残す。
  const unclaimed = memoryStorage();
  const only = createProfileStorage(unclaimed).createProfile("あ");
  for (const key of LEGACY) unclaimed.setItem(key, "[1]");
  assert.equal((await createPlayerDelete({ storage: unclaimed }).remove({ profileId: only.profileId, typedName: "あ" })).status, "deleted");
  assert.deepEqual(Object.keys(unclaimed.dump()).sort(), [...LEGACY].sort());
});

test("対応の記録が壊れているときは、消さない", async () => {
  const d = device();
  d.storage.setItem("mq-family:links-v1", "{broken");
  d.storage.writes.length = 0;
  const before = JSON.stringify(d.storage.dump());
  assert.deepEqual(await d.deleter.remove({ profileId: d.sora.profileId, typedName: "そら" }), { status: "broken" });
  assert.deepEqual(d.calls, []);
  assert.equal(JSON.stringify(d.storage.dump()), before);
  // プロフィールの一覧が壊れているときも同じ。
  const e = device();
  e.storage.setItem(P + "profiles-v1", "{broken");
  assert.deepEqual(await e.deleter.remove({ profileId: e.sora.profileId, typedName: "そら" }), { status: "not_found" });
  assert.deepEqual(e.calls, []);
});

test("消している間の2回目の依頼は受け付けない。通信中に名前が変わっていたら、端末の記録は消さない", async () => {
  const d = device();
  let release;
  const deleter = createPlayerDelete({ storage: d.storage, api: () => new Promise((resolve) => { release = resolve; }) });
  const first = deleter.remove({ profileId: d.sora.profileId, typedName: "そら" });
  assert.deepEqual(await deleter.remove({ profileId: d.umi.profileId, typedName: "うみ" }), { status: "busy" });
  d.store.setDisplayName(d.sora.profileId, "そらまめ");
  const before = JSON.stringify(d.storage.dump());
  release({ ok: true });
  assert.deepEqual(await first, { status: "device_failed", cloud: true });
  assert.equal(JSON.stringify(d.storage.dump()), before);
});

test("端末の書き込みの失敗は、名前やIDを書かずに、メモリにだけ記録する (MQ-154)", async () => {
  const d = device();
  const records = [];
  const deleter = createPlayerDelete({ storage: d.storage, api: d.api, recorder: { recordSaveFailure: (detail) => records.push(detail) } });
  const before = d.storage.dump();
  d.storage.failOn.add("mq-family:sync-v1");
  assert.deepEqual(await deleter.remove({ profileId: d.sora.profileId, typedName: "そら" }), { status: "device_failed", cloud: true });
  d.storage.failOn.clear();
  assert.deepEqual(d.storage.dump(), before); // 記録のために、端末へ何も書かない
  assert.deepEqual(records.map((item) => [item.operation, item.target, item.storage]), [["deletePlayer", "playerDelete", undefined]]);
  // 本物の記録の部品でも、名前・ID・保存キーは残らない。
  const real = require("../dist/scripts/profile-storage.js");
  const count = real.getSaveFailureDiagnostics().length;
  const warn = console.warn; console.warn = () => {};
  try {
    const e = device();
    e.storage.failOn.add("mq-family:sync-v1");
    assert.equal((await createPlayerDelete({ storage: e.storage, api: e.api, recorder: real }).remove({ profileId: e.sora.profileId, typedName: "そら" })).status, "device_failed");
    const added = real.getSaveFailureDiagnostics().slice(count);
    assert.deepEqual(added.map((item) => [item.operation, item.target]), [["deletePlayer", "playerDelete"]]);
    for (const word of ["そら", e.sora.profileId, e.soraUser, "mq-family:"]) assert.ok(!JSON.stringify(added).includes(word), word);
    assert.equal(e.storage.getItem(real.saveFailureStorageKey), "[]"); // 控えのキーには足さない
  } finally { console.warn = warn; }
});
