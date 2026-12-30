import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { createTestDb } from "./d1.mjs";
import { createStore } from "../../server/src/store.mjs";
import { handleApi } from "../../server/src/api.mjs";
import { SCHEMA_MARKERS, readSchemaState } from "../../server/src/schema.mjs";

const ORIGIN = "https://app.example";
const files = readdirSync(new URL("../../server/migrations/", import.meta.url)).sort();
const call = async (db, { method = "GET", path = "/api/v1/health", headers = {} } = {}) => {
  const response = await handleApi(new Request(ORIGIN + path, { method, headers }), db ? { DB: db } : {});
  return { status: response.status, headers: response.headers, body: await response.json() };
};
const snapshot = (db) => JSON.stringify(db.sqlite.prepare("SELECT type, name, sql FROM sqlite_master ORDER BY name").all()
  .map((row) => [row, row.type === "table" ? db.sqlite.prepare(`SELECT * FROM ${row.name}`).all() : null]));

test("server/migrations のファイルと SCHEMA_MARKERS は、同じ数・同じ順番で対応している", () => {
  assert.deepEqual(files.map((name) => name.slice(0, 5)), SCHEMA_MARKERS.map((_, i) => `${String(i + 1).padStart(4, "0")}_`),
    "番号は0001から続き番号にする");
  assert.equal(SCHEMA_MARKERS.length, files.length,
    "server/migrations にファイルを足したら、server/src/schema.mjs の SCHEMA_MARKERS にも1つ足す");
  assert.equal(new Set(SCHEMA_MARKERS).size, SCHEMA_MARKERS.length);
  for (let n = 1; n <= files.length; n++) {
    const has = (db) => db.sqlite.prepare("SELECT 1 FROM sqlite_master WHERE name = ?").get(SCHEMA_MARKERS[n - 1]) !== undefined;
    assert.equal(has(createTestDb({ upTo: n - 1 })), false, `${SCHEMA_MARKERS[n - 1]} は ${files[n - 1]} より前からある`);
    assert.equal(has(createTestDb({ upTo: n })), true, `${SCHEMA_MARKERS[n - 1]} を ${files[n - 1]} が作っていない`);
  }
});

test("すべて反映済みなら ok。決めた項目だけを返し、Cookieを出さず、キャッシュさせない", async () => {
  const { status, headers, body } = await call(createTestDb());
  assert.equal(status, 200);
  assert.deepEqual(body, { ok: true, schema: { required: files.length, applied: files.length } });
  assert.equal(headers.get("set-cookie"), null);
  assert.equal(headers.get("cache-control"), "no-store");
});

test("最後の変更が未反映なら、200のまま ok:false で遅れを知らせる", async () => {
  const { status, headers, body } = await call(createTestDb({ upTo: files.length - 1 }));
  assert.equal(status, 200);
  assert.deepEqual(body, { ok: false, schema: { required: files.length, applied: files.length - 1 } });
  assert.equal(headers.get("set-cookie"), null);
});

test("途中が欠けていれば、欠ける前までを反映済みとする。空のデータベースは0", async () => {
  const db = createTestDb();
  db.sqlite.exec("PRAGMA foreign_keys = OFF; DROP TABLE user_devices");
  assert.deepEqual(await readSchemaState(db), { required: files.length, applied: 4 });
  assert.deepEqual((await call(createTestDb({ upTo: 0 }))).body, { ok: false, schema: { required: files.length, applied: 0 } });
});

test("家庭のデータがあっても応答は変わらず、データベースを何も変えない", async () => {
  const db = createTestDb();
  const operator = createStore(db).forOperator("test");
  const account = await operator.createAccount({ label: "家庭A", userLimit: 3 });
  await operator.createInvite(account.id);
  const before = snapshot(db);
  const { body, headers } = await call(db, { headers: { cookie: "__Host-mq_session=abc", origin: "https://evil.example" } });
  assert.deepEqual(body, { ok: true, schema: { required: files.length, applied: files.length } });
  assert.equal(headers.get("set-cookie"), null);
  assert.equal(snapshot(db), before);
});

test("GET以外は、同じURLからの要求でも受け付けない", async () => {
  const db = createTestDb();
  for (const method of ["POST", "PUT", "PATCH", "DELETE", "HEAD"]) {
    const response = await handleApi(new Request(`${ORIGIN}/api/v1/health`, { method, headers: { origin: ORIGIN } }), { DB: db });
    assert.equal(response.status, 405, method);
    assert.equal(response.headers.get("set-cookie"), null);
    if (method !== "HEAD") assert.deepEqual(await response.json(), { error: "method_not_allowed" });
  }
});

test("データベースがつながっていなければ 503。似たURLはログインが必要なまま", async () => {
  const { status, body } = await call(null);
  assert.deepEqual({ status, body }, { status: 503, body: { error: "not_configured" } });
  const db = createTestDb();
  for (const path of ["/api/v1/health/", "/api/v1/health/x", "/api/v1/healthz"]) assert.equal((await call(db, { path })).status, 401, path);
});

test("データベースの読み取りに失敗しても、理由を外に出さない", async () => {
  const broken = { prepare: () => { throw new Error("D1_ERROR: secret detail"); } };
  const error = console.error;
  console.error = () => {};
  try {
    assert.deepEqual(await call(broken).then(({ status, body }) => ({ status, body })), { status: 500, body: { error: "internal_error" } });
  } finally { console.error = error; }
});
