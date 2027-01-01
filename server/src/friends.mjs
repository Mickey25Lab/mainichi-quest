// MQ-132: お友達へのお知らせ。ほかの家庭に渡す情報は、必ずこのファイルの friendNews だけから出す。
// 渡すのは、ニックネーム、アバターの人物だけ。ID、点数、レベル、時刻は渡さない。
import { ServiceError } from "./errors.mjs";

const fail = (status, code) => { throw new ServiceError(status, code); };
const japanDay = (time) => new Date(time + 9 * 3_600_000).toISOString().slice(0, 10);
export const NEWS_LIMIT = 50;

export function createFriends(db, { now, hash, requireUser }) {
  const days = () => ({ today: japanDay(now()), yesterday: japanDay(now() - 86_400_000) });

  async function requireActiveUser(accountId, userId) {
    const user = await requireUser(accountId, userId);
    if (user.status !== "active") fail(403, "user_suspended");
    return user;
  }

  return {
    // その日のクエストを全部終えた印を付ける。何度送っても1件のまま。
    async clearQuest(accountId, sessionId, userId, input) {
      const user = await requireActiveUser(accountId, userId);
      if (user.device_session !== sessionId) fail(409, "moved"); // 別の端末に移った後の、古い端末から
      const { today, yesterday } = days();
      if (![today, yesterday].includes(input?.day)) fail(400, "invalid_day");
      await db.batch([
        db.prepare("INSERT INTO quest_clears (day, user_id, account_id, at) VALUES (?, ?, ?, ?) ON CONFLICT (day, user_id) DO NOTHING")
          .bind(input.day, userId, accountId, now()),
        db.prepare("DELETE FROM quest_clears WHERE day < ?").bind(yesterday)
      ]);
    },

    // つながり（Kimi決定、2027-01-01）：家庭の中は全員。家庭どうしは、それぞれの1人目（番号1）だけ。
    // 利用停止の家庭と子どもは出さない。きのうの分ときょうの分がある子は、新しいほうの1件にまとめる。
    async friendNews(accountId, userId) {
      const user = await requireActiveUser(accountId, userId);
      const { today, yesterday } = days();
      const { results } = await db.prepare(`SELECT MAX(c.day) AS last_day, c.at, c.user_id, u.nickname, u.gender FROM quest_clears c
        JOIN users u ON u.id = c.user_id JOIN accounts a ON a.id = c.account_id JOIN user_numbers n ON n.user_id = c.user_id
        WHERE c.day IN (?, ?) AND c.user_id <> ? AND u.status = 'active' AND a.status = 'active'
          AND (c.account_id = ? OR (? = 1 AND n.number = 1))
        GROUP BY c.user_id ORDER BY last_day DESC, c.at DESC LIMIT ?`)
        .bind(today, yesterday, userId, accountId, user.user_number, NEWS_LIMIT).all();
      return Promise.all(results.map(async (row) => ({
        // 端末が「もう見せたか」を覚えるための目印。見る子ごとに違い、相手のIDには戻せない。
        key: (await hash(`${userId}:${row.user_id}:${row.last_day}`)).slice(0, 16),
        nickname: row.nickname,
        person: row.gender === "girl" ? "Sumire" : "Minato"
      })));
    }
  };
}
