import test from "node:test";
import assert from "node:assert/strict";
import { createTestDb } from "./d1.mjs";
import { createStore, DEVICE_CODE_LIFETIME, INVITE_LIFETIME, MAX_PASSPHRASE_ATTEMPTS, SESSION_LIFETIME } from "../../server/src/store.mjs";
import { handleApi } from "../../server/src/api.mjs";

const ORIGIN = "https://app.example";
const START = Date.parse("2027-01-10T00:00:00Z");
const wrong = (passphrase) => (passphrase === "000000" ? "111111" : "000000");

async function setup() {
  const db = createTestDb();
  const clock = { now: START };
  const options = { now: () => clock.now };
  const operator = createStore(db, options).forOperator("test");
  const account = await operator.createAccount({ label: "家庭A", userLimit: 2 });
  const call = async (method, path, { body, cookie, origin = ORIGIN } = {}) => {
    const response = await handleApi(new Request(ORIGIN + path, {
      method, headers: { origin, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: body && JSON.stringify(body)
    }), { DB: db }, options);
    const header = response.headers.get("set-cookie");
    return { status: response.status, body: await response.json(), header, cookie: header?.split(";")[0] };
  };
  const login = (body, extra) => call("POST", "/api/v1/session", { body, ...extra });
  const alive = async (cookie) => (await call("GET", "/api/v1/account", { cookie })).status === 200;
  return { db, clock, operator, account, call, login, alive };
}

test("招待コードと合言葉でログインでき、復旧コードを受け取る", async () => {
  const { operator, account, call, login } = await setup();
  const invite = await operator.createInvite(account.id);
  assert.match(invite.code, /^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){2}$/);
  assert.match(invite.passphrase, /^[0-7]{6}$/);
  const result = await login(invite);
  assert.equal(result.status, 201);
  assert.match(result.body.recoveryCode, /^\S{4}(-\S{4}){3}$/);
  assert.match(result.header, new RegExp(`^__Host-mq_session=[\\w-]{43}; Path=/; Max-Age=${SESSION_LIFETIME / 1000}; Secure; HttpOnly; SameSite=Strict$`));
  assert.equal((await call("GET", "/api/v1/account", { cookie: result.cookie })).body.account.id, account.id);
});

test("小文字・全角・区切りなし・紛らわしい文字でも入力できる", async () => {
  const { operator, account, login } = await setup();
  const invite = await operator.createInvite(account.id);
  const typed = invite.code.replaceAll("-", " ").toLowerCase().replaceAll("0", "o").replaceAll("1", "l");
  const zenkaku = [...invite.passphrase].map((c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0)).join("");
  assert.equal((await login({ code: typed, passphrase: zenkaku })).status, 201);
});

test("招待コードは1回だけ。同時に使っても1台しか通らない", async () => {
  const { db, operator, account, login } = await setup();
  const invite = await operator.createInvite(account.id);
  const results = await Promise.all(Array.from({ length: 5 }, () => login(invite)));
  assert.deepEqual(results.map((x) => x.status).sort(), [201, 400, 400, 400, 400]);
  assert.equal((await login(invite)).status, 400);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM sessions").get().n, 1);
});

test("期限切れ・無効化・再発行前のコードを、同じエラーで拒否する", async () => {
  const { clock, operator, account, login } = await setup();
  const old = await operator.createInvite(account.id);
  const current = await operator.createInvite(account.id);
  const replies = [await login(old), await login({ ...current, passphrase: wrong(current.passphrase) }),
    await login({ code: current.code }), await login({ code: "ZZZZ-ZZZZ-ZZZZ", passphrase: "000000" }), await login({}), await login({ code: "x" })];
  clock.now = START + INVITE_LIFETIME;
  replies.push(await login(current));
  clock.now = START;
  await operator.revokeInvite(account.id);
  replies.push(await login(current));
  for (const reply of replies) {
    assert.equal(reply.status, 400);
    assert.deepEqual(reply.body, { error: "invalid_code" });
    assert.equal(reply.header, null);
  }
});

test("合言葉は同時に試しても決めた回数までで、その後は正解でも通らない", async () => {
  const { db, operator, account, login } = await setup();
  const invite = await operator.createInvite(account.id);
  await Promise.all(Array.from({ length: 20 }, () => login({ ...invite, passphrase: wrong(invite.passphrase) })));
  assert.equal(db.sqlite.prepare("SELECT attempts FROM access_codes").get().attempts, MAX_PASSPHRASE_ATTEMPTS);
  assert.equal((await login(invite)).status, 400);
  assert.equal((await login(await operator.createInvite(account.id))).status, 201);
});

test("ログイン済みの端末から2台目を追加でき、1台目も使い続けられる", async () => {
  const { clock, operator, account, call, login, alive } = await setup();
  const first = await login(await operator.createInvite(account.id));
  const issue = async () => (await call("POST", "/api/v1/device-codes", { cookie: first.cookie })).body;
  const expired = await issue();
  clock.now += DEVICE_CODE_LIFETIME;
  assert.equal((await login(expired)).status, 400);
  const second = await login(await issue());
  assert.equal(second.status, 201);
  assert.equal(second.body.recoveryCode, null);
  assert.deepEqual([await alive(first.cookie), await alive(second.cookie)], [true, true]);
  assert.equal((await call("DELETE", "/api/v1/sessions/others", { cookie: first.cookie })).status, 200);
  assert.deepEqual([await alive(first.cookie), await alive(second.cookie)], [true, false]);
  assert.equal((await call("POST", "/api/v1/device-codes")).status, 401);
});

test("復旧コードで端末の紛失から戻り、古い端末と使用済みコードは使えない", async () => {
  const { clock, operator, account, call, login, alive } = await setup();
  const lost = await login(await operator.createInvite(account.id));
  await call("POST", "/api/v1/users", { cookie: lost.cookie, body: { nickname: "テスト", gender: "no_answer", birthYear: 2019, birthMonth: 4 } });
  const strayDeviceCode = (await call("POST", "/api/v1/device-codes", { cookie: lost.cookie })).body;
  clock.now += 100;
  const back = await login({ code: lost.body.recoveryCode });
  assert.equal(back.status, 201);
  assert.notEqual(back.body.recoveryCode, lost.body.recoveryCode);
  assert.deepEqual([await alive(lost.cookie), await alive(back.cookie)], [false, true]);
  assert.equal((await login({ code: lost.body.recoveryCode })).status, 400);
  assert.equal((await login(strayDeviceCode)).status, 400);
  assert.equal((await call("GET", "/api/v1/account", { cookie: back.cookie })).body.account.userCount, 1);
});

test("復旧コードを作り直すと、前の復旧コードは使えない", async () => {
  const { operator, account, call, login } = await setup();
  const first = await login(await operator.createInvite(account.id));
  const { code } = (await call("POST", "/api/v1/recovery-codes", { cookie: first.cookie })).body;
  assert.equal((await login({ code: first.body.recoveryCode })).status, 400);
  assert.equal((await login({ code })).status, 201);
});

test("運営者の再招待で端末も復旧コードもない家庭が戻り、一括失効も全経路に効く", async () => {
  const { operator, account, login, alive } = await setup();
  const lost = await login(await operator.createInvite(account.id));
  const back = await login(await operator.createInvite(account.id));
  assert.deepEqual([await alive(lost.cookie), await alive(back.cookie)], [false, true]);
  assert.equal((await login({ code: lost.body.recoveryCode })).status, 400);
  await operator.revokeAllSessions(account.id);
  assert.equal(await alive(back.cookie), false);
  assert.equal((await login({ code: back.body.recoveryCode })).status, 400);
});

test("利用停止中はログインできず、コードは使われずに残る", async () => {
  const { operator, account, login } = await setup();
  const invite = await operator.createInvite(account.id);
  await operator.setAccountStatus(account.id, "suspended");
  assert.deepEqual((await login(invite)).body, { error: "account_suspended" });
  await assert.rejects(operator.createInvite(account.id), { code: "account_suspended" });
  await operator.setAccountStatus(account.id, "active");
  assert.equal((await login(invite)).status, 201);
});

test("使い続ける端末のログインは延長され、失効した端末は延長されない", async () => {
  const { clock, operator, account, call, login, alive } = await setup();
  const { cookie } = await login(await operator.createInvite(account.id));
  assert.equal((await call("GET", "/api/v1/account", { cookie })).header, null);
  clock.now += 100 * 86_400_000;
  const renewed = await call("GET", "/api/v1/account", { cookie });
  assert.equal(renewed.cookie, cookie);
  assert.match(renewed.header, new RegExp(`Max-Age=${SESSION_LIFETIME / 1000};`));
  clock.now += 100 * 86_400_000;
  assert.equal(await alive(cookie), true);
  await operator.revokeAllSessions(account.id);
  assert.equal(await alive(cookie), false);
});

test("別サイトからのログインを拒否し、DBと監査ログにコードを残さない", async () => {
  const { db, operator, account, login } = await setup();
  const invite = await operator.createInvite(account.id);
  assert.equal((await login(invite, { origin: "https://evil.example" })).status, 403);
  const { body, cookie } = await login(invite);
  const stored = JSON.stringify(["access_codes", "sessions", "audit_log"].map((t) => db.sqlite.prepare(`SELECT * FROM ${t}`).all()));
  for (const secret of [invite.code, invite.code.replaceAll("-", ""), `"${invite.passphrase}"`, body.recoveryCode, body.recoveryCode.replaceAll("-", ""), cookie.split("=")[1]]) {
    assert.equal(stored.includes(secret), false);
  }
});
