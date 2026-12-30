// 運営者の画面（管理画面）。保護者向けAPIとは別のWorkerで動かす。
import { ServiceError } from "./errors.mjs";
import { json, readJson, requireSameOrigin, respond } from "./http.mjs";
import { createStore, hashToken } from "./store.mjs";

export const ADMIN_COOKIE = "__Host-mq_admin";
export const ADMIN_SESSION_LIFETIME = 7 * 86_400_000;
export const LOGIN_WINDOW = 15 * 60_000;
export const MAX_LOGIN_ATTEMPTS = 10;
export const MIN_PASSWORD_LENGTH = 16;

const fail = (status, code) => { throw new ServiceError(status, code); };
const cookie = (token, maxAge) =>
  ({ "set-cookie": `${ADMIN_COOKIE}=${token}; Path=/; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=Strict` });
const readCookie = (request) =>
  (request.headers.get("cookie") ?? "").split(";").map((part) => part.trim().split("="))
    .find(([name]) => name === ADMIN_COOKIE)?.[1] ?? "";

function newRandom() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function createGate(db, password, now) {
  const sessionHash = (token) => hashToken(`${token}:${password}`);
  return {
    async login(input) {
      // 照合の前に回数を数える。同時に試しても上限を超えて照合できない。
      const { attempts } = await db.prepare(`INSERT INTO operator_login_attempts (id, since, attempts) VALUES (1, ?1, 1)
        ON CONFLICT (id) DO UPDATE SET
          attempts = CASE WHEN since <= ?2 THEN 1 ELSE attempts + 1 END,
          since = CASE WHEN since <= ?2 THEN ?1 ELSE since END
        RETURNING attempts`).bind(now(), now() - LOGIN_WINDOW).first();
      if (attempts > MAX_LOGIN_ATTEMPTS) fail(429, "too_many_attempts");
      const given = typeof input?.password === "string" && input.password.length <= 200 ? input.password : "";
      // 長さや先頭の一致が処理時間に出ないよう、ハッシュどうしを比べる。
      if (await hashToken(given) !== await hashToken(password)) fail(401, "wrong_password");
      const token = newRandom();
      await db.batch([
        db.prepare("DELETE FROM operator_login_attempts"),
        db.prepare("DELETE FROM operator_sessions WHERE expires_at <= ?").bind(now()),
        db.prepare("INSERT INTO operator_sessions (token_hash, expires_at) VALUES (?, ?)")
          .bind(await sessionHash(token), now() + ADMIN_SESSION_LIFETIME)
      ]);
      return token;
    },
    async check(token) {
      const row = /^[0-9a-f]{64}$/.test(token) && await db.prepare("SELECT 1 AS ok FROM operator_sessions WHERE token_hash = ? AND expires_at > ?")
        .bind(await sessionHash(token), now()).first();
      if (!row) fail(401, "login_required");
    },
    async logout(token) {
      await db.prepare("DELETE FROM operator_sessions WHERE token_hash = ?").bind(await sessionHash(token)).run();
    }
  };
}

async function route(request, url, env, options) {
  const { method } = request;
  const path = url.pathname.slice("/api/".length);
  if (method !== "GET") requireSameOrigin(request, url);
  // 設定が足りないときは、何も見せずに止める。
  if (!env?.DB || typeof env.ADMIN_PASSWORD !== "string" || env.ADMIN_PASSWORD.length < MIN_PASSWORD_LENGTH) fail(503, "not_configured");

  const gate = createGate(env.DB, env.ADMIN_PASSWORD, options.now ?? Date.now);
  if (path === "session" && method === "POST") {
    return json(201, { ok: true }, cookie(await gate.login(await readJson(request)), ADMIN_SESSION_LIFETIME / 1000));
  }
  const token = readCookie(request);
  await gate.check(token);
  if (path === "session" && method === "DELETE") {
    await gate.logout(token);
    return json(200, { ok: true }, cookie("", 0));
  }

  const operator = createStore(env.DB, options).forOperator("admin");
  const detail = async (id) => ({ account: await operator.getAccount(id), users: await operator.listUsers(id) });
  if (path === "accounts" && method === "GET") {
    return json(200, {
      accounts: await operator.listAccounts(), commonPassphrase: await operator.getCommonPassphrase(),
      appUrl: env.APP_URL ?? "", testing: env.TESTING !== "false"
    });
  }
  if (path === "accounts" && method === "POST") return json(201, { account: await operator.createAccount(await readJson(request)) });
  if (path === "common-passphrase" && method === "PUT") {
    return json(200, { commonPassphrase: await operator.setCommonPassphrase((await readJson(request)).passphrase) });
  }

  const [, id, rest = ""] = path.match(/^accounts\/(acc_[0-9a-f]{32})(?:\/(.+))?$/) ?? fail(404, "not_found");
  if (!rest && method === "GET") return json(200, await detail(id));
  if (!rest && method === "PATCH") {
    const input = await readJson(request);
    const changes = { label: operator.setLabel, userLimit: operator.setUserLimit, status: operator.setAccountStatus };
    const [key, ...others] = Object.keys(input);
    if (!Object.hasOwn(changes, key ?? "") || others.length) fail(400, "invalid_change"); // 1回に1つだけ
    await changes[key](id, input[key]);
    return json(200, await detail(id));
  }
  if (rest === "invite" && method === "POST") return json(201, { invite: await operator.createInvite(id) });
  if (rest === "invite/passphrase" && method === "POST") {
    return json(200, { invite: await operator.randomizePassphrase(id, (await readJson(request)).code) });
  }
  if (rest === "sessions" && method === "DELETE") {
    await operator.revokeAllSessions(id);
    return json(200, await detail(id));
  }
  const user = rest.match(/^users\/(usr_[0-9a-f]{32})$/);
  if (user && method === "PATCH") {
    await operator.setUserStatus(id, user[1], (await readJson(request)).status);
    return json(200, await detail(id));
  }
  return fail(404, "not_found");
}

// page は画面のHTML。「%NONCE%」を応答ごとの乱数に置き換え、それ以外のスクリプトを動かさない。
export function handleAdmin(request, env, page, options = {}) {
  const url = new URL(request.url);
  if (url.pathname.startsWith("/api/")) return respond(() => route(request, url, env, options));
  if (url.pathname !== "/" || request.method !== "GET") return new Response("Not found", { status: 404 });
  const nonce = newRandom();
  return new Response(page.replaceAll("%NONCE%", nonce), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`,
      "referrer-policy": "no-referrer",
      "strict-transport-security": "max-age=31536000",
      "x-content-type-options": "nosniff",
      "x-robots-tag": "noindex, nofollow"
    }
  });
}
