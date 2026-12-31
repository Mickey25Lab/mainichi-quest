// データベースの変更（server/migrations/）を、テスト用か本番用のデータベースに反映する（MQ-173）。
//
//   node scripts/db-migrate/run.mjs test                      何が変わるかだけを表示する（何も書かない）
//   node scripts/db-migrate/run.mjs test --apply 承認番号      表示した内容を、そのまま反映する
//   node scripts/db-migrate/run.mjs production                本番用。使い方は同じ
//
// 反映は自動では行わない。本番用は、表示した内容を Kimi が承認してから --apply を付ける。
// 承認番号は、反映先・今の状態・変更ファイルの中身から決まる。どれかが変わると番号も変わり、反映できない。
// 表や列を足す変更だけを受け付ける。記録を消す・書き換える変更が1つでもあれば、何もせずに止まる。
// 読むのは表の名前と形だけで、家庭や子どものデータは読まない。
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { SCHEMA_MARKERS } from "../../server/src/schema.mjs";

export const DATABASES = { test: "mainichi-quest-test", production: "mainichi-quest-production" };
const API = "https://api.cloudflare.com/client/v4";
const MIGRATIONS = fileURLToPath(new URL("../../server/migrations/", import.meta.url));

export class Stop extends Error {}
const stop = (message) => { throw new Stop(message); };

// ---- 変更ファイルを読む ----

export function readMigrations(folder = MIGRATIONS) {
  return readdirSync(folder).filter((name) => name.endsWith(".sql")).sort()
    .map((name) => ({ name, sql: readFileSync(path.join(folder, name), "utf8") }));
}

// SQLを、コメントを除いて1文ずつに分ける。文字列の中の ; や -- と、トリガーの中の ; では分けない。
export function splitStatements(sql) {
  const statements = [];
  let text = "", depth = 0;
  const parts = sql.matchAll(/--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|'(?:[^']|'')*'|"(?:[^"]|"")*"|`(?:[^`]|``)*`|\[[^\]]*\]|[A-Za-z_][A-Za-z_0-9]*|\s+|[\s\S]/g);
  for (const [part] of parts) {
    if (part.startsWith("--") || part.startsWith("/*") || /^\s+$/.test(part)) { if (text && !text.endsWith(" ")) text += " "; continue; }
    if (/^create (temp |temporary )?trigger /i.test(text)) {
      if (/^(begin|case)$/i.test(part)) depth += 1;
      if (/^end$/i.test(part)) depth -= 1;
    }
    if (part === ";" && depth <= 0) { if (text.trim()) statements.push(text.trim()); text = ""; depth = 0; continue; }
    text += part;
  }
  if (text.trim()) statements.push(text.trim());
  return statements;
}

// 受け付ける文だけを挙げる。ここに無い書き方は、安全でも止める（見落としを「安全」と扱わないため）。
const NAME = "([A-Za-z_][A-Za-z_0-9]*)";
const ALLOWED = [
  [new RegExp(`^create table ${NAME} ?\\(`, "i"), (name) => `表「${name}」を新しく作る`],
  [new RegExp(`^create (?:unique )?index ${NAME} on ${NAME} ?\\(`, "i"), (name, table) => `表「${table}」に、探しやすくする索引「${name}」を足す`],
  [new RegExp(`^create trigger ${NAME} before (?:insert|update|delete)(?: of [^;]*?)? on ${NAME} (?:when .*? )?begin (?:select raise ?\\( ?abort ?, ?'[^']*' ?\\) ?; ?)+end$`, "is"),
    (name, table) => `表「${table}」に、決まりに反する書き込みを断る仕組み「${name}」を足す`],
  [new RegExp(`^alter table ${NAME} add (?:column )?${NAME}`, "i"), (table, column) => `表「${table}」に、列「${column}」を足す`]
];
export function describeStatement(statement) {
  for (const [pattern, describe] of ALLOWED) {
    const match = statement.match(pattern);
    if (match) return describe(...match.slice(1));
  }
  return null;
}

// ---- 今の状態と比べて、計画を作る ----

const OWN_TABLES = /^(sqlite_|_cf_|d1_)/;
const objectsOf = (rows) => new Map(rows.filter(({ name }) => !OWN_TABLES.test(name)).map(({ name, type, sql }) => [name, { type, sql }]));
// 表の形を比べるときは、コメント・空白・大文字小文字の違いを無視する。
const shape = (sql) => splitStatements(sql ?? "").join(";").replace(/\s+/g, "").toLowerCase();

// 手元の空のデータベースに変更を順に入れ、できあがる形を調べる。書き間違いもここで見つかる。
function rehearse(migrations) {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  const after = [];
  const read = () => objectsOf(db.prepare("SELECT type, name, sql FROM sqlite_master").all());
  after.push(read());
  for (const { name, sql } of migrations) {
    try { for (const statement of splitStatements(sql)) db.exec(statement); }
    catch (error) { stop(`${name} は、手元で試すと失敗します：${error.message}`); }
    after.push(read());
  }
  db.close();
  return after; // after[n] は、n 番まで入れたあとの形
}

export function makePlan({ target, databaseId, rows, migrations = readMigrations(), markers = SCHEMA_MARKERS }) {
  if (migrations.length !== markers.length) stop("server/migrations/ のファイルの数と、server/src/schema.mjs の SCHEMA_MARKERS の数が違います。");
  const now = objectsOf(rows);
  const missing = markers.findIndex((name) => !now.has(name));
  const applied = missing < 0 ? markers.length : missing;
  const expected = rehearse(migrations);
  const absent = [...expected[applied].keys()].filter((name) => !now.has(name));
  if (absent.length) stop(`反映済みのはずの ${absent.join("、")} がありません。途中まで反映された可能性があるので、何もしません。`);
  const early = [...expected[migrations.length].keys()].filter((name) => !expected[applied].has(name) && now.has(name));
  if (early.length) stop(`まだ反映していないはずの ${early.join("、")} がすでにあります。途中まで反映された可能性があるので、何もしません。`);
  const different = [...expected[applied]].filter(([name, { sql }]) => shape(sql) !== shape(now.get(name).sql)).map(([name]) => name);

  const pending = migrations.slice(applied).map(({ name, sql }) => ({
    name,
    steps: splitStatements(sql).map((statement) => ({ statement, text: describeStatement(statement) }))
  }));
  const refused = pending.flatMap(({ name, steps }) => steps.filter(({ text }) => !text).map(({ statement }) => `${name}：${statement.slice(0, 120)}`));
  const code = createHash("sha256")
    .update(JSON.stringify([target, databaseId, applied, different, migrations.slice(applied)])).digest("hex").slice(0, 8);
  return { target, databaseId, applied, required: migrations.length, pending, refused, different, code };
}

export function planText(plan) {
  const lines = [`反映先：${DATABASES[plan.target]}`, `今の状態：${plan.applied}番まで反映済み（必要なのは${plan.required}番まで）`];
  if (plan.different.length) lines.push(`注意：${plan.different.join("、")} の形が、変更ファイルから作った形と違います。`);
  for (const { name, steps } of plan.pending) lines.push("", name, ...steps.map(({ text, statement }) => (text ? `  ・${text}` : `  ×受け付けない変更：${statement.slice(0, 120)}`)));
  if (!plan.pending.length) lines.push("", "足りない変更はありません。");
  return lines.join("\n");
}

// ---- Cloudflare とのやり取り ----

export function createClient({ token, fetch = globalThis.fetch }) {
  async function call(method, url, body) {
    let response, data;
    try {
      response = await fetch(API + url, {
        method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body && JSON.stringify(body)
      });
      data = await response.json();
    } catch (error) { stop(`Cloudflare と通信できませんでした（${error.cause?.code ?? error.name}）。`); }
    if (!response.ok || data?.success !== true) {
      stop(`Cloudflare が断りました（${response.status}）：${(data?.errors ?? []).map(({ message }) => message).join("、") || "理由なし"}`);
    }
    return data.result;
  }
  return {
    async open(name) {
      const found = [];
      for (const account of await call("GET", "/accounts")) {
        for (const database of await call("GET", `/accounts/${account.id}/d1/database?name=${encodeURIComponent(name)}`)) {
          if (database.name === name) found.push({ databaseId: database.uuid, base: `/accounts/${account.id}/d1/database/${database.uuid}` });
        }
      }
      if (found.length !== 1) stop(`データベース「${name}」が${found.length ? "2つ以上あります" : "見つかりません"}。`);
      const [{ databaseId, base }] = found;
      return {
        databaseId,
        schema: async () => (await call("POST", `${base}/query`, { sql: "SELECT type, name, sql FROM sqlite_master" }))[0].results,
        bookmark: async () => (await call("GET", `${base}/time_travel/bookmark`)).bookmark,
        // 1回にまとめて送る。途中で失敗したら、まとめて取り消される。
        batch: (statements) => call("POST", `${base}/query`, { batch: statements.map((sql) => ({ sql })) })
      };
    }
  };
}

// ---- 実行 ----

export async function run({ args, client, print = console.log, migrations = readMigrations(), markers = SCHEMA_MARKERS }) {
  const [target, option, approved, ...rest] = args;
  if (!Object.hasOwn(DATABASES, target ?? "") || rest.length || (option !== undefined && (option !== "--apply" || !approved))) {
    stop("使い方：node scripts/db-migrate/run.mjs test|production [--apply 承認番号]");
  }
  const read = async (name) => {
    const database = await client.open(DATABASES[name]);
    return { database, plan: makePlan({ target: name, databaseId: database.databaseId, rows: await database.schema(), migrations, markers }) };
  };
  const { database, plan } = await read(target);
  print(planText(plan));
  if (!plan.pending.length) return plan;
  if (plan.refused.length) stop("記録を消す・書き換えるおそれのある変更、または見分けられない変更が入っています。このコマンドでは反映しません。");
  if (target === "production" && (await read("test")).plan.pending.length) stop("先に、テスト用のデータベースへ反映してください。");
  if (option !== "--apply") {
    print(`\nまだ何も変えていません。反映するには、この内容の承認をもらってから次を実行します。\n  node scripts/db-migrate/run.mjs ${target} --apply ${plan.code}`);
    return plan;
  }
  if (approved !== plan.code) stop("承認番号が違います。承認のあとで、変更ファイルかデータベースが変わっています。もう一度内容を表示して、承認をもらってください。");

  const bookmark = await database.bookmark();
  if (!bookmark) stop("戻すための目印（bookmark）を取れませんでした。何も変えていません。");
  print(`\n反映する前の目印（7日以内なら、ここへ戻せる）：${bookmark}`);
  try {
    await database.batch(plan.pending.flatMap(({ steps }) => steps.map(({ statement }) => statement)));
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    stop(`${error.message}\n反映できたかどうかは、オプションなしでもう一度実行して確かめてください。`);
  }
  const after = (await read(target)).plan;
  if (after.pending.length) stop(`反映を送りましたが、${after.applied}番までしか入っていません。Kimi に伝えてください。`);
  print(`反映しました。${after.applied}番まで入っています。`);
  return after;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const token = process.env.CLOUDFLARE_API_TOKEN;
    if (!token) stop("環境変数 CLOUDFLARE_API_TOKEN がありません。用意のしかたは docs/master/platform/家庭アカウント基盤.md の「データベースの変更を反映する」にあります。");
    await run({ args: process.argv.slice(2), client: createClient({ token }) });
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    console.error(`\n止まりました：${error.message}`);
    process.exitCode = 1;
  }
}
