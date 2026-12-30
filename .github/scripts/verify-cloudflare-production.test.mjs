import assert from "node:assert/strict";
import { test } from "node:test";
import { validateProductionRelease, validateHealth, checkProduction, verifyWithRetry } from "./verify-cloudflare-production.mjs";

const sha = "1234567890abcdef1234567890abcdef12345678";
const good = () => ({ schemaVersion: 1, environment: "production", branch: "main",
  version: "0.3.65", commit: sha, releaseCommit: sha });
const healthy = () => ({ ok: true, schema: { required: 6, applied: 6 } });
// release は release-meta.json、health は /api/v1/health の応答（status と body）。
const production = ({ release = good(), health = { status: 200, body: healthy() } } = {}) => {
  const calls = [];
  const fetcher = async (url, opts) => {
    calls.push({ url, opts });
    if (url.includes("api.github.com")) return { ok: true, status: 200, json: async () => ({ commit: { sha } }) };
    if (url.includes("/api/v1/health")) {
      if (health instanceof Error) throw health;
      return { ok: health.status === 200, status: health.status, json: async () => { if (health.body === undefined) throw SyntaxError("not json"); return health.body; } };
    }
    return { ok: true, status: 200, json: async () => release };
  };
  return { calls, fetcher };
};
test("accepts a matching numeric production release", () => {
  assert.deepEqual(validateProductionRelease(good(), sha), []);
});
test("rejects incorrect channel and stale release", () => {
  const meta = { ...good(), environment: "preview", commit: "f".repeat(40) };
  const errors = validateProductionRelease(meta, sha);
  assert.ok(errors.some(x => x.includes("not serving production")));
  assert.ok(errors.some(x => x.includes("differs from main")));
});
test("rejects nonnumeric version and missing SHA", () => {
  assert.ok(validateProductionRelease({ ...good(), version: "abc", commit: null }, sha).length >= 2);
});
test("fetches GitHub main and production with cache bypass", async () => {
  const calls = [];
  const fetcher = async (url, opts) => {
    calls.push({ url, opts });
    return { ok: true, status: 200, json: async () => url.includes("api.github.com")
      ? { commit: { sha } } : url.includes("/api/v1/health") ? healthy() : good() };
  };
  assert.equal((await checkProduction(fetcher)).version, "0.3.65");
  assert.equal(calls.length, 3);
  assert.ok(calls.every(x => x.opts.cache === "no-store"));
});

test("retries a stale release then succeeds", async () => {
  let calls = 0;
  const waits = [];
  const result = await verifyWithRetry({
    check: async () => { if (++calls < 3) throw Error("stale release"); return good(); },
    attempts: 3, delayMs: 20, sleep: async ms => waits.push(ms), log: () => {}
  });
  assert.equal(result.commit, sha);
  assert.equal(calls, 3);
  assert.deepEqual(waits, [20, 20]);
});
test("fails after bounded retries rather than reporting success", async () => {
  let calls = 0;
  await assert.rejects(verifyWithRetry({
    check: async () => { calls++; throw Error("HTTP 503"); },
    attempts: 2, sleep: async () => {}, log: () => {}
  }), /HTTP 503/);
  assert.equal(calls, 2);
});
test("GitHub token is sent only to GitHub, never Cloudflare", async () => {
  const calls = [];
  await checkProduction(async (url, opts) => {
    calls.push({url, opts});
    return {ok:true, status:200, json:async () => url.includes("api.github.com") ? {commit:{sha}} : url.includes("/api/v1/health") ? healthy() : good()};
  }, {token:"test-token"});
  assert.equal(calls.find(x => x.url.includes("api.github.com")).opts.headers.Authorization, "Bearer test-token");
  assert.equal(calls.find(x => x.url.includes("pages.dev")).opts.headers.Authorization, undefined);
  assert.ok(calls.every(x => x.opts.signal instanceof AbortSignal));
});

test("公開の確認の後に、同じ本番のAPIを確かめて、必要な番号を結果に入れる", async () => {
  const { calls, fetcher } = production();
  assert.deepEqual(await checkProduction(fetcher, { token: "test-token" }), { version: "0.3.65", commit: sha, environment: "production", schema: 6 });
  const health = calls.at(-1);
  assert.match(health.url, /^https:\/\/mainichi-quest-63c\.pages\.dev\/api\/v1\/health\?check=\d+$/);
  assert.equal(health.opts.method, undefined);
  assert.equal(health.opts.body, undefined);
  assert.deepEqual(Object.keys(health.opts.headers).sort(), ["Accept", "Cache-Control"]);
  assert.equal(health.opts.cache, "no-store");
  assert.ok(health.opts.signal instanceof AbortSignal);
});
test("公開中のコードが古い間は、APIを確かめない（最初の公開で誤って失敗しない）", async () => {
  const { calls, fetcher } = production({ release: { ...good(), commit: "f".repeat(40), releaseCommit: "f".repeat(40) }, health: { status: 401, body: { error: "unauthenticated" } } });
  await assert.rejects(checkProduction(fetcher), /differs from main/);
  assert.equal(calls.some(x => x.url.includes("/api/v1/health")), false);
});
test("APIがない・応答しない・つながらないときは、失敗にして再試行できる", async () => {
  for (const [health, message] of [
    [{ status: 404, body: undefined }, /本番のAPIが応答しません（\/api\/v1\/health が HTTP 404）/],
    [{ status: 401, body: { error: "unauthenticated" } }, /HTTP 401/],
    [{ status: 500, body: { error: "internal_error" } }, /HTTP 500/],
    [{ status: 503, body: { error: "not_configured" } }, /データベース（DB）がつながっていません/],
    [{ status: 200, body: undefined }, /応答が想定と違います/],
    [{ status: 200, body: { ok: true } }, /応答が想定と違います/],
    [{ status: 200, body: { ok: "true", schema: { required: 6, applied: 6 } } }, /応答が想定と違います/],
    [{ status: 200, body: { ok: false, schema: { required: 6, applied: 6 } } }, /ok が false/],
    [new Error("timeout"), /本番のAPIに接続できません（\/api\/v1\/health：timeout）/]
  ]) {
    await assert.rejects(checkProduction(production({ health }).fetcher), error => {
      assert.match(error.message, message);
      assert.notEqual(error.fatal, true);
      return true;
    });
  }
});
test("データベースが遅れているときは、番号を示して失敗にし、再試行しない", async () => {
  const { fetcher } = production({ health: { status: 200, body: { ok: false, schema: { required: 7, applied: 6 } } } });
  let calls = 0;
  const logs = [];
  await assert.rejects(verifyWithRetry({
    check: () => { calls++; return checkProduction(fetcher); },
    attempts: 5, sleep: async () => { throw Error("must not wait"); }, log: line => logs.push(line)
  }), /本番のデータベースが、公開中のコードより遅れています（必要：7番まで、反映済み：6番まで）/);
  assert.equal(calls, 1);
  assert.equal(logs.length, 1);
  // ok が true でも、番号が遅れていれば信用しない。
  assert.equal(validateHealth(200, { ok: true, schema: { required: 7, applied: 6 } }).fatal, true);
  assert.equal(validateHealth(200, healthy()), null);
});
