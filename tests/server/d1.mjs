// テスト用。Node標準のSQLiteをD1と同じ形で包む。
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";

const migrations = new URL("../../server/migrations/", import.meta.url);

// upTo を渡すと、その番号までの変更だけを反映する（データベースの反映が遅れた状態を作る）。
export function createTestDb({ upTo = Infinity } = {}) {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  for (const name of readdirSync(migrations).sort().slice(0, upTo)) sqlite.exec(readFileSync(new URL(name, migrations), "utf8"));
  const statement = (sql, values = []) => ({
    bind: (...next) => statement(sql, next),
    first: async () => sqlite.prepare(sql).get(...values) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
    run: async () => sqlite.prepare(sql).run(...values),
    runNow: () => sqlite.prepare(sql).run(...values)
  });
  return {
    sqlite,
    prepare: (sql) => statement(sql),
    async batch(statements) {
      sqlite.exec("BEGIN");
      try {
        const results = statements.map((item) => item.runNow());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    }
  };
}

// 端末を1台ログインさせて、セッションのIDを返す。招待だと、その家庭のほかの端末がログアウトする。
export async function signIn({ family, forOperator }, accountId) {
  const { token } = await family.redeemCode(await forOperator("test").createInvite(accountId));
  return (await family.authenticate(token)).sessionId;
}
