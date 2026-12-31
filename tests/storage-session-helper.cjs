// MQ-176：本物のアプリを Chromium で動かし、端末に保存するものをひととおり書かせる。
// 時計と乱数を固定するので、同じコードなら同じ内容が保存される。通信は、メモリ上のデータベースと本物のサーバーのコードが返す。
//   const { written, deviceAfterPlay, deviceAfterDelete, … } = await runStorageSession({ browser, dist })
// dist を別の版のフォルダにすれば、保存されるキーと中身を2つの版で比べられる。
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const TYPES = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".png":"image/png", ".webp":"image/webp", ".svg":"image/svg+xml", ".mp3":"audio/mpeg", ".wav":"audio/wav" };
// どちらも「データ移行」が使える本物のアドレス。家庭アカウントは後のほうだけで動く。中身はすべてこのテストが返す。
const PLAIN_HOST = "https://mickey25lab.github.io", FAMILY_HOST = "https://mainichi-quest-63c.pages.dev";

async function createCloud() {
  const { createTestDb } = await import("./server/d1.mjs");
  const { createStore } = await import("../server/src/store.mjs");
  const { onRequest } = await import("../functions/api/[[path]].js");
  const DB = createTestDb(), operator = createStore(DB).forOperator("test");
  const home = await operator.createAccount({ label: "架空の家庭", userLimit: 3 });
  return { invite: await operator.createInvite(home.id), answer: (request) => onRequest({ env: { DB }, request }) };
}

async function openDevice(browser, dist, cloud, errors) {
  const context = await browser.newContext({ viewport: { width: 1194, height: 834 }, acceptDownloads: true });
  await context.route(/^https?:/, async (route) => {
    const request = route.request(), url = new URL(request.url());
    if (![PLAIN_HOST, FAMILY_HOST].includes(url.origin)) return route.abort();
    if (url.pathname.startsWith("/api/")) {
      const body = request.postDataBuffer();
      const result = await cloud.answer(new Request(url, { method: request.method(), headers: { ...await request.allHeaders(), origin: url.origin }, body: body ?? undefined }));
      return route.fulfill({ status: result.status, headers: Object.fromEntries(result.headers), body: await result.text() });
    }
    const file = path.join(dist, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname));
    if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || "application/octet-stream", body: fs.readFileSync(file) });
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.setFixedTime(new Date("2027-01-05T03:00:00Z"));
  await page.addInitScript(() => {
    // 書いたキーを、後で消されたものも含めて、すべて覚える（sessionStorage は、このアプリでは使っていない）。
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      const result = setItem.call(this, key, value);
      if (this === window.localStorage) setItem.call(sessionStorage, "written", JSON.stringify([...new Set([...JSON.parse(sessionStorage.getItem("written") || "[]"), key])]));
      return result;
    };
    // 演出の待ち時間を短くする。保存する内容には関係しない。
    const wait = window.setTimeout;
    window.setTimeout = (run, ms, ...rest) => wait(run, ms > 50 ? ms / 5 : ms, ...rest);
    // 開き直すたびに違う、しかし毎回同じ順番の乱数。
    const loads = Number(sessionStorage.getItem("loads") || 0) + 1;
    setItem.call(sessionStorage, "loads", String(loads));
    let seed = loads * 7919;
    Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    let ids = 0;
    crypto.randomUUID = () => `00000000-0000-4000-8000-${String(loads * 1000 + (ids += 1)).padStart(12, "0")}`;
  });
  return { context, page };
}

const dump = (page) => page.evaluate(() => ({ ...localStorage }));
const writtenKeys = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem("written") || "[]"));
const ready = async (page) => { await page.locator("#start-screen.active").waitFor(); await page.locator("#startup-loader").waitFor({ state: "hidden", timeout: 30000 }); };
const reopen = async (page) => { await page.reload(); await ready(page); };
async function openDeveloperTools(page) {
  await page.locator("#admin-settings-button").click();
  for (const digit of "3710") await page.locator(`[data-admin-pin-digit="${digit}"]`).click();
  await page.locator("#admin-panel-overlay").waitFor({ state: "visible" });
}
async function deletePlayer(page, name) {
  await openDeveloperTools(page);
  await page.locator("#player-delete-open").click();
  const select = page.locator("#player-delete-select");
  if (await select.isVisible()) await select.selectOption({ label: name });
  await page.locator("#player-delete-name").fill(name);
  await page.locator("#player-delete-confirm").click();
  await Promise.all([page.waitForEvent("load"), page.locator("#player-delete-final-confirm").click()]);
}

// 家庭アカウントのない端末：プレイヤーを2人作り、遊び、診断・QA・保存の失敗も通り、データを書き出す。
async function playOnDevice(page) {
  await page.goto(PLAIN_HOST + "/");
  await page.locator("#profile-setup-name").fill("そら");
  await page.locator("#profile-setup-form button[type=submit]").click();
  await ready(page);

  // 算数を1回、最後まで（学習の記録、ベストタイム、ミッション、育成）。
  await page.locator("#start-button").click();
  await page.locator("#mode-select-counting-1").click();
  await page.locator("#play-screen.active").waitFor();
  for (let question = 1; question <= 10; question += 1) {
    await page.waitForFunction((number) => document.getElementById("progress-count").textContent.replace(/\s/g, "") === `${number}/10`, question, { timeout: 20000 });
    await page.locator(`.counting-key[data-counting-number="${await page.locator("#counting-dots .counting-dot").count()}"]`).click();
  }
  await page.locator("#result-screen.active").waitFor({ timeout: 20000 });
  // ガレージ（コレクション）を見て、モード選択へ戻る。
  await page.locator("#collection-button").click();
  await page.locator("#collection-screen.active").waitFor({ timeout: 30000 });
  await page.locator("#collection-exit").click();
  await page.locator("#collection-exit-yes").click();
  await page.locator("#mode-select-screen.active").waitFor();

  // 問題の途中で BGM を切り、保存に失敗し、やめて戻ると知らせが出る。
  await page.locator("#mode-select-normal").click();
  await page.locator("#play-screen.active").waitFor();
  await page.locator("#bgm-toggle-button").click();
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    let first = true;
    Storage.prototype.setItem = function (key, value) {
      if (first) { first = false; throw new DOMException("The quota has been exceeded.", "QuotaExceededError"); }
      return setItem.call(this, key, value);
    };
    try { window.MQProfileStorage.createProfileStorage(localStorage).setBestTime(1234); } catch (_) {}
    Storage.prototype.setItem = setItem;
  });
  await page.locator("#quit-button").click();
  await page.locator("#quit-confirm-cancel").click();
  await page.locator("#save-failure-notice-close").click();

  // えいごのことば：3つのパートのテストの記録。画面の操作は word-lesson のテストで確かめているので、記録の場所だけを本物の関数で決める。
  // のりもののリクエスト：本物の部品で、投票待ちの目印と投票を残す。
  await page.evaluate(() => {
    const id = window.MQProfileStorage.createProfileStorage(localStorage).getActiveProfileId();
    for (const part of ["part1", "part2", "part3"]) localStorage.setItem(window.MQDolchTest.historyKey(id, part), JSON.stringify({ version: 1, runs: [], words: {}, lesson: { rounds: 3 } }));
    window.MQVehicleRequest.markPending(localStorage, { profileId: id, date: "2027-01-05" });
    window.MQVehicleRequest.record(localStorage, { profileId: id, date: "2027-01-05", selected: [window.MQVehicleRequestMaster[0].id] });
  });

  // 英単語テストを、画面から最後まで。
  await page.reload();
  await ready(page);
  await page.evaluate(() => { window.MQEnglishVoice = { prepare() {}, keepOpen() {}, stop() {}, speak(word, on) { window.saidWord = word; setTimeout(() => on.onend?.(), 5); } }; });
  await page.evaluate(() => new Promise((resolve) => {
    const id = window.MQProfileStorage.createProfileStorage(localStorage).getActiveProfileId();
    window.testDone = false;
    window.MQDolchTest.start({ profileId: id, part: "part1", onComplete: () => { window.testDone = true; }, onQuit() {} });
    resolve();
  }));
  await page.waitForFunction(() => window.saidWord);
  // カードは画面に出していないので、押す操作だけをコードで行う。
  await page.evaluate(async () => {
    const wait = (check) => new Promise((resolve) => { const id = setInterval(() => { if (check()) { clearInterval(id); resolve(); } }, 20); });
    const summary = () => !document.getElementById("dolch-test-summary").hidden;
    while (!summary()) {
      const card = document.querySelector(`#dolch-test-board .dt-card[data-word="${window.saidWord.toUpperCase()}"]`);
      if (card && !card.disabled && !document.querySelector(".dt-card-mark")) card.click();
      await wait(() => summary() || !document.querySelector(".dt-card-mark"));
    }
  });
  await reopen(page);

  // 2人目を作り、最初の子に戻す。
  await page.locator("#profile-switch-button").click();
  await page.locator("#profile-add-name").fill("うみ");
  await Promise.all([page.waitForEvent("load"), page.locator("#profile-add-form button[type=submit]").click()]);
  await ready(page);
  const [sora, umi] = await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).listProfiles().map((profile) => profile.profileId));
  await page.locator("#profile-switch-button").click();
  await Promise.all([page.waitForEvent("load"), page.locator(`#profile-list button[data-profile-id="${sora}"]`).click()]);
  await ready(page);

  // QA モードに入って、出る。
  await openDeveloperTools(page);
  await page.locator("#admin-qa-toggle").click();
  await Promise.all([page.waitForEvent("load"), page.locator('[data-qa-scenario="normal"]').click()]);
  await ready(page);
  await openDeveloperTools(page);
  await Promise.all([page.waitForEvent("load"), page.locator("#admin-qa-toggle").click()]);
  await ready(page);
  const afterPlay = await dump(page);

  // データ移行の書き出し。
  await openDeveloperTools(page);
  await page.locator("#mq-transfer-open").click();
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "① データを書き出す" }).click();
  const exported = JSON.parse(fs.readFileSync(await (await waiting).path(), "utf8"));
  await page.locator("#mq-transfer-dialog").getByRole("button", { name: "閉じる" }).click();

  // 診断。画面の大きさと BGM は開発者ツールのスイッチから、画像は専用のアドレスから。
  await page.locator("#admin-viewport-diagnostics-toggle").click();
  await page.evaluate(() => document.getElementById("admin-bgm-diagnostics-toggle").click()); // この行は、いまは隠してある
  await page.goto(PLAIN_HOST + "/?visual-diagnostics=1");
  await ready(page);
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForFunction(() => Object.keys(localStorage).filter((key) => /viewport-diagnostics-v|visual-diagnostics-v/.test(key)).length === 2, null, { timeout: 20000 });
  return { sora, umi, afterPlay, exported };
}

// 同じ記録を持つ、家庭アカウントのある端末：引き継ぎ、クラウドへの保存、控え、プレイヤーを消す。
async function useFamilyAccount(page, seed, invite) {
  await page.route(FAMILY_HOST + "/seed", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "" }));
  await page.goto(FAMILY_HOST + "/seed");
  await page.evaluate((entries) => { for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value); }, seed);
  await page.goto(FAMILY_HOST + "/");
  await ready(page);
  const title = (text) => page.locator("#family-title", { hasText: text }).waitFor({ timeout: 10000 });
  const press = (name) => page.locator("#family-overlay").getByRole("button", { name, exact: true }).click();
  await page.evaluate(() => document.getElementById("family-account-button").click());
  await title("マイクエへ ようこそ");
  await page.fill("#family-code", invite.code);
  await page.fill("#family-passphrase", invite.passphrase);
  await press("次へ");
  await title("復旧コードをメモしてください");
  await press("次へ");
  for (const [name, gender] of [["そら", "女の子"], ["うみ", "男の子"]]) {
    await page.locator(".family-row", { hasText: name }).getByRole("button", { name: "引き継ぐ" }).click();
    await title(`${name}さんの登録`);
    await press(gender);
    await page.getByLabel("生まれた年", { exact: true }).selectOption("2020");
    await page.getByLabel("生まれた月", { exact: true }).selectOption("4");
    await press("登録して引き継ぐ");
    await title("引き継ぎました");
    await page.locator(".family-row", { hasText: name }).getByText("引き継ぎ済み").waitFor();
  }
  await Promise.all([page.waitForEvent("load"), press("マイクエをはじめる")]);
  await ready(page);
  // クラウドの記録に置き換えるときの控え。別の端末で進んだ記録が返ってきたことにして、本物の部品を動かす。
  await page.evaluate(async () => {
    const key = Object.keys(localStorage).find((name) => name.endsWith("links-v1"));
    const links = JSON.parse(localStorage.getItem(key)).links;
    for (const userId of Object.keys(links)) {
      const profile = JSON.parse(localStorage.getItem(window.MQProfileStorage.keys.profiles)).profiles.find((item) => item.profileId === links[userId]);
      const { displayName, ...rest } = profile;
      const sync = window.MQFamilySync.createFamilySync({
        storage: localStorage, createStore: window.MQProfileStorage.createProfileStorage, readLinks: () => links,
        api: async () => ({ save: { version: 99, savedAt: 1, profile: { ...rest, bestRecords: { ...rest.bestRecords, bestTimeMs: 111 }, deviceRecords: { dolch: {}, vehicleRequests: [] } } } })
      });
      await sync.moveHere(userId, displayName, null, () => {});
    }
    // お友達のお知らせ：今日のクエストを終えたことを送った、という記録。
    const news = window.MQFriendNews.createFriendNews({ storage: localStorage, questClearDay: () => "2027-01-05", api: async () => ({ ok: true }) });
    await news.report(Object.keys(links));
  });
  const beforeDelete = await dump(page);
  await deletePlayer(page, "そら");
  await ready(page);
  const afterDelete = await dump(page);
  await deletePlayer(page, "うみ");
  await page.locator("#family-overlay").waitFor({ state: "visible" });
  return { beforeDelete, afterDelete, afterLastDelete: await dump(page) };
}

async function runStorageSession({ browser, dist = path.resolve(__dirname, "../dist") }) {
  const cloud = await createCloud(), errors = [];
  const first = await openDevice(browser, dist, cloud, errors);
  const { sora, umi, afterPlay, exported } = await playOnDevice(first.page);
  const firstDump = await dump(first.page), firstWritten = await writtenKeys(first.page);
  await first.context.close();
  const second = await openDevice(browser, dist, cloud, errors);
  const family = await useFamilyAccount(second.page, afterPlay, cloud.invite);
  const secondWritten = await writtenKeys(second.page);
  await second.context.close();
  assert.deepEqual(errors, []);
  return { profileIds: [sora, umi], written: [...new Set([...firstWritten, ...secondWritten])], afterPlay, exported, afterDiagnostics: firstDump, ...family };
}

module.exports = { runStorageSession };
