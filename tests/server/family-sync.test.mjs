// 2台の端末と本物のサーバー処理をつなぎ、記録が消えないことを確かめる。
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createTestDb } from "./d1.mjs";
import { createStore as createServer } from "../../server/src/store.mjs";
const require = createRequire(import.meta.url);
const { createProfileStorage } = require("../../dist/scripts/profile-storage.js");
const { createFamilySync } = require("../../dist/scripts/family-sync.js");

const always = () => true;
const progress = (n) => Array.from({ length: 20 }, (_, i) => ({ discovered: i < n, friendship: i < n ? 5 : 0, friendly: i < n, stage: 1, energy: 0, masterMedal: false }));

async function setup() {
  const db = createTestDb();
  const { family, saves, forOperator } = createServer(db);
  const account = await forOperator("t").createAccount({ label: "A", userLimit: 3 });
  const user = await family.addUser(account.id, { nickname: "そら", gender: "girl", birthYear: 2020, birthMonth: 4 });
  function device() {
    const map = new Map();
    const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
    const store = createProfileStorage(storage);
    const links = {};
    const d = { map, storage, store, links, offline: false, loseResponse: false, calls: [] };
    d.sync = createFamilySync({
      storage, createStore: createProfileStorage, readLinks: () => links,
      async api(method, path, body) {
        d.calls.push(method);
        if (d.offline) throw Object.assign(new Error("offline"), { code: "offline" });
        const [, id, kind] = path.split("/");
        let save;
        try {
          save = method === "PUT" ? await saves.putSave(account.id, id, JSON.parse(JSON.stringify(body))) : await saves.getSave(account.id, id);
        } catch (error) { throw Object.assign(new Error(error.code), { code: error.code }); }
        assert.equal(kind, "save");
        if (method === "PUT" && d.loseResponse) { d.loseResponse = false; throw Object.assign(new Error("offline"), { code: "offline" }); }
        await d.beforeReply?.();
        return { save };
      }
    });
    d.join = () => d.sync.join(user.id, "そら", (name, target) => target.createProfile(name, { initialModeIds: ["counting1"] }), (id) => { links[user.id] = id; });
    d.play = (n) => {
      store.setActiveProfile(links[user.id]);
      store.initializePointLedger(store.getRewardProgress() ?? progress(0));
      store.commitRewardProgressWithPoints(progress(n));
    };
    d.go = (options = { canReceive: always }) => d.sync.sync(user.id, options);
    d.points = () => store.listProfiles().find((p) => p.profileId === links[user.id])?.pointLedger?.total ?? 0;
    d.status = () => d.sync.status(user.id);
    return d;
  }
  const cloud = () => saves.getSave(account.id, user.id);
  return { device, cloud, user, account, saves, db };
}

test("2台目は続きから始まり、交代で遊んでも食い違わない", async () => {
  const { device, cloud } = await setup();
  const [a, b] = [device(), device()];
  await a.join();
  a.play(2);
  a.storage.setItem(`mq.dolch-test.v1.${Object.values(a.links)[0]}.part2`, JSON.stringify({ version: 1, runs: [{ english: 9 }], words: {} }));
  a.storage.setItem("maique:vehicle-requests-v1", JSON.stringify([{ profileId: Object.values(a.links)[0], date: "2026-12-28", selected: ["x"] }, { profileId: "other", date: "2026-12-28" }]));
  assert.equal(await a.go(), "saved");
  await b.join();
  assert.deepEqual(b.links, a.links);
  assert.equal(b.points(), a.points());
  assert.ok(b.points() > 0);
  assert.equal(b.store.listProfiles()[0].displayName, "そら");
  assert.equal(JSON.parse(b.storage.getItem(`mq.dolch-test.v1.${Object.values(a.links)[0]}.part2`)).runs[0].english, 9);
  assert.equal(JSON.parse(b.storage.getItem("maique:vehicle-requests-v1")).length, 1);
  assert.equal(await b.go(), "current");
  b.play(4);
  assert.equal(await b.go(), "saved");
  assert.equal(await a.go(), "received");
  assert.equal(a.points(), b.points());
  assert.equal(await a.go(), "current");
  assert.equal(JSON.parse(a.storage.getItem("maique:vehicle-requests-v1")).length, 2, "ほかの子の希望は残る");
  assert.equal("displayName" in (await cloud()).profile, false);
});

test("2台が同時に登録しても、同じ1つの記録になる", async () => {
  const { device } = await setup();
  const [a, b] = [device(), device()];
  await Promise.all([a.join(), b.join()]);
  assert.deepEqual(a.links, b.links);
  assert.equal(a.store.listProfiles().length, 1);
  assert.equal(b.store.listProfiles().length, 1);
});

test("アプリを開いただけ、日付が変わっただけでは、変わったとみなさない", async () => {
  const { device, user } = await setup();
  const a = device();
  await a.join();
  a.play(1);
  a.store.setDailyMission({ date: "2026-12-27", completedCounts: { counting1: 1 } });
  await a.go();
  a.store.setRecentVehicles([1, 2, 3]);
  a.store.setLevelAcknowledged(1);
  a.store.setOpeningMovieLastPlayedJst("2026-12-28");
  a.store.setDailyMission({ date: "2026-12-28", completedCounts: {} });
  assert.equal(a.sync.hasChanges(user.id), false);
  a.store.setDailyMission({ date: "2026-12-28", completedCounts: { counting1: 1 } });
  assert.equal(a.sync.hasChanges(user.id), true);
});

test("通信できない間の記録は端末に残り、つながったら保存する", async () => {
  const { device, cloud } = await setup();
  const a = device();
  await a.join();
  a.play(1);
  a.offline = true;
  await assert.rejects(a.go(), { code: "offline" });
  a.play(3);
  const points = a.points();
  a.offline = false;
  assert.equal(await a.go(), "saved");
  assert.equal((await cloud()).points, points);
});

test("保存の返事だけが届かなくても、自分の記録どうしで食い違わない", async () => {
  const { device, cloud } = await setup();
  const a = device();
  await a.join();
  a.play(1);
  a.loseResponse = true;
  await assert.rejects(a.go(), { code: "offline" });
  a.play(2);
  a.loseResponse = true;
  await assert.rejects(a.go(), { code: "offline" }).catch(() => {});
  a.play(3);
  assert.equal(await a.go(), "saved");
  assert.equal(a.status().conflict, null);
  assert.equal((await cloud()).points, a.points());
});

for (const choice of ["keepLocal", "keepCloud"]) {
  test(`両方で遊んだときは止まり、選ばなかった記録も残る（${choice}）`, async () => {
    const { device, cloud, user, account, saves } = await setup();
    const [a, b] = [device(), device()];
    await a.join();
    await b.join();
    a.play(5);
    await a.go();
    b.play(2);
    const [pointsA, pointsB] = [a.points(), b.points()];
    assert.equal(await b.go(), "conflict");
    assert.equal(b.points(), pointsB, "端末の記録は変わらない");
    assert.equal((await cloud()).points, pointsA, "クラウドの記録も変わらない");
    assert.equal(await b.go(), "conflict", "選ぶまで送らない");
    assert.equal(b.status().conflict.points, pointsA);
    await b.sync[choice](user.id);
    const expected = choice === "keepLocal" ? pointsB : pointsA;
    assert.equal(b.points(), expected);
    assert.equal((await cloud()).points, expected);
    assert.equal(await b.go(), "current");
    const list = await saves.listSaves(account.id, user.id);
    const everything = [...list.saves, ...list.held].map((item) => item.points);
    assert.ok(everything.includes(pointsA) && everything.includes(pointsB));
    if (choice === "keepCloud") assert.equal(JSON.parse(b.storage.getItem(`mq-family:backup-v1:${user.id}`)).profile.pointLedger.total, pointsB);
    assert.notEqual(await a.go(), "conflict");
    assert.equal(a.points(), expected);
  });
}

test("端末の記録が空に戻っても、クラウドを上書きしない", async () => {
  const { device, cloud, user } = await setup();
  const a = device();
  await a.join();
  a.play(3);
  await a.go();
  const points = a.points();
  a.store.resetActiveProfileData?.();
  assert.equal(await a.go(), "conflict");
  assert.equal((await cloud()).points, points);
  await a.sync.keepCloud(user.id);
  assert.equal(a.points(), points);
});

test("受け取りを待つ間に遊び始めたら、置き換えない", async () => {
  const { device } = await setup();
  const [a, b] = [device(), device()];
  await a.join();
  await b.join();
  a.play(3);
  await a.go();
  b.beforeReply = () => { b.beforeReply = null; b.play(1); };
  assert.equal(await b.go(), "later");
  assert.ok(b.points() < a.points());
  const c = device();
  await c.join();
  a.play(4);
  await a.go();
  assert.equal(await c.go({ canReceive: () => false }), "later");
});

test("開発者ツールで記録を差し替えている間は、送らず受け取らない", async () => {
  const { device } = await setup();
  const a = device();
  await a.join();
  a.play(2);
  a.store.setActiveQaState({ qaEnabled: true });
  a.calls.length = 0;
  assert.equal(await a.go(), "skipped");
  assert.equal(a.calls.length, 0);
});
