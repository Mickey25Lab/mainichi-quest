import test from "node:test";
import assert from "node:assert/strict";
import { createTestDb, signIn } from "./d1.mjs";
import { createStore } from "../../server/src/store.mjs";

const child = (nickname) => ({ nickname, gender: "no_answer", birthYear: 2020, birthMonth: 4 });
const code = (expected) => (error) => error.code === expected;

test("おうち番号とお子さまの番号が付き、保護者と運営者に同じ番号が見える", async () => {
  const store = createStore(createTestDb());
  const { family, forOperator } = store;
  const operator = forOperator("test");
  const account = await operator.createAccount({ label: "家庭01", userLimit: 3 });
  assert.match(account.number, /^[0-9A-HJKMNP-TV-Z]{3}-[0-9A-HJKMNP-TV-Z]{3}$/);
  const session = await signIn(store, account.id);
  for (const name of ["あ", "い", "う"]) await family.addUser(account.id, session, child(name));
  const seen = await family.getAccount(account.id);
  assert.equal(seen.number, account.number);
  assert.equal("label" in seen, false);
  assert.deepEqual(seen.users.map((user) => user.number), [1, 2, 3].map((n) => `${account.number}-${n}`));
  assert.equal((await operator.listAccounts())[0].number, account.number);
});

test("問い合わせの番号から、家庭と子どもを探せる", async () => {
  const store = createStore(createTestDb());
  const { family, forOperator } = store;
  const operator = forOperator("test");
  const [a, b] = [await operator.createAccount({ label: "A", userLimit: 3 }), await operator.createAccount({ label: "B", userLimit: 3 })];
  await family.addUser(a.id, await signIn(store, a.id), child("あ"));
  const user = await family.addUser(b.id, await signIn(store, b.id), child("い"));
  assert.deepEqual(await operator.findByNumber(b.number), { accountId: b.id, userId: null });
  assert.deepEqual(await operator.findByNumber(` ${user.number.toLowerCase().replaceAll("-", " ").replaceAll("0", "o").replaceAll("1", "l")} `),
    { accountId: b.id, userId: user.id });
  await assert.rejects(operator.findByNumber(`${b.number}-2`), code("number_not_found"));
  for (const bad of ["", "ABC", null, "%", `${b.number}-999`]) await assert.rejects(operator.findByNumber(bad), code("invalid_number"));
});

test("番号ではログインできず、後から変えられない", async () => {
  const db = createTestDb();
  const { family, forOperator } = createStore(db);
  const account = await forOperator("test").createAccount({ label: "A", userLimit: 1 });
  await assert.rejects(family.redeemCode({ code: account.number }), code("invalid_code"));
  assert.throws(() => db.sqlite.exec("UPDATE account_numbers SET number = 'AAAAAA'"), /number_is_fixed/);
});

test("同時に登録しても、お子さまの番号は重ならない", async () => {
  const store = createStore(createTestDb());
  const { family, forOperator } = store;
  const account = await forOperator("test").createAccount({ label: "A", userLimit: 5 });
  const session = await signIn(store, account.id);
  await Promise.all(["あ", "い", "う", "え", "お"].map((name) => family.addUser(account.id, session, child(name))));
  const { users } = await family.getAccount(account.id);
  assert.equal(new Set(users.map((user) => user.number)).size, 5);
});
