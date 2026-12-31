// MQ-105：やめた家庭のデータを、家庭ごと全部消す。ほかの家庭は1行も変えない。
import test from "node:test";
import assert from "node:assert/strict";
import { createTestDb, signIn } from "./d1.mjs";
import { createStore } from "../../server/src/store.mjs";
import { FAMILY_TABLES, checkStatement, deletePlan } from "../../scripts/family-delete/run.mjs";

const DAY = 86_400_000;

async function setup() {
  const db = createTestDb();
  const clock = { now: Date.parse("2027-02-01T00:00:00Z") };
  const store = createStore(db, { now: () => clock.now });
  const operator = store.forOperator("test");
  const family = async (label) => {
    const account = await operator.createAccount({ label, userLimit: 3 });
    const session = await signIn(store, account.id);
    const ids = [];
    for (const nickname of ["ひみつのなまえ", "きょうだい"]) {
      const user = await store.family.addUser(account.id, session, { nickname, gender: "no_answer", birthYear: 2020, birthMonth: 4 });
      ids.push(user.id);
      const insert = (sql, ...values) => db.sqlite.prepare(sql).run(...values);
      for (const version of [1, 2]) insert("INSERT INTO saves VALUES (?, ?, ?, ?, 'h', 1, 1, 1, '{}')", user.id, version, account.id, clock.now);
      insert("INSERT INTO held_saves VALUES (?, ?, ?, 'save_conflict', ?, 'h', 1, 1, 1, '{}')", `hld_${user.id}`, user.id, account.id, clock.now);
      insert("INSERT INTO save_links VALUES (?, ?, ?, ?)", user.id, account.id, `p_${user.id}`, clock.now);
      insert("INSERT INTO quest_clears VALUES ('2027-02-01', ?, ?, ?)", user.id, account.id, clock.now);
      insert("INSERT OR REPLACE INTO user_devices VALUES (?, ?, ?, ?)", user.id, account.id, session, clock.now);
    }
    return { ...account, ids, session };
  };
  const leaving = await family("家庭01");
  const staying = await family("家庭02");
  const rows = (table, id) => db.sqlite.prepare(`SELECT * FROM ${table} WHERE ${table === "accounts" ? "id" : "account_id"} = ?`).all(id);
  const snapshot = (id) => Object.fromEntries([...FAMILY_TABLES, "accounts", "audit_log"].map((table) => [table, rows(table, id)]));
  const check = (number = leaving.number) => {
    const { sql, params } = checkStatement(number);
    return db.prepare(sql).bind(...params).first();
  };
  const send = ({ batch }) => db.batch(batch.map(({ sql, params }) => db.prepare(sql).bind(...params)));
  const stopFamily = async () => {
    await operator.revokeAllSessions(leaving.id);
    await operator.setAccountStatus(leaving.id, "suspended");
  };
  return { db, clock, store, operator, leaving, staying, rows, snapshot, check, send, stopFamily };
}

test("利用停止から30日たった家庭を、ほかの家庭を変えずに全部消す", async () => {
  const s = await setup();
  await s.stopFamily();
  const before = s.snapshot(s.staying.id);
  for (const table of FAMILY_TABLES) assert.ok(s.rows(table, s.leaving.id).length > 0, `${table} に消す行がある`);
  const row = await s.check();
  assert.doesNotMatch(JSON.stringify(row), /ひみつのなまえ|2020/);
  s.clock.now += 30 * DAY;
  const plan = deletePlan(s.leaving.number, row, { now: s.clock.now });
  assert.match(plan.text, /お子さま：2人、保存した記録：4件、預かった記録：2件/);
  await s.send(plan);

  for (const table of [...FAMILY_TABLES, "accounts"]) assert.equal(s.rows(table, s.leaving.id).length, 0, table);
  assert.deepEqual(s.snapshot(s.staying.id), before);
  assert.equal(await s.check(), null);
  const log = s.rows("audit_log", s.leaving.id);
  assert.equal(log.at(-1).action, "account.delete");
  assert.deepEqual(JSON.parse(log.at(-1).detail), { users: 2, versions: 4, held: 2, immediate: false });
  assert.doesNotMatch(JSON.stringify(log), /ひみつのなまえ|家庭01/);
  await assert.rejects(s.send(plan), /NOT NULL/); // 2回送っても、何も起きない。
});

test("利用停止・ログアウト・30日のどれかが足りないと、消すSQLを作らない", async () => {
  const s = await setup();
  const plan = async (options) => deletePlan(s.leaving.number, await s.check(), { now: s.clock.now, ...options });
  await assert.rejects(plan({ immediate: true }), /利用停止になっていません/);
  await s.operator.setAccountStatus(s.leaving.id, "suspended");
  await assert.rejects(plan({ immediate: true }), /ログインしたまま/);
  await s.operator.revokeAllSessions(s.leaving.id);
  s.clock.now += 30 * DAY - 1;
  await assert.rejects(plan(), /利用停止から29日/);
  assert.equal((await plan({ immediate: true })).batch.length, FAMILY_TABLES.length + 2);
  // 再開してから止め直したら、30日を数え直す。
  await s.operator.setAccountStatus(s.leaving.id, "active");
  await s.operator.setAccountStatus(s.leaving.id, "suspended");
  s.clock.now += DAY;
  await assert.rejects(plan(), /利用停止から1日/);
});

test("調べた後に何か変わっていたら、1行も消さない", async () => {
  const changes = {
    "利用を再開した": (s) => s.operator.setAccountStatus(s.leaving.id, "active"),
    "再開して止め直した": async (s) => {
      s.clock.now += 1;
      await s.operator.setAccountStatus(s.leaving.id, "active");
      await s.operator.setAccountStatus(s.leaving.id, "suspended");
    },
    "ログインが戻った": (s) => s.db.sqlite.prepare("UPDATE sessions SET revoked_at = NULL WHERE account_id = ?").run(s.leaving.id),
    "記録が増えた": (s) => s.db.sqlite.prepare("INSERT INTO saves VALUES (?, 3, ?, 1, 'h', 1, 1, 1, '{}')").run(s.leaving.ids[0], s.leaving.id)
  };
  for (const [name, change] of Object.entries(changes)) {
    const s = await setup();
    await s.stopFamily();
    const plan = deletePlan(s.leaving.number, await s.check(), { immediate: true, now: s.clock.now });
    await change(s);
    const before = s.snapshot(s.leaving.id);
    await assert.rejects(s.send(plan), /NOT NULL/, name);
    assert.deepEqual(s.snapshot(s.leaving.id), before, name);
  }
});

test("途中で失敗したら、全部取り消す", async () => {
  const s = await setup();
  await s.stopFamily();
  const plan = deletePlan(s.leaving.number, await s.check(), { immediate: true, now: s.clock.now });
  const before = s.snapshot(s.leaving.id);
  plan.batch.splice(-1, 0, { sql: "DELETE FROM no_such_table WHERE account_id = ?", params: [s.leaving.id] });
  await assert.rejects(s.send(plan));
  assert.deepEqual(s.snapshot(s.leaving.id), before);
});

test("別の家庭の結果や、お子さまの番号では作らない", async () => {
  const s = await setup();
  await s.stopFamily();
  const row = await s.check();
  assert.throws(() => deletePlan(s.staying.number, row, { immediate: true }), /このおうち番号のものではありません/);
  assert.throws(() => checkStatement(`${s.leaving.number}-1`), /お子さまの番号では消せません/);
  assert.throws(() => deletePlan(s.leaving.number, null, { immediate: true }), /このおうち番号のものではありません/);
});

// 家庭のデータを持つ表を足したとき、消し忘れに気づくため。
test("家庭のデータを持つ表が、すべて消す一覧に入っている", () => {
  const { sqlite } = createTestDb();
  const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map(({ name }) => name);
  const owned = tables.filter((table) => sqlite.prepare(`SELECT name FROM pragma_table_info('${table}')`).all()
    .some(({ name }) => ["account_id", "user_id"].includes(name)));
  assert.deepEqual(owned.sort(), [...FAMILY_TABLES, "audit_log"].sort());
});
