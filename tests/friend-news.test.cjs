// MQ-132：お友達のお知らせを、いつ送り、いつ確かめ、いつ出すか。時計は手で進める。
const test = require("node:test");
const assert = require("node:assert/strict");
const { createFriendNews, pagesOf } = require("../dist/scripts/friend-news.js");

const KEY = "mq-family:friend-news-v1";
function setup({ days = {} } = {}) {
  const map = new Map();
  const s = { time: 1_000_000, news: [], calls: [], shown: [], visible: null, fail: null, days, full: false, failures: 0 };
  s.storage = { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => { if (s.full) throw new Error("full"); map.set(key, value); } };
  s.state = () => JSON.parse(map.get(KEY) ?? '{"users":{}}').users;
  const create = () => createFriendNews({
    storage: s.storage, now: () => s.time, questClearDay: (id) => s.days[id] ?? null, recorder: { recordSaveFailure: () => { s.failures += 1; } },
    api: async (method, path, body) => { s.calls.push([method, path, body?.day]); if (s.fail) throw Object.assign(new Error(s.fail), { code: s.fail }); return { news: s.news }; },
    view: { show: (group, next) => { s.visible = group; s.next = next; s.shown.push(`${group.day}:${group.people.map((item) => item.nickname)}`); }, hide: () => { s.visible = null; } }
  });
  let app = create();
  s.report = (...ids) => app.report(ids);
  s.restart = () => { app = create(); s.visible = null; };
  // 1秒ごとの確認を、seconds 秒分まわす。
  s.run = async (userId, seconds = 1) => { for (let i = 0; i < seconds; i += 1) { app.tick(userId); await new Promise(setImmediate); s.time += 1000; } };
  return s;
}
const item = (nickname, day = "today") => ({ key: nickname + day, nickname, person: "Minato", day });

test("終わった日を1回だけ送る。通信できなければ、あとで送り直す", async () => {
  const s = setup({ days: { a: "2027-01-20", b: null } });
  s.fail = "offline";
  await s.report("a", "b");
  assert.deepEqual(s.state(), {});
  s.fail = null;
  await s.report("a", "b"); await s.report("a", "b");
  assert.deepEqual(s.calls, [["POST", "users/a/quest-clear", "2027-01-20"], ["POST", "users/a/quest-clear", "2027-01-20"]]);
  s.days.a = "2027-01-21";
  s.fail = "invalid_day"; // 端末の時計がずれているときは、くり返し送らない
  await s.report("a"); await s.report("a");
  assert.equal(s.calls.length, 3);
});

test("トップ画面でだけ出し、10秒で消え、同じお知らせは二度と出ない", async () => {
  const s = setup();
  s.news = [item("はると"), item("ゆい"), item("そうた", "yesterday")];
  await s.run(null, 100);
  assert.deepEqual([s.calls.length, s.shown.length], [0, 0]);
  await s.run("a", 2);
  assert.equal(s.visible.day, "today");
  await s.run("a", 5);
  s.next(); // 矢印を押すと、続けて、きのうの分
  assert.equal(s.next, null);
  await s.run("a", 9);
  assert.equal(s.visible.day, "yesterday");
  await s.run("a", 2);
  assert.equal(s.visible, null);
  assert.deepEqual(s.shown, ["today:はると,ゆい", "yesterday:そうた"]);
  await s.run("a", 200);
  assert.deepEqual([s.shown.length, s.visible], [2, null]);
  s.restart();
  await s.run("a", 5);
  assert.equal(s.shown.length, 2);
  s.news.push(item("めい"));
  await s.run("a", 60);
  assert.equal(s.shown.at(-1), "today:めい");
});

test("トップを離れたらすぐ消す。通信は約1分に1回で、行き来しても増えすぎない", async () => {
  const s = setup();
  s.news = [item("はると")];
  await s.run("a", 3);
  assert.ok(s.visible);
  await s.run(null);
  assert.equal(s.visible, null);
  await s.run("a", 1); await s.run(null, 1); await s.run("a", 1);
  assert.equal(s.calls.length, 1);
  await s.run(null, 10); await s.run("a", 1);
  assert.equal(s.calls.length, 2);
  await s.run("a", 600);
  assert.ok(s.calls.length <= 13);
});

test("子どもを替えたら、その子のお知らせをすぐに確かめる。前の子の分は出さない", async () => {
  const s = setup();
  s.news = [item("はると")];
  s.storage.setItem(KEY, "こわれた記録");
  await s.run("a", 1);
  s.news = [item("うみ")];
  await s.run("b", 2);
  assert.deepEqual(s.shown, ["today:うみ"]);
  assert.deepEqual(s.calls.map(([, path]) => path), ["users/a/friend-news", "users/b/friend-news"]);
  assert.deepEqual(s.state().b.seen, ["うみtoday"]);
});

test("端末に保存できなくても止まらず、失敗を記録する。通信できなくても止まらない", async () => {
  const s = setup();
  s.fail = "offline";
  await s.run("a", 3);
  s.fail = null; s.full = true; s.news = [item("はると")];
  await s.run("a", 62);
  assert.deepEqual(s.shown, ["today:はると"]);
  assert.ok(s.failures > 0);
});

test("4人ずつに区切り、きょうの分を先に出す", () => {
  const news = ["1", "2", "3", "4", "5"].map((name) => item(name)).concat(item("6", "yesterday"));
  assert.deepEqual(pagesOf(news).map(({ day, people }) => [day, people.map((person) => person.nickname).join("")]), [["today", "1234"], ["today", "5"], ["yesterday", "6"]]);
});

test("続きの矢印を押さなければ、10秒で消える。見ていない人だけ、あとでまた出る", async () => {
  const s = setup();
  s.news = ["1", "2", "3", "4", "5"].map((name) => item(name));
  await s.run("a", 12);
  assert.deepEqual([s.shown, s.visible], [["today:1,2,3,4"], null]);
  await s.run("a", 55);
  assert.deepEqual(s.shown, ["today:1,2,3,4", "today:5"]);
});
