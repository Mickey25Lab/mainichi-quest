// やめた家庭のデータを、家庭ごと全部消すためのSQLを作る（MQ-105）。
//
//   node scripts/family-delete/run.mjs check ABC-DEF                  消す前に件数を調べるSQL（読むだけ）
//   node scripts/family-delete/run.mjs delete ABC-DEF '調べた結果'     消すSQL（調べた結果は、上のSQLが返した1行のJSON）
//   node scripts/family-delete/run.mjs delete ABC-DEF '調べた結果' --now   「すぐ消して」と言われた家庭用（30日を待たない）
//
// このコマンド自身はデータベースにつながらず、何も消さない。流れと承認の決まりは
// docs/master/platform/家庭アカウント基盤.md の「やめた家庭のデータを全部消す」。
import { fileURLToPath } from "node:url";
import path from "node:path";

export const WAIT_DAYS = 30;
// 消す順番。ほかの表から参照されている表ほど後にする。
export const FAMILY_TABLES = [
  "quest_clears", "held_saves", "saves", "save_links", "user_devices", "access_codes", "sessions", "user_numbers", "users", "account_numbers"
];

export class Stop extends Error {}
const stop = (message) => { throw new Stop(message); };

function readNumber(input) {
  const number = String(input ?? "").toUpperCase().replaceAll("-", "");
  // お子さまの番号（ABC-DEF-1）では受け付けない。1人のつもりで家庭全部を消さないため。
  if (!/^[0-9A-HJKMNP-TV-Z]{6}$/.test(number)) stop("おうち番号は ABC-DEF の形で入れてください（お子さまの番号では消せません）。");
  return number;
}

const COUNTS = FAMILY_TABLES.map((table) => `(SELECT COUNT(*) FROM ${table} t WHERE t.account_id = a.id) AS ${table}`).join(",\n  ");
// 利用停止を始めた時刻。再開してまた止めたら、最後に止めたときから数える。
const SUSPENDED_AT = `(SELECT MAX(l.at) FROM audit_log l WHERE l.account_id = a.id AND l.action = 'account.status'
    AND json_extract(l.detail, '$.status') = 'suspended')`;
const OPEN_SESSIONS = "(SELECT COUNT(*) FROM sessions s WHERE s.account_id = a.id AND s.revoked_at IS NULL)";

// 名前・生年月・記録の中身は読まない。
export const checkStatement = (input) => ({
  sql: `SELECT a.id, n.number, a.operator_label, a.status, ${SUSPENDED_AT} AS suspended_at, ${OPEN_SESSIONS} AS open_sessions,
  ${COUNTS}
FROM accounts a JOIN account_numbers n ON n.account_id = a.id WHERE n.number = ?`,
  params: [readNumber(input)]
});

export function deletePlan(input, row, { immediate = false, now = Date.now() } = {}) {
  const number = readNumber(input);
  if (!row || row.number !== number || !/^acc_[0-9a-f]{32}$/.test(row.id ?? "")) stop("調べた結果が、このおうち番号のものではありません。");
  if (FAMILY_TABLES.some((table) => !Number.isInteger(row[table]))) stop("調べた結果に、足りない件数があります。");
  if (row.status !== "suspended" || !row.suspended_at) stop("利用停止になっていません。先に管理画面で、全端末のログアウトと利用停止をしてください。");
  if (row.open_sessions) stop("ログインしたままの端末があります。先に管理画面で、全端末のログアウトをしてください。");
  const days = Math.floor((now - row.suspended_at) / 86_400_000);
  if (!immediate && days < WAIT_DAYS) stop(`利用停止から${days}日です。${WAIT_DAYS}日たっていないので消せません。`);

  const counts = Object.fromEntries(FAMILY_TABLES.map((table) => [table, row[table]]));
  // 調べた後に、再開・ログイン・保存などで何か変わっていたら、detail が NULL になり、NOT NULL の制約で全体が取り消される。
  // CAST は、D1 が数字を文字として受け取っても比べられるようにするため。
  const unchanged = [
    "n.number = ?", "a.status = 'suspended'", `${SUSPENDED_AT} = CAST(? AS INTEGER)`, `${OPEN_SESSIONS} = 0`,
    ...FAMILY_TABLES.map((table) => `(SELECT COUNT(*) FROM ${table} t WHERE t.account_id = a.id) = CAST(? AS INTEGER)`)
  ].join(" AND ");
  const detail = JSON.stringify({ users: row.users, versions: row.saves, held: row.held_saves, immediate });
  const batch = [
    {
      sql: `INSERT INTO audit_log (at, actor, action, account_id, target_id, detail) VALUES (?, 'operator:family-delete', 'account.delete', ?, ?,
  (SELECT ? FROM accounts a JOIN account_numbers n ON n.account_id = a.id WHERE a.id = ? AND ${unchanged}))`,
      params: [now, row.id, row.id, detail, row.id, number, row.suspended_at, ...Object.values(counts)]
    },
    ...FAMILY_TABLES.map((table) => ({ sql: `DELETE FROM ${table} WHERE account_id = ?`, params: [row.id] })),
    { sql: "DELETE FROM accounts WHERE id = ?", params: [row.id] }
  ];
  const text = [
    `消す家庭：${number.slice(0, 3)}-${number.slice(3)}（目印：${row.operator_label}）`,
    `利用停止から：${days}日${immediate ? "（「すぐ消して」の希望あり）" : ""}`,
    `お子さま：${row.users}人、保存した記録：${row.saves}件、預かった記録：${row.held_saves}件`,
    "消した後は、元に戻せません。"
  ].join("\n");
  return { text, batch };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [mode, number, result, option, ...rest] = process.argv.slice(2);
    if (mode === "check" && number && result === undefined) {
      console.log(JSON.stringify(checkStatement(number), null, 2));
    } else if (mode === "delete" && result && [undefined, "--now"].includes(option) && !rest.length) {
      let row;
      try { row = JSON.parse(result); } catch { stop("調べた結果が、JSONの1行になっていません。"); }
      const plan = deletePlan(number, row, { immediate: option === "--now" });
      console.error(`${plan.text}\n\nこの内容で Kimi の承認をもらってから、次の batch を1回で送ってください。`);
      console.log(JSON.stringify({ batch: plan.batch }, null, 2));
    } else {
      stop("使い方：node scripts/family-delete/run.mjs check おうち番号 ／ delete おうち番号 '調べた結果' [--now]");
    }
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    console.error(`止まりました：${error.message}`);
    process.exitCode = 1;
  }
}
