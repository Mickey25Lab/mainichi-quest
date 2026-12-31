// データベースの変更を反映するコマンド（MQ-173）。Cloudflare の代わりに、手元のSQLiteで確かめる。
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { DATABASES, Stop, createClient, describeStatement, readMigrations, run, splitStatements } from "../../scripts/db-migrate/run.mjs";
import { SCHEMA_MARKERS } from "../../server/src/schema.mjs";

const real = readMigrations();
const all = SCHEMA_MARKERS.length;
const NEXT = { name: "9999_next.sql", sql: "-- 次の変更; 注意\nCREATE TABLE notes (\n  id TEXT PRIMARY KEY NOT NULL, -- 番号\n  body TEXT NOT NULL DEFAULT 'a;b--c'\n) STRICT;\nCREATE INDEX notes_by_body ON notes(body);\nALTER TABLE users ADD COLUMN memo TEXT;" };

// 2つのデータベースと、Cloudflare と同じ形の応答。sent に、送られたものをすべて残す。
function cloud({ testAt = all, productionAt = all, extra = "" } = {}) {
  const sent = [], databases = {};
  for (const [target, count] of [["test", testAt], ["production", productionAt]]) {
    const db = databases[target] = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON; CREATE TABLE _cf_KV (key TEXT)");
    for (const { sql } of real.slice(0, count)) db.exec(sql);
    if (count) db.exec("INSERT INTO accounts VALUES ('acc_1', '架空の家庭', 'active', 3, 1, 1)");
  }
  databases.production.exec(extra);
  const state = { sent, databases, fail: null, mark: "mark-1", ignore: false };
  const reply = (status, result, errors = []) => new Response(JSON.stringify({ success: status === 200, errors, messages: [], result }), { status });
  state.fetch = async (url, { method, headers, body }) => {
    assert.equal(headers.authorization, "Bearer dummy");
    const { pathname, searchParams, origin } = new URL(url);
    assert.equal(origin, "https://api.cloudflare.com");
    const sentBody = body && JSON.parse(body);
    sent.push({ method, pathname, body: sentBody });
    if (state.fail?.(pathname, sentBody)) return reply(400, null, [{ code: 7500, message: "だめでした" }]);
    if (pathname.endsWith("/accounts")) return reply(200, [{ id: "a1" }]);
    if (pathname.endsWith("/d1/database")) {
      // 名前の検索は、似た名前も返す。
      return reply(200, Object.entries(DATABASES).flatMap(([target, name]) => (name.includes(searchParams.get("name")) ? [{ uuid: `id-${target}`, name }, { uuid: "other", name: `${name}-old` }] : [])));
    }
    const target = pathname.match(/id-(test|production)/)[1], db = databases[target];
    if (pathname.endsWith("/time_travel/bookmark")) return reply(200, { bookmark: state.mark });
    assert.ok(pathname.endsWith("/query"));
    if (sentBody.sql) return reply(200, [{ results: db.prepare(sentBody.sql).all() }]);
    if (state.ignore) return reply(200, []);
    db.exec("BEGIN");
    try { for (const { sql } of sentBody.batch) db.exec(sql); db.exec("COMMIT"); }
    catch (error) { db.exec("ROLLBACK"); return reply(400, null, [{ message: error.message }]); }
    return reply(200, []);
  };
  state.go = async (args, { next = [], markers = [] } = {}) => {
    const printed = [];
    const options = { args, client: createClient({ token: "dummy", fetch: state.fetch }), print: (line) => printed.push(line), migrations: [...real, ...next], markers: [...SCHEMA_MARKERS, ...markers] };
    try { return { plan: await run(options), text: printed.join("\n") }; }
    catch (error) { if (!(error instanceof Stop)) throw error; return { stopped: error.message, text: printed.join("\n") }; }
  };
  state.writes = () => sent.filter(({ body }) => body?.batch);
  state.names = (target) => databases[target].prepare("SELECT name FROM sqlite_master ORDER BY name").all().map(({ name }) => name);
  return state;
}
const next = { next: [NEXT], markers: ["notes"] };

test("今ある変更ファイルは、すべて受け付ける形で、分けて入れても、そのまま入れたときと同じ形になる", () => {
  const whole = new DatabaseSync(":memory:"), split = new DatabaseSync(":memory:");
  for (const { name, sql } of real) {
    whole.exec(sql);
    for (const statement of splitStatements(sql)) {
      assert.ok(describeStatement(statement), `${name}: ${statement}`);
      split.exec(statement);
    }
  }
  const names = (db) => db.prepare("SELECT type, name, tbl_name FROM sqlite_master ORDER BY name").all().map((row) => ({ ...row }));
  assert.deepEqual(names(split), names(whole));
  assert.throws(() => split.exec("INSERT INTO accounts VALUES ('a', 'x', 'active', 0, 1, 1); INSERT INTO users VALUES ('u', 'a', 'n', 'boy', 2020, 1, 'active', 1, 1)"), /user_limit_reached/);
});

test("文字列・コメント・トリガーの中の ; では分けない", () => {
  assert.deepEqual(splitStatements("CREATE TABLE a (b TEXT DEFAULT 'x;''--y'); /* ; */ -- ;\nDROP TABLE a"), ["CREATE TABLE a (b TEXT DEFAULT 'x;''--y')", "DROP TABLE a"]);
  const [trigger, last, ...none] = splitStatements("create trigger t before update on a when case when 1 then 1 else 0 end begin select raise(abort, 'no;'); end; create table z (id text);");
  assert.match(trigger, /^create trigger t .* end$/);
  assert.equal(last, "create table z (id text)");
  assert.deepEqual(none, []);
});

test("記録を消す・書き換えるおそれのある変更と、見分けられない変更は受け付けない", () => {
  for (const sql of [
    "DROP TABLE saves", "DELETE FROM saves", "UPDATE users SET nickname = 'x'", "INSERT INTO users SELECT * FROM users", "INSERT OR REPLACE INTO saves VALUES (1)", "REPLACE INTO saves VALUES (1)",
    "ALTER TABLE users DROP COLUMN nickname", "ALTER TABLE users RENAME TO people", "ALTER TABLE users RENAME COLUMN nickname TO n", "DROP TRIGGER saves_no_update", "DROP INDEX users_by_account",
    "CREATE TRIGGER t AFTER INSERT ON users BEGIN DELETE FROM saves; END", "CREATE TRIGGER t BEFORE INSERT ON users BEGIN DELETE FROM saves; SELECT RAISE(ABORT, 'x'); END",
    "CREATE TRIGGER t BEFORE INSERT ON users BEGIN SELECT RAISE(ABORT, 'x'); DELETE FROM saves; END", "CREATE TRIGGER t BEFORE INSERT ON users BEGIN SELECT RAISE(IGNORE); END",
    "CREATE TABLE copy AS SELECT * FROM users", "CREATE TABLE IF NOT EXISTS saves (id TEXT)", "PRAGMA writable_schema = ON", "VACUUM", "WITH x AS (SELECT 1) DELETE FROM saves", "/* CREATE TABLE a ( */ DROP TABLE saves"
  ]) assert.deepEqual(splitStatements(sql).map(describeStatement), [null], sql);
});

test("足りない変更がなければ、何も送らない", async () => {
  const state = cloud();
  const { plan, text } = await state.go(["production"]);
  assert.equal(plan.pending.length, 0);
  assert.match(text, /mainichi-quest-production[\s\S]*足りない変更はありません/);
  assert.equal(state.writes().length, 0);
});

test("表示だけでは何も変えない。承認番号を付けると、テスト用、本番用の順に反映でき、今ある記録は変わらない", async () => {
  const state = cloud();
  assert.match((await state.go(["production"], next)).stopped, /先に、テスト用/);
  for (const target of ["test", "production"]) {
    const before = state.names(target);
    const { plan, text } = await state.go([target], next);
    assert.match(text, /表「notes」を新しく作る[\s\S]*索引「notes_by_body」[\s\S]*列「memo」を足す[\s\S]*まだ何も変えていません/);
    assert.deepEqual(state.names(target), before);
    const done = await state.go([target, "--apply", plan.code], next);
    assert.match(done.text, new RegExp(`mark-1[\\s\\S]*反映しました。${all + 1}番まで`));
    assert.deepEqual(state.names(target).filter((name) => !before.includes(name)), ["notes", "notes_by_body", "sqlite_autoindex_notes_1"]);
    assert.equal(state.databases[target].prepare("SELECT operator_label AS label FROM accounts").get().label, "架空の家庭");
    state.databases[target].exec("INSERT INTO notes (id) VALUES ('1')");
    assert.equal(state.databases[target].prepare("SELECT body FROM notes").get().body, "a;b--c");
    assert.equal((await state.go([target], next)).plan.pending.length, 0);
  }
  assert.equal(state.writes().length, 2);
  // 読んだのは、表の名前と形だけ。
  assert.deepEqual([...new Set(state.sent.flatMap(({ body }) => body?.sql ?? []))], ["SELECT type, name, sql FROM sqlite_master"]);
});

test("承認のあとで中身・反映先・状態が変わったら、番号が合わず反映しない", async () => {
  const state = cloud({ testAt: all - 1 });
  const { plan } = await state.go(["test"], next);
  assert.equal(plan.pending.length, 2);
  const changed = { next: [{ ...NEXT, sql: `${NEXT.sql}\nCREATE INDEX more ON notes(id);` }], markers: ["notes"] };
  assert.match((await state.go(["test", "--apply", plan.code], changed)).stopped, /承認番号が違います/);
  state.databases.test.exec(real.at(-1).sql);
  assert.match((await state.go(["test", "--apply", plan.code], next)).stopped, /承認番号が違います/);
  const { plan: again } = await state.go(["test"], next);
  await state.go(["test", "--apply", again.code], next);
  assert.match((await state.go(["production", "--apply", again.code], next)).stopped, /承認番号が違います/);
  assert.equal(state.writes().length, 1);
});

test("受け付けない変更が1つでもあれば、ほかの変更も入れない", async () => {
  const state = cloud();
  const bad = { next: [{ ...NEXT, sql: `${NEXT.sql}\nDELETE FROM accounts;` }], markers: ["notes"] };
  const { stopped, text } = await state.go(["test", "--apply", "00000000"], bad);
  assert.match(text, /×受け付けない変更：DELETE FROM accounts/);
  assert.match(stopped, /このコマンドでは反映しません/);
  assert.equal(state.writes().length, 0);
});

test("途中まで入った状態では止まる。形だけが違うときは、注意を出す", async () => {
  const partly = cloud({ extra: "CREATE TABLE notes (id TEXT)" });
  partly.databases.production.exec("DROP TRIGGER saves_no_update");
  assert.match((await partly.go(["production"])).stopped, /saves_no_update がありません/);
  const early = cloud({ extra: "CREATE INDEX notes_by_body ON users(id)" });
  assert.match((await early.go(["production"], next)).stopped, /notes_by_body がすでにあります/);
  const different = cloud();
  different.databases.production.exec("ALTER TABLE accounts ADD COLUMN extra TEXT");
  assert.match((await different.go(["production"])).text, /注意：accounts の形/);
});

test("書き間違いは、送る前に手元で見つける。目印が取れない・送って失敗したときは、記録も表も変わらない", async () => {
  const state = cloud();
  assert.match((await state.go(["test"], { next: [{ ...NEXT, sql: "CREATE TABLE notes (id TEXT,);" }], markers: ["notes"] })).stopped, /手元で試すと失敗/);
  const { plan } = await state.go(["test"], next);
  const before = state.names("test");
  state.fail = (pathname) => pathname.endsWith("bookmark");
  assert.match((await state.go(["test", "--apply", plan.code], next)).stopped, /だめでした/);
  assert.equal(state.writes().length, 0);
  state.fail = null;
  // 手元では通り、相手側でだけ失敗する場合（同じ名前の列がすでにある）。
  state.databases.test.exec("ALTER TABLE users ADD COLUMN memo TEXT");
  const { plan: second } = await state.go(["test"], next);
  assert.match((await state.go(["test", "--apply", second.code], next)).stopped, /duplicate column[\s\S]*もう一度実行して確かめて/);
  assert.deepEqual(state.names("test"), before);
});

test("空の目印では反映しない。成功の返事があっても、入っていなければ成功と言わない", async () => {
  const state = cloud();
  const { plan } = await state.go(["test"], next);
  state.mark = "";
  assert.match((await state.go(["test", "--apply", plan.code], next)).stopped, /目印/);
  assert.equal(state.writes().length, 0);
  Object.assign(state, { mark: "mark-1", ignore: true });
  const { stopped, text } = await state.go(["test", "--apply", plan.code], next);
  assert.match(stopped, new RegExp(`${all}番までしか入っていません`));
  assert.doesNotMatch(text, /反映しました/);
});

test("使い方の間違いでは、通信もしない", async () => {
  const state = cloud();
  for (const args of [[], ["main"], ["toString"], ["test", "--force"], ["test", "--apply"], ["test", "--apply", "x", "y"]]) assert.match((await state.go(args)).stopped, /使い方/);
  assert.equal(state.sent.length, 0);
});
