// 家庭アカウント基盤のデータ操作。db は Cloudflare D1 と同じ形
// （prepare().bind().first()/all()/run() と、全体が1トランザクションの batch()）。
import { ServiceError } from "./errors.mjs";
import { createFriends } from "./friends.mjs";
import { createSaves } from "./saves.mjs";

const DAY = 86_400_000;
export const SESSION_LIFETIME = 180 * DAY;
const SESSION_RENEW_BELOW = 150 * DAY;
export const INVITE_LIFETIME = 7 * DAY;
export const DEVICE_CODE_LIFETIME = 10 * 60_000;
export const MAX_PASSPHRASE_ATTEMPTS = 5;
// 読み間違えやすい I・L・O・U を使わない32文字。1文字5ビット。
const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const CODE_LENGTH = { invite: 12, device: 8, recovery: 16 };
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

function newCode(kind) {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH[kind]));
  return [...bytes].map((byte) => CODE_ALPHABET[byte & 31]).join("").replace(/(.{4})(?=.)/g, "$1-");
}

function newPassphrase() {
  return [...crypto.getRandomValues(new Uint8Array(6))].map((byte) => CODE_ALPHABET[byte & 7]).join("");
}

// 全角・小文字・区切りの有無、O と 0、I・L と 1 の打ち間違いを吸収する。
const cleanCode = (value) =>
  value.normalize("NFKC").toUpperCase().replace(/[\s\p{Pd}ー−]/gu, "").replaceAll("O", "0").replace(/[IL]/g, "1");
function readCode(value) {
  if (typeof value !== "string" || value.length > 64) fail(400, "invalid_code");
  const code = cleanCode(value);
  if (!Object.values(CODE_LENGTH).includes(code.length) || [...code].some((c) => !CODE_ALPHABET.includes(c))) fail(400, "invalid_code");
  return code;
}
// 合言葉は、全角・半角、大文字・小文字、空白の違いを区別しない。
const cleanPassphrase = (value) =>
  typeof value === "string" && value.length <= 64 ? value.normalize("NFKC").replace(/\s/g, "").toLowerCase() : "";
const hashPassphrase = (code, value) => hashToken(`${code}:${cleanPassphrase(value)}`);

function readCommonPassphrase(value) {
  const passphrase = cleanPassphrase(value);
  if (!/^[0-9a-z]{4,20}$/.test(passphrase)) fail(400, "invalid_passphrase");
  return passphrase;
}

function readLabel(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 40) fail(400, "invalid_label");
  return value.trim();
}

// 全角を2、半角を1と数える。全角6文字、半角12文字まで（Kimi決定、2027-01-01、MQ-132）。
const NICKNAME_WIDTH = 12;
const widthOf = (text) => [...text].reduce((sum, letter) => sum + (/[ -~\uff61-\uff9f]/.test(letter) ? 1 : 2), 0);

// 前からある長い名前は、変えない限りそのまま使える。
function readNickname(value, current = null) {
  if (typeof value !== "string" || CONTROL_CHARACTERS.test(value)) fail(400, "invalid_nickname");
  const nickname = value.trim().replace(/\s+/gu, " ");
  if (!nickname || (nickname !== current && widthOf(nickname) > NICKNAME_WIDTH)) fail(400, "invalid_nickname");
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

const formatNumber = (number) => `${number.slice(0, 3)}-${number.slice(3)}`;
const newNumber = () => [...crypto.getRandomValues(new Uint8Array(6))].map((byte) => CODE_ALPHABET[byte & 31]).join("");
const USER_ROWS = `SELECT u.*, un.number AS user_number, an.number AS account_number, s.id AS device_session FROM users u
  JOIN user_numbers un ON un.user_id = u.id JOIN account_numbers an ON an.account_id = u.account_id
  LEFT JOIN user_devices d ON d.user_id = u.id LEFT JOIN sessions s ON s.id = d.session_id AND s.revoked_at IS NULL`;

// device は、その子が遊ぶ端末。here＝この端末、other＝別の端末、null＝決まっていない。
const publicUser = (row, sessionId = null) => ({
  id: row.id,
  number: `${formatNumber(row.account_number)}-${row.user_number}`,
  nickname: row.nickname,
  gender: row.gender,
  birthYear: row.birth_year,
  birthMonth: row.birth_month,
  status: row.status,
  device: row.device_session ? (row.device_session === sessionId ? "here" : "other") : null
});

export function createStore(db, { now = () => Date.now() } = {}) {
  const audit = (actor, action, accountId, targetId, detail = {}) =>
    db.prepare("INSERT INTO audit_log (at, actor, action, account_id, target_id, detail) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(now(), actor, action, accountId, targetId, JSON.stringify(detail));

  async function requireAccount(accountId) {
    const row = await db.prepare("SELECT a.*, n.number FROM accounts a JOIN account_numbers n ON n.account_id = a.id WHERE a.id = ?").bind(accountId).first();
    return row ?? fail(404, "account_not_found");
  }

  // 家庭IDとユーザーIDの両方で必ず絞り込む。他家庭のIDは「存在しない」と同じ応答になる。
  async function requireUser(accountId, userId) {
    const row = await db.prepare(`${USER_ROWS} WHERE u.id = ? AND u.account_id = ?`).bind(userId, accountId).first();
    return row ?? fail(404, "user_not_found");
  }

  async function listUsers(accountId, sessionId) {
    const { results } = await db.prepare(`${USER_ROWS} WHERE u.account_id = ? ORDER BY un.number`)
      .bind(accountId).all();
    return results.map((row) => publicUser(row, sessionId));
  }

  const revokeCodes = (accountId, kind) =>
    db.prepare("UPDATE access_codes SET revoked_at = ? WHERE account_id = ? AND kind = ? AND used_at IS NULL AND revoked_at IS NULL")
      .bind(now(), accountId, kind);
  const revokeSessions = (accountId, exceptId = "") =>
    db.prepare("UPDATE sessions SET revoked_at = ? WHERE account_id = ? AND id <> ? AND revoked_at IS NULL")
      .bind(now(), accountId, exceptId);

  const placeUser = (accountId, userId, sessionId) =>
    db.prepare(`INSERT INTO user_devices (user_id, account_id, session_id, since) VALUES (?, ?, ?, ?)
      ON CONFLICT (user_id) DO UPDATE SET session_id = excluded.session_id, since = excluded.since`)
      .bind(userId, accountId, sessionId, now());

  // 同じ種類の未使用コードは、新しいコードを出した時点で使えなくなる。
  async function prepareCode(accountId, kind, lifetime, passphrase = null) {
    const id = newId("cod");
    const code = newCode(kind);
    const plain = code.replaceAll("-", "");
    const expiresAt = lifetime === null ? null : now() + lifetime;
    return {
      id, code, expiresAt,
      statements: [
        revokeCodes(accountId, kind),
        db.prepare("INSERT INTO access_codes (id, account_id, kind, code_hash, passphrase_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
          .bind(id, accountId, kind, await hashToken(plain), passphrase && await hashPassphrase(plain, passphrase), now(), expiresAt)
      ]
    };
  }

  // 保護者の画面から使う操作。accountId は必ずセッションから得た値を渡す。
  const family = {
    async authenticate(token) {
      if (typeof token !== "string" || !/^[\w-]{43}$/.test(token)) fail(401, "unauthenticated");
      const row = await db.prepare(`SELECT s.id, s.account_id, s.expires_at, s.revoked_at, a.status FROM sessions s
        JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ?`).bind(await hashToken(token)).first();
      // 新しい端末に移った・ログアウトされた端末は、期限切れと区別して伝える。画面で遊べなくするため。
      if (row?.revoked_at) fail(401, "signed_out");
      if (!row || row.expires_at <= now()) fail(401, "unauthenticated");
      if (row.status !== "active") fail(403, "account_suspended");
      return { sessionId: row.id, accountId: row.account_id, expiresAt: row.expires_at };
    },

    // コードをログインに引き換える。失敗の理由は区別せず、常に同じエラーを返す。
    async redeemCode(input) {
      const code = readCode(input?.code);
      const row = await db.prepare(`SELECT c.*, a.status AS account_status FROM access_codes c
        JOIN accounts a ON a.id = c.account_id
        WHERE c.code_hash = ? AND c.used_at IS NULL AND c.revoked_at IS NULL AND (c.expires_at IS NULL OR c.expires_at > ?)`)
        .bind(await hashToken(code), now()).first();
      if (!row) fail(400, "invalid_code");
      if (row.passphrase_hash) {
        // 照合の前に回数を確保する。同時に試しても上限を超えて照合できない。
        const attempt = await db.prepare("UPDATE access_codes SET attempts = attempts + 1 WHERE id = ? AND attempts < ? RETURNING attempts")
          .bind(row.id, MAX_PASSPHRASE_ATTEMPTS).first();
        if (!attempt || await hashPassphrase(code, input?.passphrase) !== row.passphrase_hash) fail(400, "invalid_code");
      }
      if (row.account_status !== "active") fail(403, "account_suspended");

      const sessionId = newId("ses");
      const token = newToken();
      const expiresAt = now() + SESSION_LIFETIME;
      const statements = [
        db.prepare("UPDATE access_codes SET used_at = ? WHERE id = ?").bind(now(), row.id)
      ];
      let recovery = null;
      if (row.kind !== "device") {
        // 新しい招待・復旧では、紛失した端末と古い復旧コードを同時に使えなくする。
        recovery = await prepareCode(row.account_id, "recovery", null);
        statements.push(revokeSessions(row.account_id), revokeCodes(row.account_id, "device"), ...recovery.statements);
      }
      statements.push(
        db.prepare("INSERT INTO sessions (id, account_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)")
          .bind(sessionId, row.account_id, await hashToken(token), now(), expiresAt),
        audit("family", `code.redeem.${row.kind}`, row.account_id, sessionId)
      );
      try {
        await db.batch(statements);
      } catch (error) {
        if (String(error?.message).includes("code_not_usable")) fail(400, "invalid_code");
        throw error;
      }
      return { token, expiresAt, recoveryCode: recovery?.code ?? null };
    },

    // 使い続けている端末がログアウトされないよう、残りが少なくなったら延長する。
    async renewSession({ sessionId, expiresAt }) {
      if (expiresAt - now() > SESSION_RENEW_BELOW) return null;
      const next = now() + SESSION_LIFETIME;
      await db.prepare("UPDATE sessions SET expires_at = ? WHERE id = ? AND revoked_at IS NULL").bind(next, sessionId).run();
      return next;
    },

    async createDeviceCode(accountId) {
      const { id, code, expiresAt, statements } = await prepareCode(accountId, "device", DEVICE_CODE_LIFETIME);
      await db.batch([...statements, audit("family", "code.issue.device", accountId, id)]);
      return { code, expiresAt };
    },

    async replaceRecoveryCode(accountId) {
      const { id, code, statements } = await prepareCode(accountId, "recovery", null);
      await db.batch([...statements, audit("family", "code.issue.recovery", accountId, id)]);
      return { code };
    },

    async signOutOthers(accountId, sessionId) {
      await db.batch([
        revokeSessions(accountId, sessionId),
        revokeCodes(accountId, "device"),
        audit("family", "session.revoke_others", accountId, sessionId)
      ]);
    },

    // 子どもをこの端末に移す。今までの端末は、ほかに遊ぶ子がいなければログアウトする。
    async moveUserHere(accountId, sessionId, userId) {
      const user = await requireUser(accountId, userId);
      if (user.status !== "active") fail(403, "user_suspended");
      if (user.device_session === sessionId) return;
      await db.batch([
        db.prepare(`UPDATE sessions SET revoked_at = ? WHERE account_id = ? AND id <> ? AND revoked_at IS NULL
          AND id = (SELECT session_id FROM user_devices WHERE user_id = ?)
          AND NOT EXISTS (SELECT 1 FROM user_devices WHERE session_id = sessions.id AND user_id <> ?)`)
          .bind(now(), accountId, sessionId, userId, userId),
        placeUser(accountId, userId, sessionId),
        audit("family", "user.move_device", accountId, userId)
      ]);
    },

    async getAccount(accountId, sessionId) {
      const account = await requireAccount(accountId);
      const users = await listUsers(accountId, sessionId);
      return { id: account.id, number: formatNumber(account.number), userLimit: account.user_limit, userCount: users.length, users };
    },

    // 登録した端末が、その子の端末になる。
    async addUser(accountId, sessionId, input) {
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
          db.prepare(`INSERT INTO user_numbers (user_id, account_id, number)
            SELECT ?, ?, COALESCE(MAX(number), 0) + 1 FROM user_numbers WHERE account_id = ?`).bind(id, accountId, accountId),
          placeUser(accountId, id, sessionId),
          audit("family", "user.create", accountId, id)
        ]);
      } catch (error) {
        if (String(error?.message).includes("user_limit_reached")) fail(409, "user_limit_reached");
        throw error;
      }
      return publicUser(await requireUser(accountId, id), sessionId);
    },

    async updateUser(accountId, sessionId, userId, input) {
      const user = await requireUser(accountId, userId);
      if (user.status !== "active") fail(403, "user_suspended");
      const has = (key) => Object.hasOwn(input ?? {}, key);
      const nickname = has("nickname") ? readNickname(input.nickname, user.nickname) : user.nickname;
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
      return publicUser(await requireUser(accountId, userId), sessionId);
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

    async function getCommonPassphrase() {
      return (await db.prepare("SELECT value FROM operator_settings WHERE key = 'common_passphrase'").first())?.value ?? null;
    }

    // 最後の保存と、使える招待の期限も合わせて返す。
    async function readAccounts(accountId = null) {
      const { results } = await db.prepare(`SELECT a.*, n.number,
          (SELECT COUNT(*) FROM users u WHERE u.account_id = a.id) AS user_count,
          (SELECT MAX((SELECT s.saved_at FROM saves s WHERE s.user_id = u.id ORDER BY s.version DESC LIMIT 1))
            FROM users u WHERE u.account_id = a.id) AS last_saved_at,
          (SELECT MAX(c.expires_at) FROM access_codes c WHERE c.account_id = a.id AND c.kind = 'invite'
            AND c.used_at IS NULL AND c.revoked_at IS NULL AND c.expires_at > ? AND c.attempts < ?) AS invite_expires_at
        FROM accounts a JOIN account_numbers n ON n.account_id = a.id
        WHERE ? IS NULL OR a.id = ? ORDER BY a.created_at, a.rowid`)
        .bind(now(), MAX_PASSPHRASE_ATTEMPTS, accountId, accountId).all();
      return results.map((row) => ({
        id: row.id, number: formatNumber(row.number), label: row.operator_label, status: row.status,
        userLimit: row.user_limit, userCount: row.user_count,
        lastSavedAt: row.last_saved_at, inviteExpiresAt: row.invite_expires_at
      }));
    }

    return {
      getCommonPassphrase,

      // 変えても、発行済みの招待の合言葉は変わらない。監査ログに言葉は残さない。
      async setCommonPassphrase(value) {
        const passphrase = readCommonPassphrase(value);
        await db.batch([
          db.prepare(`INSERT INTO operator_settings (key, value, updated_at) VALUES ('common_passphrase', ?, ?)
            ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`).bind(passphrase, now()),
          audit(actor, "setting.common_passphrase", null, null)
        ]);
        return passphrase;
      },

      async createAccount({ label: input, userLimit }) {
        const label = readLabel(input);
        const limit = readLimit(userLimit);
        const id = newId("acc");
        const number = newNumber();
        const at = now();
        await db.batch([
          db.prepare("INSERT INTO accounts (id, operator_label, user_limit, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")
            .bind(id, label, limit, at, at),
          db.prepare("INSERT INTO account_numbers (account_id, number) VALUES (?, ?)").bind(id, number),
          audit(actor, "account.create", id, id, { userLimit: limit })
        ]);
        return {
          id, number: formatNumber(number), label, status: "active", userLimit: limit, userCount: 0,
          lastSavedAt: null, inviteExpiresAt: null
        };
      },

      listAccounts: () => readAccounts(),

      async getAccount(accountId) {
        const [account] = await readAccounts(accountId);
        return account ?? fail(404, "account_not_found");
      },

      async setLabel(accountId, input) {
        const label = readLabel(input);
        await requireAccount(accountId);
        await db.batch([
          db.prepare("UPDATE accounts SET operator_label = ?, updated_at = ? WHERE id = ?").bind(label, now(), accountId),
          audit(actor, "account.label", accountId, accountId)
        ]);
      },

      // 問い合わせで聞いた「おうち番号」または「お子さまの番号」から家庭を探す。
      async findByNumber(input) {
        const text = typeof input === "string" && input.length <= 40 ? cleanCode(input) : "";
        const [, number, child] = text.match(/^([0-9A-Z]{6})(\d{0,2})$/) ?? fail(400, "invalid_number");
        const row = await db.prepare(`SELECT n.account_id, u.user_id FROM account_numbers n
          LEFT JOIN user_numbers u ON u.account_id = n.account_id AND u.number = ? WHERE n.number = ?`)
          .bind(Number(child || 0), number).first();
        if (!row || (child && !row.user_id)) fail(404, "number_not_found");
        return { accountId: row.account_id, userId: row.user_id };
      },

      async listUsers(accountId) {
        await requireAccount(accountId);
        const { results } = await db.prepare("SELECT user_id, MAX(saved_at) AS at FROM saves WHERE account_id = ? GROUP BY user_id")
          .bind(accountId).all();
        const savedAt = new Map(results.map((row) => [row.user_id, row.at]));
        return (await listUsers(accountId)).map((user) => ({ ...user, lastSavedAt: savedAt.get(user.id) ?? null }));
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

      // 招待コードと合言葉は別々の方法で保護者に伝える。招待コードを表示できるのはこの1回だけ。
      // 合言葉は、共通の言葉を決めてあればそれを、なければ家庭ごとの数字を使う。
      async createInvite(accountId) {
        const account = await requireAccount(accountId);
        if (account.status !== "active") fail(403, "account_suspended");
        const common = await getCommonPassphrase();
        const passphrase = common ?? newPassphrase();
        const { id, code, expiresAt, statements } = await prepareCode(accountId, "invite", INVITE_LIFETIME, passphrase);
        await db.batch([...statements, audit(actor, "code.issue.invite", accountId, id)]);
        return { code, passphrase, common: Boolean(common), expiresAt };
      },

      // 招待コードはそのままで、この家庭の合言葉だけを新しい数字に変える。
      async randomizePassphrase(accountId, input) {
        await requireAccount(accountId);
        const code = readCode(input);
        const passphrase = newPassphrase();
        const row = await db.prepare(`UPDATE access_codes SET passphrase_hash = ?, attempts = 0
          WHERE code_hash = ? AND account_id = ? AND kind = 'invite' AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?
          RETURNING id, expires_at`).bind(await hashPassphrase(code, passphrase), await hashToken(code), accountId, now()).first();
        if (!row) fail(409, "invite_not_usable");
        await audit(actor, "code.passphrase.invite", accountId, row.id).run();
        return { passphrase, common: false, expiresAt: row.expires_at };
      },

      async revokeInvite(accountId) {
        await requireAccount(accountId);
        await db.batch([revokeCodes(accountId, "invite"), audit(actor, "code.revoke.invite", accountId, accountId)]);
      },

      async revokeAllSessions(accountId) {
        await requireAccount(accountId);
        await db.batch([
          revokeSessions(accountId),
          revokeCodes(accountId, "device"),
          revokeCodes(accountId, "recovery"),
          audit(actor, "session.revoke_all", accountId, accountId)
        ]);
      }
    };
  };

  const saves = createSaves(db, { now, hash: hashToken, newId, audit, requireUser });

  const friends = createFriends(db, { now, hash: hashToken, requireUser });

  return { family, saves, friends, forOperator };
}
