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
    view: { show: (people, { onPrevious, onNext }) => { s.visible = people; s.previous = onPrevious; s.next = onNext; s.shown.push(people.map((item) => item.nickname).join()); }, hide: () => { s.visible = null; } }
  });
  let app = create();
  s.wake = () => app.wake();
  s.report = (...ids) => app.report(ids);
  s.restart = () => { app = create(); s.visible = null; };
  // 1秒ごとの確認を、seconds 秒分まわす。
  s.run = async (userId, seconds = 1) => { for (let i = 0; i < seconds; i += 1) { app.tick(userId); await new Promise(setImmediate); s.time += 1000; } };
  return s;
}
const item = (nickname, day = 1) => ({ key: nickname + day, nickname, person: "Minato" });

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

test("トップ画面を開いたときだけ確かめ、いる間は出したまま。離れたら消え、見た分は二度と出ない", async () => {
  const s = setup();
  s.news = [item("はると"), item("ゆい")];
  await s.run(null, 100);
  assert.deepEqual([s.calls.length, s.shown.length], [0, 0]);
  await s.run("a", 600);
  assert.equal(s.calls.length, 1);
  assert.deepEqual(s.shown, ["はると,ゆい"]); // たまっていた2人は、まとめて出す
  s.news.push(item("めい")); // 開いている間に終わった子は、次に開いたときに出す
  await s.run("a", 600);
  assert.equal(s.shown.length, 1);
  await s.run(null, 1);
  assert.equal(s.visible, null);
  s.restart();
  await s.run("a", 100);
  assert.deepEqual([s.shown.at(-1), s.calls.length], ["めい", 2]);
  s.news = [item("はると", 2)]; // 次の日にまた終えた
  await s.run(null); await s.run("a", 2);
  assert.equal(s.shown.at(-1), "はると");
});

test("トップ画面のまま眠らせた端末を開いたら、もう一度確かめる。出していた帯は残し、続きを足す", async () => {
  const s = setup();
  s.news = [item("はると")];
  await s.run("a", 3);
  s.news.push(item("ゆい"));
  s.wake();
  await s.run("a", 100);
  assert.deepEqual([s.calls.length, s.visible[0].nickname], [2, "はると"]);
  s.next();
  assert.equal(s.visible[0].nickname, "ゆい");
});

test("通信できなかったときだけ、10秒後にもう一度試す", async () => {
  const s = setup();
  s.news = [item("はると")];
  s.fail = "offline";
  await s.run("a", 10);
  assert.equal(s.calls.length, 1);
  s.fail = null;
  await s.run("a", 60);
  assert.deepEqual([s.calls.length, s.shown], [2, ["はると"]]);
  s.fail = "user_suspended"; // サーバーが断ったときは、くり返さない
  await s.run(null); await s.run("a", 60);
  assert.equal(s.calls.length, 3);
});

test("子どもを替えたら、その子のお知らせをすぐに確かめる。前の子の分は出さない", async () => {
  const s = setup();
  s.news = [item("はると")];
  s.storage.setItem(KEY, "こわれた記録");
  await s.run("a", 1);
  s.news = [item("うみ")];
  await s.run("b", 2);
  assert.deepEqual(s.shown, ["うみ"]);
  assert.deepEqual(s.calls.map(([, path]) => path), ["users/a/friend-news", "users/b/friend-news"]);
  assert.deepEqual(s.state().b.seen, ["うみ1"]);
});

test("端末に保存できなくても止まらず、失敗を記録する。通信できなくても止まらない", async () => {
  const s = setup();
  s.fail = "offline";
  await s.run("a", 3);
  s.fail = null; s.full = true; s.news = [item("はると")];
  await s.run("a", 62);
  assert.deepEqual(s.shown, ["はると"]);
  assert.ok(s.failures > 0);
});

test("4人ずつに区切る", () => {
  assert.deepEqual(pagesOf([1, 2, 3, 4, 5]), [[1, 2, 3, 4], [5]]);
  assert.deepEqual(pagesOf([]), []);
});

test("矢印は続きがあるときだけ。押さずに離れたら、見ていない人だけ次に出る", async () => {
  const s = setup();
  s.news = ["1", "2", "3", "4"].map((name) => item(name));
  await s.run("a", 3);
  assert.equal(s.next, null);
  s.news.push(item("5"));
  s.wake();
  await s.run("a", 2);
  assert.deepEqual(s.visible.map((person) => person.nickname), ["1", "2", "3", "4"]);
  assert.ok(s.next);
  await s.run(null, 20);
  await s.run("a", 2);
  assert.equal(s.shown.at(-1), "5");
  assert.equal(s.next, null);
});

test("上向きの矢印で前のページに戻れる。最初は下だけ、真ん中は両方、最後は上だけ", async () => {
  const s = setup();
  s.news = Array.from({ length: 9 }, (_, index) => item(String(index + 1)));
  await s.run("a", 3);
  const now = () => [s.visible[0].nickname, Boolean(s.previous), Boolean(s.next)];
  assert.deepEqual(now(), ["1", false, true]);
  s.next(); assert.deepEqual(now(), ["5", true, true]);
  assert.equal(s.state().a.seen.length, 8);
  s.previous(); assert.deepEqual(now(), ["1", false, true]);
  s.next(); s.next(); assert.deepEqual(now(), ["9", true, false]);
  s.news.push(item("10")); // 前のページを見ている間に増えても、いちばん後ろに足す
  s.previous();
  s.wake();
  await s.run("a", 2);
  assert.deepEqual(now(), ["5", true, true]);
  s.next(); s.next(); assert.deepEqual(now(), ["10", true, false]);
  await s.run(null); await s.run("a", 100);
  assert.equal(s.visible, null);
});
