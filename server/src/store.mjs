// 家庭アカウント基盤のデータ操作。db は Cloudflare D1 と同じ形
// （prepare().bind().first()/all()/run() と、全体が1トランザクションの batch()）。
import { ServiceError } from "./errors.mjs";

const DAY = 86_400_000;
export const SESSION_LIFETIME = 180 * DAY;
const GENDERS = new Set(["boy", "girl", "no_answer"]);
const STATUSES = new Set(["active", "suspended"]);
const CONTROL_CHARACTERS = /[\p{Cc}\p{Cf}]/u;

const fail = (status, code) => { throw new ServiceError(status, code); };
const newId = (prefix) => `${prefix}_${crypto.randomUUID().replaceAll("-", "")}`;

export async function hashToken(token) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function readNickname(value) {
  if (typeof value !== "string" || CONTROL_CHARACTERS.test(value)) fail(400, "invalid_nickname");
  const nickname = value.trim().replace(/\s+/gu, " ");
  if (!nickname || [...nickname].length > 24) fail(400, "invalid_nickname");
  return nickname;
}

function readGender(value) {
  if (!GENDERS.has(value)) fail(400, "invalid_gender");
  return value;
}

function readBirth(year, month, now) {
  const today = new Date(now + 9 * 3_600_000); // 日本時間
  const thisYear = today.getUTCFullYear();
  if (!Number.isInteger(year) || year < thisYear - 20 || year > thisYear) fail(400, "invalid_birth");
  if (!Number.isInteger(month) || month < 1 || month > 12) fail(400, "invalid_birth");
  if (year === thisYear && month > today.getUTCMonth() + 1) fail(400, "invalid_birth");
  return [year, month];
}

function readLimit(value) {
  if (!Number.isInteger(value) || value < 0 || value > 50) fail(400, "invalid_user_limit");
  return value;
}

const publicUser = (row) => ({
  id: row.id,
  nickname: row.nickname,
  gender: row.gender,
  birthYear: row.birth_year,
  birthMonth: row.birth_month,
  status: row.status
});

export function createStore(db, { now = () => Date.now() } = {}) {
  const audit = (actor, action, accountId, targetId, detail = {}) =>
    db.prepare("INSERT INTO audit_log (at, actor, action, account_id, target_id, detail) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(now(), actor, action, accountId, targetId, JSON.stringify(detail));

  async function requireAccount(accountId) {
    const row = await db.prepare("SELECT * FROM accounts WHERE id = ?").bind(accountId).first();
    return row ?? fail(404, "account_not_found");
  }

  // 家庭IDとユーザーIDの両方で必ず絞り込む。他家庭のIDは「存在しない」と同じ応答になる。
  async function requireUser(accountId, userId) {
    const row = await db.prepare("SELECT * FROM users WHERE id = ? AND account_id = ?").bind(userId, accountId).first();
    return row ?? fail(404, "user_not_found");
  }

  async function listUsers(accountId) {
    const { results } = await db.prepare("SELECT * FROM users WHERE account_id = ? ORDER BY created_at, rowid")
      .bind(accountId).all();
    return results.map(publicUser);
  }

  // 保護者の画面から使う操作。accountId は必ずセッションから得た値を渡す。
  const family = {
    async authenticate(token) {
      if (typeof token !== "string" || !/^[\w-]{43}$/.test(token)) fail(401, "unauthenticated");
      const row = await db.prepare(`SELECT s.id, s.account_id, a.status FROM sessions s
        JOIN accounts a ON a.id = s.account_id
        WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ?`)
        .bind(await hashToken(token), now()).first();
      if (!row) fail(401, "unauthenticated");
      if (row.status !== "active") fail(403, "account_suspended");
      return { sessionId: row.id, accountId: row.account_id };
    },

    async getAccount(accountId) {
      const account = await requireAccount(accountId);
      const users = await listUsers(accountId);
      return { id: account.id, userLimit: account.user_limit, userCount: users.length, users };
    },

    async addUser(accountId, input) {
      const nickname = readNickname(input?.nickname);
      const gender = readGender(input?.gender);
      const [year, month] = readBirth(input?.birthYear, input?.birthMonth, now());
      await requireAccount(accountId);
      const id = newId("usr");
      const at = now();
      try {
        await db.batch([
          db.prepare(`INSERT INTO users (id, account_id, nickname, gender, birth_year, birth_month, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, accountId, nickname, gender, year, month, at, at),
          audit("family", "user.create", accountId, id)
        ]);
      } catch (error) {
        if (String(error?.message).includes("user_limit_reached")) fail(409, "user_limit_reached");
        throw error;
      }
      return publicUser(await requireUser(accountId, id));
    },

    async updateUser(accountId, userId, input) {
      const user = await requireUser(accountId, userId);
      if (user.status !== "active") fail(403, "user_suspended");
      const has = (key) => Object.hasOwn(input ?? {}, key);
      const nickname = has("nickname") ? readNickname(input.nickname) : user.nickname;
      const gender = has("gender") ? readGender(input.gender) : user.gender;
      const birthChanged = has("birthYear") || has("birthMonth");
      const [year, month] = birthChanged
        ? readBirth(input.birthYear ?? user.birth_year, input.birthMonth ?? user.birth_month, now())
        : [user.birth_year, user.birth_month];
      const fields = ["nickname", "gender", "birthYear", "birthMonth"].filter(has);
      if (!fields.length) fail(400, "nothing_to_update");
      await db.batch([
        db.prepare(`UPDATE users SET nickname = ?, gender = ?, birth_year = ?, birth_month = ?, updated_at = ?
          WHERE id = ? AND account_id = ?`).bind(nickname, gender, year, month, now(), userId, accountId),
        audit("family", "user.update", accountId, userId, { fields })
      ]);
      return publicUser(await requireUser(accountId, userId));
    },

    async signOut(accountId, sessionId) {
      await db.batch([
        db.prepare("UPDATE sessions SET revoked_at = ? WHERE id = ? AND account_id = ? AND revoked_at IS NULL")
          .bind(now(), sessionId, accountId),
        audit("family", "session.revoke", accountId, sessionId)
      ]);
    }
  };

  // 運営者だけの操作。保護者向けAPI（api.mjs）には公開しない。
  // operator は操作した運営者を監査ログに残すための識別子。
  const forOperator = (operator) => {
    if (typeof operator !== "string" || !operator) throw new TypeError("operator is required");
    const actor = `operator:${operator}`;

    async function setStatus(table, action, accountId, targetId, status) {
      if (!STATUSES.has(status)) fail(400, "invalid_status");
      await db.batch([
        db.prepare(`UPDATE ${table} SET status = ?, updated_at = ? WHERE id = ?`).bind(status, now(), targetId),
        audit(actor, action, accountId, targetId, { status })
      ]);
    }

    return {
      async createAccount({ label, userLimit }) {
        if (typeof label !== "string" || !label.trim() || label.length > 40) fail(400, "invalid_label");
        const limit = readLimit(userLimit);
        const id = newId("acc");
        const at = now();
        await db.batch([
          db.prepare("INSERT INTO accounts (id, operator_label, user_limit, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")
            .bind(id, label.trim(), limit, at, at),
          audit(actor, "account.create", id, id, { userLimit: limit })
        ]);
        return { id, label: label.trim(), status: "active", userLimit: limit, userCount: 0 };
      },

      async listAccounts() {
        const { results } = await db.prepare(`SELECT a.*, (SELECT COUNT(*) FROM users u WHERE u.account_id = a.id) AS user_count
          FROM accounts a ORDER BY a.created_at, a.rowid`).all();
        return results.map((row) => ({
          id: row.id, label: row.operator_label, status: row.status, userLimit: row.user_limit, userCount: row.user_count
        }));
      },

      async listUsers(accountId) {
        await requireAccount(accountId);
        return listUsers(accountId);
      },

      // 登録済みの人数より小さくしてもユーザーは消えない。新しい追加だけが止まる。
      async setUserLimit(accountId, userLimit) {
        const limit = readLimit(userLimit);
        const account = await requireAccount(accountId);
        await db.batch([
          db.prepare("UPDATE accounts SET user_limit = ?, updated_at = ? WHERE id = ?").bind(limit, now(), accountId),
          audit(actor, "account.limit", accountId, accountId, { from: account.user_limit, to: limit })
        ]);
      },

      async setAccountStatus(accountId, status) {
        await requireAccount(accountId);
        await setStatus("accounts", "account.status", accountId, accountId, status);
      },

      async setUserStatus(accountId, userId, status) {
        await requireUser(accountId, userId);
        await setStatus("users", "user.status", accountId, userId, status);
      },

      // Phase 3 の招待・復旧から使う土台。生のトークンを返すのはこの1回だけ。
      async issueSession(accountId) {
        await requireAccount(accountId);
        const id = newId("ses");
        const token = newToken();
        const expiresAt = now() + SESSION_LIFETIME;
        await db.batch([
          db.prepare("INSERT INTO sessions (id, account_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)")
            .bind(id, accountId, await hashToken(token), now(), expiresAt),
          audit(actor, "session.issue", accountId, id)
        ]);
        return { id, token, expiresAt };
      },

      async revokeAllSessions(accountId) {
        await requireAccount(accountId);
        await db.batch([
          db.prepare("UPDATE sessions SET revoked_at = ? WHERE account_id = ? AND revoked_at IS NULL").bind(now(), accountId),
          audit(actor, "session.revoke_all", accountId, accountId)
        ]);
      }
    };
  };

  return { family, forOperator };
}
