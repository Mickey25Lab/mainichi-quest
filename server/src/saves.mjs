// 子どもの学習・育成データのクラウド保存。
// 食い違い・減少・別の子どものデータは受け付けず、既にある版を上書きしない。
import { ServiceError } from "./errors.mjs";

export const RECENT_VERSIONS = 10;
export const DAILY_VERSIONS = 20;
export const HELD_LIMIT = 5;

const fail = (status, code, details) => { throw new ServiceError(status, code, details); };
const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const length = (value) => (Array.isArray(value) ? value.length : 0);

function readProfile(value) {
  if (!isObject(value) || !isObject(value.collection) || !isObject(value.progress)) fail(400, "invalid_profile");
  if (typeof value.profileId !== "string" || !value.profileId || value.profileId.length > 100) fail(400, "invalid_profile");
  // 端末側の表示名には本名が入っている可能性があるため、サーバーには残さない。
  const { displayName, ...profile } = value;
  const total = value.pointLedger?.total;
  return {
    profileId: value.profileId,
    data: JSON.stringify(profile),
    points: Number.isSafeInteger(total) && total > 0 ? total : 0,
    acquisitions: length(value.acquisitionHistory),
    progressItems: length(value.progress.rewardProgressPhase1) + length(value.collection.stages)
  };
}

const summary = (row) => ({
  version: row.version, savedAt: row.saved_at, points: row.points, acquisitions: row.acquisitions
});
const heldSummary = (row) => ({
  id: row.id, reason: row.reason, heldAt: row.held_at, points: row.points, acquisitions: row.acquisitions
});

export function createSaves(db, { now, hash, newId, audit, requireUser }) {
  const SUMMARY = "version, saved_at, content_hash, points, acquisitions, progress_items";
  const latest = (accountId, userId) =>
    db.prepare(`SELECT ${SUMMARY} FROM saves WHERE user_id = ? AND account_id = ? ORDER BY version DESC LIMIT 1`)
      .bind(userId, accountId).first();

  // 受け付けないデータも預かってから、理由を返す。同じ内容の再送では増えない。
  async function hold(accountId, userId, reason, next, contentHash, current) {
    const id = newId("hld");
    await db.batch([
      db.prepare(`INSERT INTO held_saves (id, user_id, account_id, reason, held_at, content_hash, points, acquisitions, progress_items, data)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, content_hash) DO NOTHING`)
        .bind(id, userId, accountId, reason, now(), contentHash, next.points, next.acquisitions, next.progressItems, next.data),
      db.prepare(`DELETE FROM held_saves WHERE user_id = ? AND id NOT IN
        (SELECT id FROM held_saves WHERE user_id = ? ORDER BY held_at DESC, rowid DESC LIMIT ?)`).bind(userId, userId, HELD_LIMIT)
    ]);
    fail(409, reason, { latest: current && summary(current) });
  }

  return {
    async getSave(accountId, userId) {
      await requireUser(accountId, userId);
      const row = await db.prepare("SELECT * FROM saves WHERE user_id = ? AND account_id = ? ORDER BY version DESC LIMIT 1")
        .bind(userId, accountId).first();
      return row && { ...summary(row), profile: JSON.parse(row.data) };
    },

    // baseVersion は、この端末が最後に受け取った、または保存した版。初めての保存は 0。
    async putSave(accountId, sessionId, userId, input) {
      const user = await requireUser(accountId, userId);
      if (user.status !== "active") fail(403, "user_suspended");
      if (user.device_session !== sessionId) fail(409, "moved"); // 別の端末に移った後の、古い端末からの保存
      const { baseVersion, acceptDecrease = false } = input ?? {};
      if (!Number.isSafeInteger(baseVersion) || baseVersion < 0) fail(400, "invalid_base_version");
      if (typeof acceptDecrease !== "boolean") fail(400, "invalid_accept_decrease");
      const next = readProfile(input.profile);
      const contentHash = await hash(next.data);

      const { results: links } = await db.prepare("SELECT user_id, profile_id FROM save_links WHERE account_id = ? AND (user_id = ? OR profile_id = ?)")
        .bind(accountId, userId, next.profileId).all();
      if (links.some((link) => link.user_id !== userId || link.profile_id !== next.profileId)) fail(409, "profile_mismatch");

      const current = await latest(accountId, userId);
      // 応答が届かなかった保存の再送。増やさずに成功を返す。
      if (current?.content_hash === contentHash) return summary(current);
      if ((current?.version ?? 0) !== baseVersion) await hold(accountId, userId, "save_conflict", next, contentHash, current);
      const decreased = current && (next.points < current.points || next.acquisitions < current.acquisitions
        || next.progressItems < current.progress_items);
      if (decreased && !acceptDecrease) await hold(accountId, userId, "save_decreased", next, contentHash, current);

      const at = now();
      const version = baseVersion + 1;
      const statements = [
        db.prepare(`INSERT INTO saves (user_id, version, account_id, saved_at, content_hash, points, acquisitions, progress_items, data)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, CASE WHEN EXISTS (SELECT 1 FROM user_devices WHERE user_id = ? AND session_id = ?) THEN ? END)`)
          // 確認してから保存するまでの間に端末が移っていたら、NOT NULL の制約で全体を取り消す。
          .bind(userId, version, accountId, at, contentHash, next.points, next.acquisitions, next.progressItems, userId, sessionId, next.data),
        // 残すのは、最初の版、最新10版、日本時間で1日ごとの最後の版を20日分。
        db.prepare(`DELETE FROM saves WHERE user_id = ? AND version > 1
          AND version NOT IN (SELECT version FROM saves WHERE user_id = ? ORDER BY version DESC LIMIT ?)
          AND version NOT IN (SELECT MAX(version) FROM saves WHERE user_id = ?
            GROUP BY (saved_at + 32400000) / 86400000 ORDER BY MAX(version) DESC LIMIT ?)`)
          .bind(userId, userId, RECENT_VERSIONS, userId, DAILY_VERSIONS)
      ];
      if (!links.length) {
        statements.unshift(db.prepare("INSERT INTO save_links (user_id, account_id, profile_id, created_at) VALUES (?, ?, ?, ?)")
          .bind(userId, accountId, next.profileId, at));
      }
      if (decreased) statements.push(audit("family", "save.accept_decrease", accountId, userId, { version }));
      try {
        await db.batch(statements);
      } catch (error) {
        const message = String(error?.message);
        if (message.includes("save_links.account_id")) fail(409, "profile_mismatch");
        if (message.includes("NOT NULL constraint failed: saves.data")) fail(409, "moved");
        if (!message.includes("UNIQUE constraint failed")) throw error;
        // ほかの端末が一瞬早く同じ番号で保存した。
        await hold(accountId, userId, "save_conflict", next, contentHash, await latest(accountId, userId));
      }
      return { version, savedAt: at, points: next.points, acquisitions: next.acquisitions };
    },

    async listSaves(accountId, userId) {
      await requireUser(accountId, userId);
      const saves = await db.prepare(`SELECT ${SUMMARY} FROM saves WHERE user_id = ? AND account_id = ? ORDER BY version DESC`)
        .bind(userId, accountId).all();
      const held = await db.prepare(`SELECT id, reason, held_at, points, acquisitions FROM held_saves
        WHERE user_id = ? AND account_id = ? ORDER BY held_at DESC, rowid DESC`).bind(userId, accountId).all();
      return { saves: saves.results.map(summary), held: held.results.map(heldSummary) };
    },

    async getVersion(accountId, userId, version) {
      const row = await db.prepare("SELECT * FROM saves WHERE user_id = ? AND account_id = ? AND version = ?")
        .bind(userId, accountId, version).first();
      return row ? { ...summary(row), profile: JSON.parse(row.data) } : fail(404, "save_not_found");
    },

    async getHeld(accountId, userId, heldId) {
      const row = await db.prepare("SELECT * FROM held_saves WHERE user_id = ? AND account_id = ? AND id = ?")
        .bind(userId, accountId, heldId).first();
      return row ? { ...heldSummary(row), profile: JSON.parse(row.data) } : fail(404, "save_not_found");
    }
  };
}
