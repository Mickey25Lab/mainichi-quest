import test from "node:test";
import assert from "node:assert/strict";
import { createTestDb } from "./d1.mjs";
import { createStore, SESSION_LIFETIME } from "../../server/src/store.mjs";
import { handleApi, SESSION_COOKIE } from "../../server/src/api.mjs";

const ORIGIN = "https://app.example";
const CHILD = { nickname: "テスト", gender: "no_answer", birthYear: 2019, birthMonth: 4 };
const START = Date.parse("2027-01-10T00:00:00Z");

async function setup({ limit = 2 } = {}) {
  const db = createTestDb();
  const clock = { now: START };
  const options = { now: () => clock.now };
  const store = createStore(db, options);
  const operator = store.forOperator("test");
  const family = async (label, userLimit = limit) => {
    const account = await operator.createAccount({ label, userLimit });
    const invite = await operator.createInvite(account.id);
    const session = await store.family.redeemCode(invite);
    const call = async (method, path, body, headers = {}) => {
      const response = await handleApi(new Request(ORIGIN + path, {
        method,
        headers: { cookie: `${SESSION_COOKIE}=${session.token}`, origin: ORIGIN, "content-type": "application/json", ...headers },
        body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body)
      }), { DB: db }, options);
      return { status: response.status, headers: response.headers, body: await response.json() };
    };
    return { ...account, session, call };
  };
  return { db, clock, operator, store, a: await family("家庭A"), b: await family("家庭B") };
}

const count = (db, table) => db.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

test("1アカウントに複数の子どもを登録し、人数と枠を確認できる", async () => {
  const { a, operator } = await setup();
  assert.equal((await a.call("POST", "/api/v1/users", CHILD)).status, 201);
  assert.equal((await a.call("POST", "/api/v1/users", { ...CHILD, nickname: " ふたり  め " })).body.user.nickname, "ふたり め");
  const { body } = await a.call("GET", "/api/v1/account");
  assert.equal(body.account.userCount, 2);
  assert.equal(body.account.userLimit, 2);
  assert.deepEqual((await operator.listAccounts()).map((x) => [x.label, x.userCount, x.userLimit]), [["家庭A", 2, 2], ["家庭B", 0, 2]]);
});

test("登録枠は同時の追加・停止の利用・直接のINSERTでも超えられない", async () => {
  const { a, db, operator } = await setup();
  const results = await Promise.all(Array.from({ length: 6 }, () => a.call("POST", "/api/v1/users", CHILD)));
  assert.deepEqual(results.map((x) => x.status).sort(), [201, 201, 409, 409, 409, 409]);
  assert.equal(results.find((x) => x.status === 409).body.error, "user_limit_reached");
  const [first] = await operator.listUsers(a.id);
  await operator.setUserStatus(a.id, first.id, "suspended");
  assert.equal((await a.call("POST", "/api/v1/users", CHILD)).status, 409);
  assert.throws(() => db.sqlite.prepare("INSERT INTO users VALUES ('x', ?, 'x', 'boy', 2019, 1, 'active', 0, 0)").run(a.id), /user_limit_reached/);
  assert.equal(count(db, "users"), 2);
});

test("枠の変更は運営者だけができ、減らしてもユーザーは消えない", async () => {
  const { a, db, operator } = await setup();
  await a.call("POST", "/api/v1/users", CHILD);
  await a.call("POST", "/api/v1/users", CHILD);
  await operator.setUserLimit(a.id, 1);
  assert.equal(count(db, "users"), 2);
  assert.equal((await a.call("POST", "/api/v1/users", CHILD)).status, 409);
  await operator.setUserLimit(a.id, 3);
  assert.equal((await a.call("POST", "/api/v1/users", { ...CHILD, userLimit: 50, accountId: "acc_other" })).status, 201);
  assert.equal((await a.call("GET", "/api/v1/account")).body.account.userLimit, 3);
  for (const [method, path] of [["PATCH", "/api/v1/account"], ["GET", "/api/v1/accounts"], ["POST", "/api/v1/accounts"], ["GET", "/api/v1/operator/accounts"]]) {
    assert.equal((await a.call(method, path, method === "GET" ? undefined : { userLimit: 50 })).status, 404);
  }
});

test("他家庭のユーザーは見えず、変更もできない", async () => {
  const { a, b, operator } = await setup();
  const { user } = (await a.call("POST", "/api/v1/users", CHILD)).body;
  const attack = await b.call("PATCH", `/api/v1/users/${user.id}`, { nickname: "のっとり" });
  const missing = await b.call("PATCH", `/api/v1/users/usr_${"0".repeat(32)}`, { nickname: "のっとり" });
  assert.equal(attack.status, 404);
  assert.deepEqual(attack.body, missing.body);
  assert.deepEqual((await b.call("GET", "/api/v1/account")).body.account.users, []);
  assert.equal((await operator.listUsers(a.id))[0].nickname, CHILD.nickname);
  await assert.rejects(operator.setUserStatus(b.id, user.id, "suspended"), { code: "user_not_found" });
});

test("ユーザーを別の家庭へ移せない", async () => {
  const { a, b, db } = await setup();
  await a.call("POST", "/api/v1/users", CHILD);
  assert.throws(() => db.sqlite.prepare("UPDATE users SET account_id = ?").run(b.id), /user_account_is_fixed/);
});

test("利用停止はデータを消さず、再開すれば元に戻る", async () => {
  const { a, b, db, operator } = await setup();
  const { user } = (await a.call("POST", "/api/v1/users", CHILD)).body;
  await operator.setAccountStatus(a.id, "suspended");
  assert.deepEqual((await a.call("GET", "/api/v1/account")).body, { error: "account_suspended" });
  assert.equal((await b.call("GET", "/api/v1/account")).status, 200);
  assert.equal(count(db, "users"), 1);
  await operator.setAccountStatus(a.id, "active");
  assert.deepEqual((await a.call("GET", "/api/v1/account")).body.account.users, [user]);
  await operator.setUserStatus(a.id, user.id, "suspended");
  assert.equal((await a.call("GET", "/api/v1/account")).body.account.users[0].status, "suspended");
  assert.equal((await a.call("PATCH", `/api/v1/users/${user.id}`, { nickname: "x" })).status, 403);
});

test("ログインの期限切れ・失効・偽のトークンを拒否する", async () => {
  const { a, db, clock, operator, store } = await setup();
  for (const cookie of ["", `${SESSION_COOKIE}=`, `${SESSION_COOKIE}=${"A".repeat(43)}`, `other=${a.session.token}`]) {
    assert.equal((await a.call("GET", "/api/v1/account", undefined, { cookie })).status, 401);
  }
  assert.equal(JSON.stringify(db.sqlite.prepare("SELECT * FROM sessions").all()).includes(a.session.token), false);
  clock.now = START + SESSION_LIFETIME;
  assert.equal((await a.call("GET", "/api/v1/account")).status, 401);
  clock.now = START;
  const signOut = await a.call("DELETE", "/api/v1/session");
  assert.match(signOut.headers.get("set-cookie"), /Max-Age=0; Secure; HttpOnly; SameSite=Strict/);
  assert.equal((await a.call("GET", "/api/v1/account")).status, 401);
  const next = await store.family.redeemCode(await operator.createInvite(a.id));
  const cookie = `${SESSION_COOKIE}=${next.token}`;
  assert.equal((await a.call("GET", "/api/v1/account", undefined, { cookie })).status, 200);
  await operator.revokeAllSessions(a.id);
  assert.equal((await a.call("GET", "/api/v1/account", undefined, { cookie })).status, 401);
});

test("別サイトやPreviewからの書き込みを拒否する", async () => {
  const { a, db } = await setup();
  for (const origin of ["https://evil.example", "https://preview.app.example", "null", ""]) {
    assert.equal((await a.call("POST", "/api/v1/users", CHILD, { origin })).status, 403);
  }
  assert.equal(count(db, "users"), 0);
});

test("不正な入力を保存しない", async () => {
  const { a, db } = await setup();
  const bad = [
    { ...CHILD, nickname: "" }, { ...CHILD, nickname: "あ".repeat(7) }, { ...CHILD, nickname: "a".repeat(13) }, { ...CHILD, nickname: "あ".repeat(6) + "a" }, { ...CHILD, nickname: "a\u202eb" }, { ...CHILD, nickname: 1 },
    { ...CHILD, gender: "x" }, { ...CHILD, birthMonth: 13 }, { ...CHILD, birthYear: "2019" },
    { ...CHILD, birthYear: 2027, birthMonth: 2 }, { ...CHILD, birthYear: 1990 }, [], "{", "null"
  ];
  for (const body of bad) assert.equal((await a.call("POST", "/api/v1/users", body)).status, 400, JSON.stringify(body));
  assert.equal((await a.call("POST", "/api/v1/users", "x".repeat(10_001))).status, 413);
  assert.equal((await a.call("POST", "/api/v1/users", CHILD, { "content-type": "text/plain" })).status, 415);
  assert.equal(count(db, "users"), 0);
});

test("プロフィールの一部だけを直せる", async () => {
  const { a } = await setup();
  const { user } = (await a.call("POST", "/api/v1/users", CHILD)).body;
  const updated = await a.call("PATCH", `/api/v1/users/${user.id}`, { birthMonth: 5 });
  assert.deepEqual(updated.body.user, { ...user, birthMonth: 5 });
  assert.equal((await a.call("PATCH", `/api/v1/users/${user.id}`, { status: "active" })).status, 400);
});

test("監査ログに操作が残り、個人情報は残らず、書き換えられない", async () => {
  const { a, db, operator } = await setup();
  const { user } = (await a.call("POST", "/api/v1/users", { ...CHILD, nickname: "ひみつ" })).body;
  await a.call("PATCH", `/api/v1/users/${user.id}`, { nickname: "ないしょ" });
  await operator.setUserLimit(a.id, 5);
  const rows = db.sqlite.prepare("SELECT * FROM audit_log WHERE account_id = ? ORDER BY id").all(a.id);
  assert.deepEqual(rows.map((x) => x.action), ["account.create", "code.issue.invite", "code.redeem.invite", "user.create", "user.update", "account.limit"]);
  assert.equal(rows.at(-1).detail, '{"from":2,"to":5}');
  assert.doesNotMatch(JSON.stringify(rows), /ひみつ|ないしょ/);
  assert.throws(() => db.sqlite.prepare("UPDATE audit_log SET actor = 'x'").run(), /append_only/);
});

test("失敗した追加は監査ログにも残らない（一括で取り消す）", async () => {
  const { a, db } = await setup({ limit: 0 });
  const before = count(db, "audit_log");
  assert.equal((await a.call("POST", "/api/v1/users", CHILD)).status, 409);
  assert.equal(count(db, "audit_log"), before);
});

test("DB未設定・DB障害では安全に失敗し、詳細を返さない", async () => {
  const request = () => new Request(`${ORIGIN}/api/v1/account`, { headers: { cookie: `${SESSION_COOKIE}=${"A".repeat(43)}` } });
  assert.equal((await handleApi(request(), {})).status, 503);
  const original = console.error;
  console.error = () => {};
  try {
    const response = await handleApi(request(), { DB: { prepare() { throw new Error("secret detail"); } } });
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: "internal_error" });
  } finally { console.error = original; }
});

test("子どもが移ると、遊ぶ子のいなくなった端末だけがログアウトする", async () => {
  const { a, b, store, db, clock } = await setup();
  const [sora, umi] = [(await a.call("POST", "/api/v1/users", CHILD)).body.user, (await a.call("POST", "/api/v1/users", CHILD)).body.user];
  assert.deepEqual([sora.device, umi.device], ["here", "here"]);
  const code = (await a.call("POST", "/api/v1/device-codes", {})).body.code;
  const { token } = await store.family.redeemCode({ code });
  const second = (method, path, body) => a.call(method, path, body, { cookie: `${SESSION_COOKIE}=${token}` });
  const devices = async (call) => (await call("GET", "/api/v1/account")).body.account.users.map((user) => user.device);
  assert.deepEqual(await devices(second), ["other", "other"]);
  assert.equal((await b.call("POST", `/api/v1/users/${sora.id}/device`, {})).status, 404);
  assert.equal((await second("POST", `/api/v1/users/${sora.id}/device`, {})).status, 200);
  assert.deepEqual(await devices(a.call), ["other", "here"], "きょうだいがいる端末はそのまま");
  assert.equal((await second("POST", `/api/v1/users/${umi.id}/device`, {})).status, 200);
  assert.deepEqual((await a.call("GET", "/api/v1/account")).body, { error: "signed_out" });
  assert.deepEqual(await devices(second), ["here", "here"]);
  clock.now += SESSION_LIFETIME + 1;
  assert.deepEqual((await second("GET", "/api/v1/account")).body, { error: "unauthenticated" });
  assert.equal(count(db, "user_devices"), 2);
});
