// MQ-71 おうちクエストの決まりと保存。画面は tests/home-quest-browser.cjs。
const test = require("node:test");
const assert = require("node:assert/strict");
const quest = require("../dist/scripts/home-quest.js");
const lab = require("../dist/scripts/fusion-lab.js");
const { createProfileStorage } = require("../dist/scripts/profile-storage.js");

const D = "2027-01-02", Y = "2027-01-01", N = "2027-01-03";
const EMPTY = { on:true, quests:[] }; // オンで、見本の5つを全部消した子
const add = (saved, input = {}, today = D) => {
  const state = saved ?? EMPTY;
  const result = quest.saveQuest(state, { title:"クエスト", ...input }, today, "q" + (quest.normalize(state).quests.length + 1));
  assert.equal(result.error, undefined);
  return result.state;
};
const statuses = (state, date, today = date) => quest.view(state, date, today).map((item) => item.status);

test("くり返し：毎日・曜日・毎月。ない日は末日、翌月は元の日に戻る", () => {
  assert.ok(quest.repeatsOn({ type:"daily" }, D));
  const weekdays = { type:"weekly", days:[1, 2, 3, 4, 5] };
  assert.equal(quest.repeatsOn(weekdays, Y), true);  // 金
  assert.equal(quest.repeatsOn(weekdays, D), false); // 土
  const on = (day) => ["2027-01-31", "2027-02-27", "2027-02-28", "2027-03-28", "2027-03-31", "2027-04-30", "2028-02-28", "2028-02-29"].filter((date) => quest.repeatsOn({ type:"monthly", day }, date));
  assert.deepEqual(on(31), ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30", "2028-02-29"]);
  assert.deepEqual(on("last"), on(31));
  assert.deepEqual(on(28), ["2027-02-28", "2027-03-28", "2028-02-28"]);
});

test("始める日より前と、停止中は出ない", () => {
  let state = add(null, { startDate:N });
  assert.deepEqual(statuses(state, D), []);
  assert.deepEqual(statuses(state, N), ["open"]);
  state = quest.setEnabled(state, "q1", false, D).state;
  assert.deepEqual(statuses(state, N), []);
});

test("有効なクエストは20件まで。停止中は数えず、停止すれば再開できる", () => {
  let state = null;
  for (let i = 0; i < 20; i += 1) state = add(state);
  assert.match(quest.saveQuest(state, { title:"21" }, D, "q21").error, /20件/);
  state = quest.setEnabled(state, "q1", false, D).state;
  state = add(state);
  assert.match(quest.setEnabled(state, "q1", true, D).error, /20件/);
  state = quest.setEnabled(state, "q2", false, D).state;
  assert.equal(quest.setEnabled(state, "q1", true, D).error, undefined);
  assert.equal(quest.saveQuest(state, { id:"q3", title:"なおす" }, D).error, undefined);
});

test("登録の内容がおかしいときは、保存せずに理由を返す", () => {
  for (const input of [{ title:"  " }, { title:"あ".repeat(21) }, { title:"a", memo:"あ".repeat(61) }, { title:"a", repeat:{ type:"weekly", days:[] } }, { title:"a", repeat:{ type:"monthly", day:32 } }, { title:"a", startDate:"2027-13-40" }]) {
    const result = quest.saveQuest(EMPTY, input, D, "q1");
    assert.ok(result.error, JSON.stringify(input));
    assert.equal(result.state.quests.length, 0);
  }
});

test("確認ありは確認待ち、確認なしはすぐクリア。2回押しても1回分", () => {
  let state = add(null);
  let result = quest.report(state, "q1", D, 1);
  assert.deepEqual([result.changed, statuses(result.state, D)], [true, ["reported"]]);
  assert.equal(quest.report(result.state, "q1", D, 2).changed, false);
  state = quest.setApproval(state, false).state;
  result = quest.report(state, "q1", D, 1);
  assert.deepEqual([result.changed, statuses(result.state, D)], [true, ["cleared"]]);
  assert.equal(quest.report(result.state, "q1", D, 2).changed, false);
});

test("確認の設定を変えても、報告ずみの分は承認できる", () => {
  let state = quest.report(add(null), "q1", D, 1).state;
  state = quest.setApproval(state, false).state;
  const result = quest.decide(state, { date:D, ids:["q1"], action:"clear", today:D, now:2 });
  assert.deepEqual([result.count, statuses(result.state, D)], [1, ["cleared"]]);
});

test("保護者：まとめてクリア、代わりにクリア、差し戻し、対象外と取り消し。クリアは取り消せない", () => {
  let state = add(add(add(null)));
  state = quest.report(state, "q1", D, 1).state;
  const act = (ids, action) => { const result = quest.decide(state, { date:D, ids, action, today:D, now:9 }); state = result.state; return result; };
  assert.equal(act(["q1"], "sendBack").count, 1);
  assert.deepEqual(statuses(state, D), ["open", "open", "open"]);
  state = quest.report(state, "q1", D, 1).state;
  act(["q1", "q3"], "exclude");
  assert.deepEqual(statuses(state, D), ["excluded", "open", "excluded"]);
  act(["q1", "q3"], "include");
  assert.deepEqual(statuses(state, D), ["reported", "open", "open"]); // 直前の状態に戻る
  assert.deepEqual([act(["q1", "q2", "q2"], "clear").count, act(["q1", "q2"], "clear").count], [2, 0]);
  for (const action of ["exclude", "include", "sendBack"]) assert.equal(act(["q1"], action).count, 0);
});

test("承認は翌日の終わりまで。昨日の一覧は、今日の編集で変わらない", () => {
  let state = add(add(null, {}, Y), {}, Y);
  state = quest.report(state, "q1", Y, 1).state;
  state = quest.removeQuest(state, "q2", D).state;
  state = quest.saveQuest(state, { id:"q1", title:"あたらしい名前" }, D).state;
  state = add(state, { startDate:Y });
  assert.deepEqual(quest.view(state, Y, D).map((item) => item.title), ["クエスト", "クエスト"]); // 当時の名前
  assert.equal(quest.decide(state, { date:Y, ids:["q1"], action:"clear", today:D, now:2 }).count, 1);
  assert.equal(quest.decide(state, { date:Y, ids:["q1"], action:"clear", today:N, now:2 }).count, 0);
  assert.equal(quest.view(state, Y, N)[0].status, "reported"); // 記録は残る
});

test("過ぎた日の名前・マーク・メモは、あとの編集で変わらない。今日は新しい内容になる", () => {
  let state = add(add(null, { title:"くもん", icon:"✏️", memo:"2まい", startDate:Y }, Y), { startDate:Y }, Y);
  state = quest.report(state, "q2", Y, 1).state;
  state = quest.saveQuest(state, { id:"q1", title:"ピアノ", icon:"🎹", startDate:Y }, D).state;
  state = quest.saveQuest(state, { id:"q1", title:"たいそう", icon:"💪", startDate:Y }, D).state;
  const shown = (date, today) => { const { icon, title, memo } = quest.view(state, date, today)[0]; return [icon, title, memo]; };
  assert.deepEqual(shown(Y, D), ["✏️", "くもん", "2まい"]);
  assert.deepEqual(shown(D, D), ["💪", "たいそう", ""]);
  state = quest.decide(state, { date:Y, ids:["q1"], action:"clear", today:D, now:2 }).state;
  assert.equal(state.days[Y].records.q1.title, "くもん");
  state = quest.report(state, "q2", D, 3).state;
  state = quest.saveQuest(state, { id:"q1", title:"おてつだい", startDate:Y }, N).state;
  assert.deepEqual([shown(Y, N)[1], shown(D, N)[1], shown(N, N)[1]], ["くもん", "たいそう", "おてつだい"]);
  assert.equal(state.quests[0].history.length, 2);
});

test("報告したあとで停止・削除しても、その日の記録と報酬は残る", () => {
  let state = quest.report(add(null), "q1", D, 1).state;
  state = quest.removeQuest(state, "q1", D).state;
  assert.deepEqual(statuses(state, D), ["reported"]);
  assert.equal(quest.decide(state, { date:D, ids:["q1"], action:"clear", today:D, now:2 }).count, 1);
  assert.deepEqual(statuses(state, N), []);
});

test("並び替え", () => {
  let state = add(add(add(null)));
  state = quest.removeQuest(state, "q2", D).state;
  state = add(add(state));
  const order = (value) => quest.listQuests(value).map((item) => item.id).join(), moved = (id, to) => order(quest.moveQuest(state, id, to, D).state);
  assert.equal(order(state), "q1,q3,q4,q5");
  assert.deepEqual([moved("q5", 0), moved("q1", 2), moved("q3", 3), moved("q3", 1)], ["q5,q1,q3,q4", "q3,q4,q1,q5", "q1,q4,q5,q3", "q1,q3,q4,q5"]);
  assert.deepEqual([moved("q1", -1), moved("q5", 4), moved("q2", 0)], Array(3).fill("q1,q3,q4,q5")); // 端の外と、消したものは動かない
});

test("はじめの状態：見本の5つが登録ずみで、オフ。オンにした日から出て、昨日の分は「まだ」と数えない", () => {
  assert.deepEqual(quest.listQuests(null).map((item) => item.title), ["あさ7じまでに おきる", "あさごはんを 15ふんで たべる", "はみがき", "プリント", "ピアノの れんしゅう"]);
  assert.deepEqual([statuses(null, D), quest.normalize(null).on, quest.gift(null, D)], [[], false, null]);
  assert.equal(quest.report(null, "d1", D, 1).changed, false);
  let state = quest.setOn(null, true, D).state;
  assert.deepEqual([statuses(state, D).length, statuses(state, Y, D)], [5, []]);
  for (const { id } of quest.listQuests(state)) state = quest.report(state, id, D, 1).state;
  assert.equal(quest.gift(state, N).amount, 30);
  // 全部消した子に、見本がもどってこない
  for (const { id } of quest.listQuests(state)) state = quest.removeQuest(state, id, N).state;
  assert.equal(quest.listQuests(state).length, 0);
});

test("オフにすると新しく出ず、昨日までの記録とごほうび、登録は残る。またオンにできる", () => {
  let state = quest.report(add(add(null, {}, Y), {}, Y), "q1", Y, 1).state;
  state = quest.setOn(state, false, D).state;
  assert.deepEqual([statuses(state, D), statuses(state, Y, D), quest.gift(state, D).amount], [[], ["reported", "open"], 5]);
  assert.deepEqual(quest.claim(state, lights(1, Y), D, lab).light.to, 2); // クリスタルも止めない
  state = quest.setOn(state, true, "2027-01-05").state;
  assert.deepEqual([statuses(state, "2027-01-04", "2027-01-05"), statuses(state, "2027-01-05").length], [[], 2]);
});

const done = (count, total) => { let state = null; for (let i = 0; i < total; i += 1) state = add(state, {}, Y); for (let i = 1; i <= count; i += 1) state = quest.report(state, "q" + i, Y, i).state; return state; };
test("朝のごほうび：できた割合で最大20、全部できたらボーナス10。1つにつき10まで", () => {
  const amount = (count, total) => quest.gift(done(count, total), D)?.amount ?? 0;
  assert.deepEqual([[1, 1], [1, 2], [2, 2], [3, 3], [3, 5], [5, 5], [1, 20], [20, 20], [0, 3]].map(([a, b]) => amount(a, b)), [10, 5, 20, 30, 12, 30, 1, 30, 0]);
  const parts = (count, total) => { const { amount, bonus, all } = quest.gift(done(count, total), D); return [amount - bonus, bonus, all]; };
  assert.deepEqual([parts(1, 1), parts(2, 2), parts(5, 5), parts(4, 5)], [[0, 10, true], [10, 10, true], [20, 10, true], [16, 0, false]]);
});
test("朝のごほうび：当日は出ない。確認がまだでも次の日に出て、1回だけ。開かなかった日の分も残る", () => {
  let state = done(3, 5);
  assert.equal(quest.gift(state, Y), null);
  const gift = quest.gift(state, "2027-01-20");
  assert.deepEqual([gift.amount, gift.items.length], [12, 3]);
  state = quest.give(state, gift);
  assert.equal(quest.gift(state, "2027-01-20"), null);
  assert.equal(quest.give(state, gift), null); // 別の画面で先に受け取った
});
test("朝のごほうび：差し戻しは除く。対象外は割合に入れない。渡したあとの追加は差だけ、取り上げはしない", () => {
  const act = (state, ids, action) => quest.decide(state, { date:Y, ids, action, today:D, now:9 }).state;
  assert.equal(quest.gift(act(done(3, 5), ["q1"], "sendBack"), D).amount, 8);
  assert.equal(quest.gift(act(done(3, 5), ["q4", "q5"], "exclude"), D).amount, 30);
  let state = done(3, 5);
  state = quest.give(state, quest.gift(state, D));
  assert.equal(quest.gift(act(state, ["q1"], "sendBack"), D), null);
  const more = quest.gift(act(state, ["q4"], "clear"), D);
  assert.deepEqual([more.amount, more.items.length], [4, 1]);
  const rest = quest.gift(act(state, ["q4", "q5"], "clear"), D); // 残りがそろえばボーナスも入る。見せるのは2つだけなので「ぜんぶ」とは書かない
  assert.deepEqual([rest.amount, rest.bonus, rest.all], [18, 10, false]);
});
test("朝のごほうび：3台の候補は、同じ日なら変わらず、日が変われば変わる", () => {
  const all = Array.from({ length:20 }, (_, index) => index), three = (day) => quest.shuffled(all, day + "|p").slice(0, 3).join();
  assert.equal(three(D), three(D));
  const days = Array.from({ length:60 }, (_, i) => three("day" + i));
  assert.ok(new Set(days).size > 50);
  assert.equal(new Set(days.flatMap((text) => text.split(","))).size, 20); // 出ない車がない
});

const lights = (count, last) => ({ invited:true, lights:count, lastLightDate:last });
test("クリスタル：登録がない日と、全部報告ずみ・対象外の日は、これまでどおり光る", () => {
  assert.deepEqual(quest.claim(null, lights(1, Y), D, lab).light, lab.light(lights(1, Y), D));
  let state = add(add(null));
  state = quest.report(state, "q1", D, 1).state;
  state = quest.decide(state, { date:D, ids:["q2"], action:"exclude", today:D, now:1 }).state;
  assert.equal(quest.claim(state, lights(1, Y), D, lab).light.to, 2);
});
test("クリスタル：おうちクエストが残っていれば待ち、全部そろった時に光る（1回だけ）", () => {
  const before = lights(1, Y), claimed = quest.claim(add(null), before, D, lab);
  assert.equal(claimed.light, null);
  assert.equal(quest.settle(claimed.state, before, D, D, lab).light, null);
  const state = quest.report(claimed.state, "q1", D, 1).state, settled = quest.settle(state, before, D, D, lab);
  assert.deepEqual([settled.light, settled.lab], [{ from:1, to:2 }, lights(2, D)]);
  assert.equal(quest.settle(settled.state, settled.lab, D, D, lab).light, null);
  // 光ったあとの差し戻しでは、取り消さない
  const back = quest.decide(settled.state, { date:D, ids:["q1"], action:"sendBack", today:D, now:2 }).state;
  assert.equal(quest.settle(back, settled.lab, D, D, lab).lab, null);
});
test("クリスタル：連続が切れたあとでも、新しい1個目が光る", () => {
  const old = { invited:true, lights:3, lastLightDate:"2026-12-30" };
  const claimed = quest.claim(add(null), old, D, lab), state = quest.report(claimed.state, "q1", D, 1).state;
  const settled = quest.settle(state, old, D, D, lab);
  assert.deepEqual([settled.light, settled.lab], [{ from:0, to:1 }, { invited:true, lights:1, lastLightDate:D }]);
});

test("クリスタル：昨日の分が翌日そろえば、途切れずにつながる", () => {
  const start = lights(2, "2026-12-31");
  let state = quest.claim(add(null, {}, Y), start, Y, lab).state;
  state = quest.report(state, "q1", D, 1).state;
  const todayClaim = quest.claim(state, start, D, lab);
  assert.equal(todayClaim.light.to, 1); // いったん1つ目から
  state = quest.decide(state, { date:Y, ids:["q1"], action:"clear", today:D, now:2 }).state;
  assert.deepEqual(quest.settle(state, todayClaim.light.state, Y, D, lab).lab, lights(4, D));
  // 今日の分もまだ待っているとき
  let waiting = quest.claim(add(null, {}, Y), start, Y, lab).state;
  waiting = quest.claim(waiting, start, D, lab).state;
  waiting = quest.decide(waiting, { date:Y, ids:["q1"], action:"exclude", today:D, now:2 }).state;
  const first = quest.settle(waiting, start, Y, D, lab);
  waiting = quest.report(first.state, "q1", D, 3).state;
  assert.deepEqual(quest.settle(waiting, first.lab, D, D, lab).lab, lights(4, D));
});

function newStore() {
  const data = new Map(), storage = { getItem:(key) => data.get(key) ?? null, setItem:(key, value) => data.set(key, value), removeItem:(key) => data.delete(key) };
  const store = createProfileStorage(storage, { randomUUID:() => "id" + data.size + Math.random() });
  return { store, storage, data };
}
test("保存：失敗したら変わらず、やり直せる。ほかの子には影響しない", () => {
  const { store, storage } = newStore(), id = store.createProfile("テスト").profileId, other = store.createProfile("べつの子").profileId;
  store.setActiveProfile(id);
  const clean = JSON.stringify(store.listProfiles().find((profile) => profile.profileId === other));
  assert.equal(store.getHomeQuests(), null);
  store.updateHomeQuests(id, (saved) => ({ state:add(saved) }));
  store.updateHomeQuests(id, (saved) => quest.report(saved, "q1", D, 1));
  const clear = (saved) => quest.decide(saved, { date:D, ids:["q1"], action:"clear", today:D, now:2 });
  const write = storage.setItem;
  storage.setItem = () => { throw new Error("full"); };
  assert.throws(() => store.updateHomeQuests(id, clear));
  storage.setItem = write;
  assert.deepEqual(statuses(store.getHomeQuests(), D), ["reported"]);
  store.updateHomeQuests(id, clear);
  store.updateHomeQuests(id, clear);
  assert.deepEqual(statuses(store.getHomeQuests(), D), ["cleared"]);
  assert.equal(JSON.stringify(store.listProfiles().find((profile) => profile.profileId === other)), clean);
  // ほかの保存をしても、おうちクエストの記録は残る
  store.setDailyMission({ date:D, completedCounts:{ normal:1 } });
  assert.deepEqual(statuses(store.getHomeQuests(), D), ["cleared"]);
});
test("保存：使っていない子の保存には、項目を足さない", () => {
  const { store } = newStore();
  store.createProfile("テスト");
  assert.equal("homeQuests" in store.getActiveProfile().progress, false);
});

test("保存：QAモードの間は控えだけを読み書きし、本当の記録とほかの子の記録は変わらない", () => {
  const { store } = newStore(), id = store.createProfile("テスト").profileId, other = store.createProfile("べつの子").profileId;
  store.setActiveProfile(id);
  for (const profileId of [id, other]) store.updateHomeQuests(profileId, (saved) => ({ state:add(saved) }));
  const real = JSON.stringify(store.listProfiles());
  store.setActiveQaState({ qaEnabled:true });
  assert.equal(store.getHomeQuests(), null);
  for (const profileId of [id, other]) store.updateHomeQuests(profileId, (saved, lab) => { assert.equal(lab, null); return { state:add(add(saved)), fusionLab:{ lights:1 } }; });
  assert.deepEqual([id, other].map((profileId) => quest.listQuests(store.getHomeQuests(profileId)).length), [2, 2]);
  assert.equal(JSON.stringify(store.listProfiles()), real);
  store.setActiveQaState({});
  assert.equal(quest.listQuests(store.getHomeQuests()).length, 1);
});
