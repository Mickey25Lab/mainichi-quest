import assert from "node:assert/strict";
import { test } from "node:test";
import { validateProductionRelease, checkProduction, verifyWithRetry } from "./verify-cloudflare-production.mjs";

const sha = "1234567890abcdef1234567890abcdef12345678";
const good = () => ({ schemaVersion: 1, environment: "production", branch: "main",
  version: "0.3.65", commit: sha, releaseCommit: sha });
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
      ? { commit: { sha } } : good() };
  };
  assert.equal((await checkProduction(fetcher)).version, "0.3.65");
  assert.equal(calls.length, 2);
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
    return {ok:true, json:async () => url.includes("api.github.com") ? {commit:{sha}} : good()};
  }, {token:"test-token"});
  assert.equal(calls.find(x => x.url.includes("api.github.com")).opts.headers.Authorization, "Bearer test-token");
  assert.equal(calls.find(x => x.url.includes("pages.dev")).opts.headers.Authorization, undefined);
  assert.ok(calls.every(x => x.opts.signal instanceof AbortSignal));
});
