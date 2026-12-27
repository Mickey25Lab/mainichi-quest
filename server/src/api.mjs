// 保護者の画面向けAPI。Cloudflare Workers / Pages Functions の fetch 形式。
// 運営者の操作はここに置かない。
import { ServiceError } from "./errors.mjs";
import { createStore } from "./store.mjs";

export const SESSION_COOKIE = "__Host-mq_session";
const MAX_BODY_BYTES = 10_000;

function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...headers
    }
  });
}

function readCookie(request) {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === SESSION_COOKIE) return part.slice(at + 1).trim();
  }
  return null;
}

// Previewは本番と「同じサイト」扱いになり、SameSiteだけでは防げない。Originの完全一致を必須にする。
function requireSameOrigin(request, url) {
  if (request.headers.get("origin") !== url.origin) throw new ServiceError(403, "bad_origin");
}

async function readJson(request) {
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) throw new ServiceError(415, "json_required");
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) throw new ServiceError(413, "body_too_large");
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) throw new ServiceError(413, "body_too_large");
  let body;
  try { body = JSON.parse(text); } catch { throw new ServiceError(400, "invalid_json"); }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ServiceError(400, "invalid_json");
  return body;
}

async function route(request, store) {
  const url = new URL(request.url);
  const { method } = request;
  if (method !== "GET") requireSameOrigin(request, url);
  const { accountId, sessionId } = await store.family.authenticate(readCookie(request));

  if (url.pathname === "/api/v1/account" && method === "GET") {
    return json(200, { account: await store.family.getAccount(accountId) });
  }
  if (url.pathname === "/api/v1/users" && method === "POST") {
    return json(201, { user: await store.family.addUser(accountId, await readJson(request)) });
  }
  const user = url.pathname.match(/^\/api\/v1\/users\/(usr_[0-9a-f]{32})$/);
  if (user && method === "PATCH") {
    return json(200, { user: await store.family.updateUser(accountId, user[1], await readJson(request)) });
  }
  if (url.pathname === "/api/v1/session" && method === "DELETE") {
    await store.family.signOut(accountId, sessionId);
    return json(200, { ok: true }, {
      "set-cookie": `${SESSION_COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict`
    });
  }
  throw new ServiceError(404, "not_found");
}

export async function handleApi(request, env, options) {
  try {
    if (!env?.DB) throw new ServiceError(503, "not_configured");
    return await route(request, createStore(env.DB, options));
  } catch (error) {
    if (error instanceof ServiceError) return json(error.status, { error: error.code });
    console.error("api error", error?.name); // 入力値や個人情報を記録しない
    return json(500, { error: "internal_error" });
  }
}
