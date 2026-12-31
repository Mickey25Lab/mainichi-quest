// 端末2台と本物のサーバー処理をつなぎ、1人につき1台で、記録が消えないことを確かめる。
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createTestDb, signIn } from "./d1.mjs";
import { createStore as createServer } from "../../server/src/store.mjs";
const require = createRequire(import.meta.url);
const { createProfileStorage } = require("../../dist/scripts/profile-storage.js");
const { createFamilySync } = require("../../dist/scripts/family-sync.js");

const progress = (n) => Array.from({ length: 20 }, (_, i) => ({ discovered: i < n, friendship: i < n ? 5 : 0, friendly: i < n, stage: 1, energy: 0, masterMedal: false }));

async function setup() {
  const server = createServer(createTestDb());
  const { family, saves, forOperator } = server;
  const account = await forOperator("t").createAccount({ label: "A", userLimit: 3 });
  const firstSession = await signIn(server, account.id);
  const user = await family.addUser(account.id, firstSession, { nickname: "そら", gender: "girl", birthYear: 2020, birthMonth: 4 });
  async function device(session) {
    if (!session) {
      const { token } = await family.redeemCode(await family.createDeviceCode(account.id));
      session = (await family.authenticate(token)).sessionId;
    }
    const map = new Map();
    const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
    const store = createProfileStorage(storage);
    const links = {};
    const d = { storage, store, links, offline: false, loseResponse: false, calls: [] };
    d.sync = createFamilySync({
      storage, createStore: createProfileStorage, readLinks: () => links,
      async api(method, path, body) {
        d.calls.push(method);
        if (d.offline) throw Object.assign(new Error("offline"), { code: "offline" });
        const [, id, kind] = path.split("/");
        if (method === "POST") {
          assert.equal(kind, "device");
          await family.moveUserHere(account.id, session, id);
          await d.afterMove?.();
        } else assert.equal(kind, "save");
        const save = method === "PUT" ? await saves.putSave(account.id, session, id, JSON.parse(JSON.stringify(body))) : await saves.getSave(account.id, id);
        if (method === "PUT" && d.loseResponse) { d.loseResponse = false; throw Object.assign(new Error("offline"), { code: "offline" }); }
        if (method === "GET") d.tamper?.(save);
        return { save };
      }
    });
    d.join = () => d.sync.moveHere(user.id, "そら", (name, target) => target.createProfile(name, { initialModeIds: ["counting1"] }), (id) => { links[user.id] = id; });
    d.play = (n) => {
      store.setActiveProfile(links[user.id]);
      store.initializePointLedger(store.getRewardProgress() ?? progress(0));
      store.commitRewardProgressWithPoints(progress(n));
    };
    d.go = () => d.sync.save(user.id);
    d.points = () => store.listProfiles().find((p) => p.profileId === links[user.id])?.pointLedger?.total ?? 0;
    d.status = () => d.sync.status(user.id);
    d.backup = () => JSON.parse(storage.getItem(`mq-family:backup-v1:${user.id}`));
    return d;
  }
  const cloud = () => saves.getSave(account.id, user.id);
  return { first: () => device(firstSession), device, cloud, user, account, saves };
}

test("新しい端末は続きから始まり、古い端末からは保存できなくなる", async () => {
  const { first, device, cloud } = await setup();
  const a = await first();
  await a.join();
  a.play(2);
  const id = Object.values(a.links)[0];
  a.storage.setItem(`mq.dolch-test.v1.${id}.part2`, JSON.stringify({ version: 1, runs: [{ english: 9 }], words: {} }));
  const math = JSON.stringify({ version: 1, rounds: ["subtraction2 1798676254 13-7=5x4"] });
  a.storage.setItem(`warizan-robot:learning-records-v1:${id}`, math);
  a.storage.setItem("maique:vehicle-requests-v1", JSON.stringify([{ profileId: id, date: "2026-12-28", selected: ["x"] }, { profileId: "other", date: "2026-12-28" }]));
  assert.equal(await a.go(), "saved");
  const b = await device();
  await b.join();
  assert.deepEqual(b.links, a.links);
  assert.ok(b.points() > 0);
  assert.equal(b.points(), a.points());
  assert.equal(b.store.listProfiles()[0].displayName, "そら");
  assert.equal(JSON.parse(b.storage.getItem(`mq.dolch-test.v1.${id}.part2`)).runs[0].english, 9);
  assert.equal(b.storage.getItem(`warizan-robot:learning-records-v1:${id}`), math);
  assert.equal(JSON.parse(b.storage.getItem("maique:vehicle-requests-v1")).length, 1);
  b.play(4);
  assert.equal(await b.go(), "saved");
  assert.equal("displayName" in (await cloud()).profile, false);

  a.play(3);
  const old = a.points();
  assert.equal(await a.go(), "moved");
  assert.equal(a.status().moved, true);
  assert.equal(a.points(), old, "古い端末の記録は消さない");
  assert.equal((await cloud()).points, b.points(), "クラウドも変わらない");
  a.calls.length = 0;
  assert.equal(await a.go(), "moved");
  assert.equal(a.calls.length, 0);

  // 古い端末に戻すと、新しい端末の続きになる。古い端末だけの記録は、控えに残る。
  await a.join();
  assert.equal(a.points(), b.points());
  assert.equal(a.backup().profile.pointLedger.total, old);
  assert.equal(JSON.parse(a.storage.getItem("maique:vehicle-requests-v1")).length, 2, "ほかの子の希望は残る");
  assert.equal(a.status().moved, false);
  b.play(5);
  assert.equal(await b.go(), "moved");
});

test("同じ端末で入り直したときは、まだ送っていない記録を残して続ける", async () => {
  const { first, cloud } = await setup();
  const a = await first();
  await a.join();
  a.play(1);
  a.offline = true;
  await assert.rejects(a.go(), { code: "offline" });
  a.offline = false;
  const points = a.points();
  await a.join();
  assert.equal(a.points(), points);
  assert.equal(await a.go(), "saved");
  assert.equal((await cloud()).points, points);
});

test("端末が移るのと同時に古い端末が保存しても、新しい端末の記録を変えない", async () => {
  const { first, device, cloud } = await setup();
  const [a, b] = [await first(), await device()];
  await a.join();
  a.play(3);
  let result;
  b.afterMove = async () => { b.afterMove = null; result = await a.go(); };
  await b.join();
  assert.equal(result, "moved");
  b.play(1);
  assert.equal(await b.go(), "saved");
  assert.equal((await cloud()).points, b.points());
});

test("アプリを開いただけ、日付が変わっただけでは、変わったとみなさない", async () => {
  const { first, user } = await setup();
  const a = await first();
  await a.join();
  a.play(1);
  a.store.setDailyMission({ date: "2026-12-27", completedCounts: { counting1: 1 } });
  await a.go();
  a.store.setRecentVehicles([1, 2, 3]);
  a.store.setCollectionGuideLastShownJst("2026-12-30");
  a.store.setCapsulePowerUpShownJst("2026-12-31");
  a.store.setLevelAcknowledged(1);
  a.store.setOpeningMovieLastPlayedJst("2026-12-28");
  a.store.setDailyMission({ date: "2026-12-28", completedCounts: {} });
  assert.equal(a.sync.hasChanges(user.id), false);
  a.store.setDailyMission({ date: "2026-12-28", completedCounts: { counting1: 1 } });
  assert.equal(a.sync.hasChanges(user.id), true);
});

test("通信できない間の記録は端末に残り、つながったら保存する", async () => {
  const { first, cloud } = await setup();
  const a = await first();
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
  const { first, cloud } = await setup();
  const a = await first();
  await a.join();
  a.play(1);
  a.loseResponse = true;
  await assert.rejects(a.go(), { code: "offline" });
  a.play(2);
  a.loseResponse = true;
  await assert.rejects(a.go(), { code: "offline" }).catch(() => {});
  a.play(3);
  assert.equal(await a.go(), "saved");
  assert.equal(a.status().stopped, null);
  assert.equal((await cloud()).points, a.points());
});

test("端末の記録が空に戻っても、クラウドを上書きせずに止める", async () => {
  const { first, cloud, user, account, saves } = await setup();
  const a = await first();
  await a.join();
  a.play(3);
  await a.go();
  const points = a.points();
  const [profile] = a.store.listProfiles();
  a.store.putProfile({ ...profile, pointLedger: undefined, acquisitionHistory: [] });
  assert.equal(a.points(), 0);
  assert.equal(await a.go(), "stopped");
  assert.equal(await a.go(), "stopped");
  assert.equal(a.sync.hasChanges(user.id), false);
  assert.equal((await cloud()).points, points);
  assert.equal((await saves.listSaves(account.id, user.id)).held.length, 1);
  await a.join(); // コードを入れ直すと、クラウドの記録に戻る
  assert.equal(a.points(), points);
  assert.equal(a.status().stopped, null);
});

test("開発者ツールで記録を差し替えている間は、送らず受け取らない", async () => {
  const { first } = await setup();
  const a = await first();
  await a.join();
  a.play(2);
  a.store.setActiveQaState({ qaEnabled: true });
  a.calls.length = 0;
  assert.equal(await a.go(), "skipped");
  assert.equal(a.calls.length, 0);
});

// 家庭アカウントができる前からの記録。英単語テストと、のりものの希望も含む。
function oldRecords(d) {
  const { profileId } = d.store.createProfile("まえから", { initialModeIds: ["counting1"] });
  d.store.setActiveProfile(profileId);
  d.store.initializePointLedger(progress(0));
  d.store.commitRewardProgressWithPoints(progress(6));
  d.storage.setItem(`mq.dolch-test.v1.${encodeURIComponent(profileId)}.part2`, JSON.stringify({ version: 1, runs: [{ score: 9 }], words: {} }));
  d.storage.setItem("maique:vehicle-requests-v1", JSON.stringify([{ profileId, date: "2026-12-01", selected: ["a"] }, { profileId: "other", date: "2026-12-01", selected: [] }]));
  d.storage.setItem(`warizan-robot:learning-records-v1:${encodeURIComponent(profileId)}`, JSON.stringify({ version: 1, rounds: ["addition1 1 3+4=8x5"] }));
  return profileId;
}
const kept = (d) => [d.storage.getItem(d.store.keys.profiles), d.storage.getItem("maique:vehicle-requests-v1")];

test("前からの記録を、変えずにクラウドへ写し、新しい端末でも同じ記録から始まる", async () => {
  const { first, device, cloud, user } = await setup();
  const a = await first();
  const profileId = oldRecords(a);
  const before = kept(a);
  const link = (id) => { a.links[user.id] = id; };

  a.offline = true;
  await assert.rejects(a.sync.adopt(user.id, profileId, link), { code: "offline" });
  a.offline = false;
  a.loseResponse = true; // 保存はできたが、返事だけが届かない
  await assert.rejects(a.sync.adopt(user.id, profileId, link), { code: "offline" });
  assert.deepEqual(a.links, {}, "確かめるまでは対応させない");
  assert.deepEqual(kept(a), before);

  await a.sync.adopt(user.id, profileId, link);
  assert.deepEqual(a.links, { [user.id]: profileId });
  assert.deepEqual(kept(a), before);
  const save = await cloud();
  assert.equal(save.version, 1);
  assert.equal(JSON.stringify(save).includes("まえから"), false, "表示名は送らない");
  assert.equal(save.profile.deviceRecords.vehicleRequests.length, 1);
  assert.equal(JSON.parse(a.storage.getItem(`mq-family:adopt-backup-v1:${profileId}`)).profile.displayName, "まえから");
  assert.equal(await a.go(), "current");
  a.play(8);
  assert.equal(await a.go(), "saved");

  const b = await device();
  await b.join();
  assert.equal(b.points(), a.points());
  assert.equal(JSON.parse(b.storage.getItem(`mq.dolch-test.v1.${encodeURIComponent(profileId)}.part2`)).runs[0].score, 9);
  assert.equal(JSON.parse(b.storage.getItem(`warizan-robot:learning-records-v1:${encodeURIComponent(profileId)}`)).rounds[0], "addition1 1 3+4=8x5");
});

test("算数の答えが増えると送る。記録がないうちは、前から控えてある内容と変わらない", async () => {
  const { first, cloud } = await setup();
  const a = await first();
  await a.join();
  a.play(2);
  await a.go();
  assert.equal("learningRecords" in (await cloud()).profile.deviceRecords, false);
  assert.equal(await a.go(), "current");
  const id = Object.values(a.links)[0];
  a.storage.setItem(`warizan-robot:learning-records-v1:${id}`, JSON.stringify({ version: 1, rounds: ["addition1 1 3+4=8x5"] }));
  assert.equal(await a.go(), "saved");
  assert.equal((await cloud()).profile.deviceRecords.learningRecords.rounds.length, 1);
  assert.equal(await a.go(), "current");
});

test("保存した内容が端末と違えば、引き継ぎ済みにしない", async () => {
  const { first, user } = await setup();
  const a = await first();
  const profileId = oldRecords(a);
  const before = kept(a);
  a.tamper = (save) => { save.profile.pointLedger.total += 1; };
  await assert.rejects(a.sync.adopt(user.id, profileId, () => assert.fail("対応させない")), { code: "adopt_mismatch" });
  assert.deepEqual(kept(a), before);
});

test("別の子の記録になっているものは引き継げず、差し替え中も引き継がない", async () => {
  const { first, cloud, user } = await setup();
  const a = await first();
  await a.join();
  const saved = await cloud();
  const profileId = oldRecords(a);
  await assert.rejects(a.sync.adopt(user.id, profileId, () => assert.fail("対応させない")));
  assert.deepEqual(await cloud(), saved);
  a.store.setActiveQaState({ qaEnabled: true });
  await assert.rejects(a.sync.adopt(user.id, profileId, () => assert.fail("対応させない")), { code: "paused" });
});
