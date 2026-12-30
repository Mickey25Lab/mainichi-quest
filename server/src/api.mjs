// 保護者の画面向けAPI。Cloudflare Workers / Pages Functions の fetch 形式。
// 運営者の操作はここに置かない。
import { ServiceError } from "./errors.mjs";
import { json, readJson, requireSameOrigin, respond } from "./http.mjs";
import { readSchemaState } from "./schema.mjs";
import { createStore } from "./store.mjs";

export const SESSION_COOKIE = "__Host-mq_session";
const MAX_SAVE_BYTES = 1_000_000;

const sessionCookie = (token, maxAge) =>
  ({ "set-cookie": `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=Strict` });

function readCookie(request) {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === SESSION_COOKIE) return part.slice(at + 1).trim();
  }
  return null;
}

// ログイン不要。データベースが、このコードの必要とする状態まで進んでいるかだけを返す。
// 家庭や子どものデータは読まず、何も書かず、Cookieも出さない。
async function health(request, db) {
  if (request.method !== "GET") throw new ServiceError(405, "method_not_allowed");
  const schema = await readSchemaState(db);
  return json(200, { ok: schema.applied === schema.required, schema });
}

// 開発者モード（MQ-161）。開発者の家庭かどうかは、サーバーの環境変数だけで決める。
//   DEVELOPER_ACCOUNT_IDS … 開発者の家庭のアカウントID（acc_…）。複数あるときはカンマか空白で区切る。
//   DEVELOPER_PIN_SHA256  … 開発者ツールのPINの SHA-256（16進64文字）。"mq-developer-pin-v1:" + PIN を計算したもの。
// 未設定や形の違う値は「だれも開発者ではない」「PINなし」として扱う。一覧そのものは返さない。
const DEVELOPER_ID = /^acc_[0-9a-f]{32}$/;
function developerFields(env, accountId) {
  const ids = typeof env.DEVELOPER_ACCOUNT_IDS === "string" ? env.DEVELOPER_ACCOUNT_IDS.split(/[\s,]+/) : [];
  if (!ids.some((id) => DEVELOPER_ID.test(id) && id === accountId)) return {};
  const hash = typeof env.DEVELOPER_PIN_SHA256 === "string" ? env.DEVELOPER_PIN_SHA256.trim().toLowerCase() : "";
  return { developer: true, ...(/^[0-9a-f]{64}$/.test(hash) ? { developerPinHash: hash } : {}) };
}

async function route(request, store, now, env) {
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
    return json(200, { account: { ...account, ...developerFields(env, accountId) } }, renewed ? sessionCookie(token, Math.floor((renewed - now()) / 1000)) : {});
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

export const handleApi = (request, env, options = {}) => respond(async () => {
  if (!env?.DB) throw new ServiceError(503, "not_configured");
  if (new URL(request.url).pathname === "/api/v1/health") return health(request, env.DB);
  return route(request, createStore(env.DB, options), options.now ?? Date.now, env);
});
