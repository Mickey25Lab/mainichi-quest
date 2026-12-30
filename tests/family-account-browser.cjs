// 登録画面と「おうちのアカウント」画面を、架空の家庭とメモリ上のデータベースで確かめる。
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../dist");
const TYPES = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".png":"image/png", ".webp":"image/webp", ".svg":"image/svg+xml" };
let server, baseUrl, browser, operator, family, saves, apiDown = false, apiCalls = 0;
let callApi; // 確認用のAPIを、環境変数を指定して直接呼ぶ（MQ-161）

test.before(async () => {
  const { createTestDb } = await import("./server/d1.mjs");
  const { createStore } = await import("../server/src/store.mjs");
  const { onRequest } = await import("../functions/api/[[path]].js");
  const DB = createTestDb();
  ({ family, saves } = createStore(DB));
  operator = createStore(DB).forOperator("test");
  callApi = (request, env = {}) => onRequest({ env: { DB, ...env }, request });
  server = http.createServer(async (request, response) => {
    const url = new URL(request.url, baseUrl);
    if (url.pathname.startsWith("/api/")) {
      apiCalls += 1;
      if (apiDown) { response.destroy(); return; }
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const result = await onRequest({ env: { DB }, request: new Request(url, {
        method: request.method, headers: request.headers, body: chunks.length ? Buffer.concat(chunks) : undefined
      }) });
      response.writeHead(result.status, Object.fromEntries(result.headers));
      response.end(await result.text());
      return;
    }
    const file = path.join(root, url.pathname === "/" ? "index.html" : url.pathname);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); response.end(); return; }
    response.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://localhost:${server.address().port}`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.closeAllConnections(); server?.close(); });

async function openDevice(t, search = "?family=1") {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  t.after(() => context.close());
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (error) => page.errors.push(error.message));
  await page.goto(`${baseUrl}/${search}`, { waitUntil: "domcontentloaded" });
  return page;
}
const title = (page, text) => page.locator("#family-title", { hasText: text }).waitFor({ timeout: 10_000 });
const press = (page, name) => page.locator("#family-overlay").getByRole("button", { name, exact: true }).click();
const ready = (page) => page.locator("#startup-loader").waitFor({ state: "hidden", timeout: 15_000 });
async function shot(page, name) {
  if (!process.env.SHOTS) return;
  await ready(page);
  await page.screenshot({ path: path.join(process.env.SHOTS, `${name}.png`) });
}
async function newFamily(userLimit = 3) {
  const created = await operator.createAccount({ label: "架空の家庭", userLimit });
  return { ...created, invite: await operator.createInvite(created.id) };
}
async function enterInvite(page, invite, passphrase = invite.passphrase) {
  await title(page, "マイクエへ ようこそ");
  await page.fill("#family-code", invite.code.toLowerCase().replaceAll("-", " "));
  await page.fill("#family-passphrase", passphrase);
  await press(page, "次へ");
}
async function addChild(page, nickname) {
  await title(page, "お子さまの登録");
  await page.fill("#family-nickname", nickname);
  await press(page, "回答しない");
  await page.getByLabel("生まれた年", { exact: true }).selectOption("2020");
  await page.getByLabel("生まれた月", { exact: true }).selectOption("4");
  await press(page, "登録する");
}
async function join(page, invite, nickname = "そら") {
  await enterInvite(page, invite);
  await title(page, "復旧コードをメモしてください");
  const recovery = (await page.locator("#family-recovery-code").textContent()).replace("\n", "-");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await press(page, "コピー");
  await page.getByRole("button", { name: "コピーしました" }).waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), recovery);
  await press(page, "次へ");
  await addChild(page, nickname);
  await title(page, "登録できました");
  return recovery;
}
async function play(page) {
  await Promise.all([page.waitForEvent("load"), press(page, "マイクエをはじめる")]);
  await page.locator("#start-screen.active").waitFor();
  await ready(page);
}
const openManager = (page) => page.evaluate(() => document.getElementById("family-account-button").click());
const storage = (page) => page.evaluate(() => ({ ...localStorage }));
// アプリ自身が起動のたびに更新する「更新時刻」と「最近の車両」だけを除いて比べる。
const records = async (page) => Object.fromEntries(Object.entries(await storage(page)).map(([key, value]) => [key, value.replace(/"updatedAt":"[^"]*"|"recentVehicles":\[[^\]]*\]/g, "")]));
const players = (data) => JSON.parse(data["warizan-robot:profiles-v1"] ?? '{"profiles":[]}').profiles;

test("目印のないURLでは、今までどおりの画面で、通信もしない", async (t) => {
  apiCalls = 0;
  const page = await openDevice(t, "");
  await page.locator("#profile-setup-overlay").waitFor();
  assert.equal(await page.locator("#family-overlay, #family-account-button").count(), 0);
  assert.equal(apiCalls, 0);
});

// 本番と同じURLで開く。中身とAPIは、この確認用のサーバーが返す。
async function openHost(t, api = { status: 401, body: { error: "unauthenticated" } }) {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  t.after(() => context.close());
  const page = await context.newPage();
  page.api = 0;
  await page.route(/^https:/, async (route) => {
    const url = new URL(route.request().url());
    if (!url.hostname.endsWith("mainichi-quest-63c.pages.dev")) return route.abort();
    if (url.pathname.startsWith("/api/")) { page.api += 1; return route.fulfill({ status: api.status, json: api.body }); }
    const response = await fetch(baseUrl + url.pathname);
    return route.fulfill({ status: response.status, contentType: response.headers.get("content-type") ?? undefined, body: Buffer.from(await response.arrayBuffer()) });
  });
  return page;
}

test("本番のURLでは目印なしで動き、Previewでは目印が必要", async (t) => {
  const page = await openHost(t);
  for (const [url, shown] of [["mainichi-quest-63c.pages.dev/", 1], ["x.mainichi-quest-63c.pages.dev/", 0], ["x.mainichi-quest-63c.pages.dev/?family=1", 1]]) {
    await page.goto(`https://${url}`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.MQCreatePlayer);
    assert.equal(await page.locator("#family-account-button").count(), shown, url);
    if (shown) await title(page, "マイクエへ ようこそ");
  }
});

test("本番で、前から遊んでいる端末は、何も変わらず通信もしない", async (t) => {
  const page = await openHost(t, { status: 503, body: { error: "not_configured" } });
  // データベースをつないでいない間は、今までどおり名前だけで始められる。
  await page.goto("https://mainichi-quest-63c.pages.dev/", { waitUntil: "domcontentloaded" });
  await page.locator("#profile-setup-overlay").waitFor();
  assert.equal(await page.locator("#family-overlay").isVisible(), false);
  await ready(page);
  await page.fill("#profile-setup-name", "まえから");
  await page.click("#profile-setup-form button[type=submit]");
  await page.locator("#start-screen.active").waitFor();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#start-screen.active").waitFor();
  const before = await records(page);
  page.api = 0;
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#start-screen.active").waitFor();
  await ready(page);
  await page.waitForTimeout(1500);
  assert.equal(await page.locator("#family-overlay").isVisible(), false);
  assert.equal(page.api, 0);
  assert.deepEqual(await records(page), before);
  assert.equal(Object.keys(await storage(page)).some((key) => key.startsWith("mq-family:")), false);
  await openManager(page);
  await title(page, "つながりませんでした");
  await press(page, "もどる");
  assert.deepEqual(await records(page), before);
});

test("招待から登録して遊び始め、子どもを追加できる", async (t) => {
  const page = await openDevice(t);
  const home = await newFamily();
  await title(page, "マイクエへ ようこそ");
  await shot(page, "1");
  await enterInvite(page, home.invite, "999999");
  await page.locator(".family-error", { hasText: "コードを確認できませんでした" }).waitFor();
  await enterInvite(page, home.invite);
  await title(page, "復旧コードをメモしてください");
  await shot(page, "2");
  await press(page, "次へ");
  await title(page, "お子さまの登録");
  await press(page, "登録する");
  await page.locator(".family-error", { hasText: "ニックネーム" }).waitFor();
  await page.fill("#family-nickname", "<b>そら</b>");
  await press(page, "登録する");
  await page.locator(".family-error", { hasText: "性別" }).waitFor();
  await press(page, "女の子");
  await press(page, "登録する");
  await page.locator(".family-error", { hasText: "年と月" }).waitFor();
  await shot(page, "3");
  await addChild(page, "<b>そら</b>");
  await title(page, "登録できました");
  assert.equal(await page.locator("#family-overlay b").count(), 0);
  await shot(page, "4");
  await play(page);

  let data = await storage(page);
  assert.equal(players(data).length, 1);
  const { users } = await family.getAccount(home.id);
  assert.deepEqual(JSON.parse(data["mq-family:links-v1"]).links, { [users[0].id]: players(data)[0].profileId });
  assert.equal(await page.locator("#family-overlay").isVisible(), false);

  await openManager(page);
  await title(page, "おうちのアカウント");
  await page.locator(".family-number b", { hasText: home.number }).waitFor();
  await press(page, "変更する");
  await page.fill("#family-nickname", "そら");
  await press(page, "保存する");
  await page.locator(".family-row", { hasText: `番号 ${home.number}-1` }).waitFor();
  assert.equal(players(await storage(page))[0].displayName, "そら");
  await shot(page, "5");
  for (const [index, name] of ["うみ", "りく"].entries()) {
    await press(page, "＋ もう1人登録する");
    await addChild(page, name);
    await page.locator(".family-row", { hasText: `番号 ${home.number}-${index + 2}` }).waitFor();
  }
  assert.equal(await page.getByRole("button", { name: "＋ もう1人登録する" }).count(), 0);
  await Promise.all([page.waitForEvent("load"), press(page, "もどる")]);
  data = await storage(page);
  assert.equal(players(data).length, 3);
  assert.equal(data["warizan-robot:active-profile-id-v1"], players(data)[0].profileId);
  assert.deepEqual(page.errors, []);
});

test("別の端末の追加、復旧コードの作り直し、ほかの端末のログアウト", async (t) => {
  const home = await newFamily();
  const first = await openDevice(t);
  const oldRecovery = await join(first, home.invite);
  await play(first);
  await openManager(first);
  await title(first, "おうちのアカウント");
  await press(first, "コードを出す");
  await title(first, "新しい端末で使うコード");
  await shot(first, "6");
  const deviceCode = await first.locator("#family-device-code").textContent();
  await press(first, "もどる");

  const second = await openDevice(t);
  await title(second, "マイクエへ ようこそ");
  await press(second, "ほかのコードを使う（復旧・買い替え）");
  await shot(second, "7");
  await second.fill("#family-code", deviceCode);
  await press(second, "次へ");
  await title(second, "この端末で遊ぶお子さま");

  await press(first, "作り直す");
  await title(first, "復旧コードを作り直しますか？");
  await shot(first, "8");
  await press(first, "やめる");
  await press(first, "作り直す");
  await press(first, "作り直す");
  await title(first, "復旧コードをメモしてください");
  const recovery = (await first.locator("#family-recovery-code").textContent()).replace("\n", "-");
  assert.notEqual(recovery, oldRecovery);
  await press(first, "次へ");
  await press(first, "ログアウト");
  await press(first, "ログアウトする");
  await title(first, "ログアウトしました");

  await second.reload();
  await title(second, "マイクエへ ようこそ");
  await press(second, "ほかのコードを使う（復旧・買い替え）");
  await second.fill("#family-code", oldRecovery);
  await press(second, "次へ");
  await second.locator(".family-error", { hasText: "コードを確認できませんでした" }).waitFor();
  await second.fill("#family-code", recovery);
  await press(second, "次へ");
  await title(second, "復旧コードをメモしてください");
  await first.reload(); // 復旧コードを使ったので、前の端末では遊べない
  await title(first, "そらさんは、この端末では遊べません");
  await press(first, "コードを入れて、この端末で遊ぶ");
  await title(first, "ほかのコードを使う");
  assert.deepEqual([...first.errors, ...second.errors], []);
});

test("前からの記録を選んで引き継ぎ、失敗してもやり直せる", async (t) => {
  const page = await openDevice(t, "");
  await page.locator("#profile-setup-overlay").waitFor();
  await ready(page);
  await page.fill("#profile-setup-name", "まえから");
  await page.click("#profile-setup-form button[type=submit]");
  await page.locator("#start-screen.active").waitFor();
  await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    store.setRewardProgress(Array.from({ length: 20 }, (_, i) => (
      { discovered: i < 5, friendship: i < 5 ? 5 : 0, friendly: i < 5, stage: i < 5 ? 2 : 1, energy: i < 5 ? 7 : 0, masterMedal: false })));
    store.createProfile("つかわない", { initialModeIds: ["counting1"] });
  });
  await page.reload(); // アプリが2回目の起動で行う初期設定を済ませる
  await page.locator("#start-screen.active").waitFor();
  const list = async () => players(await storage(page)).map(({ updatedAt, progress: { recentVehicles, ...progress }, ...rest }) => ({ ...rest, progress }));
  const [old, unused] = await list();
  const active = (await storage(page))["warizan-robot:active-profile-id-v1"];
  const profile = async (name) => (await list()).find((item) => item.displayName === name);
  await page.goto(`${baseUrl}/?family=1`);
  await ready(page);
  assert.equal(await page.locator("#family-overlay").isVisible(), false);

  const home = await newFamily();
  await openManager(page);
  await enterInvite(page, home.invite);
  await title(page, "復旧コードをメモしてください");
  await press(page, "次へ");
  await title(page, "この端末の記録を引き継ぐ");
  await shot(page, "adopt-1");
  const row = (name) => page.locator(".family-row", { hasText: name });
  await row("まえから").getByRole("button", { name: "引き継ぐ" }).click();
  await title(page, "まえからさんの登録");
  assert.equal(await page.inputValue("#family-nickname"), "まえから");
  await page.fill("#family-nickname", "そら");
  await press(page, "女の子");
  await page.getByLabel("生まれた年", { exact: true }).selectOption("2020");
  await page.getByLabel("生まれた月", { exact: true }).selectOption("4");
  await shot(page, "adopt-2");

  // 登録はできたが、記録を写す前に通信が切れた。
  await page.route("**/save", (route) => route.abort());
  await press(page, "登録して引き継ぐ");
  await title(page, "まだ引き継げていません");
  await shot(page, "adopt-4");
  assert.deepEqual(await profile("まえから"), old);
  await press(page, "あとで");
  await page.reload();
  await page.locator("#start-screen.active").waitFor();
  await ready(page);
  assert.deepEqual(await profile("まえから"), old);
  assert.equal(players(await storage(page)).length, 2, "引き継ぐ途中の子に、新しい記録を作らない");

  await page.unroute("**/save");
  await openManager(page);
  await title(page, "この端末の記録を引き継ぐ");
  await row("まえから").getByRole("button", { name: "引き継ぐ" }).click();
  await title(page, "引き継ぎました");
  await row("そら").getByText("引き継ぎ済み").waitFor();
  await shot(page, "adopt-3");
  assert.equal((await family.getAccount(home.id)).users.length, 1, "二重に登録しない");
  await play(page);

  assert.deepEqual(await profile("そら"), { ...old, displayName: "そら" });
  // 「女の子」で登録したので、トップはすみれの姿になる（MQ-51）。通信できない時も変わらない。
  await page.evaluate((id) => localStorage.setItem("warizan-robot:active-profile-id-v1", id), (await profile("そら")).profileId);
  await page.route("**/api/**", (route) => route.abort());
  await page.reload();
  await ready(page);
  await page.locator('#top-player-avatar[src*="/Sumire/"]').waitFor();
  await page.unroute("**/api/**");
  await page.evaluate((id) => localStorage.setItem("warizan-robot:active-profile-id-v1", id), active);
  await page.reload();
  await ready(page);
  assert.deepEqual(await profile("つかわない"), unused);
  assert.equal((await storage(page))["warizan-robot:active-profile-id-v1"], active);
  assert.equal((await cloudSave(home)).points, old.pointLedger?.total ?? 0);
  await openManager(page);
  await title(page, "おうちのアカウント");
  await page.locator(".family-row", { hasText: "最後の保存：今日" }).waitFor();
  await page.getByRole("button", { name: "この端末の前からの記録を引き継ぐ" }).waitFor();
  assert.deepEqual(page.errors, []);
});

// MQ-154：子どもと端末内プロフィールの対応を保存できないときも、画面の動きは変えず、失敗だけを記録する。
test("対応の保存に失敗すると、これまでどおり「まだ引き継げていません」になり、失敗が記録される (MQ-154)", async (t) => {
  const page = await openDevice(t, "");
  await page.locator("#profile-setup-overlay").waitFor();
  await ready(page);
  await page.fill("#profile-setup-name", "まえから");
  await page.click("#profile-setup-form button[type=submit]");
  await page.locator("#start-screen.active").waitFor();
  await page.goto(`${baseUrl}/?family=1`);
  await ready(page);
  const before = players(await storage(page));
  const home = await newFamily();
  await openManager(page);
  await enterInvite(page, home.invite);
  await title(page, "復旧コードをメモしてください");
  await press(page, "次へ");
  await title(page, "この端末の記録を引き継ぐ");
  await page.locator(".family-row", { hasText: "まえから" }).getByRole("button", { name: "引き継ぐ" }).click();
  await title(page, "まえからさんの登録");
  await page.fill("#family-nickname", "そら");
  await press(page, "女の子");
  await page.getByLabel("生まれた年", { exact: true }).selectOption("2020");
  await page.getByLabel("生まれた月", { exact: true }).selectOption("4");
  await page.evaluate(() => {
    const originalSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "mq-family:links-v1") throw new DOMException(`Setting the value of '${key}' exceeded the quota.`, "QuotaExceededError");
      return originalSet.call(this, key, value);
    };
    window.restoreSetItem = () => { Storage.prototype.setItem = originalSet; };
  });
  await press(page, "登録して引き継ぐ");
  await title(page, "まだ引き継げていません");
  const records = await page.evaluate(() => window.MQProfileStorage.getSaveFailureDiagnostics());
  assert.deepEqual(records.map((entry) => [entry.operation, entry.target, entry.errorName]), [["saveLinks", "familyAccount", "QuotaExceededError"]]);
  const data = await storage(page);
  assert.equal(data["mq-family:links-v1"], undefined, "対応は保存されていない");
  assert.deepEqual(JSON.parse(data["mq-001:save-failure-diagnostics-v1"]), records, "控えにも同じ記録が残る");
  const [user] = (await family.getAccount(home.id)).users;
  for (const word of ["まえから", "そら", "mq-family:", before[0].profileId, user.id]) assert.ok(!JSON.stringify(records).includes(word), `記録に「${word}」を書かない`);
  assert.equal(players(data)[0].displayName, "まえから", "端末の記録は変わらない");

  // 保存できるようになれば、これまでどおり、やり直して引き継げる。
  await page.evaluate(() => window.restoreSetItem());
  await press(page, "もう一度ためす");
  await title(page, "引き継ぎました");
  assert.equal((await family.getAccount(home.id)).users.length, 1, "二重に登録しない");
  assert.deepEqual(JSON.parse((await storage(page))["mq-family:links-v1"]).links, { [user.id]: before[0].profileId });
  assert.ok(!JSON.stringify(await saves.getSave(home.id, user.id)).includes("save-failure"), "失敗の記録はクラウドへ送らない");
  assert.deepEqual(page.errors, []);
});

// プレイヤー機能ができる前からの端末。古い形式の記録は、最初のプレイヤーへ引き継いだ後も、復旧用に残してある。
const LEGACY_COLLECTION_KEY = "warizan-robot:vehicle-collection-v1";
const legacyCollection = JSON.stringify(Array.from({ length: 20 }, (_, i) => (i < 4 ? 3 : 0)));
async function openManagerOnDeviceWithRecords(page) {
  await page.goto(`${baseUrl}/?family=1`);
  await ready(page);
  assert.equal(await page.locator("#family-overlay").isVisible(), false);
  await openManager(page);
}

test("引き継ぎ済みの古い形式の記録が残る端末でも、家庭アカウントへ引き継げる (MQ-144)", async (t) => {
  const page = await openDevice(t, "");
  await page.locator("#profile-setup-overlay").waitFor();
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [LEGACY_COLLECTION_KEY, legacyCollection]);
  await page.reload();
  await page.locator("#profile-setup-overlay").waitFor();
  await ready(page);
  await page.fill("#profile-setup-name", "むかしから");
  await page.click("#profile-setup-form button[type=submit]");
  await page.locator("#start-screen.active").waitFor();
  const before = await storage(page);
  assert.equal(before[LEGACY_COLLECTION_KEY], legacyCollection, "古い形式の記録は、引き継いだ後も残っている");
  assert.equal(JSON.parse(before["warizan-robot:profile-migration-v1"]).migrationCompleted, true);
  const profile = async () => players(await storage(page)).map(({ updatedAt, progress: { recentVehicles, ...progress }, ...rest }) => ({ ...rest, progress }))[0];
  const old = await profile();

  await openManagerOnDeviceWithRecords(page);
  await enterInvite(page, (await newFamily()).invite);
  await title(page, "復旧コードをメモしてください");
  await press(page, "次へ");
  await title(page, "この端末の記録を引き継ぐ");
  await page.locator(".family-row", { hasText: "むかしから" }).getByRole("button", { name: "引き継ぐ" }).waitFor();
  assert.deepEqual(await profile(), old, "画面を出すだけでは、記録を変えない");
  assert.equal((await storage(page))[LEGACY_COLLECTION_KEY], legacyCollection, "古い形式の記録を消さない");
  assert.deepEqual(page.errors, []);
});

test("まだ引き継いでいない古い形式の記録がある端末では、登録を進めない (MQ-144)", async (t) => {
  const page = await openDevice(t, "");
  await page.locator("#profile-setup-overlay").waitFor();
  await ready(page);
  await page.fill("#profile-setup-name", "あたらしい");
  await page.click("#profile-setup-form button[type=submit]");
  await page.locator("#start-screen.active").waitFor();
  // このプレイヤーには入っていない、別の古い記録。
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [LEGACY_COLLECTION_KEY, legacyCollection]);
  // 起動のたびに変わる項目（更新時刻と、最近出た車種）を除いて比べる。
  const kept = async () => players(await storage(page)).map(({ updatedAt, progress: { recentVehicles, ...progress }, ...rest }) => ({ ...rest, progress }));
  const before = await kept();

  await openManagerOnDeviceWithRecords(page);
  await title(page, "この端末には学習の記録があります");
  assert.equal((await storage(page))[LEGACY_COLLECTION_KEY], legacyCollection);
  assert.deepEqual(await kept(), before);
  assert.deepEqual(page.errors, []);
});

test("別の家庭の記録がある端末では、混ざらないように止める", async (t) => {
  const [a, b] = [await newFamily(), await newFamily()];
  const page = await openDevice(t);
  await join(page, a.invite);
  await play(page);
  const before = await records(page);
  await page.context().clearCookies();
  await openManager(page);
  await enterInvite(page, b.invite);
  await title(page, "復旧コードをメモしてください");
  await press(page, "次へ");
  await title(page, "この端末には学習の記録があります");
  await press(page, "この端末をログアウト");
  await page.locator("#family-overlay").waitFor({ state: "hidden" });
  assert.deepEqual(await records(page), before);
});

test("通信できないときも、記録のある端末は遊べて、画面で分かる", async (t) => {
  const home = await newFamily();
  const page = await openDevice(t);
  await join(page, home.invite);
  await play(page);
  const before = await records(page);
  apiDown = true;
  t.after(() => { apiDown = false; });
  await page.reload();
  await page.locator("#start-screen.active").waitFor();
  await ready(page);
  assert.equal(await page.locator("#family-overlay").isVisible(), false);
  await openManager(page);
  await title(page, "つながりませんでした");
  apiDown = false;
  await press(page, "もう一度ためす");
  await title(page, "おうちのアカウント");
  assert.deepEqual(await records(page), before);
});

// 遊んだ結果の代わりに、アプリと同じ保存の関数でポイントを増やす。
const earn = (page, count) => page.evaluate((n) => {
  const store = window.MQProfileStorage.createProfileStorage(localStorage);
  store.commitRewardProgressWithPoints(Array.from({ length: 20 }, (_, i) => (
    { discovered: i < n, friendship: i < n ? 5 : 0, friendly: i < n, stage: 1, energy: 0, masterMedal: false })));
}, count);
const points = async (page) => players(await storage(page))[0].pointLedger?.total ?? 0;
const cloudSave = async (home) => (await saves.getSave(home.id, (await family.getAccount(home.id)).users[0].id));
const waitCloud = async (home, expected) => {
  for (let i = 0; i < 50; i += 1) { if ((await cloudSave(home))?.points === expected) return; await new Promise((resolve) => setTimeout(resolve, 100)); }
  assert.equal((await cloudSave(home))?.points, expected);
};
const boot = async (page) => { await page.reload(); await page.locator("#start-screen.active").waitFor(); };

test("新しい端末に移ると続きから始まり、古い端末では遊べなくなる", async (t) => {
  const home = await newFamily();
  const first = await openDevice(t);
  await join(first, home.invite);
  await press(first, "＋ もう1人登録する");
  await addChild(first, "うみ");
  await title(first, "登録できました");
  await play(first);
  await earn(first, 3);
  const earned = await points(first);
  assert.ok(earned > 0);
  await boot(first);
  await waitCloud(home, earned);

  await openManager(first);
  await first.locator(".family-row", { hasText: "最後の保存：今日" }).first().waitFor();
  await shot(first, "9");
  const issue = async (page) => { await press(page, "コードを出す"); return page.locator("#family-device-code").textContent(); };
  const code = await issue(first);
  const second = await openDevice(t);
  const enter = async (page, value) => {
    await page.fill("#family-code", value);
    await press(page, "次へ");
    await title(page, "この端末で遊ぶお子さま");
  };
  await title(second, "マイクエへ ようこそ");
  await press(second, "ほかのコードを使う（復旧・買い替え）");
  await enter(second, code);
  await press(second, "この端末で遊ぶ");
  await second.locator(".family-error", { hasText: "お子さまを選んでください" }).waitFor();
  await press(second, "そら");
  await shot(second, "11");
  const start = async (page) => { await Promise.all([page.waitForEvent("load"), press(page, "この端末で遊ぶ")]); await page.locator("#start-screen.active").waitFor(); };
  await start(second);
  assert.equal(await points(second), earned);
  assert.equal(players(await storage(second)).length, 1);

  // きょうだいが残る端末では、もう1人で遊び続けられる。
  await boot(first);
  await title(first, "そらさんは、この端末では遊べません");
  await shot(first, "12");
  await Promise.all([first.waitForEvent("load"), press(first, "うみさんで遊ぶ")]);
  await first.locator("#start-screen.active").waitFor();
  await ready(first);
  await first.waitForTimeout(1500);
  assert.equal(await first.locator("#family-overlay").isVisible(), false);
  await openManager(first);
  await first.locator(".family-row", { hasText: "別の端末で使っています" }).waitFor();
  assert.equal(players(await storage(first)).length, 2, "古い端末の記録は消さない");

  // 2人目も移ると、古い端末はログアウトする。通信できなくても遊べないままになる。
  await openManager(second);
  await press(second, "この端末で遊ぶお子さまを選ぶ");
  await title(second, "この端末で遊ぶお子さま");
  await start(second);
  assert.equal(players(await storage(second)).length, 2);
  await boot(first);
  await title(first, "うみさんは、この端末では遊べません");
  await shot(first, "13");
  assert.equal(await first.getByRole("button", { name: "そらさんで遊ぶ" }).count(), 0);
  apiDown = true;
  t.after(() => { apiDown = false; });
  await boot(first);
  await title(first, "うみさんは、この端末では遊べません");
  apiDown = false;

  // コードを入れると、この端末に戻せる。
  await openManager(second);
  const back = await issue(second);
  await press(first, "コードを入れて、この端末で遊ぶ");
  await enter(first, back);
  await press(first, "そら");
  await start(first);
  await ready(first);
  assert.equal(await points(first), earned);
  assert.equal(await first.locator("#family-overlay").isVisible(), false);
  assert.deepEqual([...first.errors, ...second.errors], []);
});

// --- 開発者モード（MQ-161）。本番では、開発者の家庭アカウントの端末にだけ ⚙️ とコミットを出す。 ---
const PRODUCTION = "https://mainichi-quest-63c.pages.dev";
const FAKE_COMMIT = "abcdef0123456789abcdef0123456789abcdef01";
const FAKE_PIN = "0000"; // 架空のPIN。本物のPINは、どこにも書かない。
const FAKE_PIN_HASH = require("node:crypto").createHash("sha256").update(`mq-developer-pin-v1:${FAKE_PIN}`).digest("hex");
// 本番（または Preview）と同じURLで開く。画面は dist、APIはメモリ上のデータベースが返す。
// page.env がサーバーの環境変数、page.mode が通信の状態（"on"・"off"・"unconfigured"）。
async function openRelease(t, origin = PRODUCTION) {
  const context = await browser.newContext({ viewport: { width: 1194, height: 834 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  t.after(() => context.close());
  const page = await context.newPage();
  Object.assign(page, { errors: [], env: {}, mode: "on", token: null, api: 0, hold: null });
  page.on("pageerror", (error) => page.errors.push(error.message));
  // ⚙️ の枠が一瞬でも出たら記録する。
  await page.addInitScript(() => {
    window.developerToolsShown = 0;
    const check = () => {
      const tools = document.querySelector(".top-developer-tools");
      if (tools && (!tools.hidden || getComputedStyle(tools).display !== "none")) window.developerToolsShown += 1;
    };
    new MutationObserver(check).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "class", "style"] });
    const loop = () => { check(); requestAnimationFrame(loop); };
    loop();
  });
  await page.route(/^https:/, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/release-meta.json") {
      return route.fulfill({ json: { commit: FAKE_COMMIT, version: "9.8.7", environment: origin === PRODUCTION ? "production" : "preview" } });
    }
    if (url.pathname.startsWith("/api/")) {
      page.api += 1;
      await page.hold;
      if (page.mode === "off") return route.abort();
      if (page.mode === "unconfigured") return route.fulfill({ status: 503, json: { error: "not_configured" } });
      const method = request.method();
      const result = await callApi(new Request(url, {
        method, body: request.postData() ?? undefined,
        headers: { origin, "content-type": "application/json", ...(page.token ? { cookie: `__Host-mq_session=${page.token}` } : {}) }
      }), page.env);
      const cookie = /__Host-mq_session=([^;]*)/.exec(result.headers.get("set-cookie") ?? "");
      if (cookie) page.token = cookie[1] || null;
      return route.fulfill({ status: result.status, contentType: "application/json", body: await result.text() });
    }
    const response = await fetch(baseUrl + url.pathname);
    return route.fulfill({ status: response.status, contentType: response.headers.get("content-type") ?? undefined, body: Buffer.from(await response.arrayBuffer()) });
  });
  return page;
}
const developerTools = (page) => page.evaluate(() => {
  const visible = (id) => { const box = document.getElementById(id).getBoundingClientRect(); return box.width > 0 && box.height > 0; };
  return {
    gear: visible("admin-settings-button"), commit: visible("app-commit") ? document.getElementById("app-commit").textContent : false,
    version: visible("app-version") && document.getElementById("app-version").textContent,
    everShown: window.developerToolsShown > 0, cached: localStorage.getItem("mq-developer:access-v1") !== null
  };
});
// 読み直して、起動の直後（アカウントの通信の前）と、起動が終わってアカウントの答えが届いた後の2回、様子を見る。
async function reopen(page, { answered = true } = {}) {
  let release;
  page.hold = new Promise((resolve) => { release = resolve; });
  page.api = 0;
  await page.goto(`${new URL(page.url()).origin}/`, { waitUntil: "domcontentloaded" });
  await page.locator("#start-screen.active").waitFor();
  await page.waitForFunction(() => window.MQCreatePlayer);
  const atLoad = await developerTools(page);
  const done = answered ? page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/account").catch(() => null) : null;
  release();
  await ready(page);
  await done;
  await page.waitForTimeout(answered ? 300 : 1200);
  return { atLoad, after: await developerTools(page) };
}
const pressGear = (page) => page.evaluate(() => document.getElementById("admin-settings-button").click()); // 隠れていても押す
const adminOpen = (page) => page.evaluate(() => ({ pin: !document.getElementById("admin-pin-overlay").hidden, panel: !document.getElementById("admin-panel-overlay").hidden }));
const HIDDEN = { gear: false, commit: false, version: "Version 9.8.7", everShown: false, cached: false };
const SHOWN = { gear: true, commit: FAKE_COMMIT.slice(0, 7), version: "Version 9.8.7", everShown: true, cached: true };

test("本番で、ログインしていない端末には ⚙️ もコミットも出さず、通信もしない (MQ-161)", async (t) => {
  const page = await openRelease(t);
  page.mode = "unconfigured"; // 名前だけで始めた、家庭アカウントのない端末を作る。
  await page.goto(`${PRODUCTION}/`, { waitUntil: "domcontentloaded" });
  await page.locator("#profile-setup-overlay").waitFor();
  await ready(page);
  await page.fill("#profile-setup-name", "まえから");
  await page.click("#profile-setup-form button[type=submit]");
  await page.locator("#start-screen.active").waitFor();
  page.mode = "on";
  const { atLoad, after } = await reopen(page, { answered: false });
  assert.deepEqual(atLoad, HIDDEN);
  assert.deepEqual(after, HIDDEN);
  assert.equal(page.api, 0, "記録のある端末では、保護者が開くまで通信しない");
  await shot(page, "mq161-production-signed-out");
  await pressGear(page);
  assert.deepEqual(await adminOpen(page), { pin: false, panel: false });
  // 「おうちのアカウント」を開いてログインしていないと分かっても、出さない。
  await openManager(page);
  await title(page, "マイクエへ ようこそ");
  assert.deepEqual(await developerTools(page), HIDDEN);
  assert.deepEqual(page.errors, []);
});

test("本番で、開発者ではない家庭の端末には ⚙️ もコミットも出さない (MQ-161)", async (t) => {
  const page = await openRelease(t);
  const [home, owner] = [await newFamily(), await newFamily()];
  page.env = { DEVELOPER_ACCOUNT_IDS: owner.id, DEVELOPER_PIN_SHA256: FAKE_PIN_HASH };
  await page.goto(`${PRODUCTION}/`, { waitUntil: "domcontentloaded" });
  await join(page, home.invite);
  await play(page);
  for (let round = 0; round < 2; round += 1) {
    const { atLoad, after } = await reopen(page);
    assert.deepEqual(atLoad, HIDDEN);
    assert.deepEqual(after, HIDDEN);
    assert.ok(page.api > 0, "アカウントの答えを受け取っている");
  }
  await shot(page, "mq161-production-family");
  await pressGear(page);
  assert.deepEqual(await adminOpen(page), { pin: false, panel: false });
  assert.equal(await page.locator("#parent-settings-button").isVisible(), true, "「おうちの人へ」は今までどおり");
  assert.equal(await page.locator("#top-reload-button").isVisible(), true);
  assert.deepEqual(page.errors, []);
});

test("本番で、開発者の家庭の端末にだけ ⚙️ とコミットを出し、通信できなくても出す (MQ-161)", async (t) => {
  const page = await openRelease(t);
  const [home, other] = [await newFamily(), await newFamily()];
  page.env = { DEVELOPER_ACCOUNT_IDS: `${other.id}, ${home.id}` };
  await page.goto(`${PRODUCTION}/`, { waitUntil: "domcontentloaded" });
  await join(page, home.invite);
  await play(page);
  assert.deepEqual(await developerTools(page), SHOWN, "ログインして答えを受け取ったら出る");

  // 次に開いたときは、通信の前から出ている。通信できなくても出る。
  let seen = await reopen(page);
  assert.deepEqual(seen.atLoad, SHOWN);
  assert.deepEqual(seen.after, SHOWN);
  await shot(page, "mq161-production-developer");
  page.mode = "off";
  seen = await reopen(page, { answered: false });
  assert.deepEqual(seen.atLoad, SHOWN);
  assert.deepEqual(seen.after, SHOWN);
  page.mode = "on";

  // PINが未設定なら、PINを聞かずに開く。
  await page.locator("#admin-settings-button").click();
  assert.deepEqual(await adminOpen(page), { pin: false, panel: true });
  await page.locator("#admin-panel-close").click();

  // PINを設定すると、そのPINだけで開く。Previewとローカルのテスト用PINでは開かない。
  page.env = { ...page.env, DEVELOPER_PIN_SHA256: FAKE_PIN_HASH };
  await reopen(page);
  const testPin = await page.evaluate(async () => (await (await fetch("./app.js")).text()).match(/const adminPin = "(\d+)"/)[1]);
  await page.locator("#admin-settings-button").click();
  assert.deepEqual(await adminOpen(page), { pin: true, panel: false });
  for (const digit of testPin) await page.locator(`[data-admin-pin-digit="${digit}"]`).click();
  await page.locator("#admin-pin-error", { hasText: "ちがいます" }).waitFor();
  assert.deepEqual(await adminOpen(page), { pin: true, panel: false });
  for (const digit of FAKE_PIN) await page.locator(`[data-admin-pin-digit="${digit}"]`).click();
  await page.locator("#admin-panel-overlay").waitFor({ state: "visible" });
  await page.locator("#admin-panel-close").click();

  // 書き留めは端末の中だけ。クラウドの控えには入らない。
  await openManager(page);
  await title(page, "おうちのアカウント");
  await press(page, "もどる");
  const cloud = JSON.stringify(await cloudSave(home));
  assert.ok(cloud.length > 100);
  assert.equal(/mq-developer|developer/i.test(cloud), false);
  assert.equal(cloud.includes(FAKE_PIN_HASH), false);

  // サーバーが開発者ではないと答えたら、隠して書き留めも消す。
  page.env = { DEVELOPER_ACCOUNT_IDS: other.id, DEVELOPER_PIN_SHA256: FAKE_PIN_HASH };
  seen = await reopen(page);
  assert.deepEqual(seen.atLoad, SHOWN, "答えが届くまでは、前回の答えを使う");
  assert.deepEqual(seen.after, { ...HIDDEN, everShown: true });
  assert.deepEqual((await reopen(page)).atLoad, HIDDEN);

  // もう一度開発者にしてから、ログインが切れると、隠して書き留めも消す。
  page.env = { DEVELOPER_ACCOUNT_IDS: home.id };
  assert.deepEqual((await reopen(page)).after, SHOWN);
  page.token = null;
  seen = await reopen(page);
  assert.deepEqual(seen.after, { ...HIDDEN, everShown: true });
  await pressGear(page);
  assert.deepEqual(await adminOpen(page), { pin: false, panel: false });
  assert.deepEqual(page.errors, []);
});

test("Previewでは、今までどおり ⚙️ とコミットを最初から出す (MQ-161)", async (t) => {
  const origin = "https://mq-161.mainichi-quest-63c.pages.dev";
  const page = await openRelease(t, origin);
  await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
  await page.locator("#profile-setup-overlay").waitFor();
  await page.waitForFunction(() => window.MQCreatePlayer);
  assert.equal(await page.evaluate(() => document.querySelector(".top-developer-tools").hidden), false, "読み込んだ時点で出ている");
  await ready(page);
  await page.fill("#profile-setup-name", "ぷれびゅー");
  await page.click("#profile-setup-form button[type=submit]");
  await page.locator("#start-screen.active").waitFor();
  const { atLoad, after } = await reopen(page, { answered: false });
  const shown = { ...SHOWN, version: "Version 9.8.7_P", cached: false };
  assert.deepEqual(atLoad, { ...shown, commit: atLoad.commit });
  assert.deepEqual(after, shown);
  assert.equal(page.api, 0);
  await shot(page, "mq161-preview");
  await page.locator("#admin-settings-button").click();
  assert.deepEqual(await adminOpen(page), { pin: true, panel: false });
  assert.deepEqual(page.errors, []);
});
