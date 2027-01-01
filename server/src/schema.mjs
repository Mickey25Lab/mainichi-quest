// このコードが必要とするデータベースの状態。
// server/migrations/ にファイルを足したら、同じ順番で、そのファイルが新しく作る表（または索引・トリガー）の名前を
// 1つここに足す。足し忘れると tests/server/health.test.mjs が失敗する。
// 本番のデータベースが遅れていないかを、マージ後の確認（/api/v1/health）がこの一覧で見分ける。
export const SCHEMA_MARKERS = [
  "accounts", // 0001_accounts.sql
  "access_codes", // 0002_access_codes.sql
  "saves", // 0003_saves.sql
  "account_numbers", // 0004_public_numbers.sql
  "user_devices", // 0005_user_devices.sql
  "operator_settings", // 0006_operator_screen.sql
  "quest_clears" // 0007_quest_clears.sql
];

// 表の名前を1回調べるだけで、家庭や子どものデータは読まない。
// applied は、1番目から続けて反映済みの番号。途中が欠けていれば、そこで止める。
export async function readSchemaState(db) {
  const { results } = await db.prepare(`SELECT name FROM sqlite_master WHERE name IN (${SCHEMA_MARKERS.map(() => "?").join(", ")})`)
    .bind(...SCHEMA_MARKERS).all();
  const found = new Set(results.map((row) => row.name));
  const missing = SCHEMA_MARKERS.findIndex((name) => !found.has(name));
  return { required: SCHEMA_MARKERS.length, applied: missing < 0 ? SCHEMA_MARKERS.length : missing };
}
