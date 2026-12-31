const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const browserExecutable = process.platform === "win32" ? "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe" : undefined;

const root = path.resolve(__dirname, "../dist");
let server;
let baseUrl;

test.before(async () => {
  server = http.createServer((request, response) => {
    const requestPath = new URL(request.url, "http://localhost").pathname;
    const relative = requestPath === "/" ? "index.html" : requestPath.replace(/^\//, "");
    const filePath = path.resolve(root, relative);
    if (!filePath.startsWith(root) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      response.writeHead(404); response.end("not found"); return;
    }
    const types = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".png":"image/png", ".webp":"image/webp", ".svg":"image/svg+xml", ".mp3":"audio/mpeg", ".wav":"audio/wav" };
    response.setHeader("content-type", types[path.extname(filePath)] || "application/octet-stream");
    fs.createReadStream(filePath).pipe(response);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => new Promise((resolve) => server.close(resolve)));

function watchErrors(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400 && !response.url().endsWith("/preview-meta.json")) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

async function createInitialProfile(page, name) {
  await page.goto(baseUrl);
  await page.locator("#profile-setup-overlay").waitFor({ state: "visible" });
  await page.locator("#profile-setup-name").fill(name);
  await page.locator("#profile-setup-form button[type=submit]").click();
  await page.locator("#profile-setup-overlay").waitFor({ state: "hidden" });
}

async function enterAdminPinDigits(page, pin) {
  for (const digit of String(pin)) await page.locator(`[data-admin-pin-digit="${digit}"]`).click();
}
async function unlockAdmin(page, pin = "3710") {
  await page.locator("#admin-settings-button").click();
  await page.locator("#admin-pin-overlay").waitFor({ state: "visible" });
  await enterAdminPinDigits(page, pin);
  if (pin === "3710") await page.locator("#admin-panel-overlay").waitFor({ state: "visible" });
}

async function enterQaMode(page) {
  await unlockAdmin(page);
  assert.equal(await page.locator("#admin-qa-toggle").getAttribute("aria-checked"), "false");
  await page.locator("#admin-qa-toggle").click();
  await Promise.all([
    page.waitForEvent("load"),
    page.locator('[data-qa-scenario="normal"]').click()
  ]);
  assert.equal(await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getActiveQaState().qaEnabled), true);
  await page.locator("#profile-setup-overlay").waitFor({ state: "hidden" });
}

async function exitQaMode(page) {
  await unlockAdmin(page);
  assert.equal(await page.locator("#admin-qa-toggle").getAttribute("aria-checked"), "true");
  await Promise.all([
    page.waitForEvent("load"),
    page.locator("#admin-qa-toggle").click()
  ]);
  assert.equal(await page.evaluate(() => Boolean(window.MQProfileStorage.createProfileStorage(localStorage).getActiveQaState().qaEnabled)), false);
  await page.locator("#profile-setup-overlay").waitFor({ state: "hidden" });
}

test("admin PIN gates QA and the old direct controls are absent", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}) });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1400, height: 1050 } });
  const page = await context.newPage();
  const errors = watchErrors(page);
  await createInitialProfile(page, "管理確認");

  assert.equal(await page.locator("#qa-mode-toggle").count(), 0);
  assert.equal(await page.locator("#developer-reset-button").count(), 0);
  assert.equal(await page.locator("#developer-reset-confirm").count(), 0);
  assert.equal(await page.locator("#admin-settings-button").isVisible(), true);
  await page.locator("#admin-settings-button").click();
  await page.locator("#admin-pin-overlay").waitFor({ state: "visible" });
  assert.equal(await page.locator("#admin-pin-input").getAttribute("readonly"), "");
  assert.equal(await page.locator("[data-admin-pin-digit]").count(), 10);
  await page.locator("#admin-pin-cancel").click();

  await unlockAdmin(page, "1234");
  assert.equal(await page.locator("#admin-panel-overlay").isVisible(), false);
  assert.match(await page.locator("#admin-pin-error").textContent(), /ちがいます/);
  assert.equal(await page.locator("#admin-pin-input").inputValue(), "");
  await enterAdminPinDigits(page, "371");
  assert.equal(await page.locator("#admin-panel-overlay").isVisible(), false);
  await page.locator("#admin-pin-backspace").click();
  await page.locator('[data-admin-pin-digit="1"]').click();
  assert.equal(await page.locator("#admin-pin-input").inputValue(), "371");
  await page.locator("#admin-pin-clear").click();
  assert.equal(await page.locator("#admin-pin-input").inputValue(), "");
  await enterAdminPinDigits(page, "3710");
  await page.locator("#admin-panel-overlay").waitFor({ state: "visible" });
  assert.equal(await page.locator("#admin-qa-toggle").getAttribute("aria-checked"), "false");
  assert.deepEqual(errors, []);
});

test("parent can re-enable today's collection and admin can re-enable opening movie only for the selected profile", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}) });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1400, height: 1050 } });
  const page = await context.newPage();
  const errors = watchErrors(page);
  await createInitialProfile(page, "A");

  const seeded = await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    const profileA = store.getActiveProfile();
    const parts = new Intl.DateTimeFormat("en-US", { timeZone:"Asia/Tokyo", year:"numeric", month:"2-digit", day:"2-digit" }).formatToParts(new Date());
    const values = Object.fromEntries(parts.filter(({ type }) => type !== "literal").map(({ type, value }) => [type, value]));
    const dateKey = `${values.year}-${values.month}-${values.day}`;
    store.setTopCollectionLastUsedJst(dateKey);
    store.setOpeningMovieLastPlayedJst(dateKey);
    const profileB = store.createProfile("B");
    store.setTopCollectionLastUsedJst(dateKey);
    store.setOpeningMovieLastPlayedJst(dateKey);
    store.setActiveProfile(profileA.profileId);
    return { profileAId: profileA.profileId, profileBId: profileB.profileId, dateKey };
  });
  await page.reload();
  assert.equal(await page.locator("#top-collection-button").isDisabled(), true);

  await page.locator("#parent-settings-button").click();
  for (const digit of "3710") await page.locator(`[data-parent-pin-digit="${digit}"]`).click();
  await page.locator("#parent-settings-overlay").waitFor({ state: "visible" });
  await page.locator("#parent-reenable-collection").click();
  assert.equal(await page.locator("#top-collection-button").isDisabled(), false);
  await page.locator("#parent-settings-close").click();
  await unlockAdmin(page);
  assert.equal(await page.locator("#admin-reenable-collection").count(), 0);
  await page.locator("#admin-reenable-opening-movie").click();

  const after = await page.evaluate(({ profileAId, profileBId }) => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    const active = { collection: store.getTopCollectionLastUsedJst(), movie: store.getOpeningMovieLastPlayedJst() };
    store.setActiveProfile(profileBId);
    const other = { collection: store.getTopCollectionLastUsedJst(), movie: store.getOpeningMovieLastPlayedJst() };
    store.setActiveProfile(profileAId);
    return { active, other };
  }, seeded);
  assert.deepEqual(after.active, { collection: null, movie: null });
  assert.deepEqual(after.other, { collection: seeded.dateKey, movie: seeded.dateKey });

  await page.reload();
  assert.equal(await page.locator("#top-collection-button").isDisabled(), false);
  assert.deepEqual(errors, []);
});

test("new profile, profile separation, persistence, and game smoke", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}) });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1400, height: 1050 } });
  const page = await context.newPage();
  const errors = watchErrors(page);
  await page.goto(baseUrl);

  await assert.doesNotReject(() => page.locator("#profile-setup-overlay").waitFor({ state: "visible" }));
  await page.locator("#profile-setup-name").fill("すみれ");
  await page.locator("#profile-setup-form button[type=submit]").click();
  await page.locator("#profile-setup-overlay").waitFor({ state: "hidden" });
  assert.equal(await page.locator("#active-profile-name").textContent(), "すみれ");

  const profileA = await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getActiveProfile());
  await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    store.setRewardProgress(Array.from({ length: 20 }, (_, index) => ({ discovered:index === 0, friendship:index === 0 ? 5 : 0, friendly:index === 0, stage:index === 0 ? 2 : 1, energy:0, masterMedal:false })));
  });

  await page.locator("#profile-switch-button").click();
  await page.locator("#profile-add-name").fill("みなと");
  await page.locator("#profile-add-form button[type=submit]").click();
  await page.waitForLoadState("load");
  assert.equal(await page.locator("#active-profile-name").textContent(), "みなと");
  assert.equal(await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getRewardProgress()), null);

  await page.locator("#profile-switch-button").click();
  await page.locator(`#profile-list button[data-profile-id="${profileA.profileId}"]`).click();
  await page.waitForLoadState("load");
  assert.equal(await page.locator("#active-profile-name").textContent(), "すみれ");
  assert.equal(await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getRewardProgress()[0].discovered), true);

  await page.reload();
  assert.equal(await page.locator("#active-profile-name").textContent(), "すみれ");
  await page.locator("#start-button").click();
  await page.locator("#mode-select-screen.active").waitFor();
  await page.locator("#mode-select-normal").click();
  await page.locator("#play-screen.active").waitFor();
  assert.match(await page.locator("#problem-card").textContent(), /÷/);
  assert.deepEqual(errors, []);
});

// MQ-154：遊んでいる間に保存が失敗したら、問題の途中では知らせず、モード選択に戻ったときに1日1回だけ知らせる。
test("a save that fails during play is announced once, after the child leaves the round", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}) });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1194, height: 834 } });
  const page = await context.newPage();
  const errors = watchErrors(page);
  await createInitialProfile(page, "すみれ");
  await page.locator("#startup-loader").waitFor({ state: "hidden", timeout: 30000 });
  const notice = page.locator("#save-failure-notice");
  const leaveRound = async () => {
    await page.locator("#quit-button").click();
    await page.locator("#quit-confirm-cancel").click();
    await page.locator("#mode-select-screen.active").waitFor();
  };
  const startRound = async () => {
    await page.locator("#mode-select-normal").click();
    await page.locator("#play-screen.active").waitFor();
  };
  // 遊んでいる間、プロフィールの保存だけが「保存領域がいっぱい」で失敗する。
  const failOneSave = () => page.evaluate(() => {
    const originalSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "warizan-robot:profiles-v1") throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      return originalSet.call(this, key, value);
    };
    let name = null;
    try { window.MQProfileStorage.createProfileStorage(localStorage).setBestTime(1234); } catch (error) { name = error.name; }
    Storage.prototype.setItem = originalSet;
    return name;
  });

  await page.locator("#start-button").click();
  await page.locator("#mode-select-screen.active").waitFor();
  assert.equal(await notice.isVisible(), false, "失敗がなければ出ない");
  await startRound();
  assert.equal(await failOneSave(), "QuotaExceededError");
  assert.deepEqual(await page.evaluate(() => window.MQProfileStorage.getSaveFailureDiagnostics().map((entry) => [entry.operation, entry.target, entry.errorName])), [["setBestTime", "profiles", "QuotaExceededError"]]);
  await page.waitForTimeout(300);
  assert.equal(await notice.isVisible(), false, "問題の途中では出ない");
  assert.match(await page.locator("#problem-card").textContent(), /÷/);

  await leaveRound();
  await notice.waitFor({ state: "visible" });
  assert.equal(await notice.getAttribute("role"), "dialog");
  assert.equal(await page.evaluate(() => document.getElementById(document.getElementById("save-failure-notice").getAttribute("aria-labelledby")).innerText.replace(/\s+/g, " ")), "ごめんね、きろくを ほぞん できなかったよ。");
  const text = (await notice.innerText()).replace(/\s+/g, " ");
  for (const line of [
    "ごめんね、きろくを ほぞん できなかったよ。",
    "タブレットの なかが いっぱい みたい。",
    "つぎに マイクエを する まえに、 おうちの ひとに この がめんを みせてね。",
    "保護者の方へ：端末の空き容量が足りず、学習の記録を保存できませんでした。写真や使っていないアプリを整理して、空きを増やしてください。"
  ]) assert.ok(text.includes(line), `「${line}」が見える：${text}`);
  assert.ok(!text.includes("のこせなかったみたい") && !text.includes("プライベートブラウズ"), "別の原因の文は見えない");
  assert.equal(await page.evaluate(() => document.activeElement.id), "save-failure-notice-close");
  // カードが画面からはみ出さず、中の文が切れない。
  const fit = await page.evaluate(() => {
    const card = document.querySelector("#save-failure-notice .answer-confirm-card"), box = card.getBoundingClientRect();
    return { inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight, clipped: card.scrollHeight > card.clientHeight || card.scrollWidth > card.clientWidth };
  });
  assert.deepEqual(fit, { inside: true, clipped: false });
  // 出ている間、うしろのモードは押せない。
  assert.equal(await page.evaluate(() => { const box = document.getElementById("mode-select-normal").getBoundingClientRect(); return Boolean(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)?.closest("#save-failure-notice")); }), true);

  const savedBefore = await page.evaluate(() => localStorage.getItem("warizan-robot:profiles-v1"));
  await page.getByRole("button", { name: "わかった" }).click();
  await notice.waitFor({ state: "hidden" });
  assert.equal(await page.locator("#mode-select-screen.active").count(), 1, "閉じると、元のモード選択のまま");
  assert.equal(await page.evaluate(() => localStorage.getItem("warizan-robot:profiles-v1")), savedBefore, "閉じても、保存済みの記録は変わらない");

  // 同じ日には、また失敗しても、戻っても、開き直しても出ない。遊びは止まらない。
  await startRound();
  assert.equal(await failOneSave(), "QuotaExceededError");
  await leaveRound();
  await page.locator("#mode-select-back").click();
  await page.locator("#start-screen.active").waitFor();
  await page.waitForTimeout(300);
  assert.equal(await notice.isVisible(), false, "同じ日には、もう出ない");
  await page.reload();
  await page.locator("#startup-loader").waitFor({ state: "hidden", timeout: 30000 });
  await page.locator("#start-screen.active").waitFor();
  await page.waitForTimeout(300);
  assert.equal(await notice.isVisible(), false, "開き直しても、同じ日には出ない");

  // 次の日に開くと、前の日に知らせた後の失敗（端末に残った控え）を、起動の絵が終わったトップ画面で知らせる。Escape でも閉じる。
  const shownKey = await page.evaluate(() => window.MQSaveFailureNotice.shownKey);
  await page.evaluate((key) => {
    const shown = JSON.parse(localStorage.getItem(key));
    const day = 24 * 60 * 60 * 1000;
    localStorage.setItem(key, JSON.stringify({ date: new Date(shown.at - day + 9 * 60 * 60 * 1000).toISOString().slice(0, 10), at: shown.at - day }));
  }, shownKey);
  await page.addInitScript(() => window.addEventListener("mique-startup-finished", () => { window.noticeOpenAtStartupEnd = !document.getElementById("save-failure-notice").hidden; }));
  await page.reload();
  await notice.waitFor({ state: "visible", timeout: 30000 });
  assert.equal(await page.locator("#startup-loader").isHidden(), true, "起動の絵が終わってから出る");
  assert.equal(await page.evaluate(() => window.noticeOpenAtStartupEnd), false, "起動の絵が終わる前には出ていない");
  assert.equal(await page.locator("#start-screen.active").count(), 1);
  await page.keyboard.press("Escape");
  await notice.waitFor({ state: "hidden" });
  assert.deepEqual(errors, []);
});

// MQ-174：最後の問題に答えたところで保存領域がいっぱいになっても、結果の画面まで進み、保存できるようになったら1回だけ保存する。
test("a full device at the end of a round still shows the result, and the round is stored once when saving works again", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}) });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1194, height: 834 } });
  const page = await context.newPage();
  const errors = watchErrors(page);
  await createInitialProfile(page, "あおい");
  // どの乗り物も「なかよし」で、1問につきエネルギーが3ふえる。
  await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    store.commitRewardProgressWithPoints(window.MQVehicleMaster.vehicles.map(() => ({ discovered:true, friendship:5, friendly:true, stage:3, energy:10, masterMedal:false })));
    store.setLevelAcknowledged(50); // レベルアップの画面は、このテストの対象ではない。
    store.setCapsulePowerUpShownJst("2026-12-31"); // カプセルのお知らせ（MQ-170）も同じ。
  });
  await page.reload();
  await page.locator("#startup-loader").waitFor({ state: "hidden", timeout: 30000 });
  await page.evaluate(() => {
    const originalSet = Storage.prototype.setItem;
    window.deviceFull = false;
    Storage.prototype.setItem = function (key, value) {
      if (window.deviceFull && key === "warizan-robot:profiles-v1") throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      return originalSet.call(this, key, value);
    };
  });
  const stored = () => page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage), progress = store.getRewardProgress();
    return { energy:progress.reduce((sum, entry) => sum + entry.energy - 10, 0), counts:store.getDailyMission().completedCounts, bestTime:store.getBestTime() !== null };
  });
  const nothing = { energy:0, counts:{}, bestTime:false }, once = { energy:30, counts:{ counting1:1 }, bestTime:true };
  const notice = page.locator("#save-failure-notice");

  await page.locator("#start-button").click();
  await page.locator("#mode-select-counting-1").click();
  await page.locator("#play-screen.active").waitFor();
  for (let question = 1; question <= 10; question += 1) {
    await page.waitForFunction((number) => document.getElementById("progress-count").textContent.replace(/\s/g, "") === `${number}/10`, question, { timeout: 20000 });
    if (question === 10) await page.evaluate(() => { window.deviceFull = true; });
    await page.locator(`.counting-key[data-counting-number="${await page.locator("#counting-dots .counting-dot").count()}"]`).click();
  }
  await page.locator("#result-screen.active").waitFor({ timeout: 20000 });
  assert.equal((await page.locator("#result-correct-count").textContent()).trim(), "10 / 10");
  assert.equal(await notice.isVisible(), false, "結果の画面では、まだ知らせない");
  assert.deepEqual(await stored(), nothing);

  // コレクションを見てからモード選択へ戻る、ふつうの道。
  await page.locator("#collection-button").click();
  await page.locator("#collection-screen.active").waitFor({ timeout: 30000 });
  await page.locator("#collection-exit").click();
  await page.locator("#collection-exit-yes").click();
  await page.locator("#mode-select-screen.active").waitFor();
  await notice.waitFor({ state: "visible" });
  assert.match(await notice.innerText(), /端末の空き容量が足りず/);
  await page.getByRole("button", { name: "わかった" }).click();
  await notice.waitFor({ state: "hidden" });
  assert.deepEqual(await stored(), nothing, "まだいっぱいの間は、何も保存されない");

  // 空きができたら、次にトップ画面へ戻ったときに保存する。何度行き来しても増えない。
  await page.evaluate(() => { window.deviceFull = false; });
  for (let visit = 0; visit < 2; visit += 1) {
    await page.locator("#mode-select-back").click();
    await page.locator("#start-screen.active").waitFor();
    assert.deepEqual(await stored(), once);
    await page.locator("#start-button").click();
    await page.locator("#mode-select-screen.active").waitFor();
  }
  assert.equal(await notice.isVisible(), false);
  await page.reload();
  assert.deepEqual(await stored(), once, "開き直しても、1回分のまま");
  assert.deepEqual(errors, []);
});

test("unfinished acquisition is not persisted and QA preset does not add history", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}) });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1400, height: 1050 } });
  const page = await context.newPage();
  const errors = watchErrors(page);
  await createInitialProfile(page, "履歴確認");
  await page.locator("#start-button").click();
  await page.locator("#mode-select-normal").click();
  await page.locator("#play-screen.active").waitFor();
  const match = (await page.locator("#problem-card").textContent()).match(/(\d+)\s*÷\s*(\d+)/);
  assert.ok(match);
  const dividend = Number(match[1]);
  const divisor = Number(match[2]);
  const clickDigits = async (value) => {
    for (const digit of String(value)) await page.locator(`.number-key[data-number="${digit}"]`).click();
  };
  await clickDigits(Math.floor(dividend / divisor));
  const remainder = dividend % divisor;
  if (remainder === 0) await page.locator("#no-remainder-key").click();
  else {
    await page.locator("#remainder-key").click();
    await clickDigits(remainder);
  }
  // The first discovery appears in play but is not persisted until the full round ends.
  await page.waitForFunction(() => {
    const progress = window.MQProfileStorage.createProfileStorage(localStorage).getRewardProgress();
    return progress === null || progress.every((entry) => !entry.discovered);
  });
  assert.equal(await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getAcquisitionHistory().length), 0);
  await page.reload();
  assert.equal(await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getAcquisitionHistory().length), 0);
  const reloadedProgress = await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getRewardProgress());
  assert.ok(reloadedProgress === null || reloadedProgress.every((entry) => !entry.discovered));
  await enterQaMode(page);
  assert.equal(await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getAcquisitionHistory().length), 0);
  assert.deepEqual(errors, []);
});

test("legacy migration copies progress and keeps legacy keys", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}) });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1400, height: 1050 } });
  const page = await context.newPage();
  const errors = watchErrors(page);
  const progress = Array.from({ length: 20 }, (_, index) => ({ discovered:index < 2, friendship:index < 2 ? 5 : 0, friendly:index < 2, stage:index < 2 ? 3 : 1, energy:0, masterMedal:false }));
  await page.addInitScript((seed) => {
    localStorage.setItem("warizan-robot:reward-progress-phase1-v1", JSON.stringify(seed));
    localStorage.setItem("warizan-robot:best-time-ms", "4567");
  }, progress);
  await page.goto(baseUrl);
  assert.match(await page.locator("#profile-setup-message").textContent(), /ひきつぎ/);
  await page.locator("#profile-setup-name").fill("これまでのデータ");
  await page.locator("#profile-setup-form button[type=submit]").click();
  await page.locator("#profile-setup-overlay").waitFor({ state: "hidden" });

  const result = await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    return {
      profile: store.getActiveProfile(),
      migrated: store.getMigrationState(),
      oldProgress: localStorage.getItem("warizan-robot:reward-progress-phase1-v1"),
      oldBest: localStorage.getItem("warizan-robot:best-time-ms")
    };
  });
  assert.equal(result.profile.displayName, "これまでのデータ");
  assert.equal(result.profile.progress.rewardProgressPhase1[0].discovered, true);
  assert.equal(result.profile.bestRecords.bestTimeMs, 4567);
  assert.equal(result.migrated.migrationCompleted, true);
  assert.equal(result.oldProgress, JSON.stringify(progress));
  assert.equal(result.oldBest, "4567");
  assert.deepEqual(errors, []);
});

test("new profile returns to its exact empty progress after QA mode and reload", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}) });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1400, height: 1050 } });
  const page = await context.newPage();
  const errors = watchErrors(page);
  await createInitialProfile(page, "新規QA");

  const before = await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getProgressSnapshot());
  await enterQaMode(page);
  const during = await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getProgressSnapshot());
  assert.ok(during.rewardProgress.some((item) => item.discovered));
  assert.ok(during.collection.some((stage) => stage > 0));

  await page.locator("#top-collection-button").click();
  await page.locator("#collection-screen.active").waitFor();
  await page.reload(); // Admin gear is on TOP, not inside the collection screen.
  await exitQaMode(page);
  assert.deepEqual(await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getProgressSnapshot()), before);
  await page.reload();
  const afterReload = await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getProgressSnapshot());
  assert.deepEqual(afterReload, before);
  assert.equal(afterReload.rewardProgress, null);
  assert.ok(afterReload.collection.every((stage) => stage === 0));
  assert.deepEqual(errors, []);
});

test("QA restores existing progress exactly and does not affect another profile", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}) });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1400, height: 1050 } });
  const page = await context.newPage();
  const errors = watchErrors(page);
  await createInitialProfile(page, "A");

  const result = await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    const profileA = store.getActiveProfile();
    const progressA = Array.from({ length: 20 }, (_, index) => ({
      discovered: index < 3, friendship: index < 3 ? 5 : 0, friendly: index < 3,
      stage: index === 0 ? 3 : index === 1 ? 4 : index === 2 ? 5 : 1,
      energy: index < 3 ? index + 7 : 0, masterMedal: false
    }));
    store.setRewardProgress(progressA);
    store.setCollectionStages(progressA.map((item) => item.discovered ? item.stage - 1 : 0));
    const snapshotA = store.getProgressSnapshot();
    const profileB = store.createProfile("B");
    const progressB = Array.from({ length: 20 }, (_, index) => ({
      discovered: index === 5, friendship: index === 5 ? 2 : 0, friendly: false,
      stage: index === 5 ? 2 : 1, energy: 0, masterMedal: false
    }));
    store.setRewardProgress(progressB);
    store.setCollectionStages(progressB.map((item) => item.discovered ? 1 : 0));
    const snapshotB = store.getProgressSnapshot();
    store.setActiveProfile(profileA.profileId);
    return { profileA, profileB, snapshotA, snapshotB };
  });
  await page.reload();

  await enterQaMode(page);
  await exitQaMode(page);
  assert.deepEqual(await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getProgressSnapshot()), result.snapshotA);
  await page.reload();
  assert.deepEqual(await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getProgressSnapshot()), result.snapshotA);

  const profilesAfter = await page.evaluate(({ profileAId, profileBId }) => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    store.setActiveProfile(profileBId);
    const snapshotB = store.getProgressSnapshot();
    store.setActiveProfile(profileAId);
    const snapshotA = store.getProgressSnapshot();
    return { snapshotA, snapshotB };
  }, { profileAId: result.profileA.profileId, profileBId: result.profileB.profileId });
  assert.deepEqual(profilesAfter.snapshotA, result.snapshotA);
  assert.deepEqual(profilesAfter.snapshotB, result.snapshotB);
  assert.deepEqual(errors, []);
});

test("collection-only fallback persists transition-consistent progress for every stage", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}) });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1400, height: 1050 } });
  const page = await context.newPage();
  const errors = watchErrors(page);
  await createInitialProfile(page, "旧コレクション");
  await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    store.setRewardProgress(null);
    store.setCollectionStages([0, 1, 2, 3, 4, 5, ...Array(14).fill(0)]);
  });
  await page.reload();

  const snapshot = await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getProgressSnapshot());
  assert.deepEqual(snapshot.collection.slice(0, 6), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(snapshot.rewardProgress.slice(0, 6).map(({ friendship, friendly, stage, masterMedal }) => ({ friendship, friendly, stage, masterMedal })), [
    { friendship: 0, friendly: false, stage: 1, masterMedal: false },
    { friendship: 0, friendly: false, stage: 2, masterMedal: false },
    { friendship: 5, friendly: true, stage: 3, masterMedal: false },
    { friendship: 5, friendly: true, stage: 4, masterMedal: false },
    { friendship: 5, friendly: true, stage: 5, masterMedal: false },
    { friendship: 5, friendly: true, stage: 5, masterMedal: true }
  ]);
  assert.ok(snapshot.rewardProgress.filter((item) => item.stage >= 3).every((item) => item.friendly && item.friendship === 5));
  assert.deepEqual(errors, []);
});

// MQ-160：開発者ツールの「このプレイヤーのデータを消す」（記録を0に戻すだけで、クラウドは変えない）は廃止した。
// 記録を0に戻す保存の動き（resetActiveProfileData）は tests/profile-storage.test.cjs で確かめる。
test("developer tools have no reset-to-zero button; the only delete entrance sits right above the back button (MQ-160)", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}) });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1400, height: 1050 } });
  const page = await context.newPage();
  const errors = watchErrors(page);
  await createInitialProfile(page, "A");
  const before = await page.evaluate(() => ({ ...localStorage }));

  await unlockAdmin(page);
  assert.equal(await page.locator("#admin-reset-button, #admin-reset-confirm-overlay, #admin-reset-confirm, #admin-reset-cancel").count(), 0);
  assert.equal(await page.getByText("このプレイヤーのデータを消す").count(), 0);
  const open = page.locator("#admin-panel-overlay #player-delete-open");
  assert.equal(await open.count(), 1);
  assert.equal(await open.textContent(), "プレイヤーを消す");
  assert.equal(await open.isVisible(), true);
  // 「もどる」のすぐ上に、同じ幅で並ぶ。
  const order = await page.evaluate(() => {
    const button = document.getElementById("player-delete-open");
    const close = document.getElementById("admin-panel-close");
    const a = button.getBoundingClientRect(), b = close.getBoundingClientRect();
    return { next: button.nextElementSibling === close, closeText: close.textContent, sameWidth: Math.abs(a.width - b.width) < 1, above: a.bottom <= b.top };
  });
  assert.deepEqual(order, { next: true, closeText: "もどる", sameWidth: true, above: true });

  // 開いて「やめる」で閉じると、押したボタンにフォーカスが戻り、何も変わらない。
  await open.click();
  await page.locator("#player-delete-overlay").waitFor({ state: "visible" });
  await page.locator("#player-delete-cancel").click();
  await page.locator("#player-delete-overlay").waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => document.activeElement.id), "player-delete-open");
  // 背景を押すと、開発者ツールが閉じる（廃止した確認画面の後始末に頼っていない）。
  await page.locator("#admin-panel-overlay").click({ position: { x: 5, y: 5 } });
  await page.locator("#admin-panel-overlay").waitFor({ state: "hidden" });
  assert.deepEqual(await page.evaluate(() => ({ ...localStorage })), before);
  assert.deepEqual(errors, []);
});

test("completed quest offers a chosen vehicle charge once, surviving reload", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}) });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport:{width:1024,height:665}, hasTouch:true, isMobile:true });
  const page = await context.newPage();
  const errors = watchErrors(page);
  await createInitialProfile(page, "クエストテスト");
  const date = await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    const profileId = store.getActiveProfileId();
    // Only わり算計算 is asked for today: every other mode that is on for a new player is set to 0.
    const settings = store.getProfileLearningSettings(profileId);
    const dailyTargetCounts = Object.fromEntries([...Object.keys(settings.dailyTargetCounts), "dolch-basic-test"].map((mode) => [mode, mode === "normal" ? 1 : 0]));
    store.setProfileLearningSettings(profileId,{...settings,dailyTargetCounts});
    const parts = new Intl.DateTimeFormat("en-US", {timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
    const fields = Object.fromEntries(parts.filter((part)=>part.type!=="literal").map((part)=>[part.type,part.value]));
    const today = fields.year + "-" + fields.month + "-" + fields.day;
    store.setDailyMission({ date:today, completedCounts:{ normal:1 }});
    const progress = Array.from({length:20}, (_,i)=>({discovered:i===0,friendship:0,friendly:false,stage:i===0?2:1,energy:0,masterMedal:false}));
    store.setRewardProgress(progress);
    store.setCollectionStages(progress.map((p)=>p.discovered?2:0));
    return today;
  });
  await page.reload();
  await page.locator("#start-button").click();
  await page.locator("#mode-select-screen.active").waitFor();
  assert.equal(await page.locator("#mode-select-screen > #mode-select-mission-complete").isVisible(), true);
  assert.equal(await page.locator("#quest-bonus-continue").isVisible(), true);
  const buttonBounds = await page.locator("#quest-bonus-continue").boundingBox();
  assert.ok(buttonBounds && buttonBounds.y >= 0 && buttonBounds.y + buttonBounds.height <= 665, "tablet continue button fits viewport");
  await page.locator("#quest-bonus-continue").click();
  await page.locator("#collection-screen.active").waitFor();
  assert.equal(await page.locator("#collection-seconds").textContent(), "30");
  assert.equal(await page.locator("#collection-screen").evaluate((element) => element.classList.contains("is-quest-reward-select")), true);
  assert.equal(await page.locator(".collection-stage > .collection-time-panel:not(.collection-capsule-time)").isVisible(), true);
  assert.equal(await page.locator("#collection-header-title ruby rt").textContent(), "たっせい");
  await page.locator("#collection-grid .collection-card[data-vehicle='0']").click();
  await page.locator("#phonics-grow-confirm").waitFor({state:"visible"});
  assert.equal(await page.locator("#phonics-grow-amount").textContent(), "ハート +5");
  await page.locator("#phonics-grow-accept").click();
  await page.waitForFunction((today) => window.MQProfileStorage.createProfileStorage(localStorage).getQuestBonusClaimDate()===today,date);
  const storeAfter = await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    return {heart:store.getRewardProgress()[0].friendship,claim:store.getQuestBonusClaimDate()};
  });
  assert.equal(storeAfter.heart,5);
  assert.equal(storeAfter.claim,date);
  await page.reload();
  await page.locator("#start-button").click();
  await page.locator("#mode-select-screen.active").waitFor();
  assert.equal(await page.locator("#collection-screen.active").count(),0);
  assert.deepEqual(errors,[]);
});


test("Parts 1, 2 and 3 are selectable and share the exact card and white-panel sizes",async t=>{
 const browser=await chromium.launch({headless:true,...(browserExecutable?{executablePath:browserExecutable}:{})});
 t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:1024,height:665},hasTouch:true,isMobile:true});
 const page=await context.newPage();
 // まねする時間（2秒）と声の間を縮め、声は鳴らさずに終わらせる。
 await page.addInitScript(()=>{const wait=window.setTimeout;window.setTimeout=(fn,ms,...rest)=>wait(fn,[2000,1200,600,500].includes(ms)?5:ms,...rest);});
 const quietVoice=()=>page.evaluate(()=>{window.MQEnglishVoice={prepare(){},keepOpen(){},stop(){},speak(word,on){const end=()=>window.holdVoice?setTimeout(end,20):on.onend?.();setTimeout(end,5);}};});
 const errors=watchErrors(page);
 await createInitialProfile(page,"ことばテスト");
 await page.evaluate(()=>{
  const store=window.MQProfileStorage.createProfileStorage(localStorage);
  const profileId=store.getActiveProfileId();
  const settings=store.getProfileLearningSettings(profileId);
  const allModes=[...document.querySelectorAll(".mode-select-choice[data-mode]")].map(button=>button.dataset.mode);
  const dailyTargetCounts=Object.fromEntries(allModes.map(id=>[id,["dolch-basic","dolch-part2","dolch-part3"].includes(id)?1:0]));
  store.setProfileLearningSettings(profileId,{...settings,dailyTargetCounts});
  // 3回まねし終えた状態にして、テストまで進める。
  for(const part of ["",".part2",".part3"])localStorage.setItem("mq.dolch-test.v1."+encodeURIComponent(profileId)+part,JSON.stringify({version:1,runs:[],words:{},lesson:{rounds:3}}));
 });
 await page.reload();
 await quietVoice();
 const imitateThenTest=async button=>{
  // 確認が終わるまで声を止め、短くした間のうちに次の画面へ進まないようにする。
  await page.evaluate(()=>{window.holdVoice=true;});
  await button.click();
  await page.locator("#word-lesson-screen.active").waitFor();
  assert.equal(await page.locator("#word-lesson-word").isVisible(),true);
  assert.equal(await page.locator("#word-lesson-meaning").isVisible(),true);
  await page.evaluate(()=>{window.holdVoice=false;});
  await page.locator("#word-lesson-action",{hasText:"はじめる"}).click();
 };
 await page.locator("#start-button").click();
 await page.locator("#mode-select-screen.active").waitFor();
 const firstButton=page.locator("#mode-select-dolch-basic");
 const secondButton=page.locator("#mode-select-dolch-part2");
 const thirdButton=page.locator("#mode-select-dolch-part3");
 assert.equal(await firstButton.isVisible(),true,"Part 1 choice visible when enabled");
 assert.equal(await firstButton.isEnabled(),true,"Part 1 choice enabled before today's test");
 assert.equal(await secondButton.isEnabled(),true,"Part 2 choice enabled before today\'s test");
 assert.equal(await thirdButton.isEnabled(),true,"Part 3 choice enabled before today's test");
 const measure=()=>page.evaluate(()=>{
  const bounds=selector=>{
   const r=document.querySelector(selector).getBoundingClientRect();
   return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};
  };
  return {
   white:bounds("#dolch-test-screen .dt-white"),
   first:bounds("#dolch-test-board .dt-card"),
   progress:bounds("#dolch-test-progress").width,
   progressFrame:bounds("#dolch-test-screen .progress-badge"),
   closeFrame:bounds("#dolch-test-quit"),
   count:document.querySelectorAll("#dolch-test-board .dt-card").length
  };
 });
 await imitateThenTest(firstButton);
 await page.locator("#dolch-test-screen.active").waitFor();
 assert.equal(await page.locator("#dolch-test-screen").getAttribute("data-part"),"part1");
 assert.equal(await page.locator("#dolch-test-progress").textContent(),"1 / 12");
 const first=await measure();
 assert.equal(first.count,12);
 await page.locator("#dolch-test-quit").click();
 await page.locator("#lesson-quit-cancel").click();
 await page.locator("#mode-select-screen.active").waitFor();
 await imitateThenTest(secondButton);
 await page.locator("#dolch-test-screen.active").waitFor();
 assert.equal(await page.locator("#dolch-test-screen").getAttribute("data-part"),"part2");
 assert.equal(await page.locator("#dolch-test-progress").textContent(),"1 / 16");
 const second=await measure();
 assert.equal(second.count,16);
 await page.locator("#dolch-test-quit").click();
 await page.locator("#lesson-quit-cancel").click();
 await page.locator("#mode-select-screen.active").waitFor();
 await imitateThenTest(thirdButton);
 await page.locator("#dolch-test-screen.active").waitFor();
 assert.equal(await page.locator("#dolch-test-screen").getAttribute("data-part"),"part3");
 assert.equal(await page.locator("#dolch-test-progress").textContent(),"1 / 20");
 const third=await measure();
 assert.equal(third.count,20);
 const near=(a,b)=>Math.abs(a-b)<1.5;
 assert.ok(near(first.white.width,second.white.width),"Part 2 white frame width identical");
 assert.ok(near(first.first.width,second.first.width),"Part 2 card width identical");
 assert.ok(near(first.first.height,second.first.height),"Part 2 card height identical");
 assert.ok(near(first.white.width,third.white.width),"white frame width identical");
 assert.ok(near(first.white.x,third.white.x),"white frame x identical");
 assert.ok(near(first.first.width,third.first.width),"card width identical");
 assert.ok(near(first.first.height,third.first.height),`card height identical: Part 1 ${first.first.height}, Part 3 ${third.first.height}`);
 assert.ok(near(first.white.x,first.progressFrame.x),"white left matches progress badge left");
 assert.ok(near(first.white.right,first.closeFrame.right),"white right matches the × right");
 assert.deepEqual(errors,[]);
});

// 4回目：まねする → テスト → 間違えた言葉 → 乗り物を選ぶ光（サーチライト）の案内まで、ボタンを押さなくても進む。
test("round four of えいごのことば reaches the vehicle searchlight, and so do the Preview jump buttons",async t=>{
 const browser=await chromium.launch({headless:true,...(browserExecutable?{executablePath:browserExecutable}:{})});
 t.after(()=>browser.close());
 await Promise.all([null,"word-lesson-jump","word-lesson-jump-first"].map(async jump=>{
  const context=await browser.newContext({viewport:{width:1024,height:665},hasTouch:true,isMobile:true});
  const page=await context.newPage(),errors=watchErrors(page);
  await page.addInitScript(()=>{const wait=window.setTimeout;window.setTimeout=(fn,ms,...rest)=>wait(fn,[2000,1200,600].includes(ms)?5:ms===5000||ms===10000?300:ms,...rest);});
  await createInitialProfile(page,"ことばテスト");
  const key=await page.evaluate(jump=>{
   const store=window.MQProfileStorage.createProfileStorage(localStorage),id=store.getActiveProfileId();
   const modes=[...document.querySelectorAll(".mode-select-choice[data-mode]")].map(button=>button.dataset.mode);
   store.setProfileLearningSettings(id,{...store.getProfileLearningSettings(id),dailyTargetCounts:Object.fromEntries(modes.map(mode=>[mode,mode==="dolch-basic"?1:0]))});
   const key="mq.dolch-test.v1."+encodeURIComponent(id);
   localStorage.setItem(key,JSON.stringify({version:1,runs:[],words:{},lesson:{rounds:jump?0:3}}));
   return key;
  },jump);
  await page.reload();
  await page.evaluate(jump=>{
   window.MQEnglishVoice={prepare(){},keepOpen(){},stop(){},speak(word,on){window.saidWord=word;setTimeout(()=>on.onend?.(),5);}};
   document.querySelector("#app-version").classList.toggle("is-preview",Boolean(jump));
  },jump);
  await page.locator("#start-button").click();
  await page.locator("#mode-select-dolch-basic").click();
  await page.locator("#word-lesson-screen.active").waitFor();
  if(jump)await page.locator("#"+jump).click();
  else assert.equal(await page.locator("#word-lesson-jump").isVisible(),false);
  await page.locator("#dolch-test-screen.active").waitFor();
  await page.locator("#dolch-test-board .dt-card:not(:disabled)").first().waitFor();
  const card=word=>page.locator('#dolch-test-board .dt-card[data-word="'+word+'"]'),settled=()=>page.locator(".dt-card-mark").waitFor({state:"detached"});
  for(let i=0;i<12;i++){
   const word=await page.evaluate(()=>window.saidWord);
   if(!i){await page.locator('#dolch-test-board .dt-card:not([data-word="'+word+'"])').first().click();await settled();}
   await card(word).click();await page.locator("#dolch-test-word").waitFor();
   await card(word).click();await settled();
  }
  await page.locator("#word-lesson-screen.active").waitFor();
  await page.locator("#phonics-reward-intro-continue").click();
  await page.locator("#collection-screen.is-phonics-scanning").waitFor({state:"attached",timeout:20000});
  const saved=await page.evaluate(key=>({lesson:JSON.parse(localStorage.getItem(key)),mission:window.MQProfileStorage.createProfileStorage(localStorage).getDailyMission().completedCounts["dolch-basic"]}),key);
  assert.deepEqual([saved.lesson.lesson.rounds,saved.lesson.runs.length,saved.mission],jump?[0,0,1]:[4,1,1]);
  assert.deepEqual(errors,[]);
  await context.close();
 }));
});

// 英会話モード（MQ-22）：何も押さなくても最後まで進み、乗り物を選ぶ光（サーチライト）に着く。獲得の記録は変えない。
test("えいごで おはなし runs untouched to the vehicle searchlight and leaves the owned vehicles as they were",async t=>{
 const browser=await chromium.launch({headless:true,...(browserExecutable?{executablePath:browserExecutable}:{})});
 t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:1024,height:665},hasTouch:true,isMobile:true});
 const page=await context.newPage(),errors=watchErrors(page);
 // 最後の画面（10000）は、Playwrightが表示を確かめる間隔（0.5秒）より十分長く残す。300msでは、まれに見逃す。
 await page.addInitScript(()=>{const wait=window.setTimeout;window.setTimeout=(fn,ms,...rest)=>wait(fn,[300,500,800,1000,2000,2500,3500,4000].includes(ms)||(ms>=700&&ms<800)?5:ms===5000?300:ms===10000?2000:ms,...rest);});
 await createInitialProfile(page,"おはなし");
 // このモードの設定がまだない、前から使っている子ども。
 await page.evaluate(()=>{
  const store=window.MQProfileStorage.createProfileStorage(localStorage),id=store.getActiveProfileId(),settings=store.getProfileLearningSettings(id);
  delete settings.enabledModes["english-talk-part1"];delete settings.dailyTargetCounts["english-talk-part1"];
  store.setProfileLearningSettings(id,settings);
 });
 await page.reload();
 await page.locator("#start-button").click();
 await page.locator("#mode-select-screen.active").waitFor();
 assert.equal(await page.locator("#mode-select-dolch-part3").isVisible(),true);
 assert.equal(await page.locator("#mode-select-english-talk-part1").isVisible(),false,"off until a parent turns it on");
 const rewards=()=>page.evaluate(()=>JSON.stringify(window.MQProfileStorage.createProfileStorage(localStorage).getRewardProgress()));
 await page.evaluate(()=>{
  const store=window.MQProfileStorage.createProfileStorage(localStorage),id=store.getActiveProfileId();
  const modes=[...document.querySelectorAll(".mode-select-choice[data-mode]")].map(button=>button.dataset.mode);
  store.setProfileLearningSettings(id,{...store.getProfileLearningSettings(id),dailyTargetCounts:Object.fromEntries(modes.map(mode=>[mode,mode==="english-talk-part1"?1:0]))});
  store.setRewardProgress(Array.from({length:20},(_,i)=>i===18?{discovered:true,friendship:0,friendly:false,stage:2,energy:0}:{discovered:false}));
 });
 await page.reload();
 await page.evaluate(()=>{window.MQEnglishVoice={prepare(){},keepOpen(){},stop(){},speak(text,on){on.onstart?.();setTimeout(()=>on.onend?.(),5);}};});
 const before=await rewards();
 await page.locator("#start-button").click();
 await page.locator("#mode-select-english-talk-part1").click();
 await page.locator("#english-talk-screen.active .et-is-done").waitFor({timeout:20000});
 assert.match(await page.locator(".et-cheer img").getAttribute("src"),/19_helicopter_vehicle/);
 assert.equal(await rewards(),before);
 await page.locator("#phonics-reward-intro-continue").click();
 await page.locator("#collection-screen.is-phonics-scanning").waitFor({state:"attached",timeout:20000});
 assert.equal(await page.evaluate(()=>window.MQProfileStorage.createProfileStorage(localStorage).getDailyMission().completedCounts["english-talk-part1"]),1);
 assert.deepEqual(errors,[]);
});

test("one PIN opens hatched buddy arithmetic directly", async (t) => {
  const browser = await chromium.launch({ headless:true, ...(browserExecutable ? { executablePath:browserExecutable } : {}) });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport:{ width:1024, height:665 } });
  await createInitialProfile(page, "バディ");
  await unlockAdmin(page);
  await page.locator("#admin-qa-toggle").click();
  assert.equal(await page.evaluate(() => !!window.MQProfileStorage.createProfileStorage(localStorage).getActiveQaState().qaEnabled), false);
  await page.locator('[data-qa-scenario="buddy"]').click();
  await page.locator("#play-screen.active .play-egg.is-buddy").waitFor({ state:"visible", timeout:15000 });
  assert.equal(await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getActiveQaState().timeEnergyRewardProgress.filter(item => item.hatched).length), 20);
});

// MQ-160：家庭アカウントを使っていない端末で、プレイヤーを消す。
test("player delete needs the typed name, removes only that player, and leaves the other player untouched", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}) });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1194, height: 834 } });
  const page = await context.newPage();
  const errors = watchErrors(page);
  const apiRequests = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname.startsWith("/api/")) apiRequests.push(request.url()); });
  await createInitialProfile(page, "A");
  const seeded = await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    const a = store.getActiveProfile();
    store.setBestTime(4321);
    const b = store.createProfile("B さん");
    store.setBestTime(9876);
    store.setActiveProfile(a.profileId);
    for (const [id, n] of [[a.profileId, 1], [b.profileId, 2]]) {
      localStorage.setItem(window.MQDolchTest.historyKey(id, "part1"), JSON.stringify({ version: 1, runs: [{ n }], words: {} }));
      localStorage.setItem(window.MQDolchTest.historyKey(id, "part2"), JSON.stringify({ version: 1, runs: [{ n }], words: {} }));
    }
    localStorage.setItem("maique:vehicle-requests-v1", JSON.stringify([{ profileId: a.profileId, date: "2027-01-01" }, { profileId: b.profileId, date: "2027-01-02" }]));
    return { a: a.profileId, b: b.profileId };
  });
  await page.reload();
  const dump = () => page.evaluate(() => ({ ...localStorage }));
  const rawProfile = (data, id) => JSON.stringify(JSON.parse(data["warizan-robot:profiles-v1"]).profiles.find((profile) => profile.profileId === id));
  const before = await dump();

  await unlockAdmin(page);
  // 開発者ツールの中にだけ入口がある。
  await page.locator("#player-delete-open").click();
  const overlay = page.locator("#player-delete-overlay");
  await overlay.waitFor({ state: "visible" });
  const confirm = page.locator("#player-delete-confirm");
  assert.deepEqual(await page.locator("#player-delete-select option").allTextContents(), ["A", "B さん"]);
  assert.equal(await page.locator("#player-delete-select").inputValue(), seeded.a);
  assert.match(await page.locator("#player-delete-lead").textContent(), /「A」の記録を、すべて消します/);
  assert.match(await page.locator("#player-delete-warning").textContent(), /もとに戻せません/);
  assert.deepEqual(await page.locator("#player-delete-list li").allTextContents(), // 対応していない子には、クラウドの話を出さない
    ["レベル・ポイント・集めたのりもの・リクエスト", "すべての学習モードの記録（算数・英語など）と設定", "この端末にある控え（バックアップ）"]);
  assert.equal(await confirm.isDisabled(), true);
  // 名前が合うまで、ボタンは押せない。Enter でも消えない。
  for (const wrong of ["B さん", "a", "AA", " "]) {
    await page.locator("#player-delete-name").fill(wrong);
    assert.equal(await confirm.isDisabled(), true, wrong);
    await page.locator("#player-delete-name").press("Enter");
  }
  assert.deepEqual(await dump(), before);
  // やめる・外側を押すと、何も消さずに閉じる。開き直すと、入力は空に戻る。
  await page.locator("#player-delete-name").fill("A");
  assert.equal(await confirm.isDisabled(), false);
  await page.locator("#player-delete-cancel").click();
  await overlay.waitFor({ state: "hidden" });
  await page.locator("#player-delete-open").click();
  assert.equal(await page.locator("#player-delete-name").inputValue(), "");
  assert.equal(await confirm.isDisabled(), true);
  // 別のプレイヤーを選ぶと、入力は消え、その子の名前が必要になる。
  await page.locator("#player-delete-name").fill("A");
  await page.locator("#player-delete-select").selectOption(seeded.b);
  assert.equal(await page.locator("#player-delete-name").inputValue(), "");
  assert.equal(await confirm.isDisabled(), true);
  await page.locator("#player-delete-name").fill("A");
  assert.equal(await confirm.isDisabled(), true);
  await page.locator("#player-delete-name").fill(" B さん ");
  assert.equal(await confirm.isDisabled(), false);
  assert.deepEqual(await dump(), before);
  // 文字の大きさ：プレイヤーの選択欄と入力欄は、読みやすい大きさにする。
  for (const id of ["select", "name"]) assert.equal(await page.locator(`#player-delete-${id}`).evaluate((node) => getComputedStyle(node).fontSize), "24px");

  // 「消す」を続けて2回押しても（同じ場所を押し続けても）消えない。最後の確認で「やめる」になる。
  const finalConfirm = page.locator("#player-delete-final-confirm");
  await confirm.click();
  await finalConfirm.waitFor({ state: "visible" });
  assert.equal(await page.locator("#player-delete-final-title").textContent(), "本当に「B さん」を消しますか？");
  assert.equal(await page.locator("#player-delete-entry").isVisible(), false);
  assert.equal(await page.evaluate(() => document.activeElement.id), "player-delete-final-cancel"); // Enter でも消えない
  await page.keyboard.press("Enter");
  await overlay.waitFor({ state: "hidden" });
  assert.deepEqual(await dump(), before);
  await page.locator("#player-delete-open").click();
  assert.equal(await finalConfirm.isVisible(), false);
  assert.equal(await page.locator("#player-delete-name").inputValue(), "");
  await page.locator("#player-delete-select").selectOption(seeded.b);
  await page.locator("#player-delete-name").fill("B さん");
  await confirm.click();
  const box = async (id) => page.locator(`#${id}`).boundingBox();
  const [no, yes] = [await box("player-delete-final-cancel"), await box("player-delete-final-confirm")];
  assert.ok(no.x + no.width <= yes.x); // 「消す」があった左側は「やめる」
  assert.deepEqual(await dump(), before);
  await Promise.all([page.waitForNavigation({ waitUntil: "load" }), finalConfirm.click()]);
  await page.locator("#start-screen.active").waitFor();
  const after = await dump();
  assert.ok(!JSON.stringify(after).includes(seeded.b));
  assert.equal(rawProfile(after, seeded.a).replace(/"updatedAt":"[^"]*"|"recentVehicles":\[[^\]]*\]/g, ""), rawProfile(before, seeded.a).replace(/"updatedAt":"[^"]*"|"recentVehicles":\[[^\]]*\]/g, ""));
  const dolchA = (data) => Object.entries(data).filter(([key]) => key.startsWith("mq.dolch-test.v1."));
  assert.deepEqual(dolchA(after), dolchA(before).filter(([key]) => key.includes(encodeURIComponent(seeded.a))));
  assert.equal(dolchA(after).length, 2);
  assert.deepEqual(JSON.parse(after["maique:vehicle-requests-v1"]), [{ profileId: seeded.a, date: "2027-01-01" }]);
  assert.equal(await page.locator("#active-profile-name").textContent(), "A");

  // 最後の1人を消すと、最初の「プレイヤーをつくろう」に戻る。
  await unlockAdmin(page);
  await page.locator("#player-delete-open").click();
  assert.equal(await page.locator("#player-delete-select-row").isVisible(), false);
  await page.locator("#player-delete-name").fill("A");
  await confirm.click();
  await Promise.all([page.waitForNavigation({ waitUntil: "load" }), finalConfirm.click()]);
  await page.locator("#profile-setup-overlay").waitFor({ state: "visible" });
  assert.match(await page.locator("#profile-setup-message").textContent(), /なまえをいれてね/);
  assert.deepEqual(Object.keys(await dump()).filter((key) => key.startsWith("warizan-robot:") || key.startsWith("mq.dolch") || key.startsWith("maique:")), ["maique:vehicle-requests-v1"]);
  assert.equal((await dump())["maique:vehicle-requests-v1"], "[]");
  assert.deepEqual(apiRequests, []); // 家庭アカウントと対応していない子では、通信しない
  assert.deepEqual(errors, []);
});

// MQ-168：保存が新しい版のアプリで書かれていたら、この版は書き込まず、アプリを新しくする。
test("a save written by a newer app is never rewritten: the app reloads once, then waits for the parent (MQ-168)", async (t) => {
  const browser = await chromium.launch({ executablePath: browserExecutable });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const page = await context.newPage();
  await createInitialProfile(page, "そら");
  const KEY = "warizan-robot:profiles-v1";
  const setVersion = (target, version) => target.evaluate(([key, value]) => {
    const registry = JSON.parse(localStorage.getItem(key));
    registry.schemaVersion = value;
    registry.futureShape = { keep: "me" };
    localStorage.setItem(key, JSON.stringify(registry));
    return localStorage.getItem(key);
  }, [KEY, version]);
  const saved = () => page.evaluate((key) => localStorage.getItem(key), KEY);
  const guard = page.locator("#save-version-guard");

  // 今の版の保存では、何も出ない。
  await page.goto(baseUrl);
  await page.locator("#start-screen.active").waitFor();
  assert.equal(await guard.count(), 0);

  // 起動時：知らせてから1回だけ読み込み直し、古いままなら、ボタンを出して待つ。
  const newer = await setVersion(page, 2);
  await page.goto(baseUrl);
  await guard.getByText("アプリを あたらしくしています").waitFor();
  await guard.getByText("アプリを あたらしくしてください").waitFor({ timeout: 10_000 });
  await page.waitForTimeout(2_500);
  assert.equal(await guard.getByText("アプリを あたらしくしてください").count(), 1, "繰り返し読み込み直さない");
  assert.equal(await saved(), newer, "新しい版の保存は1文字も変わらない");
  const box = await guard.boundingBox();
  assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, 1180, 820], "画面全体をおおい、下の画面を押せない");
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, "mq168-ask.png") });

  // ボタンで試しても古いままなら、同じ画面で待つ。保存は変わらない。
  await Promise.all([page.waitForEvent("load"), guard.getByRole("button", { name: "あたらしくする" }).click()]);
  await guard.getByText("アプリを あたらしくしてください").waitFor();
  assert.equal(await saved(), newer);

  // アプリが新しくなった（ここでは保存を今の番号に戻して代える）あとは、記録そのままで遊べる。
  await setVersion(page, 1);
  await Promise.all([page.waitForEvent("load"), guard.getByRole("button", { name: "あたらしくする" }).click()]);
  await page.locator("#start-screen.active").waitFor();
  assert.equal(await guard.count(), 0);
  const registry = JSON.parse(await saved());
  assert.equal(registry.profiles[0].displayName, "そら");
  assert.deepEqual(registry.futureShape, { keep: "me" });

  // 遊んでいる途中：ほかの画面で新しい版が保存を書き換えたら、この画面も止まる。
  const other = await context.newPage();
  await other.goto(`${baseUrl}/styles.css`); // 同じ保存を使う、アプリではないページ
  const again = await setVersion(other, 3);
  await guard.getByText("アプリを あたらしくしてください").waitFor({ timeout: 10_000 });
  assert.equal(await saved(), again);
});
