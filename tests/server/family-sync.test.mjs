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
    const d = { storage, store, links, session, map, offline: false, loseResponse: false, calls: [] };
    d.api = async function api(method, path, body) {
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
    };
    d.sync = createFamilySync({ storage, createStore: createProfileStorage, readLinks: () => links, api: d.api });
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

// MQ-167：端末とクラウドが食い違ったら、だれにも聞かずに「ポイントが多い方」の記録にする。
// 端末の記録を、前の記録（ポイントも獲得も少ない）に戻す。
function rollBack(d, to) {
  const [profile] = d.store.listProfiles();
  d.store.putProfile({ ...profile, ...to });
}

test("端末の記録が空に戻ったら、クラウドを上書きせず、トップ画面でクラウドの記録に入れ替える", async () => {
  const { first, cloud, user, account, saves } = await setup();
  const a = await first();
  await a.join();
  a.play(3);
  await a.go();
  const points = a.points();
  const before = await cloud();
  rollBack(a, { pointLedger: undefined, acquisitionHistory: [] });
  assert.equal(a.points(), 0);
  // 遊んでいる途中：クラウドも端末も変えずに待つ。待っている間は、同じ記録を何度も預けない。
  assert.equal(await a.go(), "stopped");
  assert.equal(await a.go(), "stopped");
  assert.equal(a.status().stopped, "save_decreased");
  assert.equal(a.sync.hasChanges(user.id), true, "止まっている間も、比べ直す機会を逃さない");
  assert.deepEqual(await cloud(), before);
  assert.equal(a.points(), 0);
  assert.equal((await saves.listSaves(account.id, user.id)).held.length, 1);
  // トップ画面：クラウドの記録に入れ替える。端末にあった記録は控える。
  assert.equal(await a.sync.takeCloud(user.id), true);
  assert.equal(a.points(), points);
  assert.equal(a.status().stopped, null);
  assert.equal(a.backup().profile.pointLedger ?? null, null, "入れ替える前の端末の記録が控えにある");
  assert.equal(a.store.listProfiles()[0].displayName, "そら", "名前はそのまま");
  assert.deepEqual(await cloud(), before, "クラウドは変えていない");
  // 入れ替えたあとは、ふつうに続きを保存できる。
  assert.equal(await a.sync.takeCloud(user.id), false);
  a.play(5);
  assert.equal(await a.go(), "saved");
  assert.equal((await cloud()).points, a.points());
});

test("止まったあとに遊んで端末のほうが多くなったら、端末の記録で再開し、クラウドの前の版も残す", async () => {
  const { first, cloud, user, account, saves } = await setup();
  const a = await first();
  await a.join();
  a.play(3);
  await a.go();
  const cloudPoints = a.points();
  rollBack(a, { pointLedger: undefined, acquisitionHistory: [] });
  assert.equal(await a.go(), "stopped");
  // 入れ替わる前に、子どもが遊び続けた。
  a.play(8);
  assert.ok(a.points() > cloudPoints);
  const points = a.points();
  assert.equal(await a.sync.takeCloud(user.id), false, "端末のほうが多いので、入れ替えない");
  assert.equal(a.points(), points);
  assert.equal(await a.go(), "saved");
  assert.equal(a.status().stopped, null);
  assert.equal((await cloud()).points, points);
  // クラウドの前の記録は、前の版として読める。
  const { saves: versions } = await saves.listSaves(account.id, user.id);
  const previous = versions.find((version) => version.points === cloudPoints);
  assert.ok(previous, "前の版が履歴にある");
  assert.equal((await saves.getVersion(account.id, user.id, previous.version)).profile.pointLedger.total, cloudPoints);
  a.play(9);
  assert.equal(await a.go(), "saved");
});

test("ポイントは端末が多いが、獲得の件数は少ないとき：ポイントが多い端末の記録にする", async () => {
  const { first, cloud, user, account, saves } = await setup();
  const a = await first();
  await a.join();
  a.play(3);
  a.store.appendAcquisitionHistory({ vehicleId: "car-1", acquisitionType: "discover", mode: "counting1" });
  await a.go();
  assert.equal((await cloud()).acquisitions, 1);
  const [profile] = a.store.listProfiles();
  rollBack(a, { acquisitionHistory: [], pointLedger: { ...profile.pointLedger, total: profile.pointLedger.total + 50 } });
  const points = a.points();
  assert.equal(await a.go(), "saved", "サーバーは減ったと見るが、ポイントが多いのでそのまま再開する");
  assert.equal(a.status().stopped, null);
  assert.equal((await cloud()).points, points);
  assert.equal((await cloud()).acquisitions, 0);
  // 止められた端末の記録は預かりに、クラウドの前の記録は前の版に残っている。
  const { saves: versions, held } = await saves.listSaves(account.id, user.id);
  assert.equal(held.length, 1);
  assert.ok(versions.some((version) => version.acquisitions === 1));
});

test("ポイントが同じなら獲得の件数が多い方、全部同じならクラウドの記録にする", async () => {
  const { first, cloud, user, account, saves } = await setup();
  const a = await first();
  await a.join();
  a.play(3);
  a.store.setActiveProfile(a.links[user.id]);
  a.store.appendAcquisitionHistory({ vehicleId: "car-1", acquisitionType: "discover", mode: "counting1" });
  await a.go();
  const points = a.points();
  // ポイントは同じで、獲得の件数だけ少ない → クラウド。
  rollBack(a, { acquisitionHistory: [] });
  assert.equal(await a.go(), "stopped");
  assert.equal(await a.sync.takeCloud(user.id), true);
  assert.equal(a.store.listProfiles()[0].acquisitionHistory.length, 1);
  // ポイントは同じで、獲得の件数は端末が多い → 端末（クラウドには、知らない版が入っている）。
  const other = JSON.parse(JSON.stringify((await cloud()).profile));
  other.updatedAt = "2000-01-01T00:00:00.000Z";
  other.progress.rewardProgressPhase1[19].friendship = 1;
  await saves.putSave(account.id, a.session, user.id, { baseVersion: (await cloud()).version, profile: other });
  a.store.appendAcquisitionHistory({ vehicleId: "car-2", acquisitionType: "discover", mode: "counting1" });
  assert.equal(await a.go(), "saved");
  assert.equal((await cloud()).acquisitions, 2);
  // 3つの数字が全部同じで、中身だけ違う → クラウド。
  const same = JSON.parse(JSON.stringify((await cloud()).profile));
  same.progress.rewardProgressPhase1[19].friendship = 2;
  await saves.putSave(account.id, a.session, user.id, { baseVersion: (await cloud()).version, profile: same });
  const [mine] = a.store.listProfiles();
  mine.progress.rewardProgressPhase1[18].friendship = 1;
  rollBack(a, { progress: mine.progress });
  assert.equal(await a.go(), "stopped");
  assert.equal(await a.sync.takeCloud(user.id), true);
  const [after] = a.store.listProfiles();
  assert.equal(after.progress.rewardProgressPhase1[19].friendship, 2, "クラウドの記録になった");
  assert.equal(a.backup().profile.progress.rewardProgressPhase1[18].friendship, 1, "端末の記録は控えにある");
  assert.equal((await cloud()).points, points);
});

test("版が食い違ったとき（ほかの保存が先に入っていた）も、同じ決まりで再開する", async () => {
  const { first, cloud, user, account, saves } = await setup();
  const a = await first();
  await a.join();
  a.play(2);
  await a.go();
  // この端末が知らない版が、クラウドに入った（多い記録）。
  const ahead = JSON.parse(JSON.stringify((await cloud()).profile));
  ahead.pointLedger.total += 500;
  await saves.putSave(account.id, a.session, user.id, { baseVersion: (await cloud()).version, profile: ahead });
  a.play(3);
  assert.equal(await a.go(), "stopped", "クラウドのほうが多い");
  assert.equal(a.status().stopped, "save_conflict");
  assert.equal(await a.sync.takeCloud(user.id), true);
  assert.equal(a.points(), ahead.pointLedger.total);
  // 逆：クラウドに知らない版が入ったが、端末のほうが多い。
  const behind = JSON.parse(JSON.stringify((await cloud()).profile));
  behind.updatedAt = "2000-01-01T00:00:00.000Z";
  a.play(6);
  const points = a.points();
  await saves.putSave(account.id, a.session, user.id, { baseVersion: (await cloud()).version, profile: behind });
  assert.equal(await a.go(), "saved");
  assert.equal((await cloud()).points, points);
});

test("通信できない間は入れ替えず、止まったまま待つ。開発者ツールで差し替えている間も入れ替えない", async () => {
  const { first, user } = await setup();
  const a = await first();
  await a.join();
  a.play(3);
  await a.go();
  rollBack(a, { pointLedger: undefined, acquisitionHistory: [] });
  assert.equal(await a.go(), "stopped");
  a.offline = true;
  await assert.rejects(a.sync.takeCloud(user.id), { code: "offline" });
  await assert.rejects(a.go(), { code: "offline" });
  assert.equal(a.points(), 0);
  assert.equal(a.status().stopped, "save_decreased");
  a.offline = false;
  a.store.setActiveProfile(a.links[user.id]);
  a.store.setActiveQaState({ qaEnabled: true });
  assert.equal(await a.sync.takeCloud(user.id), false);
  assert.equal(a.points(), 0);
});

test("入れ替える前の控えを保存できないときは、入れ替えない", async () => {
  const { first, user } = await setup();
  const a = await first();
  await a.join();
  a.play(3);
  await a.go();
  rollBack(a, { pointLedger: undefined, acquisitionHistory: [] });
  assert.equal(await a.go(), "stopped");
  const setItem = a.storage.setItem;
  a.storage.setItem = (key, value) => { if (key.startsWith("mq-family:backup-v1:")) throw new Error("full"); return setItem(key, value); };
  await assert.rejects(a.sync.takeCloud(user.id), /full/);
  assert.equal(a.points(), 0, "端末の記録はそのまま");
  assert.equal(a.status().stopped, "save_decreased");
});

// MQ-168：クラウドの記録が、この版より新しい版のアプリで書かれていたら、受け取らず、上書きもしない。
test("クラウドの記録が新しい版のものなら、受け取らず、上書きもせず、アプリを新しくする合図を出す", async () => {
  const { first, device, cloud, user, account, saves } = await setup();
  const a = await first();
  await a.join();
  a.play(3);
  await a.go();
  // 新しい版のアプリが、形を変えた記録を保存した（番号 2）。
  const newer = JSON.parse(JSON.stringify((await cloud()).profile));
  newer.deviceRecords.schemaVersion = 2;
  newer.pointLedger.total += 100;
  await saves.putSave(account.id, a.session, user.id, { baseVersion: (await cloud()).version, profile: newer });
  const before = await cloud();
  let asked = 0;
  const withSignal = (d) => {
    d.sync = createFamilySync({ storage: d.storage, createStore: createProfileStorage, readLinks: () => d.links, api: d.api, onNewerSave: () => { asked += 1; } });
    return d;
  };
  withSignal(a);
  const local = JSON.stringify([...a.map]);
  // 続きを送ろうとして食い違う → 比べる前に気づいて止まる（端末のほうが多くても、上書きしない）。
  a.play(9);
  const played = JSON.stringify([...a.map]);
  await assert.rejects(a.sync.save(user.id), { code: "newer_save" });
  assert.equal(asked, 1);
  assert.deepEqual(await cloud(), before, "クラウドは変えない");
  assert.notEqual(played, local);
  // 端末の記録は、保存の状態の書き留め（送った印）のほかは変わらない。
  const records = (d) => JSON.stringify([...d.map].filter(([key]) => key !== "mq-family:sync-v1"));
  assert.equal(records(a), JSON.stringify(JSON.parse(played).filter(([key]) => key !== "mq-family:sync-v1")));
  // 新しい端末に移るときも、受け取らない。
  const b = withSignal(await device());
  await assert.rejects(b.sync.moveHere(user.id, "そら", (name, target) => target.createProfile(name, { initialModeIds: ["counting1"] }), (id) => { b.links[user.id] = id; }), { code: "newer_save" });
  assert.equal(b.store.listProfiles().length, 0, "新しい端末には何も入れない");
  assert.equal(asked, 2);
  assert.equal((await cloud()).points, before.points);
});

test("今の版は番号を送らない（前から控えてある内容と変わらない）。番号が今の版以下なら、ふつうに受け取る", async () => {
  const { first, cloud, user, account, saves } = await setup();
  const a = await first();
  await a.join();
  a.play(2);
  await a.go();
  assert.equal("schemaVersion" in (await cloud()).profile.deviceRecords, false);
  const same = JSON.parse(JSON.stringify((await cloud()).profile));
  same.deviceRecords.schemaVersion = 1;
  same.pointLedger.total += 100;
  await saves.putSave(account.id, a.session, user.id, { baseVersion: (await cloud()).version, profile: same });
  a.play(3);
  assert.equal(await a.go(), "stopped");
  assert.equal(await a.sync.takeCloud(user.id), true);
  assert.equal(a.points(), same.pointLedger.total);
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

// MQ-220：ワールドが2つの子。食い違ったら、ワールドごとにポイントの多い方を残す。
const inWorld = (d, world, n) => {
  const store = createProfileStorage(d.storage);
  store.setWorld(world);
  store.setActiveProfile(Object.values(d.links)[0]);
  store.initializePointLedger(store.getRewardProgress() ?? progress(0));
  store.commitRewardProgressWithPoints(progress(n));
};
const worldPoints = (profile) => [profile.pointLedger?.total ?? 0, profile.worlds?.princess?.pointLedger?.total ?? 0];
const onDevice = (d) => d.store.listProfiles()[0];
const P = (n) => n * 25; // progress(n) の n 台ぶんのポイント

test("2つのワールドの記録は、両方ともクラウドに控えられ、新しい端末に引き継がれる", async () => {
  const { first, device, cloud } = await setup();
  const a = await first();
  await a.join();
  inWorld(a, "robot", 4);
  inWorld(a, "princess", 2);
  assert.equal(await a.go(), "saved");
  assert.deepEqual(worldPoints((await cloud()).profile), [P(4), P(2)]);
  assert.equal((await cloud()).points, P(6), "サーバーの目安は合計");
  const b = await device();
  await b.join();
  assert.deepEqual(onDevice(b).worlds, onDevice(a).worlds);
  assert.deepEqual(worldPoints(onDevice(b)), [P(4), P(2)]);
  inWorld(b, "princess", 3);
  assert.equal(await b.go(), "saved");
  assert.deepEqual(worldPoints((await cloud()).profile), [P(4), P(3)]);
});

test("端末からプリンセスの記録だけが消えても、クラウドを上書きせず、トップ画面で戻す", async () => {
  const { first, cloud, user } = await setup();
  const a = await first();
  await a.join();
  inWorld(a, "robot", 4);
  inWorld(a, "princess", 2);
  await a.go();
  const before = await cloud();
  const { worlds, ...lost } = onDevice(a);
  a.store.putProfile(lost);
  assert.equal(await a.go(), "stopped");
  assert.deepEqual(await cloud(), before);
  assert.equal(await a.sync.takeCloud(user.id), true);
  assert.deepEqual(onDevice(a).worlds, worlds);
  assert.deepEqual(worldPoints(onDevice(a)), [P(4), P(2)]);
});

for (const [name, mine, theirs, expected] of [
  ["ロボットは端末、プリンセスはクラウドが多い", [6, 0], [5, 3], [6, 3]],
  ["ロボットはクラウド、プリンセスは端末が多い", [2, 5], [6, 1], [6, 5]],
  ["合計は端末が多くても、クラウドのワールドは消えない", [9, 1], [1, 2], [9, 2]],
  ["どちらのワールドも端末が多い", [6, 3], [5, 2], [6, 3]],
  ["ロボットは同じ、プリンセスは端末が多い", [4, 3], [4, 1], [4, 3]],
  ["どちらのワールドもクラウドが多い", [1, 1], [4, 2], [4, 2]]
]) test(`食い違い：${name} → ワールドごとに多い方が、端末にもクラウドにも残る`, async () => {
  const { first, cloud, user, account, saves } = await setup();
  const a = await first();
  await a.join();
  await a.go();
  // クラウドだけが先に進んだ形を作る。
  const base = onDevice(a), { version } = await cloud();
  const play = (counts) => ["robot", "princess"].forEach((world, i) => { if (counts[i]) inWorld(a, world, counts[i]); });
  play(theirs);
  const { displayName, ...ahead } = onDevice(a);
  await saves.putSave(account.id, a.session, user.id, { baseVersion: version, profile: { ...ahead, deviceRecords: { dolch: {}, vehicleRequests: [] } } });
  a.store.putProfile({ ...base, worlds: undefined, pointLedger: null });
  play(mine);
  const deviceBefore = worldPoints(onDevice(a)), allMine = mine.every((n, i) => n >= theirs[i]);
  assert.equal(await a.go(), allMine ? "saved" : "stopped");
  if (!allMine) {
    assert.deepEqual(worldPoints((await cloud()).profile), theirs.map(P), "入れ替えるまで、クラウドは変えない");
    assert.equal(await a.sync.takeCloud(user.id), true);
    assert.deepEqual(worldPoints(a.backup().profile), deviceBefore, "入れ替える前の端末の記録は、控えに残る");
  }
  assert.deepEqual(worldPoints(onDevice(a)), expected.map(P));
  const mixed = expected.some((n, i) => n !== theirs[i]);
  assert.equal(await a.go(), mixed && !allMine ? "saved" : "current");
  assert.deepEqual(worldPoints((await cloud()).profile), expected.map(P));
  assert.equal(await a.sync.takeCloud(user.id), false);
  assert.equal(await a.go(), "current", "落ち着く");
  assert.equal(onDevice(a).displayName, "そら");
  const kept = await Promise.all((await saves.listSaves(account.id, user.id)).saves.map(({ version }) => saves.getVersion(account.id, user.id, version)));
  assert.ok(kept.some((save) => String(worldPoints(save.profile)) === String(theirs.map(P))), "クラウドの前の版も、履歴に残る");
});
