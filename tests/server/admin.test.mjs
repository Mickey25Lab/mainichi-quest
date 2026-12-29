import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createTestDb, signIn } from "./d1.mjs";
import { createStore, MAX_PASSPHRASE_ATTEMPTS } from "../../server/src/store.mjs";
import { ADMIN_SESSION_LIFETIME, handleAdmin, LOGIN_WINDOW, MAX_LOGIN_ATTEMPTS } from "../../server/src/admin.mjs";
import { handleApi } from "../../server/src/api.mjs";

const ORIGIN = "https://admin.example";
const PASSWORD = "とても長い-test-password-123";
const page = readFileSync(new URL("../../admin/page.html", import.meta.url), "utf8");

function setup() {
  const db = createTestDb();
  const clock = { now: Date.parse("2027-01-10T00:00:00Z") };
  const options = { now: () => clock.now };
  const env = { DB: db, ADMIN_PASSWORD: PASSWORD, APP_URL: "https://app.example/", TESTING: "true" };
  const call = async (method, path, { body, cookie, origin = ORIGIN, use = env } = {}) => {
    const response = await handleAdmin(new Request(`${ORIGIN}/api/${path}`, {
      method, headers: { origin, "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: body && JSON.stringify(body)
    }), use, page, options);
    return { status: response.status, body: await response.json(), header: response.headers.get("set-cookie"), cookie: response.headers.get("set-cookie")?.split(";")[0] };
  };
  const login = (password = PASSWORD, extra) => call("POST", "session", { body: { password }, ...extra });
  return { db, clock, env, options, call, login, store: createStore(db, options) };
}
async function enter() {
  const context = setup();
  const { cookie } = await context.login();
  const as = (method, path, body) => context.call(method, path, { body, cookie });
  const add = async (label = "家庭01", userLimit = 3) => (await as("POST", "accounts", { label, userLimit })).body.account;
  const redeem = async (code, passphrase) => (await handleApi(new Request("https://app.example/api/v1/session", {
    method: "POST", headers: { origin: "https://app.example", "content-type": "application/json" }, body: JSON.stringify({ code, passphrase })
  }), { DB: context.db }, context.options)).status;
  return { ...context, cookie, as, add, redeem };
}

test("ログインしていないと、どの操作もできず、何も分からない", async () => {
  const { call, store, db } = setup();
  const account = await store.forOperator("test").createAccount({ label: "家庭01", userLimit: 3 });
  const before = db.sqlite.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n;
  for (const [method, path, body] of [
    ["GET", "accounts"], ["POST", "accounts", { label: "x", userLimit: 3 }], ["PUT", "common-passphrase", { passphrase: "abcd" }],
    ["GET", `accounts/${account.id}`], ["PATCH", `accounts/${account.id}`, { status: "suspended" }], ["POST", `accounts/${account.id}/invite`],
    ["POST", `accounts/${account.id}/invite/passphrase`, { code: "x" }], ["DELETE", `accounts/${account.id}/sessions`],
    ["PATCH", `accounts/${account.id}/users/usr_${"0".repeat(32)}`, { status: "suspended" }], ["DELETE", "session"], ["GET", "nothing"]
  ]) {
    for (const cookie of [undefined, "__Host-mq_admin=", `__Host-mq_admin=${"0".repeat(64)}`]) {
      const reply = await call(method, path, { body, cookie });
      assert.deepEqual([reply.status, reply.body], [401, { error: "login_required" }], `${method} ${path}`);
    }
  }
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n, before);
});

test("パスワードが未設定・短いとき、データベースがないときは、正しい入力でも開かない", async () => {
  const { env, login } = setup();
  for (const use of [{ ...env, ADMIN_PASSWORD: undefined }, { ...env, ADMIN_PASSWORD: "" }, { ...env, ADMIN_PASSWORD: "short" }, { ...env, DB: undefined }, {}]) {
    const reply = await login(use.ADMIN_PASSWORD ?? "", { use });
    assert.deepEqual([reply.status, reply.body.error, reply.header], [503, "not_configured", null]);
  }
});

test("正しいパスワードで入れ、ログアウト・期限切れ・パスワード変更で使えなくなる", async () => {
  const { clock, env, call, login } = setup();
  assert.equal((await login("違うパスワード")).status, 401);
  assert.equal((await call("POST", "session", { body: {} })).status, 401);
  const first = await login();
  assert.equal(first.status, 201);
  assert.match(first.header, new RegExp(`^__Host-mq_admin=[0-9a-f]{64}; Path=/; Max-Age=${ADMIN_SESSION_LIFETIME / 1000}; Secure; HttpOnly; SameSite=Strict$`));
  const status = async (cookie, use) => (await call("GET", "accounts", { cookie, use })).status;
  assert.equal(await status(first.cookie), 200);
  assert.equal(await status(first.cookie, { ...env, ADMIN_PASSWORD: `${PASSWORD}-changed` }), 401);
  const second = await login();
  await call("DELETE", "session", { cookie: first.cookie });
  assert.deepEqual([await status(first.cookie), await status(second.cookie)], [401, 200]);
  clock.now += ADMIN_SESSION_LIFETIME;
  assert.equal(await status(second.cookie), 401);
});

test("間違いが続くと正しいパスワードでも入れず、時間がたつと戻る", async () => {
  const { clock, login, call } = setup();
  const { cookie } = await login();
  const replies = await Promise.all(Array.from({ length: 30 }, () => login("違うパスワード")));
  assert.equal(replies.filter((x) => x.status === 401).length, MAX_LOGIN_ATTEMPTS);
  assert.deepEqual((await login()).body, { error: "too_many_attempts" });
  assert.equal((await call("GET", "accounts", { cookie })).status, 200); // 入っている端末は使い続けられる
  clock.now += LOGIN_WINDOW;
  assert.equal((await login()).status, 201);
});

test("別サイトからの操作を拒否する", async () => {
  const { call, cookie, login } = await enter();
  assert.equal((await call("POST", "accounts", { cookie, origin: "https://evil.example", body: { label: "x", userLimit: 3 } })).status, 403);
  assert.equal((await login(PASSWORD, { origin: "https://evil.example" })).status, 403);
});

test("共通の合言葉が招待の初期値になり、大文字・全角でも通る", async () => {
  const { as, add, redeem } = await enter();
  const account = await add();
  const digits = (await as("POST", `accounts/${account.id}/invite`)).body.invite;
  assert.match(digits.passphrase, /^[0-7]{6}$/);
  assert.equal(digits.common, false);
  for (const passphrase of ["abc", "あいことば", "a-b-c-d", "a".repeat(21), 1234, undefined]) {
    assert.deepEqual((await as("PUT", "common-passphrase", { passphrase })).body, { error: "invalid_passphrase" });
  }
  assert.equal((await as("PUT", "common-passphrase", { passphrase: " Himawari " })).body.commonPassphrase, "himawari");
  assert.equal((await as("GET", "accounts")).body.commonPassphrase, "himawari");
  const { invite } = (await as("POST", `accounts/${account.id}/invite`)).body;
  assert.deepEqual([invite.passphrase, invite.common], ["himawari", true]);
  await as("PUT", "common-passphrase", { passphrase: "tanpopo" }); // 発行済みの招待には影響しない
  assert.equal(await redeem(invite.code, "tanpopo"), 400);
  assert.equal(await redeem(invite.code, "ＨＩＭＡwari"), 201);
});

test("ランダムな数字にすると、招待コードはそのままで、その家庭の合言葉だけ変わる", async () => {
  const { as, add, redeem } = await enter();
  await as("PUT", "common-passphrase", { passphrase: "himawari" });
  const [a, b] = [await add("家庭01"), await add("家庭02")];
  const issue = async (account) => (await as("POST", `accounts/${account.id}/invite`)).body.invite;
  const [first, other] = [await issue(a), await issue(b)];
  for (let i = 0; i < MAX_PASSPHRASE_ATTEMPTS; i++) await redeem(first.code, "0000");
  const change = (account, code) => as("POST", `accounts/${account.id}/invite/passphrase`, { code });
  assert.equal((await change(b, first.code)).status, 409); // 別の家庭のコードは変えられない
  const changed = (await change(a, first.code)).body.invite;
  assert.match(changed.passphrase, /^[0-7]{6}$/);
  assert.equal(changed.expiresAt, first.expiresAt);
  assert.equal(await redeem(first.code, "himawari"), 400);
  assert.equal(await redeem(first.code, changed.passphrase), 201);
  assert.equal(await redeem(other.code, "himawari"), 201);
  assert.deepEqual((await change(a, first.code)).body, { error: "invite_not_usable" });
});

test("一覧に、人数・最後の保存・招待の期限が出る", async () => {
  const { clock, as, add, store } = await enter();
  const account = await add();
  const list = async () => (await as("GET", "accounts")).body.accounts[0];
  assert.deepEqual([(await list()).userCount, (await list()).lastSavedAt, (await list()).inviteExpiresAt], [0, null, null]);
  const { invite } = (await as("POST", `accounts/${account.id}/invite`)).body;
  assert.equal((await list()).inviteExpiresAt, invite.expiresAt);
  const session = await signIn(store, account.id);
  const child = { nickname: "そら", gender: "girl", birthYear: 2020, birthMonth: 4 };
  const [one, two] = [await store.family.addUser(account.id, session, child), await store.family.addUser(account.id, session, { ...child, nickname: "うみ" })];
  for (const [user, profileId] of [[one, "p1"], [two, "p2"]]) {
    clock.now += 1000;
    await store.saves.putSave(account.id, session, user.id, { baseVersion: 0, profile: { profileId, collection: {}, progress: {} } });
  }
  const row = await list();
  assert.deepEqual([row.userCount, row.lastSavedAt, row.inviteExpiresAt], [2, clock.now, null]);
  const detail = (await as("GET", `accounts/${account.id}`)).body;
  assert.deepEqual(detail.account, row);
  assert.deepEqual(detail.users.map((x) => [x.nickname, x.lastSavedAt]), [["そら", clock.now - 1000], ["うみ", clock.now]]);
});

test("目印・人数・利用停止・全端末のログアウトを変えられ、別の家庭の子どもは変えられない", async () => {
  const { as, add, store } = await enter();
  const [a, b] = [await add("家庭01"), await add("家庭02")];
  const session = await signIn(store, a.id);
  const user = await store.family.addUser(a.id, session, { nickname: "そら", gender: "girl", birthYear: 2020, birthMonth: 4 });
  assert.equal((await as("PATCH", `accounts/${a.id}`, { label: " ひよこ " })).body.account.label, "ひよこ");
  assert.equal((await as("PATCH", `accounts/${a.id}`, { userLimit: 4 })).body.account.userLimit, 4);
  assert.equal((await as("PATCH", `accounts/${a.id}/users/${user.id}`, { status: "suspended" })).body.users[0].status, "suspended");
  assert.equal((await as("PATCH", `accounts/${b.id}/users/${user.id}`, { status: "active" })).status, 404);
  assert.equal((await as("PATCH", `accounts/${a.id}`, { status: "suspended" })).body.account.status, "suspended");
  for (const body of [{ label: "" }, { userLimit: 51 }, { userLimit: "3" }, { status: "deleted" }, {}, { label: "x", userLimit: 1 }, { toString: 1 }]) {
    assert.equal((await as("PATCH", `accounts/${a.id}`, body)).status, 400);
  }
  assert.equal((await as("PATCH", `accounts/${a.id}`, { status: "active" })).body.users.length, 1);
  assert.equal((await as("DELETE", `accounts/${a.id}/sessions`)).status, 200);
  assert.ok(store.family && (await as("GET", `accounts/acc_${"0".repeat(32)}`)).status === 404);
});

test("データベースと記録に、パスワード・ログイン・招待コードを残さない", async () => {
  const { db, as, add, cookie } = await enter();
  await as("PUT", "common-passphrase", { passphrase: "himawari" });
  const account = await add("ひみつの目印");
  const { invite } = (await as("POST", `accounts/${account.id}/invite`)).body;
  const dump = (tables) => JSON.stringify(tables.map((t) => db.sqlite.prepare(`SELECT * FROM ${t}`).all()));
  const all = dump(["operator_sessions", "operator_login_attempts", "operator_settings", "access_codes", "audit_log"]);
  for (const secret of [PASSWORD, cookie.split("=")[1], invite.code, invite.code.replaceAll("-", "")]) assert.equal(all.includes(secret), false);
  const log = dump(["audit_log"]);
  for (const word of ["himawari", "ひみつの目印"]) assert.equal(log.includes(word), false);
});

test("画面は、許可したスクリプト以外を動かさず、ほかのサイトに埋め込めない", async () => {
  const get = (path, method = "GET") => handleAdmin(new Request(ORIGIN + path, { method }), {}, page);
  const [one, two] = [await get("/"), await get("/")];
  const policy = one.headers.get("content-security-policy");
  const nonce = policy.match(/script-src 'nonce-([0-9a-f]{64})'/)[1];
  assert.match(policy, /default-src 'none'.*frame-ancestors 'none'/);
  assert.doesNotMatch(policy, /unsafe/);
  assert.ok((await one.text()).includes(`<script nonce="${nonce}">`));
  assert.notEqual(two.headers.get("content-security-policy"), policy);
  assert.equal((await get("/page.html")).status, 404);
  assert.equal((await get("/", "POST")).status, 404);
});
