// MQ-71 おうちクエスト：登録 → できた！ → 確認と、次の朝のごほうびを、本物のブラウザで動かす。決まりの細かい場合分けは home-quest.test.cjs。
// SHOTS=フォルダ を付けると、途中の画面を残す。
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
    const { pathname } = new URL(request.url, "http://localhost"), file = path.join(root, pathname === "/" ? "index.html" : pathname);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); response.end(); return; }
    response.writeHead(200, { "content-type":TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.closeAllConnections(); server?.close(); });

async function open(t) {
  const context = await browser.newContext({ viewport:{ width:1024, height:665 } });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.errors = [];
  page.on("pageerror", (error) => page.errors.push(error.message));
  await page.route((url) => url.hostname !== "127.0.0.1", (route) => route.abort());
  await page.goto(baseUrl);
  await page.locator("#profile-setup-name").fill("テスト");
  await page.locator("#profile-setup-form button[type=submit]").click();
  await page.locator("#profile-setup-overlay").waitFor({ state:"hidden" });
  let count = 0;
  page.shot = async (name) => { if (process.env.SHOTS) await page.screenshot({ path:path.join(process.env.SHOTS, `${t.name.slice(0, 4)}-${++count}-${name}.png`) }); };
  return page;
}
const pin = async (page) => { for (const digit of "3710") await page.click(`[data-parent-pin-digit="${digit}"]`); };
const parent = (page, text) => page.locator("#home-quest-parent-overlay").getByRole("button", { name:text, exact:true });
const done = async (page, card) => { await card.getByRole("button", { name:/できた/ }).click(); await page.waitForTimeout(400); await page.getByRole("button", { name:"できたよ！" }).click(); };
const saved = (page) => page.evaluate(() => { const store = window.MQProfileStorage.createProfileStorage(localStorage); return { quests:store.getHomeQuests(), progress:store.getRewardProgress() }; });
// きのう total 個のうち done 個できた子にして、開き直す。車は stage 段階で、エネルギー 0。お休みの車種も、育てた記録がある。
async function morning(page, { done, total, stage }) {
  await page.evaluate(({ done, total, stage }) => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage), rules = window.MQHomeQuest, id = store.getActiveProfileId();
    const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), before = rules.previousDate(today);
    let state = { on:true, quests:[] };
    for (let i = 0; i < total; i += 1) state = rules.saveQuest(state, { ...rules.TEMPLATES[i], startDate:before }, before, "q" + i).state;
    for (let i = 0; i < done; i += 1) state = rules.report(state, "q" + i, before, 1).state;
    store.updateHomeQuests(id, () => ({ state }));
    store.setRewardProgress(window.MQVehicleMaster.vehicles.map(({ resting }, index) => stage && (index < 3 || resting) ? { discovered:true, friendly:true, friendship:5, stage, energy:0, masterMedal:false } : { discovered:false, friendly:false, friendship:0, stage:1, energy:0, masterMedal:false }));
    store.commitRewardProgressWithPoints(store.getRewardProgress());
    store.setLevelAcknowledged(20); // ポイントの多い合成データなので、レベルアップのお知らせは出さない
  }, { done, total, stage });
  await page.reload();
  await page.locator("#startup-loader").waitFor({ state:"hidden" });
  await page.click("#start-button");
  await page.locator(".home-quest-gift").waitFor();
}
const ready = (page) => page.locator(".home-quest-gift-car:enabled").first().waitFor(); // 「？」から全部出るまで選べない
// 1コマごとに、ごほうびの幕が無いのにモード選択でもない瞬間と、後ろで切り替わった画面を記録する。
const watchScreens = (page) => page.evaluate(() => {
  window.seenScreens = new Set();
  const look = () => {
    const active = [...document.querySelectorAll(".screen.active")].map(({ id }) => id).join("+"), cover = document.querySelector(".home-quest-gift, dialog[open]");
    window.seenScreens.add(active + (cover ? "" : " むきだし"));
    requestAnimationFrame(look);
  };
  look();
});
const seenScreens = (page) => page.evaluate(() => [...window.seenScreens]);
const SMOOTH = ["start-screen", "mode-select-screen", "mode-select-screen むきだし"];
const onModeSelectAfter = async (page) => {
  const until = Date.now() + 60000; // たまごは「ひろってみる」などの操作を待つ
  while (Date.now() < until && !await page.evaluate(() => Boolean(document.querySelector("#mode-select-screen.active")) && !document.querySelector(".home-quest-gift"))) await page.waitForTimeout(200);
  await onModeSelect(page);
};
const onModeSelect = (page) => page.locator("#mode-select-screen.active").waitFor();

test("登録、できた！、おうちの人の確認", async (t) => {
  const page = await open(t);
  await page.click("#parent-settings-button"); await pin(page);
  await page.click("#parent-home-quest-open");
  const rows = page.locator("#home-quest-parent-overlay .home-quest-row"), titles = () => rows.locator("b").allInnerTexts();
  // 見本の5つが登録ずみで、はじめはオフ。子どもの画面には出ない
  assert.equal(await rows.count(), 5); await page.shot("off");
  await page.mouse.click(5, 300); // 枠の外を押しても閉じない
  const power = page.getByRole("switch", { name:"おうちクエストを使う" });
  assert.equal(await power.getAttribute("aria-checked"), "false");
  await parent(page, "閉じる").click(); await page.click("#start-button"); await onModeSelect(page);
  assert.equal(await page.locator(".home-quest-area").isVisible(), false);
  await page.click("#mode-select-back"); await page.click("#parent-settings-button"); await pin(page);
  await page.mouse.click(5, 300);
  await page.click("#parent-home-quest-open"); await power.click();
  assert.equal(await power.getAttribute("aria-checked"), "true");
  // 6点を持って動かす。途中で中断したら元のまま
  const before = await titles(), handle = rows.nth(4).locator(".home-quest-handle");
  await handle.scrollIntoViewIfNeeded();
  const grab = await handle.boundingBox(), third = await rows.nth(2).boundingBox();
  await page.mouse.move(grab.x + 20, grab.y + 20); await page.mouse.down(); await page.mouse.move(grab.x + 20, third.y + 15, { steps:6 }); await page.waitForTimeout(200); await page.shot("drag");
  await handle.dispatchEvent("pointercancel", { pointerId:1 }); await page.mouse.up();
  assert.deepEqual(await titles(), before);
  await page.mouse.move(grab.x + 20, grab.y + 20); await page.mouse.down(); await page.mouse.move(grab.x + 20, third.y + 15, { steps:6 }); await page.mouse.up();
  assert.deepEqual(await titles(), [before[0], before[1], before[4], before[2], before[3]]);
  await rows.nth(2).locator(".home-quest-handle").press("ArrowDown"); await page.keyboard.press("ArrowDown");
  assert.deepEqual(await titles(), before);
  for (let i = 0; i < 5; i += 1) { await rows.nth(0).getByRole("button", { name:/編集/ }).click(); await parent(page, "このクエストを消す").click(); await parent(page, "消す").click(); }
  await parent(page, "見本から選ぶ").click(); await parent(page, "はみがき").click(); await page.shot("form"); await parent(page, "保存する").click();
  await parent(page, "＋ 新しく作る").click();
  await page.getByLabel("名前", { exact:true }).fill("<b>かずのべんきょう</b>"); await parent(page, "保存する").click();
  assert.equal(await page.locator("#home-quest-parent-overlay .home-quest-row").count(), 2);
  await parent(page, "閉じる").click();
  await page.click("#start-button"); await onModeSelect(page);
  const cards = page.locator(".home-quest-card");
  assert.match(await cards.nth(1).innerText(), /<b>かずのべんきょう<\/b>/); // 名前は文字として出る
  // 「できた！」のあとで、できたかをたずねる
  await cards.nth(0).getByRole("button", { name:/できた/ }).click(); await page.waitForTimeout(400); await page.shot("ask");
  await page.getByRole("button", { name:"まだだよ" }).click();
  assert.match(await cards.nth(0).innerText(), /できた！/); assert.equal(await page.locator(".home-quest-ask").count(), 0);
  await done(page, cards.nth(0));
  assert.match(await cards.nth(0).innerText(), /やったよ！/);
  await page.click(".home-quest-parent-button"); await pin(page);
  await parent(page, "クリア（達成）にする").click(); await page.shot("confirm"); await parent(page, "確定する").click(); await parent(page, "閉じる").click();
  assert.match(await cards.nth(0).innerText(), /クリア/);
  await page.shot("cleared");
  // 報告がなくてもクリアにでき、いつ、おうちの人がしたかが残る。対象外は、選んだ日の名前で出す
  await page.click(".home-quest-parent-button"); await pin(page);
  const checks = page.locator("#home-quest-parent-overlay .home-quest-check-row");
  assert.match(await checks.nth(0).innerText(), /\d+:\d\d に報告\s+\d+:\d\d に、おうちの人がクリア（達成）にしました/);
  await checks.nth(1).locator("input").check(); assert.equal(await parent(page, "今日は対象外にする").isEnabled(), true);
  await parent(page, "クリア（達成）にする").click(); await parent(page, "確定する").click(); await page.shot("parent-cleared");
  assert.match(await checks.nth(1).locator("small").innerText(), /^\d+:\d\d に、おうちの人がクリア（達成）にしました$/);
  await parent(page, "閉じる").click();
  assert.deepEqual(page.errors, []);
});

test("「できたかな？」の途中で日付が変わったら、確認を閉じて、次の日の分にしない", async (t) => {
  const page = await open(t);
  await page.evaluate(() => { const store = window.MQProfileStorage.createProfileStorage(localStorage); store.updateHomeQuests(store.getActiveProfileId(), () => window.MQHomeQuest.setOn(null, true, new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10))); });
  await page.reload(); await page.locator("#startup-loader").waitFor({ state:"hidden" });
  await page.click("#start-button"); await onModeSelect(page);
  await page.locator(".home-quest-done").first().click(); await page.locator(".home-quest-ask").waitFor();
  await page.clock.setFixedTime(Date.now() + 864e5);
  await page.locator(".home-quest-ask").waitFor({ state:"detached", timeout:5000 });
  assert.equal(await page.locator(".home-quest-done").count(), 5);
  assert.equal(Object.values((await saved(page)).quests.days).some((day) => day.records), false);
  assert.deepEqual(page.errors, []);
});

test("朝のごほうび：保存に失敗したら選び直せて、1回だけ入る", async (t) => {
  const page = await open(t);
  await morning(page, { done:3, total:5, stage:3 });
  const cars = page.locator(".home-quest-gift-car");
  assert.equal(await page.locator(".home-quest-gift-car.is-secret:disabled").count(), 3);
  await page.shot("secret"); await ready(page);
  assert.deepEqual((await cars.locator("strong").allInnerTexts()).sort(), await page.evaluate(() => window.MQVehicleMaster.vehicles.slice(0, 3).map(({ nameJa }) => nameJa).sort())); // お休みの車種は出ない
  await page.waitForTimeout(400); await page.shot("choose");
  assert.equal(await page.locator(".home-quest-gift-count").innerText(), "3こ できた！");
  assert.equal(await cars.count(), 3);
  await page.evaluate(() => { window.realSet = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); }; });
  await cars.nth(1).click();
  assert.match(await page.locator(".home-quest-gift-message").innerText(), /もういちど/);
  await page.evaluate(() => { Storage.prototype.setItem = window.realSet; });
  assert.deepEqual((await saved(page)).progress.slice(0, 3).map((item) => item.energy), [0, 0, 0]);
  await cars.nth(1).click();
  const after = await saved(page);
  assert.deepEqual(after.progress.slice(0, 3).map((item) => item.energy).sort((a, b) => a - b), [0, 0, 12]);
  await page.locator(".home-quest-gift-movie").waitFor(); await page.waitForTimeout(6500); await page.shot("movie");
  await onModeSelect(page);
  await page.locator(".home-quest-gift").waitFor({ state:"detached", timeout:2000 }); // モード選択の上から、すっと消える
  await page.reload(); await page.locator("#startup-loader").waitFor({ state:"hidden" });
  await page.click("#start-button"); await onModeSelect(page);
  assert.equal(await page.locator(".home-quest-gift").count(), 0);
  assert.deepEqual(page.errors, []);
});

test("朝のごほうび：マーク、量、ルーレット、名前とゲージの順に出て、えらばなければ一番左で進む", async (t) => {
  const page = await open(t);
  await page.addInitScript(() => {
    window.giftLog = []; // [出てきたもの]
    const note = () => {
      const stage = document.querySelector(".home-quest-gift-stage");
      const now = stage ? [stage.querySelector(".home-quest-gift-paper") ? "paper" : "", ...["badges", "amounts"].map((name) => name + stage.querySelectorAll(`.home-quest-gift-${name} > :not(.is-waiting)`).length),
        "spin" + stage.querySelectorAll(".is-spinning").length, "stop" + stage.querySelectorAll(".is-stopped").length, stage.querySelector(".is-open strong") ? "open" : "", stage.querySelector(".collection-time-panel:not([hidden])")?.textContent ?? ""].join(" ") : "";
      if (now && window.giftLog.at(-1) !== now) window.giftLog.push(now);
      requestAnimationFrame(note);
    };
    requestAnimationFrame(note);
    addEventListener("DOMContentLoaded", () => { window.MQHomeQuestGift.CHOICE_SECONDS = 12; });
  });
  await morning(page, { done:3, total:3, stage:3 });
  const first = page.locator(".home-quest-gift-car").first();
  await page.locator(".home-quest-gift-car.is-chosen").waitFor({ timeout:40000 });
  assert.equal(await first.evaluate((node) => node.classList.contains("is-chosen")), true);
  const log = await page.evaluate(() => window.giftLog), shown = log.slice(0, log.findIndex((line) => line.includes("あと")));
  assert.deepEqual(shown, [" badges0 amounts0 spin0 stop0  ", "paper badges0 amounts0 spin0 stop0  ", ...[1, 2, 3].map((n) => `paper badges${n} amounts0 spin0 stop0  `), ...[1, 2].map((n) => `paper badges3 amounts${n} spin0 stop0  `),
    ...[0, 1, 2, 3].map((n) => `paper badges3 amounts2 spin${3 - n} stop${n}  `), "paper badges3 amounts2 spin0 stop3 open "]);
  assert.deepEqual(log.filter((line) => line.includes("あと")).map((line) => line.match(/あと(\d+)秒/)[1]), ["20", "10", "9", "8", "7", "6", "5", "4", "3", "2", "1"]);
  const name = await first.locator("strong").innerText();
  assert.deepEqual((await saved(page)).progress.slice(0, 3).map((item) => item.energy), await page.evaluate((name) => window.MQVehicleMaster.vehicles.slice(0, 3).map(({ nameJa }) => nameJa === name ? 30 : 0), name));
  await onModeSelectAfter(page);
  assert.deepEqual(page.errors, []);
});

test("朝のごほうび：別の画面で先に受け取り、差だけが残っていても、閉じて次へ進める", async (t) => {
  const page = await open(t);
  await morning(page, { done:1, total:2, stage:3 });
  const left = () => page.evaluate(() => { const store = window.MQProfileStorage.createProfileStorage(localStorage), today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10); return window.MQHomeQuest.gift(store.getHomeQuests(), today).amount; });
  assert.equal(await left(), 5);
  await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage), rules = window.MQHomeQuest, today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), date = rules.previousDate(today);
    store.updateHomeQuests(store.getActiveProfileId(), (value) => {
      const state = rules.give(value, rules.gift(value, today));
      return rules.decide(state, { date, ids:rules.view(state, date, today).map(({ id }) => id), action:"clear", today, now:1 });
    });
  });
  await ready(page);
  await page.locator(".home-quest-gift-car").nth(0).click();
  await onModeSelect(page);
  assert.deepEqual((await saved(page)).progress.slice(0, 3).map((item) => item.energy), [0, 0, 0]);
  assert.equal(await left(), 15);
  assert.deepEqual(page.errors, []);
});

test("朝のごほうび：満タンになったら、進化の演出のあとで、ほかの画面をはさまずモード選択へ進む", async (t) => {
  const page = await open(t);
  await morning(page, { done:3, total:3, stage:2 });
  await ready(page);
  assert.equal(await page.locator(".home-quest-gift-count").innerText(), "3こ ぜんぶ できた！");
  await watchScreens(page);
  await page.locator(".home-quest-gift-car").nth(0).click();
  await page.locator("#acquisition-movie").waitFor(); await page.waitForTimeout(1500); await page.shot("evolve");
  assert.equal((await saved(page)).progress.slice(0, 3).filter((item) => item.stage === 3).length, 1);
  await page.locator("#mode-select-screen.active").waitFor({ timeout:30000 });
  await page.locator(".home-quest-gift").waitFor({ state:"detached" }); await page.shot("after");
  assert.deepEqual((await seenScreens(page)).filter((screen) => !SMOOTH.includes(screen)), []);
  assert.deepEqual(page.errors, []);
});

test("朝のごほうび：車がまだ1台もないときは、パトカーに出会って、なかよしになる", async (t) => {
  const page = await open(t);
  await morning(page, { done:3, total:3, stage:0 });
  await ready(page); await page.waitForTimeout(400); await page.shot("first");
  const cars = page.locator(".home-quest-gift-car");
  assert.deepEqual(await cars.locator("strong").allInnerTexts(), ["パトカー"]);
  await watchScreens(page);
  await cars.click();
  await page.locator("#acquisition-movie").waitFor(); await page.waitForTimeout(1500); await page.shot("friend");
  const met = (await saved(page)).progress.filter((item) => item.discovered);
  assert.deepEqual(met.map(({ friendly, friendship, stage }) => [friendly, friendship, stage]), [[true, 5, 2]]);
  await page.locator("#mode-select-screen.active").waitFor({ timeout:30000 });
  await page.locator(".home-quest-gift").waitFor({ state:"detached" });
  assert.deepEqual((await seenScreens(page)).filter((screen) => !SMOOTH.includes(screen)), []);
  assert.deepEqual(page.errors, []);
});

test("QA：全車種が進化の直前で、ごほうびから進化まで進み、QAを終えると元の記録に戻る", async (t) => {
  const page = await open(t);
  const before = await saved(page);
  const admin = async () => { await page.click("#admin-settings-button"); for (const digit of "3710") await page.click(`[data-admin-pin-digit="${digit}"]`); };
  await admin(); await page.click("#admin-qa-toggle");
  await Promise.all([page.waitForEvent("load"), page.click('[data-qa-scenario="home-quest-gift"]')]);
  await page.locator("#start-screen.active").waitFor(); await page.locator("#startup-loader").waitFor({ state:"hidden" });
  await page.click("#start-button");
  await page.locator(".home-quest-gift").waitFor();
  const preset = (await saved(page)).progress;
  const kind = (item) => item.fusionEnergy === 300 ? "beast" + item.beastEnergy : item.hatched ? "buddy" + item.fusionEnergy : item.egg ? "egg" + item.energy : item.masterMedal ? "medal" + item.energy : item.friendly ? item.stage + ":" + item.energy : "heart" + item.friendship;
  const resting = await page.evaluate(() => window.MQVehicleMaster.vehicles.map((vehicle) => Boolean(vehicle.resting)));
  assert.ok(preset.every((item, index) => item.discovered !== resting[index]));
  assert.deepEqual([...new Set(preset.filter((item, index) => !resting[index]).map(kind))].sort(), ["2:29", "3:49", "4:99", "5:199", "beast0", "buddy299", "egg199", "heart4", "medal499"]);
  await ready(page); await page.waitForTimeout(400); await page.shot("qa");
  assert.equal(await page.locator(".home-quest-gift-car").count(), 3);
  // QA用の控えだけ保存できないときも、エネルギーだけ増えて、ごほうびが残ることはない。
  await page.evaluate(() => { const key = window.MQProfileStorage.createProfileStorage(localStorage).keys.qaState; window.realSet = Storage.prototype.setItem; Storage.prototype.setItem = function (name, value) { if (name === key) throw new DOMException("full", "QuotaExceededError"); return window.realSet.call(this, name, value); }; });
  await page.locator(".home-quest-gift-car").nth(1).click();
  assert.match(await page.locator(".home-quest-gift-message").innerText(), /もういちど/);
  await page.evaluate(() => { Storage.prototype.setItem = window.realSet; });
  assert.deepEqual((await saved(page)).progress, preset);
  await page.locator(".home-quest-gift-car").nth(1).click();
  await onModeSelectAfter(page); await page.shot("qa-after");
  const after = await saved(page);
  assert.equal(after.progress.filter((item, index) => kind(item) !== kind(preset[index])).length, 1);
  // 5個が登録ずみで、子どもの一覧とおうちの人の画面を試せる。どれもQA用の控えだけが変わる。
  const real = () => page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getActiveProfile().progress.homeQuests ?? null);
  const cards = page.locator(".home-quest-card");
  assert.equal(await cards.count(), 5);
  await cards.nth(0).scrollIntoViewIfNeeded(); await page.shot("qa-list");
  await done(page, cards.nth(0));
  await page.click(".home-quest-parent-button"); await pin(page);
  assert.equal(await page.locator("#home-quest-parent-overlay .home-quest-check-row").count(), 10); await page.shot("qa-parent");
  await parent(page, "クリア（達成）にする").click(); await parent(page, "確定する").click();
  assert.equal(await page.locator("#home-quest-parent-overlay .home-quest-check-row.is-cleared").count(), 6);
  await parent(page, "登録・編集する").click(); await page.shot("qa-quests");
  await parent(page, "見本から選ぶ").click(); await parent(page, "おかたづけ").click(); await parent(page, "保存する").click();
  assert.equal(await page.locator("#home-quest-parent-overlay .home-quest-row").count(), 6);
  await parent(page, "閉じる").click();
  assert.equal(await real(), before.quests);
  await page.reload(); await page.locator("#startup-loader").waitFor({ state:"hidden" });
  await admin();
  await Promise.all([page.waitForEvent("load"), page.click("#admin-qa-toggle")]);
  assert.deepEqual(await saved(page), before);
  assert.deepEqual(page.errors, []);
});

test("学習だけ終わり、おうちクエストが残っている日：学習のボーナスと虹のクリスタルを受け取ってから、続きができる", async (t) => {
  const page = await open(t);
  await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage), rules = window.MQHomeQuest, today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
    store.setDailyMission({ date:today, completedCounts:Object.fromEntries([...document.querySelectorAll(".mode-select-choice")].map(({ dataset }) => [dataset.mode, 9])) });
    store.setFusionLab({ invited:true, lights:2, lastLightDate:rules.previousDate(today) });
    window.MQVehicleRequest.record(localStorage, { profileId:store.getActiveProfileId(), date:today, skip:true }); // のりもののリクエストは回答ずみ
    let state = rules.setOn(null, true, today).state;
    for (const id of ["d1", "d2", "d3"]) state = rules.report(state, id, today, 1).state;
    store.updateHomeQuests(store.getActiveProfileId(), () => ({ state }));
    store.setRewardProgress([{ discovered:true, friendly:true, friendship:5, stage:2, energy:5, masterMedal:false }]);
  });
  const lights = () => page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getFusionLab().lights);
  await page.reload(); await page.locator("#startup-loader").waitFor({ state:"hidden" });
  await page.click("#start-button"); await onModeSelect(page);
  const banner = page.locator("#mode-select-mission-complete"), more = page.locator("#home-quest-continue");
  const shown = async () => [await banner.isVisible(), await page.locator("#quest-bonus-continue").isVisible(), await page.locator(".home-quest-area").isVisible(), await page.locator("#mission-complete-tomorrow").isVisible()];
  assert.deepEqual(await shown(), [true, true, false, false]); // 一覧は、画面の下からはみ出さない。「また明日」と言わない
  assert.equal(await more.textContent(), "おうちクエスト　あと2こ"); await page.shot("bonus-and-home");
  // 先におうちクエストへ寄り道しても、ボーナスは消えない
  await more.click(); assert.deepEqual(await shown(), [false, false, true, false]);
  await done(page, page.locator(".home-quest-card.is-open").first());
  await page.click(".home-quest-back"); assert.deepEqual(await shown(), [true, true, false, false]);
  await page.click("#quest-bonus-continue");
  await page.locator("#collection-grid .collection-card[data-vehicle='0']").click();
  await page.locator("#phonics-grow-accept").click();
  await page.locator("#fusion-lab-scene").waitFor({ timeout:30000 }); await page.shot("crystal");
  assert.equal(await lights(), 3); // おうちクエストを待たずに光る
  // コレクションを出て戻ると、ボーナスは受け取りずみで、残りのおうちクエストへ進める
  await page.locator("#fusion-lab-scene").waitFor({ state:"detached", timeout:60000 });
  await page.click("#collection-exit", { timeout:60000 }); await page.click("#collection-exit-yes"); await onModeSelect(page);
  assert.deepEqual(await shown(), [true, false, false, false]); await page.shot("after-bonus");
  await more.click(); await done(page, page.locator(".home-quest-card.is-open"));
  await banner.waitFor(); // 全部そろったら、元の画面へ戻る
  assert.deepEqual(await shown(), [true, false, false, true]); await page.shot("all-done");
  assert.equal(await more.textContent(), "おうちクエストを みる");
  await more.click(); await page.shot("list-done"); // 「ぜんぶ できた！」の見出しから、ボタンがはみ出さない
  const edge = (selector) => page.locator(selector).evaluate((node) => node.getBoundingClientRect().right);
  assert.ok(await edge(".home-quest-parent-button") < await edge(".home-quest-header"));
  assert.deepEqual([await lights(), await page.locator("#fusion-lab-scene").count(), page.errors], [3, 0, []]);
});

test("QA：学習だけ終わった日の画面を、ボタン1つで出せる。本当の記録は変わらない", async (t) => {
  const page = await open(t), before = await saved(page);
  const admin = async () => { await page.click("#admin-settings-button"); for (const digit of "3710") await page.click(`[data-admin-pin-digit="${digit}"]`); };
  await admin(); await page.click("#admin-qa-toggle");
  await Promise.all([page.waitForEvent("load"), page.click('[data-qa-scenario="home-quest-left"]')]);
  await page.locator("#mode-select-mission-complete").waitFor();
  assert.ok(await page.locator("#quest-bonus-continue").isVisible());
  assert.equal(await page.locator("#home-quest-continue").textContent(), "おうちクエスト　あと5こ"); await page.shot("qa-left");
  await page.click("#quest-bonus-continue"); await page.locator("#collection-grid .collection-card[data-vehicle='0']").click(); await page.locator("#phonics-grow-accept").click();
  await page.locator("#fusion-lab-scene").waitFor({ timeout:40000 });
  await page.reload(); await page.locator("#startup-loader").waitFor({ state:"hidden" });
  await admin(); await Promise.all([page.waitForEvent("load"), page.click("#admin-qa-toggle")]);
  assert.deepEqual([await saved(page), page.errors], [before, []]);
});
