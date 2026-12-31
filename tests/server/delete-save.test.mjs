// MQ-160：保護者が端末でプレイヤーを消したとき、その子のクラウドの控えだけを消す。
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createTestDb } from "./d1.mjs";
import { createStore } from "../../server/src/store.mjs";
import { handleApi } from "../../server/src/api.mjs";

const { createProfileStorage } = createRequire(import.meta.url)("../../dist/scripts/profile-storage.js");
const ORIGIN = "https://app.example";
const TABLES = ["accounts", "account_numbers", "users", "user_numbers", "sessions", "access_codes", "saves", "held_saves", "save_links", "user_devices", "quest_clears"];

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
  const request = (cookie) => async (method, path, body, headers = {}) => {
    const response = await handleApi(new Request(ORIGIN + path, {
      method, headers: { origin: ORIGIN, "content-type": "application/json", ...(cookie ? { cookie } : {}), ...headers },
      body: body && JSON.stringify(body)
    }), { DB: db }, options);
    return { status: response.status, body: await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0] };
  };
  const device = (call) => {
    const addUser = async (nickname) =>
      (await call("POST", "/api/v1/users", { nickname, gender: "no_answer", birthYear: 2020, birthMonth: 4 })).body.user.id;
    const put = (user, baseVersion, profile, extra) => call("PUT", `/api/v1/users/${user}/save`, { baseVersion, profile, ...extra });
    const get = async (user) => (await call("GET", `/api/v1/users/${user}/save`)).body.save;
    const remove = (user) => call("DELETE", `/api/v1/users/${user}/save`);
    const users = async () => (await call("GET", "/api/v1/account")).body.account.users;
    return { call, addUser, put, get, remove, users };
  };
  const family = async (label) => {
    const account = await operator.createAccount({ label, userLimit: 3 });
    const { cookie } = await request()("POST", "/api/v1/session", await operator.createInvite(account.id));
    const first = device(request(cookie));
    // 同じ家庭の2台目の端末。
    const another = async () => {
      const { code } = (await first.call("POST", "/api/v1/device-codes")).body;
      return device(request((await request()("POST", "/api/v1/session", { code })).cookie));
    };
    return { account, another, ...first };
  };
  // 表の中身をそのまま写す。消してはいけない行が変わっていないかを、丸ごと比べる。
  const rows = () => Object.fromEntries(TABLES.map((table) => [table, db.sqlite.prepare(`SELECT * FROM ${table}`).all()]));
  const countFor = (table, user) => db.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`).get(user).n;
  return { db, clock, operator, family, rows, countFor, request };
}

test("自分の家庭の子の控えは、版・預かり・対応・端末の割り当てまで消え、登録とほかの子は残る", async () => {
  const { db, family, countFor } = await setup();
  const a = await family("A");
  const [target, sibling] = [await a.addUser("あ"), await a.addUser("い")];
  const [profile, other] = [sampleProfile(), sampleProfile()];
  await a.put(target, 0, grow(profile, 10));
  await a.put(target, 1, grow(profile, 50, 2));
  assert.equal((await a.put(target, 1, grow(profile, 70))).body.error, "save_conflict"); // 預かりを1件作る
  await a.put(sibling, 0, grow(other, 30, 1));
  const siblingRows = (table) => JSON.stringify(db.sqlite.prepare(`SELECT * FROM ${table} WHERE user_id = ?`).all(sibling));
  const before = ["saves", "held_saves", "save_links", "user_devices", "user_numbers"].map(siblingRows);
  const kept = () => JSON.stringify(["accounts", "account_numbers", "users", "user_numbers", "sessions", "access_codes"]
    .map((table) => db.sqlite.prepare(`SELECT * FROM ${table}`).all()));
  const keptBefore = kept();
  assert.deepEqual(["saves", "held_saves", "save_links", "user_devices"].map((table) => countFor(table, target)), [2, 1, 1, 1]);

  const result = await a.remove(target);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { ok: true });

  assert.deepEqual(["saves", "held_saves", "save_links", "user_devices"].map((table) => countFor(table, target)), [0, 0, 0, 0]);
  assert.equal(await a.get(target), null);
  assert.deepEqual((await a.call("GET", `/api/v1/users/${target}/saves`)).body, { saves: [], held: [] });
  assert.equal(kept(), keptBefore); // 家庭・子どもの登録・番号・ログインはそのまま
  assert.deepEqual(["saves", "held_saves", "save_links", "user_devices", "user_numbers"].map(siblingRows), before);
  assert.equal((await a.get(sibling)).points, 30);
  // 子どもの登録は残り、どの端末のものでもなくなる。勝手に作り直されない。
  const users = await a.users();
  assert.deepEqual(users.map((user) => [user.id, user.device]), [[target, null], [sibling, "here"]]);
  // 記録には、件数だけを残す。
  const audit = db.sqlite.prepare("SELECT * FROM audit_log WHERE action = 'save.delete'").all();
  assert.equal(audit.length, 1);
  assert.deepEqual([audit[0].actor, audit[0].account_id, audit[0].target_id, audit[0].detail], ["family", a.account.id, target, '{"versions":2,"held":1}']);
});

test("他家庭の子は消せず、存在も分からず、何も変わらない", async () => {
  const { db, family, rows } = await setup();
  const [a, b] = [await family("A"), await family("B")];
  const user = await a.addUser("あ");
  const profile = sampleProfile();
  await a.put(user, 0, grow(profile, 10));
  await a.put(user, 1, grow(profile, 5)); // 預かり
  const before = JSON.stringify([rows(), db.sqlite.prepare("SELECT * FROM audit_log").all()]);
  const result = await b.remove(user);
  const unknown = await b.remove(`usr_${"0".repeat(32)}`);
  assert.deepEqual([result.status, result.body], [404, { error: "user_not_found" }]);
  assert.deepEqual([unknown.status, unknown.body], [result.status, result.body]); // 存在しないIDと同じ応答
  assert.equal(JSON.stringify([rows(), db.sqlite.prepare("SELECT * FROM audit_log").all()]), before);
  assert.equal((await a.get(user)).points, 10);
});

test("ログインしていない・ログアウト済み・別サイトからの依頼・形の違うIDでは消えない", async () => {
  const { family, rows, request } = await setup();
  const a = await family("A");
  const user = await a.addUser("あ");
  await a.put(user, 0, grow(sampleProfile(), 10));
  const path = `/api/v1/users/${user}/save`;
  const before = JSON.stringify(rows());
  const anonymous = await request()("DELETE", path);
  assert.deepEqual([anonymous.status, anonymous.body.error], [401, "unauthenticated"]);
  const forged = await request(`__Host-mq_session=${"x".repeat(43)}`)("DELETE", path);
  assert.deepEqual([forged.status, forged.body.error], [401, "unauthenticated"]);
  const crossSite = await a.call("DELETE", path, undefined, { origin: "https://evil.example" });
  assert.deepEqual([crossSite.status, crossSite.body.error], [403, "bad_origin"]);
  for (const bad of ["/api/v1/users/usr_1/save", "/api/v1/users/../save", `/api/v1/users/${user}/saves`, `/api/v1/users/${user}/saves/1`, `/api/v1/users/${user}`]) {
    assert.equal((await a.call("DELETE", bad)).status, 404, bad);
  }
  assert.equal(JSON.stringify(rows()), before);
  // ログアウトした端末からは消せない。
  const second = await a.another();
  await second.call("DELETE", "/api/v1/session");
  const signedOut = await second.remove(user);
  assert.deepEqual([signedOut.status, signedOut.body.error], [401, "signed_out"]);
  assert.equal((await a.get(user)).points, 10);
});

test("もう一度消しても成功し、何も壊れない。控えがまだない子でも同じ", async () => {
  const { family, countFor } = await setup();
  const a = await family("A");
  const [user, fresh] = [await a.addUser("あ"), await a.addUser("い")];
  await a.put(user, 0, grow(sampleProfile(), 10));
  for (let i = 0; i < 3; i += 1) assert.equal((await a.remove(user)).status, 200);
  assert.equal((await a.remove(fresh)).status, 200);
  assert.deepEqual(["saves", "held_saves", "save_links", "user_devices"].map((table) => countFor(table, user)), [0, 0, 0, 0]);
  assert.equal((await a.users()).length, 2);
});

test("消した後は、同じ子で新しい記録を最初から始められる。登録枠は増えない", async () => {
  const { family } = await setup();
  const a = await family("A");
  const user = await a.addUser("あ");
  const old = sampleProfile();
  await a.put(user, 0, grow(old, 500, 9));
  await a.remove(user);
  const fresh = sampleProfile();
  assert.notEqual(fresh.profileId, old.profileId);
  // 端末の割り当ても消えているので、「この端末で遊ぶ」を選ぶまでは保存できない。
  assert.equal((await a.put(user, 0, fresh)).body.error, "moved");
  const moved = await a.call("POST", `/api/v1/users/${user}/device`, {});
  assert.deepEqual([moved.status, moved.body.save], [200, null]);
  // 前の記録より少なくても、新しいプロフィールでも、1版目として保存できる。
  assert.equal((await a.put(user, 0, fresh)).body.save.version, 1);
  assert.equal((await a.get(user)).profile.profileId, fresh.profileId);
  assert.equal((await a.get(user)).points, 0);
  // 登録枠は3人のまま。消しても枠は空かない。
  await a.addUser("い"); await a.addUser("う");
  assert.equal((await a.call("POST", "/api/v1/users", { nickname: "え", gender: "no_answer", birthYear: 2020, birthMonth: 4 })).body.error, "user_limit_reached");
});

test("消す機能を足しても、減った記録を止める安全装置はそのまま働く", async () => {
  const { db, family } = await setup();
  const a = await family("A");
  const [gone, staying] = [await a.addUser("あ"), await a.addUser("い")];
  const [profileA, profileB] = [sampleProfile(), sampleProfile()];
  await a.put(gone, 0, grow(profileA, 100, 5));
  await a.put(staying, 0, grow(profileB, 100, 5));
  await a.remove(gone);
  // 残っている子：減った記録は受け付けず、預かって止める。
  for (const smaller of [profileB, grow(profileB, 99, 5), grow(profileB, 100, 4)]) {
    assert.equal((await a.put(staying, 1, smaller)).body.error, "save_decreased");
  }
  assert.equal((await a.get(staying)).points, 100);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM held_saves WHERE user_id = ?").get(staying).n, 3);
  // 消してやり直した子：新しい記録でも、減れば同じように止まる。
  await a.call("POST", `/api/v1/users/${gone}/device`, {});
  const fresh = sampleProfile();
  await a.put(gone, 0, grow(fresh, 40, 2));
  assert.equal((await a.put(gone, 1, grow(fresh, 39, 2))).body.error, "save_decreased");
  assert.equal((await a.get(gone)).points, 40);
  // 消したはずの古いプロフィールは、もうこの子の記録として戻せる対象ではない（別プロフィールとして拒否）。
  assert.equal((await a.put(gone, 1, grow(profileA, 100, 5))).body.error, "profile_mismatch");
});

test("別の端末で遊んでいる子の控えは消せない。同時に端末が移っても消えない", async () => {
  const { db, family, rows } = await setup();
  const a = await family("A");
  const [user] = [await a.addUser("あ"), await a.addUser("い")]; // 2人目がいるので、1台目はログインしたまま残る
  const profile = sampleProfile();
  await a.put(user, 0, grow(profile, 10));
  const second = await a.another();
  await second.call("POST", `/api/v1/users/${user}/device`, {}); // 「あ」は2台目に移る
  const deletions = () => db.sqlite.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'save.delete'").get().n;
  const before = JSON.stringify(rows());
  const result = await a.remove(user); // 古い端末から
  assert.deepEqual([result.status, result.body.error], [409, "moved"]);
  assert.equal(JSON.stringify(rows()), before);
  assert.equal(deletions(), 0);

  // 確認した直後に端末が移った場合（確認と削除の間に割り込ませる）。
  const store = createStore(db);
  const holder = db.sqlite.prepare("SELECT session_id FROM user_devices WHERE user_id = ?").get(user).session_id;
  const rival = db.sqlite.prepare("SELECT id FROM sessions WHERE revoked_at IS NULL AND id <> ?").get(holder).id;
  const originalBatch = db.batch.bind(db);
  let interrupted = false;
  db.batch = async (statements) => {
    if (!interrupted) { interrupted = true; await store.family.moveUserHere(a.account.id, rival, user); }
    return originalBatch(statements);
  };
  await assert.rejects(store.saves.deleteSave(a.account.id, holder, user), (error) => error.status === 409 && error.code === "moved");
  db.batch = originalBatch;
  assert.equal(interrupted, true);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM saves WHERE user_id = ?").get(user).n, 1);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM save_links WHERE user_id = ?").get(user).n, 1);
  assert.equal(deletions(), 0);

  // いま遊んでいる端末（割り込みで1台目に戻った）からは消せる。
  assert.equal((await second.remove(user)).body.error, "signed_out"); // 2台目は、遊ぶ子がいなくなってログアウト済み
  assert.equal((await a.remove(user)).status, 200);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM saves WHERE user_id = ?").get(user).n, 0);
  assert.equal(deletions(), 1);
});

test("利用停止中の子の控えは消えず、再開すれば消せる", async () => {
  const { operator, family } = await setup();
  const a = await family("A");
  const user = await a.addUser("あ");
  await a.put(user, 0, grow(sampleProfile(), 10));
  await operator.setUserStatus(a.account.id, user, "suspended");
  const result = await a.remove(user);
  assert.deepEqual([result.status, result.body.error], [403, "user_suspended"]);
  assert.equal((await a.get(user)).points, 10);
  await operator.setUserStatus(a.account.id, user, "active");
  assert.equal((await a.remove(user)).status, 200);
});
