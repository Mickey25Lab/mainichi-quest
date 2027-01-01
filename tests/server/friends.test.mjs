// MQ-132：お友達のお知らせ。だれに届き、何が見えるかを、本物のAPIで確かめる。
import test from "node:test";
import assert from "node:assert/strict";
import { createTestDb } from "./d1.mjs";
import { createStore } from "../../server/src/store.mjs";
import { handleApi } from "../../server/src/api.mjs";

const ORIGIN = "https://app.example";

async function setup() {
  const db = createTestDb();
  const clock = { now: Date.parse("2027-01-20T09:00:00Z") }; // 日本時間 1/20 18:00
  const options = { now: () => clock.now };
  const operator = createStore(db, options).forOperator("test");
  const send = (cookie) => async (method, path, body, headers = {}) => {
    const response = await handleApi(new Request(`${ORIGIN}/api/v1/${path}`, {
      method, headers: { origin: ORIGIN, "content-type": "application/json", ...(cookie ? { cookie } : {}), ...headers }, body: body && JSON.stringify(body)
    }), { DB: db }, options);
    return { status: response.status, body: await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0] };
  };
  const family = async (label, ...children) => {
    const account = await operator.createAccount({ label, userLimit: 3 });
    const call = send((await send()("POST", "session", await operator.createInvite(account.id))).cookie);
    const ids = [];
    for (const [nickname, gender = "boy"] of children) ids.push((await call("POST", "users", { nickname, gender, birthYear: 2020, birthMonth: 4 })).body.user.id);
    return { account, call, ids, clear: (i, day = "2027-01-20") => call("POST", `users/${ids[i]}/quest-clear`, { day }),
      news: async (i) => (await call("GET", `users/${ids[i]}/friend-news`)).body.news };
  };
  return { db, clock, operator, send, family };
}
const names = (news) => news.map((item) => item.nickname).sort();

test("家庭どうしは1人目だけ、家庭の中は全員がつながる", async () => {
  const { family } = await setup();
  const a = await family("A", ["あに"], ["おとうと"]);
  const b = await family("B", ["ともだち"], ["ともだちの妹", "girl"]);
  for (const [home, i] of [[a, 0], [a, 1], [b, 0], [b, 1]]) assert.equal((await home.clear(i)).status, 200);
  assert.deepEqual(names(await a.news(0)), ["おとうと", "ともだち"].sort());
  assert.deepEqual(names(await a.news(1)), ["あに"]);
  assert.deepEqual(names(await b.news(0)), ["あに", "ともだちの妹"].sort());
  assert.deepEqual(names(await b.news(1)), ["ともだち"]);
});

test("渡すのは、ニックネーム、人物、目印だけ。IDは含まない", async () => {
  const { family } = await setup();
  const a = await family("A", ["あ"]), b = await family("B", ["い", "girl"]), c = await family("C", ["う", "no_answer"]);
  await a.clear(0); await b.clear(0);
  const news = await c.news(0);
  assert.deepEqual(news.map(({ key, ...rest }) => rest).sort((x, y) => x.nickname < y.nickname ? -1 : 1),
    [{ nickname: "あ", person: "Minato" }, { nickname: "い", person: "Sumire" }]);
  for (const item of news) assert.match(item.key, /^[0-9a-f]{16}$/);
  const text = JSON.stringify(news);
  for (const secret of [a.ids[0], b.ids[0], a.account.id, b.account.id, "2020"]) assert.ok(!text.includes(secret));
  // 目印は、見る子ごとに違う。
  assert.notEqual((await b.news(0))[0].key, news.find((item) => item.nickname === "あ").key);
});

test("終わった日は日本時間で数え、翌日までは出て、その次の日には出ない。古い記録は残さない", async () => {
  const { db, clock, family } = await setup();
  const a = await family("A", ["あ"]), b = await family("B", ["い"]);
  clock.now = Date.parse("2027-01-20T14:59:00Z"); // 日本時間 1/20 23:59
  await a.clear(0); await a.clear(0); // 送り直しても1件
  assert.deepEqual((await b.news(0)).map((item) => item.nickname), ["あ"]);
  clock.now += 2 * 60_000; // 1/21 0:01
  assert.deepEqual((await b.news(0)).map((item) => item.nickname), ["あ"]);
  assert.equal((await a.clear(0)).status, 200); // 日付が変わる前の分が、遅れて届いた
  clock.now += 86_400_000;
  assert.deepEqual(await b.news(0), []);
  assert.deepEqual((await a.clear(0)).body, { error: "invalid_day" });
  await b.clear(0, "2027-01-22");
  assert.deepEqual(db.sqlite.prepare("SELECT day FROM quest_clears").all().map((row) => row.day), ["2027-01-22"]);
});

test("同じ子の2日分は1件にまとめる。きのうの分を見た後でも、きょうの分は新しいお知らせになる", async () => {
  const { clock, family } = await setup();
  const a = await family("A", ["あ"]), b = await family("B", ["い"]), c = await family("C", ["う"]);
  await a.clear(0);
  const [first] = await b.news(0);
  clock.now += 86_400_000;
  await c.clear(0, "2027-01-21");
  clock.now += 60_000;
  await a.clear(0, "2027-01-21");
  const news = await b.news(0);
  assert.deepEqual(news.map((item) => item.nickname), ["あ", "う"]); // 新しい順
  assert.notEqual(news[0].key, first.key);
});

test("おかしな日付、ほかの家庭の子、ログインなし、別のサイトからは受け付けない", async () => {
  const { db, send, family } = await setup();
  const a = await family("A", ["あ"]), b = await family("B", ["い"]);
  for (const day of [undefined, null, 20270120, "2027-01-21", "2027-01-18", "x"]) assert.equal((await a.clear(0, day ?? null)).status, 400);
  assert.equal((await a.call("POST", `users/${b.ids[0]}/quest-clear`, { day: "2027-01-20" })).status, 404);
  assert.equal((await a.call("GET", `users/${b.ids[0]}/friend-news`)).status, 404);
  assert.equal((await send()("GET", `users/${a.ids[0]}/friend-news`)).status, 401);
  assert.equal((await a.call("POST", `users/${a.ids[0]}/quest-clear`, { day: "2027-01-20" }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await a.call("DELETE", `users/${a.ids[0]}/friend-news`)).status, 404);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM quest_clears").get().n, 0);
});

test("利用停止の家庭・お子さまは、出ないし、見られない。再開すると戻る", async () => {
  const { operator, family } = await setup();
  const a = await family("A", ["あ"], ["あの弟"]), b = await family("B", ["い"]);
  await a.clear(0); await a.clear(1); await b.clear(0);
  await operator.setAccountStatus(a.account.id, "suspended");
  assert.deepEqual(await b.news(0), []);
  assert.equal((await a.call("GET", `users/${a.ids[0]}/friend-news`)).status, 403);
  await operator.setAccountStatus(a.account.id, "active");
  assert.deepEqual(names(await b.news(0)), ["あ"]);
  await operator.setUserStatus(a.account.id, a.ids[0], "suspended");
  assert.deepEqual(await b.news(0), []);
  assert.equal((await a.clear(0)).status, 403);
  assert.deepEqual(await a.news(1), []);
});

test("別の端末に移った子を、古い端末から終わったことにできない", async () => {
  const { send, family } = await setup();
  const a = await family("A", ["あ"], ["い"]);
  const { code } = (await a.call("POST", "device-codes")).body;
  const second = send((await send()("POST", "session", { code })).cookie);
  assert.equal((await second("POST", `users/${a.ids[0]}/device`)).status, 200);
  assert.deepEqual((await a.clear(0)).body, { error: "moved" });
  assert.equal((await second("POST", `users/${a.ids[0]}/quest-clear`, { day: "2027-01-20" })).status, 200);
});

test("ニックネームは全角6文字・半角12文字まで。前からある長い名前は、そのままなら保存できる", async () => {
  const { db, family } = await setup();
  const a = await family("A", ["あ"]);
  const rename = async (nickname) => (await a.call("PATCH", `users/${a.ids[0]}`, { nickname, gender: "girl" })).status;
  for (const nickname of ["クリスティナ", "Christopher1", "ｱｲｳｴｵｶｷｸｹｺｻｼ", "みなとMinato"]) assert.equal(await rename(nickname), 200, nickname);
  assert.equal(await rename("みなとMinato1"), 400);
  const long = "あいうえおかきくけこ";
  db.sqlite.prepare("UPDATE users SET nickname = ?").run(long);
  assert.equal(await rename(long), 200);
  assert.equal(await rename(`${long}さ`), 400);
});
