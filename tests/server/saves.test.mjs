import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createTestDb } from "./d1.mjs";
import { createStore } from "../../server/src/store.mjs";
import { DAILY_VERSIONS, HELD_LIMIT, RECENT_VERSIONS } from "../../server/src/saves.mjs";
import { handleApi } from "../../server/src/api.mjs";

const { createProfileStorage } = createRequire(import.meta.url)("../../dist/scripts/profile-storage.js");
const ORIGIN = "https://app.example";
const DAY = 86_400_000;

// 実際の保存コードで作った、テスト専用の架空のプロフィール。
function sampleProfile(name = "テスト") {
  const map = new Map();
  const storage = createProfileStorage({
    getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key)
  });
  storage.createProfile(name, { activate: true });
  return storage.listProfiles()[0];
}
const grow = (profile, points, acquisitions = 0) => ({
  ...profile,
  pointLedger: { schemaVersion: 1, total: points, initialPoints: 0, observedProgress: [], nextSequence: 1, recentEvents: [] },
  acquisitionHistory: Array.from({ length: acquisitions }, (_, i) => ({ eventKey: `e${i}` }))
});

async function setup() {
  const db = createTestDb();
  const clock = { now: Date.parse("2027-01-10T00:00:00Z") };
  const options = { now: () => clock.now };
  const operator = createStore(db, options).forOperator("test");
  const family = async (label) => {
    const account = await operator.createAccount({ label, userLimit: 3 });
    let cookie;
    const call = async (method, path, body) => {
      const response = await handleApi(new Request(ORIGIN + path, {
        method, headers: { origin: ORIGIN, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
        body: body && JSON.stringify(body)
      }), { DB: db }, options);
      return { status: response.status, body: await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0] };
    };
    cookie = (await call("POST", "/api/v1/session", await operator.createInvite(account.id))).cookie;
    const addUser = async (nickname) =>
      (await call("POST", "/api/v1/users", { nickname, gender: "no_answer", birthYear: 2020, birthMonth: 4 })).body.user.id;
    const put = (user, baseVersion, profile, extra) => call("PUT", `/api/v1/users/${user}/save`, { baseVersion, profile, ...extra });
    const get = async (user) => (await call("GET", `/api/v1/users/${user}/save`)).body.save;
    return { account, call, addUser, put, get };
  };
  return { db, clock, operator, family };
}

test("保存した内容が、表示名を除いてそのまま戻る", async () => {
  const { db, family } = await setup();
  const a = await family("A");
  const user = await a.addUser("あ");
  assert.equal(await a.get(user), null);
  const profile = grow(sampleProfile("山田テスト"), 120, 3);
  assert.equal((await a.put(user, 0, profile)).body.save.version, 1);
  const { displayName, ...expected } = profile;
  assert.deepEqual((await a.get(user)).profile, JSON.parse(JSON.stringify(expected)));
  const stored = JSON.stringify([db.sqlite.prepare("SELECT * FROM saves").all(), db.sqlite.prepare("SELECT * FROM audit_log").all()]);
  assert.ok(!stored.includes("山田テスト"));
});

test("応答が届かず再送しても、版は増えない", async () => {
  const { db, family } = await setup();
  const a = await family("A");
  const user = await a.addUser("あ");
  const profile = grow(sampleProfile(), 10);
  for (let i = 0; i < 3; i += 1) assert.equal((await a.put(user, 0, profile)).body.save.version, 1);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM saves").get().n, 1);
});

test("古い版を元にした保存は拒否し、両方のデータを残す", async () => {
  const { family } = await setup();
  const a = await family("A");
  const user = await a.addUser("あ");
  const profile = sampleProfile();
  await a.put(user, 0, grow(profile, 10));
  await a.put(user, 1, grow(profile, 50));
  const result = await a.put(user, 1, grow(profile, 70));
  assert.equal(result.status, 409);
  assert.equal(result.body.error, "save_conflict");
  assert.equal(result.body.latest.version, 2);
  assert.equal((await a.get(user)).points, 50);
  const { held } = (await a.call("GET", `/api/v1/users/${user}/saves`)).body;
  assert.equal(held.length, 1);
  assert.equal((await a.call("GET", `/api/v1/users/${user}/saves/${held[0].id}`)).body.save.profile.pointLedger.total, 70);
});

test("同時に保存しても、採用されるのは1件だけ", async () => {
  const { db, family } = await setup();
  const a = await family("A");
  const user = await a.addUser("あ");
  const profile = sampleProfile();
  await a.put(user, 0, grow(profile, 10));
  const results = await Promise.all([20, 30, 40, 50].map((points) => a.put(user, 1, grow(profile, points))));
  assert.deepEqual(results.map((x) => x.status).sort(), [200, 409, 409, 409]);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM held_saves").get().n, 3);
});

test("空や減ったデータは自動で受け付けず、保護者が認めたときだけ保存する", async () => {
  const { family } = await setup();
  const a = await family("A");
  const user = await a.addUser("あ");
  const profile = sampleProfile();
  await a.put(user, 0, grow(profile, 100, 5));
  for (const smaller of [profile, grow(profile, 99, 5), grow(profile, 100, 4)]) {
    const result = await a.put(user, 1, smaller);
    assert.equal(result.body.error, "save_decreased");
  }
  assert.equal((await a.get(user)).points, 100);
  assert.equal((await a.put(user, 1, profile, { acceptDecrease: true })).body.save.version, 2);
  // 過去の版を読み出して、元に戻せる。
  const old = (await a.call("GET", `/api/v1/users/${user}/saves/1`)).body.save;
  assert.equal((await a.put(user, 2, old.profile)).body.save.points, 100);
});

test("ワールドが2つの子は、片方だけが減っても上書きしない（MQ-220）", async () => {
  const { family } = await setup();
  const a = await family("A");
  const user = await a.addUser("あ");
  const profile = sampleProfile();
  const both = (robot, princess, acquisitions = 0) => ({ ...grow(profile, robot), worlds: { princess: grow({}, princess, acquisitions) } });
  await a.put(user, 0, grow(profile, 100));
  assert.equal((await a.put(user, 1, both(100, 50, 2))).body.save.points, 150);
  // 合計が同じか増えていても、減ったワールドがあれば止める。
  for (const smaller of [both(100, 40, 2), both(300, 40, 2), both(90, 300, 2), grow(profile, 300), both(100, 50, 1), { ...grow(profile, 300), worlds: null }, { ...grow(profile, 300), worlds: { princess: [] } }]) {
    assert.equal((await a.put(user, 2, smaller)).body.error, "save_decreased");
  }
  assert.equal((await a.put(user, 2, both(100, 60, 2))).body.save.points, 160);
  assert.equal((await a.put(user, 3, both(110, 60, 2))).body.save.version, 4);
});

test("ポイントが数値でない保存の後でも、片方のワールドだけが減ったら止める（MQ-220）", async () => {
  const { family } = await setup();
  const both = (profile, robot, total) => ({ ...grow(profile, robot), worlds: { princess: { pointLedger: { total } } } });
  for (const [index, broken] of ["bad", "100", true, null, -5, 1.5, 2 ** 60, 1e20, 1e30, { total: 1 }, [7]].entries()) {
    const a = await family(`F${index}`);
    const user = await a.addUser("あ");
    const profile = sampleProfile(`profile-${index}`);
    assert.equal((await a.put(user, 0, both(profile, 100, broken))).body.save.points, 100);
    assert.equal((await a.put(user, 1, both(profile, 99, 100))).body.error, "save_decreased", JSON.stringify(broken));
    assert.equal((await a.put(user, 1, both(profile, 100, 5))).body.save.points, 105, JSON.stringify(broken));
  }
});

test("別の子どものプロフィールは保存できない", async () => {
  const { family } = await setup();
  const a = await family("A");
  const [first, second] = [await a.addUser("あ"), await a.addUser("い")];
  const [profileA, profileB] = [sampleProfile(), sampleProfile()];
  await a.put(first, 0, grow(profileA, 10));
  assert.equal((await a.put(first, 1, grow(profileB, 20))).body.error, "profile_mismatch");
  assert.equal((await a.put(second, 0, grow(profileA, 20))).body.error, "profile_mismatch");
  assert.equal((await a.put(second, 0, grow(profileB, 5))).status, 200);
  assert.equal((await a.get(first)).points, 10);
});

test("他家庭の保存は、読めず、書けず、存在も分からない", async () => {
  const { family } = await setup();
  const [a, b] = [await family("A"), await family("B")];
  const user = await a.addUser("あ");
  const profile = grow(sampleProfile(), 10);
  await a.put(user, 0, profile);
  const base = `/api/v1/users/${user}`;
  const results = [
    await b.call("GET", `${base}/save`), await b.put(user, 1, grow(profile, 99)),
    await b.call("GET", `${base}/saves`), await b.call("GET", `${base}/saves/1`)
  ];
  assert.deepEqual(results.map((x) => x.status), [404, 404, 404, 404]);
  assert.equal((await a.get(user)).points, 10);
});

test("利用停止中は保存できず、データは残り、再開で続けられる", async () => {
  const { operator, family } = await setup();
  const a = await family("A");
  const user = await a.addUser("あ");
  const profile = sampleProfile();
  await a.put(user, 0, grow(profile, 10));
  await operator.setUserStatus(a.account.id, user, "suspended");
  assert.equal((await a.put(user, 1, grow(profile, 20))).status, 403);
  await operator.setUserStatus(a.account.id, user, "active");
  assert.equal((await a.put(user, 1, grow(profile, 20))).body.save.version, 2);
});

test("最初の版、最新の版、1日ごとの版を残して古い版を整理する", async () => {
  const { clock, db, family } = await setup();
  const a = await family("A");
  const user = await a.addUser("あ");
  const profile = sampleProfile();
  let version = 0;
  for (let day = 0; day < 30; day += 1) {
    for (let i = 0; i < 4; i += 1) version = (await a.put(user, version, grow(profile, version + 1))).body.save.version;
    clock.now += DAY;
  }
  const kept = db.sqlite.prepare("SELECT version FROM saves ORDER BY version").all().map((row) => row.version);
  assert.equal(version, 120);
  assert.equal(kept[0], 1);
  for (let i = 0; i < RECENT_VERSIONS; i += 1) assert.ok(kept.includes(120 - i));
  for (let i = 0; i < DAILY_VERSIONS; i += 1) assert.ok(kept.includes(120 - i * 4));
  assert.ok(kept.length <= 1 + RECENT_VERSIONS + DAILY_VERSIONS);
});

test("預かるデータは新しい5件まで。採用済みの版には影響しない", async () => {
  const { clock, db, family } = await setup();
  const a = await family("A");
  const user = await a.addUser("あ");
  const profile = sampleProfile();
  await a.put(user, 0, grow(profile, 10));
  for (let i = 0; i < 8; i += 1) { clock.now += 1000; await a.put(user, 0, grow(profile, 20 + i)); }
  const { saves, held } = (await a.call("GET", `/api/v1/users/${user}/saves`)).body;
  assert.equal(held.length, HELD_LIMIT);
  assert.equal(held[0].points, 27);
  assert.equal(saves.length, 1);
  assert.throws(() => db.sqlite.exec("UPDATE saves SET data = '{}'"), /immutable/);
});

test("壊れた入力と大きすぎる入力を拒否する", async () => {
  const { family } = await setup();
  const a = await family("A");
  const user = await a.addUser("あ");
  const profile = sampleProfile();
  for (const bad of [null, [], {}, { ...profile, profileId: "" }, { ...profile, progress: null }]) assert.equal((await a.put(user, 0, bad)).status, 400);
  for (const base of [-1, "0", 1.5, undefined]) assert.equal((await a.put(user, base, profile)).status, 400);
  assert.equal((await a.put(user, 0, { ...profile, big: "x".repeat(1_000_000) })).status, 413);
  assert.equal(await a.get(user), null);
});

// MQ-145：乗り物の台数が増えると、育成データの配列が長くなる。
test("乗り物が増えて長くなった保存は減少と見なさず、短く切り詰められた保存は預かって止める", async () => {
  const { db, family } = await setup();
  const a = await family("A");
  const user = await a.addUser("あ");
  const vehicle = (i) => ({ discovered: i < 3, friendship: i < 3 ? 5 : 0, friendly: i < 3, stage: i < 3 ? 2 : 1, energy: 0, masterMedal: false });
  const map = new Map();
  const storage = createProfileStorage({
    getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key)
  });
  storage.createProfile("テスト", { activate: true });
  const save = (count) => {
    const progress = Array.from({ length: count }, (_, i) => vehicle(i));
    storage.initializePointLedger(progress);
    storage.commitRewardProgressWithPoints(progress);
    storage.setCollectionStages(progress.map((item) => (item.discovered ? 1 : 0)));
    return storage.listProfiles()[0];
  };

  const twenty = save(20);
  assert.equal((await a.put(user, 0, twenty)).body.save.version, 1);
  // 新しい版：23台。ポイントも獲得履歴も同じで、配列だけが長い。
  const grown = save(23);
  assert.equal(grown.progress.rewardProgressPhase1.length, 23);
  const result = await a.put(user, 1, grown);
  assert.equal(result.status, 200);
  assert.equal(result.body.save.version, 2);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM held_saves").get().n, 0);
  assert.deepEqual((await a.get(user)).profile.progress.rewardProgressPhase1, grown.progress.rewardProgressPhase1);

  // 古い版が20台分だけを保存しても、端末の保存コードが末尾を残すので、長さは減らない。
  const older = save(20);
  assert.equal(older.progress.rewardProgressPhase1.length, 23);
  assert.equal((await a.put(user, 2, { ...older, bestRecords: { bestTimeMs: 1234 } })).status, 200);

  // 万一、末尾が切り落とされた保存が届いたら、上書きせずに預かる。
  const truncated = { ...older, progress: { ...older.progress, rewardProgressPhase1: older.progress.rewardProgressPhase1.slice(0, 20) } };
  const rejected = await a.put(user, 3, truncated);
  assert.equal(rejected.status, 409);
  assert.equal(rejected.body.error, "save_decreased");
  assert.equal((await a.get(user)).profile.progress.rewardProgressPhase1.length, 23);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM held_saves").get().n, 1);
});
