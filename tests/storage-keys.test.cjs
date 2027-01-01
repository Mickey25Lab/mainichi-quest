// MQ-176：端末に保存するものの名前は dist/scripts/storage-keys.js だけに書く。
// 名前が変わらないこと、一覧にない保存がないこと、子どもの記録がプレイヤーを消すときに扱われることを確かめる。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const storageKeys = require("../dist/scripts/storage-keys.js");
const { createProfileStorage } = require("../dist/scripts/profile-storage.js");
const { createPlayerDelete } = require("../dist/scripts/player-delete.js");
const { createFamilySync } = require("../dist/scripts/family-sync.js");
const { loadWordPage } = require("./word-page-helper.cjs");
const { runStorageSession } = require("./storage-session-helper.cjs");

const { items, key: names, APP_PREFIX, WORD_PARTS } = storageKeys;
const dist = path.resolve(__dirname, "../dist");
const isChildItem = (item) => item.owner !== "device";

// 一覧ができる前のコード（main の d96a5b1）が実際に使っていたキー。保存済みの記録を読むための名前なので、変えない。
// 項目を足したら、ここにも足す。
const PLAIN = {
  profiles: "warizan-robot:profiles-v1",
  activeProfileId: "warizan-robot:active-profile-id-v1",
  qaState: "warizan-robot:profile-qa-state-v1",
  migration: "warizan-robot:profile-migration-v1",
  vehicleRequests: "maique:vehicle-requests-v1",
  vehicleRequestPending: "maique:vehicle-request-pending-v1",
  familyLinks: "mq-family:links-v1",
  familyAdopting: "mq-family:adopting-v1",
  familyGenders: "mq-family:genders-v1",
  familySync: "mq-family:sync-v1",
  friendNews: "mq-family:friend-news-v1",
  legacyBestTime: "warizan-robot:best-time-ms",
  legacyCollection: "warizan-robot:vehicle-collection-v1",
  legacyRecentVehicles: "warizan-robot:recent-vehicles-v1",
  legacyHistory: "warizan-robot:history",
  legacyRanking: "warizan-robot:ranking",
  legacyTopCollectionLastUsedJst: "warizan-robot:top-collection-last-used-jst",
  legacyRewardProgressPhase1: "warizan-robot:reward-progress-phase1-v1",
  bgmEnabled: "warizan-robot:bgm-enabled-v1",
  saveFailures: "mq-001:save-failure-diagnostics-v1",
  saveFailureNoticeShown: "mq-001:save-failure-notice-shown-v1",
  visualDiagnostics: "mq-001:visual-diagnostics-v1",
  viewportDiagnosticsEnabled: "mq-001:viewport-diagnostics-enabled-v1",
  viewportDiagnostics: "mq-001:viewport-diagnostics-v1",
  bgmDiagnosticsEnabled: "mq:bgm-loss-diagnostics-enabled-v1",
  bgmDiagnostics: "mq:bgm-loss-diagnostics-log-v1"
};
// 子どもごとのキー。記号・空白・日本語を含むIDでは、英単語テストと学習の記録だけが文字を置き換え、控えは置き換えない。
const PER_CHILD = {
  "kid-1": {
    wordHistory: ["mq.dolch-test.v1.kid-1", "mq.dolch-test.v1.kid-1.part2", "mq.dolch-test.v1.kid-1.part3"],
    learningRecords: ["warizan-robot:learning-records-v1:kid-1"],
    familyBackup: ["mq-family:backup-v1:kid-1"],
    familyAdoptBackup: ["mq-family:adopt-backup-v1:kid-1"]
  },
  "ゆう 1/2:%&?#+.part2": {
    wordHistory: ["", ".part2", ".part3"].map((part) => "mq.dolch-test.v1.%E3%82%86%E3%81%86%201%2F2%3A%25%26%3F%23%2B.part2" + part),
    learningRecords: ["warizan-robot:learning-records-v1:%E3%82%86%E3%81%86%201%2F2%3A%25%26%3F%23%2B.part2"],
    familyBackup: ["mq-family:backup-v1:ゆう 1/2:%&?#+.part2"],
    familyAdoptBackup: ["mq-family:adopt-backup-v1:ゆう 1/2:%&?#+.part2"]
  }
};
const keysOf = (item, id) => typeof item.key === "string" ? [item.key] : (item.parts ?? [undefined]).map((part) => item.key(id, part));

test("保存キーの名前は、一覧ができる前と1文字も変わらない", () => {
  assert.equal(APP_PREFIX, "warizan-robot:");
  assert.deepEqual(Object.fromEntries(Object.entries(names).filter(([, value]) => typeof value === "string")), PLAIN);
  for (const [id, expected] of Object.entries(PER_CHILD)) {
    assert.deepEqual(Object.fromEntries(Object.entries(items).filter(([, item]) => typeof item.key === "function").map(([name, item]) => [name, keysOf(item, id)])), expected);
    // 英単語テストの部品が使う名前（part1 など）との対応。知らないパートは、これまでどおりパート1の場所。
    const { historyKey } = loadWordPage().api;
    assert.deepEqual(["part1", "part2", "part3", undefined, "part4"].map((part) => historyKey(id, part)), [...expected.wordHistory, expected.wordHistory[0], expected.wordHistory[0]]);
  }
  // 2つの項目が同じ名前を使わない。途中で書き換えられない。
  const all = Object.values(items).flatMap((item) => keysOf(item, "kid-1"));
  assert.equal(new Set(all).size, all.length);
  for (const value of [storageKeys, items, names, WORD_PARTS, storageKeys.migratedKeys, ...Object.values(items)]) assert.ok(Object.isFrozen(value));
});

// クラウドの記録の形。前の版が送った記録を戻せるように、中の項目の名前も変えない。
test("クラウドに送る記録は、項目の名前も中身もこれまでと同じで、別の端末に同じキーで戻る", async () => {
  const [here, there] = [memoryStorage(), memoryStorage()], store = createProfileStorage(here), id = store.createProfile("そら").profileId, links = {};
  const mine = [...["", ".part2", ".part3"].map((suffix) => ["mq.dolch-test.v1." + id + suffix, { version: 1, runs: [], words: {}, lesson: { rounds: suffix.length } }]),
    ["warizan-robot:learning-records-v1:" + id, { version: 1, rounds: ["addition1 1 3+4=7o1"] }]];
  for (const [key, value] of mine) here.setItem(key, JSON.stringify(value));
  const request = { profileId: id, date: "2027-01-05", selected: ["a"] };
  here.setItem("maique:vehicle-requests-v1", JSON.stringify([request, { ...request, profileId: "other" }]));
  let save = null;
  const api = async (method, _path, body) => { if (method === "PUT") save = { version: 1, savedAt: 1, profile: JSON.parse(JSON.stringify(body.profile)) }; return { save }; };
  const sync = (storage, readLinks) => createFamilySync({ storage, createStore: createProfileStorage, readLinks, api, now: () => 1 });
  await sync(here, () => links).adopt("usr_1", id, (profileId) => { links.usr_1 = profileId; });
  assert.equal(JSON.stringify(save.profile.deviceRecords), JSON.stringify({
    dolch: { part1: mine[0][1], ".part2": mine[1][1], ".part3": mine[2][1] }, vehicleRequests: [request], learningRecords: mine[3][1]
  }));
  const linksThere = {};
  await sync(there, () => linksThere).moveHere("usr_1", "そら", null, (profileId) => { linksThere.usr_1 = profileId; });
  for (const [key] of mine) assert.equal(there.getItem(key), here.getItem(key), key);
  assert.equal(there.getItem("maique:vehicle-requests-v1"), JSON.stringify([request]));
});

// 「名前を1か所だけに書く」という書き方の決まりなので、動かしてではなく、文字を読んで確かめる。
// 名前を別の場所に書いても画面の動きは変わらず、消し忘れとして後から表れるためである。
test("保存キーの名前は、storage-keys.js のほかに書かれていない", () => {
  const files = ["index.html", "app.js", ...fs.readdirSync(path.join(dist, "scripts")).filter((name) => name.endsWith(".js") && name !== "storage-keys.js").map((name) => "scripts/" + name)];
  const found = [];
  for (const file of files) {
    const source = fs.readFileSync(path.join(dist, file), "utf8");
    for (const [rule, pattern] of [
      ["保存キーの名前", /warizan-robot|mq\.dolch-test|\b(?:mq-001|mq-family|maique|mq):|["'`](?:mq|maique)[\w.-]*:/g],
      ["名前を直接書いた保存・読み込み", /\.(?:get|set|remove)Item\s*\(\s*["'`]/g],
      ["共通の先頭文字を使った、一覧にない名前", /APP_PREFIX\s*\+|\$\{\s*APP_PREFIX/g]
    ]) for (const match of source.matchAll(pattern)) found.push(`${file}: ${rule} ${match[0]}`);
  }
  assert.deepEqual(found, []);
});

test("子どもの記録には、プレイヤーを消すときの扱いが必ず書いてある", () => {
  for (const [name, item] of Object.entries(items)) {
    assert.ok(["child", "legacy", "device"].includes(item.owner), `${name}: owner`);
    if (isChildItem(item)) assert.ok(["remove", "custom", "ifMigrated", "keep"].includes(item.onDelete), `${name}: onDelete を書く`);
    else assert.deepEqual([item.onDelete, typeof item.key], [undefined, "string"], `${name}: 端末に1つの項目`);
    if (item.onDelete === "remove") assert.equal(typeof item.key, "function", `${name}: キーごと消せるのは、子どもごとのキーだけ`);
    if (item.onDelete === "ifMigrated") assert.equal(typeof item.key, "string", name);
  }
  // 消さずに残すもの。増やすときは Kimi に確かめる。
  assert.deepEqual(Object.keys(items).filter((name) => items[name].onDelete === "keep"), []);
});

function memoryStorage() {
  const map = new Map();
  return {
    get length() { return map.size; }, key: (index) => [...map.keys()][index] ?? null, getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, String(value)); }, removeItem: (key) => { map.delete(key); }, dump: () => Object.fromEntries(map)
  };
}
// 専用の処理で消すもの（custom）と、残すもの（keep）の、2人分の見本。中に、だれの何かが分かる印を入れる。
// キーごと消すもの（remove・ifMigrated）は、自動で見本を作るので、ここに書かなくてよい。
const rows = (children, name) => children.map((child) => ({ profileId: child.id, date: "2027-01-05", mark: child.mark(name) }));
const byChild = (children, name, idOf = (child) => child.id) => Object.fromEntries(children.map((child) => [idOf(child), { mark: child.mark(name) }]));
const SAMPLES = {
  profiles: null, // 本物の部品で作る
  activeProfileId: null,
  qaState: (children) => { // 中身が空のときだけ消せるので、印は入れられない。IDが残らないことで確かめる。
    return Object.fromEntries(children.map((child) => [child.id, {}]));
  },
  vehicleRequests: (children) => rows(children, "vehicleRequests"),
  vehicleRequestPending: (children) => rows(children, "vehicleRequestPending"),
  familyLinks: (children) => ({ schemaVersion: 1, links: Object.fromEntries(children.map((child) => [child.userId, child.id])) }),
  familyAdopting: (children) => Object.fromEntries(children.map((child) => [child.id, child.userId])),
  familyGenders: (children) => ({ schemaVersion: 1, genders: byChild(children, "familyGenders") }),
  familySync: (children) => ({ schemaVersion: 1, users: byChild(children, "familySync", (child) => child.userId) }),
  friendNews: (children) => ({ schemaVersion: 1, users: byChild(children, "friendNews", (child) => child.userId) }),
  familyBackup: (child) => [child.userId, { savedAt: 1, profile: { profileId: child.id }, mark: child.mark("familyBackup") }],
  familyAdoptBackup: (child) => [child.id, { savedAt: 1, profile: { profileId: child.id }, mark: child.mark("familyAdoptBackup") }]
};
// 2人の子どもについて、一覧にある子どもの記録をすべて入れた端末。古い形式の記録は「そら」が引き継いだもの。
function fullDevice(active = 0) {
  const storage = memoryStorage(), store = createProfileStorage(storage);
  const children = ["そら", "うみ"].map((displayName, index) => ({
    displayName, id: store.createProfile(displayName).profileId, userId: "usr_" + "ab"[index].repeat(32), mark: (name) => `【${displayName}：${name}】`
  }));
  store.setActiveProfile(children[active].id);
  const put = (key, value) => storage.setItem(key, JSON.stringify(value));
  for (const [name, item] of Object.entries(items)) {
    if (!isChildItem(item)) { put(item.key, `端末：${name}`); continue; }
    if (item.onDelete === "remove") { for (const child of children) for (const key of keysOf(item, child.id)) put(key, { mark: child.mark(name) }); continue; }
    if (item.onDelete === "ifMigrated") { put(item.key, { profileId: children[0].id, mark: children[0].mark(name) }); continue; }
    assert.ok(name in SAMPLES, `${name}：SAMPLES に2人分の見本を足し、player-delete.js の plan に消し方を書く`);
    if (SAMPLES[name] === null) assert.ok(storage.getItem(item.key), name);
    else if (typeof item.key === "string") put(item.key, SAMPLES[name](children));
    else for (const child of children) { const [id, value] = SAMPLES[name](child); put(item.key(id), value); }
  }
  return { storage, children, remove: (child) => createPlayerDelete({ storage, api: async () => ({ ok: true }) }).remove({ profileId: child.id, typedName: child.displayName }) };
}

test("一覧にある子どもの記録は、消した子の分だけがすべて消える", async () => {
  for (const chosen of [0, 1]) {
    const { storage, children, remove } = fullDevice(chosen);
    const gone = children[chosen], other = children[1 - chosen], before = storage.dump();
    assert.deepEqual(await remove(gone), { status: "deleted", cloud: true });
    const after = storage.dump();
    for (const [name, item] of Object.entries(items)) {
      const mine = (data, child) => Object.entries(data).filter(([key, value]) => (typeof item.key === "string" ? key === item.key : [...keysOf(item, child.id), ...keysOf(item, child.userId)].includes(key))
        && [key, value].some((text) => [child.id, encodeURIComponent(child.id), child.userId, child.mark(name)].some((word) => text.includes(word))));
      if (item.owner === "device") { assert.equal(after[item.key], before[item.key], `${name}：端末の設定は変わらない`); continue; }
      const migrated = item.onDelete === "ifMigrated";
      if (!migrated || chosen === 0) assert.ok(mine(before, gone).length > 0, `${name}：消す前は「${gone.displayName}」の記録がある`);
      // 残すと決めた項目だけが残る。
      assert.equal(mine(after, gone).length > 0, item.onDelete === "keep", `${name}：「${gone.displayName}」の記録`);
      // もう1人の分は残る。その子だけのキーは、1文字も変わらない。
      if (name === "activeProfileId") { assert.equal(after[item.key], other.id); continue; }
      if (migrated) { assert.equal(after[item.key], chosen === 0 ? undefined : before[item.key], name); continue; }
      assert.ok(mine(after, other).length > 0, `${name}：「${other.displayName}」の記録は残る`);
      if (typeof item.key === "function") assert.deepEqual(mine(after, other), mine(before, other), name);
    }
    // 一覧の外にも、消した子の印やIDが残っていない。残るのは、残すと決めた項目だけ。
    const left = Object.entries(after).filter(([key, value]) => [gone.id, gone.userId, `【${gone.displayName}：`].some((word) => (key + value).includes(word))).map(([key]) => key);
    assert.deepEqual(left, Object.values(items).filter((item) => item.onDelete === "keep").map((item) => item.key));
  }
});

test("最後の1人を消すと、子どもの記録と、アプリの先頭文字で始まるキーがなくなる", async () => {
  const { storage, children, remove } = fullDevice();
  await remove(children[0]);
  assert.deepEqual(await remove(children[1]), { status: "deleted", cloud: true });
  const left = Object.keys(storage.dump());
  assert.deepEqual(left.filter((key) => key.startsWith(APP_PREFIX)), []);
  const shared = Object.values(items).filter((item) => typeof item.key === "string" && !item.key.startsWith(APP_PREFIX)).map((item) => item.key);
  assert.deepEqual(left.sort(), shared.sort()); // みんなで1つの保存は、空になって残る
  for (const child of children) assert.ok(!Object.entries(storage.dump()).some(([, value]) => value.includes(child.id)));
});

test("本物のアプリが保存するキーは、すべて一覧にある", async () => {
  const browser = await chromium.launch();
  let session;
  try { session = await runStorageSession({ browser }); } finally { await browser.close(); }
  // 古い形式の記録を引き継ぐときだけ書くキーは、本物の部品で書かせる。
  const legacy = memoryStorage();
  legacy.setItem(names.legacyBestTime, "4567");
  createProfileStorage(legacy).migrateLegacyProfile("そら");

  const written = new Set([...session.written, ...Object.keys(legacy.dump())]);
  for (const dump of [session.afterPlay, session.afterDiagnostics, session.beforeDelete, session.afterDelete, session.afterLastDelete]) Object.keys(dump).forEach((key) => written.add(key));
  const ids = [...session.profileIds, ...createProfileStorage(legacy).listProfiles().map((profile) => profile.profileId), ...new Set([...written].flatMap((key) => key.match(/usr_[0-9a-f]{32}/g) ?? []))];
  const nameOf = new Map(Object.entries(items).flatMap(([name, item]) => ids.flatMap((id) => keysOf(item, id).map((key) => [key, name]))));
  assert.deepEqual([...written].filter((key) => !nameOf.has(key)), [], "一覧にない保存キー");
  // 確かめ漏れがないように、一覧の項目がすべて実際に書かれたことも見る。古い形式の記録は、もう書かない。
  const seen = new Set([...written].map((key) => nameOf.get(key)));
  assert.deepEqual(Object.keys(items).filter((name) => items[name].owner !== "legacy" && !seen.has(name)), [], "この確認で書かれなかった項目");
  // 端末に1つの項目に、子どもの名前やIDが入っていない。
  for (const [name, item] of Object.entries(items)) if (item.owner === "device") {
    for (const word of [...session.profileIds, "そら", "うみ"]) assert.ok(!(session.afterDiagnostics[item.key] ?? "").includes(word), `${name} に子どもの情報が入っている`);
  }

  // 書き出しは、先頭文字が合うキーだけを、保存されている文字のまま運ぶ。
  assert.deepEqual(session.exported.entries, Object.fromEntries(Object.entries(session.afterPlay).filter(([key]) => key.startsWith(APP_PREFIX))));
  // 画面から「そら」を消した後、そらのIDはどこにも残らない（MQ-189）。
  const [sora, umi] = session.profileIds;
  const holding = (dump, id) => Object.entries(dump).filter(([key, value]) => (key + value).includes(id)).map(([key]) => nameOf.get(key));
  assert.deepEqual(holding(session.afterDelete, sora), []);
  assert.ok(holding(session.afterDelete, umi).includes("profiles"));
  assert.deepEqual(holding(session.afterLastDelete, umi), []);
});
