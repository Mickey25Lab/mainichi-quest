// 保護者の画面向けAPI。Cloudflare Workers / Pages Functions の fetch 形式。
// 運営者の操作はここに置かない。
import { ServiceError } from "./errors.mjs";
import { createStore } from "./store.mjs";

export const SESSION_COOKIE = "__Host-mq_session";
const MAX_BODY_BYTES = 10_000;
const MAX_SAVE_BYTES = 1_000_000;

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

const sessionCookie = (token, maxAge) =>
  ({ "set-cookie": `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=Strict` });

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

async function readJson(request, limit = MAX_BODY_BYTES) {
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) throw new ServiceError(415, "json_required");
  if (Number(request.headers.get("content-length")) > limit) throw new ServiceError(413, "body_too_large");
  const text = await request.text();
  if (new TextEncoder().encode(text).length > limit) throw new ServiceError(413, "body_too_large");
  let body;
  try { body = JSON.parse(text); } catch { throw new ServiceError(400, "invalid_json"); }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ServiceError(400, "invalid_json");
  return body;
}

async function route(request, store, now) {
  const url = new URL(request.url);
  const { method } = request;
  if (method !== "GET") requireSameOrigin(request, url);
  if (url.pathname === "/api/v1/session" && method === "POST") {
    const { token, expiresAt, recoveryCode } = await store.family.redeemCode(await readJson(request));
    return json(201, { recoveryCode }, sessionCookie(token, Math.floor((expiresAt - now()) / 1000)));
  }

  const token = readCookie(request);
  const session = await store.family.authenticate(token);
  const { accountId, sessionId } = session;

  if (url.pathname === "/api/v1/account" && method === "GET") {
    const account = await store.family.getAccount(accountId, sessionId);
    const renewed = await store.family.renewSession(session);
    return json(200, { account }, renewed ? sessionCookie(token, Math.floor((renewed - now()) / 1000)) : {});
  }
  if (url.pathname === "/api/v1/users" && method === "POST") {
    return json(201, { user: await store.family.addUser(accountId, sessionId, await readJson(request)) });
  }
  const user = url.pathname.match(/^\/api\/v1\/users\/(usr_[0-9a-f]{32})$/);
  if (user && method === "PATCH") {
    return json(200, { user: await store.family.updateUser(accountId, sessionId, user[1], await readJson(request)) });
  }
  const move = url.pathname.match(/^\/api\/v1\/users\/(usr_[0-9a-f]{32})\/device$/);
  if (move && method === "POST") {
    await store.family.moveUserHere(accountId, sessionId, move[1]);
    return json(200, { save: await store.saves.getSave(accountId, move[1]) });
  }
  const save = url.pathname.match(/^\/api\/v1\/users\/(usr_[0-9a-f]{32})\/(save|saves)(?:\/(\d{1,9}|hld_[0-9a-f]{32}))?$/);
  if (save) {
    const [, userId, kind, item] = save;
    if (kind === "save" && !item) {
      if (method === "GET") return json(200, { save: await store.saves.getSave(accountId, userId) });
      if (method === "PUT") return json(200, { save: await store.saves.putSave(accountId, sessionId, userId, await readJson(request, MAX_SAVE_BYTES)) });
    }
    if (kind === "saves" && method === "GET") {
      if (!item) return json(200, await store.saves.listSaves(accountId, userId));
      const found = item.startsWith("hld_")
        ? await store.saves.getHeld(accountId, userId, item)
        : await store.saves.getVersion(accountId, userId, Number(item));
      return json(200, { save: found });
    }
  }
  if (url.pathname === "/api/v1/session" && method === "DELETE") {
    await store.family.signOut(accountId, sessionId);
    return json(200, { ok: true }, sessionCookie("", 0));
  }
  if (url.pathname === "/api/v1/sessions/others" && method === "DELETE") {
    await store.family.signOutOthers(accountId, sessionId);
    return json(200, { ok: true });
  }
  if (url.pathname === "/api/v1/device-codes" && method === "POST") {
    return json(201, await store.family.createDeviceCode(accountId));
  }
  if (url.pathname === "/api/v1/recovery-codes" && method === "POST") {
    return json(201, await store.family.replaceRecoveryCode(accountId));
  }
  throw new ServiceError(404, "not_found");
}

export async function handleApi(request, env, options = {}) {
  try {
    if (!env?.DB) throw new ServiceError(503, "not_configured");
    return await route(request, createStore(env.DB, options), options.now ?? Date.now);
  } catch (error) {
    if (error instanceof ServiceError) return json(error.status, { error: error.code, ...error.details });
    console.error("api error", error?.name); // 入力値や個人情報を記録しない
    return json(500, { error: "internal_error" });
  }
}
