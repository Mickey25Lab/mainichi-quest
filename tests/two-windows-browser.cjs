// MQ-186：同じ端末で、アプリを2つの画面（タブ）で開いたとき。本物のブラウザで、同じ保存を使う2つのページを動かす。
// 時計を進めて確かめる細かい場合分けは tests/two-windows.test.cjs。
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../dist");
const TYPES = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".png":"image/png", ".webp":"image/webp", ".svg":"image/svg+xml" };
let server, baseUrl, browser;

test.before(async () => {
  server = http.createServer((request, response) => {
    const { pathname } = new URL(request.url, "http://localhost");
    const file = path.join(root, pathname === "/" ? "index.html" : pathname);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); response.end(); return; }
    response.writeHead(200, { "content-type":TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.closeAllConnections(); server?.close(); });

// 1つのページを開く。loads は、ページを開いた回数。
// draw は、乗り物のくじの始まり。渡すと、くじの 15% の範囲からだけ選ぶ（0 と 0.85 なら、直前の3台をどう除いても重ならない）。1台目は開いたときに決まるので、開く前に入れる。
async function openPage(context, draw = null) {
  const page = await context.newPage();
  if (draw !== null) await page.addInitScript((start) => { const random = Math.random; Math.random = () => start + random() * 0.15; }, draw);
  page.loads = 0;
  page.errors = [];
  page.on("domcontentloaded", () => { page.loads += 1; });
  page.on("pageerror", (error) => page.errors.push(error.message));
  await page.goto(baseUrl);
  return page;
}
const started = (page) => page.locator("#startup-loader").waitFor({ state:"hidden", timeout:30000 });
// ふたりの子がいる端末で、アプリを2つ開く。どちらも「そら」の画面。asleep は、別の画面の保存が知らされない（眠っていたタブと同じ）。
// apart は、2つの画面に同じ乗り物を出さない。
async function openTwo(t, { asleep = false, apart = false } = {}) {
  const context = await browser.newContext({ viewport:{ width:1194, height:834 } });
  t.after(() => context.close());
  if (asleep) await context.addInitScript(() => window.addEventListener("storage", (event) => event.stopImmediatePropagation(), true));
  const here = await openPage(context, apart ? 0.85 : null);
  await here.locator("#profile-setup-name").fill("そら");
  await here.locator("#profile-setup-form button[type=submit]").click();
  await here.locator("#profile-setup-overlay").waitFor({ state:"hidden" });
  const ids = await here.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    const sora = store.getActiveProfileId();
    // どの乗り物も「なかよし」で、1問につきエネルギーが3ふえる。レベルアップの画面と、カプセルのお知らせは、このテストの対象ではない。
    const fill = () => { store.commitRewardProgressWithPoints(window.MQVehicleMaster.vehicles.map(() => ({ discovered:true, friendship:5, friendly:true, stage:4, energy:10, masterMedal:false }))); store.setLevelAcknowledged(50); store.setCapsulePowerUpShownJst("2026-12-31"); };
    fill();
    const umi = store.createProfile("うみ").profileId;
    fill();
    store.setActiveProfile(sora);
    return { sora, umi };
  });
  await here.reload();
  await started(here);
  const there = await openPage(context, apart ? 0 : null);
  await started(there);
  here.loads = there.loads = 0;
  return { here, there, ...ids };
}
// 保存されている1人分。「更新時刻」と、開くだけで変わる「最近の車両」「コレクション段階」は除く。
const record = (page, id) => page.evaluate((profileId) => {
  const profile = JSON.parse(localStorage.getItem("warizan-robot:profiles-v1")).profiles.find((entry) => entry.profileId === profileId);
  if (!profile) return null;
  const { updatedAt, collection, progress:{ recentVehicles, ...progress }, ...rest } = profile;
  return JSON.stringify({ ...rest, progress });
}, id);
// 上の fill の、1車種195ポイント。車種の数はマスタに合わせる。
const startPoints = 195 * require("../dist/scripts/vehicle-master.js").vehicles.length;
const won = async (page, id) => {
  const { progress, pointLedger } = JSON.parse(await record(page, id));
  return { energy:progress.rewardProgressPhase1.reduce((sum, entry) => sum + entry.energy - 10, 0), points:pointLedger.total - startPoints, counts:progress.dailyMission.completedCounts };
};
const choose = async (page, mode) => {
  await page.bringToFront();
  if (await page.locator("#start-screen.active").count()) await page.locator("#start-button").click();
  await page.locator("#mode-select-screen.active").waitFor();
  await page.locator(`#mode-select-${mode}`).click();
};
const answer = async (page, from, to) => {
  await page.bringToFront();
  await page.locator("#play-screen.active").waitFor();
  for (let question = from; question <= to; question += 1) {
    await page.waitForFunction((number) => document.getElementById("progress-count").textContent.replace(/\s/g, "") === `${number}/10`, question, { timeout:20000 });
    await page.locator(`.counting-key[data-counting-number="${await page.locator("#counting-dots .counting-dot").count()}"]`).click();
  }
  if (to === 10) await page.locator("#result-screen.active").waitFor({ timeout:20000 });
};
const switchPlayer = async (page, id) => {
  await page.bringToFront();
  await page.locator("#profile-switch-button").click();
  await Promise.all([page.waitForEvent("load"), page.locator(`#profile-list button[data-profile-id="${id}"]`).click()]);
  await started(page);
};
const name = (page) => page.locator("#active-profile-name").textContent();

// ほとんどが演出を待つ時間なので、互いに独立した6件を同時に進める（保存は1件ごとに別）。
test.describe("2つの画面", { concurrency:3 }, () => {
test("別の画面でプレイヤーを切り替えても、遊んでいる子の記録になり、切り替えた子には何も入らない", { timeout:180000 }, async (t) => {
  // 眠っていたタブ：切り替えを知らされないまま、プレイの続きをする。
  const { here, there, sora, umi } = await openTwo(t, { asleep:true });
  const start = await record(here, umi);
  await choose(here, "counting-1");
  await answer(here, 1, 2);
  await switchPlayer(there, umi);
  const chosen = await record(here, umi);
  await answer(here, 3, 10);
  assert.deepEqual(await won(here, sora), { energy:30, points:30, counts:{ counting1:1 } });
  assert.equal(await record(here, umi), chosen);
  assert.equal(JSON.parse(start).pointLedger.total, JSON.parse(chosen).pointLedger.total);
  assert.equal(here.loads, 0, "プレイの間と結果の画面では、開き直さない");
  // 落ち着いた画面に戻ったときに1回だけ開き直し、選ばれている子の画面になる。
  await Promise.all([here.waitForEvent("load"), here.locator("#finish-button").click()]);
  await started(here);
  assert.equal(await name(here), "うみ");
  await here.waitForTimeout(1500);
  assert.deepEqual([here.loads, there.loads], [1, 1], "お互いに開き直し続けない（there は、切り替えの1回）");
  assert.deepEqual([here.errors, there.errors], [[], []]);
});

test("眠っていたタブは、戻ったときか次に押したときに開き直す。並んで見えている画面は、すぐに1回だけ開き直す", { timeout:180000 }, async (t) => {
  for (const way of ["tap", "back", "side by side"]) {
    const { here, there, sora, umi } = await openTwo(t, { asleep:way !== "side by side" });
    const before = await record(here, sora);
    const opened = here.waitForEvent("load");
    await switchPlayer(there, umi);
    if (way !== "side by side") {
      assert.equal(here.loads, 0);
      await here.evaluate((tap) => { if (tap) document.getElementById("start-button").click(); else document.dispatchEvent(new Event("visibilitychange")); }, way === "tap");
    }
    await opened;
    await started(here);
    assert.equal(await name(here), "うみ");
    await here.waitForTimeout(1500);
    assert.deepEqual([here.loads, there.loads], [1, 1]);
    assert.equal(await record(here, sora), before);
  }
});

test("同じ子を2つの画面で遊んでも、どちらで得たものも残る", { timeout:240000 }, async (t) => {
  // MQ-195：別々の乗り物を育てたとき。乗り物はくじ引きなので、たまたま同じになると、決まりどおり
  // 先に保存された分だけが残り、合計が減る（同じ乗り物のときは tests/two-windows.test.cjs で確かめる）。
  const { here, there, sora, umi } = await openTwo(t, { apart:true });
  const other = await record(here, umi);
  // もう一方のプレイは、こちらのプレイの途中で終わって保存される。
  await choose(there, "counting-1");
  await answer(there, 1, 8);
  await choose(here, "counting-2");
  await answer(here, 1, 3);
  await answer(there, 9, 10);
  assert.deepEqual(await won(here, sora), { energy:30, points:30, counts:{ counting1:1 } });
  await there.locator("#finish-button").click();
  await there.locator("#mode-select-screen.active").waitFor();
  // MQ-211：知らせを受け取っただけの画面は、保存を書き換えない（続けて保存している途中に書き返すと、後の保存が消える）。
  await there.evaluate((key) => {
    window.profileWrites = 0;
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) { if (name === key) window.profileWrites += 1; return setItem.call(this, name, value); };
  }, "warizan-robot:profiles-v1");
  await answer(here, 4, 10);
  assert.deepEqual(await won(here, sora), { energy:60, points:60, counts:{ counting1:1, counting2:1 } });
  // もう一方のモード選択は、開き直さずに新しい回数になる。
  await there.waitForFunction(() => document.querySelectorAll("#mode-select-counting-1.is-complete, #mode-select-counting-2.is-complete").length === 2);
  assert.equal(await there.evaluate(() => window.profileWrites), 0);
  assert.deepEqual([here.loads, there.loads], [0, 0]);
  assert.equal(await record(here, umi), other);
  assert.deepEqual([here.errors, there.errors], [[], []]);
});

test("別の画面でプレイヤーを消したら、プレイは結果まで進み、記録は誰にも入らず、戻らない", { timeout:180000 }, async (t) => {
  const { here, there, sora, umi } = await openTwo(t);
  await choose(here, "counting-1");
  await answer(here, 1, 2);
  assert.equal(await there.evaluate(async (profileId) => (await window.MQPlayerDelete.createPlayerDelete({ storage:localStorage }).remove({ profileId, typedName:"そら" })).status, sora), "deleted");
  await there.reload();
  await started(there);
  const left = await record(here, umi);
  await answer(here, 3, 10);
  assert.deepEqual([await record(here, sora), await record(here, umi)], [null, left]);
  await Promise.all([here.waitForEvent("load"), here.locator("#finish-button").click()]);
  await started(here);
  assert.equal(await name(here), "うみ");
  assert.equal(await record(here, sora), null);
  assert.deepEqual(here.errors, []);
});

test("最初のプレイヤーを2つの画面で作ろうとしても、1人だけになる", { timeout:60000 }, async (t) => {
  const context = await browser.newContext();
  t.after(() => context.close());
  const here = await openPage(context), there = await openPage(context);
  // プレイヤー機能より前の記録が残っている端末。2人に同じ記録が入ってはいけない。
  await here.evaluate(() => localStorage.setItem("warizan-robot:best-time-ms", "5000"));
  for (const page of [there, here]) {
    await page.locator("#profile-setup-name").fill("そら");
    const opened = page === here ? page.waitForEvent("load") : null;
    await page.locator("#profile-setup-form button[type=submit]").click();
    await opened;
    await page.locator("#profile-setup-overlay").waitFor({ state:"hidden" });
  }
  assert.equal(await here.evaluate(() => JSON.parse(localStorage.getItem("warizan-robot:profiles-v1")).profiles.length), 1);
  assert.equal(await name(here), "そら");
});

test("画面が1つなら、プレイ・ボーナス・コレクション・設定・行き来のどこでも、開き直さない", { timeout:300000 }, async (t) => {
  const context = await browser.newContext({ viewport:{ width:1194, height:834 } });
  t.after(() => context.close());
  const page = await openPage(context);
  await page.locator("#profile-setup-name").fill("そら");
  await page.locator("#profile-setup-form button[type=submit]").click();
  await started(page);
  // 目標は「かずを かぞえよう」の2つだけ。
  await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage), id = store.getActiveProfileId();
    const settings = store.getProfileLearningSettings(id);
    store.setProfileLearningSettings(id, { ...settings, dailyTargetCounts:Object.fromEntries([...Object.keys(settings.dailyTargetCounts), "dolch-basic-test"].map((mode) => [mode, /^counting[12]$/.test(mode) ? 1 : 0])) });
    store.commitRewardProgressWithPoints(window.MQVehicleMaster.vehicles.map(() => ({ discovered:true, friendship:5, friendly:true, stage:4, energy:10, masterMedal:false })));
    store.setLevelAcknowledged(50);
    store.setCapsulePowerUpShownJst("2026-12-31"); // カプセルのお知らせ（MQ-170）は、このテストの対象ではない。
  });
  await page.reload();
  await started(page);
  page.loads = 0;
  const comeBack = () => page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted:true }));
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
  });
  await comeBack();
  for (const mode of ["counting-1", "counting-2"]) {
    await choose(page, mode);
    await answer(page, 1, 4);
    await comeBack();
    await answer(page, 5, 10);
    await comeBack();
    await page.locator("#collection-button").click();
    await page.locator("#collection-screen.active").waitFor({ timeout:30000 });
    await comeBack();
    await page.locator("#collection-exit").click();
    await page.locator("#collection-exit-yes").click();
    await page.locator("#mode-select-screen.active").waitFor();
    await comeBack();
  }
  await page.locator("#quest-bonus-continue").click();
  await page.locator("#collection-screen.active").waitFor({ timeout:30000 });
  await page.locator("#collection-grid .collection-card[data-vehicle='0']").click();
  await page.locator("#phonics-grow-accept").click();
  await page.waitForFunction(() => window.MQProfileStorage.createProfileStorage(localStorage).getQuestBonusClaimDate() !== null, null, { timeout:30000 });
  const { energy, points } = await page.evaluate((startPoints) => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    return { energy:store.getRewardProgress().reduce((sum, entry) => sum + entry.energy - 10, 0), points:store.getPointLedger().total - startPoints };
  }, startPoints);
  assert.ok(energy >= 70, `2回のプレイ（60）とボーナス（10以上）：${energy}`);
  assert.equal(points, energy);
  await page.locator("#collection-exit").waitFor({ timeout:60000 });
  await page.waitForFunction(() => !document.getElementById("time-up").offsetParent && document.querySelector("#collection-screen.active:not(.is-phonics-reward-select)"), null, { timeout:60000 });
  await comeBack();
  assert.equal(page.loads, 0);
  // 設定を変える。
  await page.reload();
  await started(page);
  page.loads = 0;
  await page.locator("#parent-settings-button").click();
  for (const digit of "3710") await page.locator(`[data-parent-pin-digit="${digit}"]`).click();
  await page.locator("#parent-settings-overlay").waitFor();
  await comeBack();
  await page.locator("#parent-free-play-toggle").click();
  await page.locator("#parent-settings-save").click();
  await page.locator("#parent-settings-overlay").waitFor({ state:"hidden" });
  await comeBack();
  assert.equal(await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getActiveProfile().freePlayEnabled), true);
  await page.waitForTimeout(500);
  assert.deepEqual([page.loads, page.errors], [0, []]);
});
});
