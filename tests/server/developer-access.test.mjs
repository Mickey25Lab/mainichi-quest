// 開発者モード（MQ-161）。開発者の家庭かどうかを、サーバーの環境変数だけで決める。
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createTestDb } from "./d1.mjs";
import { createStore } from "../../server/src/store.mjs";
import { handleApi, SESSION_COOKIE } from "../../server/src/api.mjs";

const ORIGIN = "https://app.example";
const FAKE_PIN_HASH = createHash("sha256").update("mq-developer-pin-v1:0000").digest("hex"); // 架空のPIN

async function setup() {
  const db = createTestDb();
  const store = createStore(db);
  const operator = store.forOperator("test");
  const family = async (label) => {
    const account = await operator.createAccount({ label, userLimit: 2 });
    const { token } = await store.family.redeemCode(await operator.createInvite(account.id));
    return { id: account.id, token };
  };
  const get = async (env, token) => {
    const response = await handleApi(new Request(`${ORIGIN}/api/v1/account`, {
      headers: token ? { cookie: `${SESSION_COOKIE}=${token}` } : {}
    }), { DB: db, ...env });
    return { status: response.status, text: await response.text() };
  };
  return { get, owner: await family("開発者の家庭"), other: await family("ほかの家庭") };
}
const accountOf = ({ text }) => JSON.parse(text).account;

test("開発者の家庭にだけ developer を返し、ほかの家庭には返さない", async () => {
  const { get, owner, other } = await setup();
  const env = { DEVELOPER_ACCOUNT_IDS: owner.id };
  const mine = await get(env, owner.token);
  assert.equal(mine.status, 200);
  assert.equal(accountOf(mine).developer, true);
  assert.equal("developerPinHash" in accountOf(mine), false);
  const theirs = await get(env, other.token);
  assert.equal(theirs.status, 200);
  assert.equal("developer" in accountOf(theirs), false);
  assert.equal("developerPinHash" in accountOf(theirs), false);
  assert.equal(theirs.text.includes(owner.id), false, "開発者の一覧を、ほかの家庭に返さない");
});

test("PINのハッシュは、設定されていれば開発者の家庭にだけ返す", async () => {
  const { get, owner, other } = await setup();
  const env = { DEVELOPER_ACCOUNT_IDS: owner.id, DEVELOPER_PIN_SHA256: ` ${FAKE_PIN_HASH.toUpperCase()} ` };
  assert.equal(accountOf(await get(env, owner.token)).developerPinHash, FAKE_PIN_HASH);
  const theirs = await get(env, other.token);
  assert.equal(theirs.text.includes(FAKE_PIN_HASH), false);
  assert.equal(theirs.text.toLowerCase().includes("developer"), false);
});

test("ログインしていなければ、何も返さない", async () => {
  const { get, owner } = await setup();
  const env = { DEVELOPER_ACCOUNT_IDS: owner.id, DEVELOPER_PIN_SHA256: FAKE_PIN_HASH };
  for (const token of [null, "x".repeat(43)]) {
    const result = await get(env, token);
    assert.equal(result.status, 401);
    assert.equal(result.text.toLowerCase().includes("developer"), false);
    assert.equal(result.text.includes(owner.id), false);
    assert.equal(result.text.includes(FAKE_PIN_HASH), false);
  }
});

test("環境変数が未設定・空・形の違う値なら、だれも開発者ではない", async () => {
  const { get, owner } = await setup();
  for (const value of [undefined, "", "   ", ",,,", "*", "acc_", "true", owner.id.slice(0, -1), owner.id.toUpperCase(), owner.id + "0", 123, null, [owner.id], { [owner.id]: true }]) {
    const result = await get({ DEVELOPER_ACCOUNT_IDS: value, DEVELOPER_PIN_SHA256: FAKE_PIN_HASH }, owner.token);
    assert.equal(result.status, 200, String(value));
    assert.equal(result.text.toLowerCase().includes("developer"), false, String(value));
  }
});

test("複数の家庭を、カンマ・空白・改行で区切って設定できる", async () => {
  const { get, owner, other } = await setup();
  const third = `acc_${"0".repeat(32)}`;
  for (const value of [`${third},${owner.id}`, ` ${owner.id} , ${third} `, `${third}\n${owner.id}\n`, `ごみ,${owner.id},,`]) {
    assert.equal(accountOf(await get({ DEVELOPER_ACCOUNT_IDS: value }, owner.token)).developer, true, value);
    assert.equal("developer" in accountOf(await get({ DEVELOPER_ACCOUNT_IDS: value }, other.token)), false, value);
  }
  const both = { DEVELOPER_ACCOUNT_IDS: `${owner.id},${other.id}` };
  const answer = await get(both, other.token);
  assert.equal(accountOf(answer).developer, true);
  assert.equal(answer.text.includes(owner.id), false, "ほかの開発者のIDは返さない");
});

test("PINのハッシュの形が違えば、PINなしとして扱う", async () => {
  const { get, owner } = await setup();
  for (const value of ["", "0000", FAKE_PIN_HASH.slice(1), `${FAKE_PIN_HASH}0`, "g".repeat(64), 1234, null]) {
    const account = accountOf(await get({ DEVELOPER_ACCOUNT_IDS: owner.id, DEVELOPER_PIN_SHA256: value }, owner.token));
    assert.equal(account.developer, true, String(value));
    assert.equal("developerPinHash" in account, false, String(value));
  }
});
