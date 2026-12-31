// 登録画面と「おうちのアカウント」画面を、架空の家庭とメモリ上のデータベースで確かめる。
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../dist");
const TYPES = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".png":"image/png", ".webp":"image/webp", ".svg":"image/svg+xml" };
let server, baseUrl, browser, operator, family, saves, serverDb, apiDown = false, apiCalls = 0;

test.before(async () => {
  const { createTestDb } = await import("./server/d1.mjs");
  const { createStore } = await import("../server/src/store.mjs");
  const { onRequest } = await import("../functions/api/[[path]].js");
  const DB = createTestDb();
  serverDb = DB;
  ({ family, saves } = createStore(DB));
  operator = createStore(DB).forOperator("test");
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
  // ログインがなくなったので、端末に残る記録では遊べない（MQ-197）。変わるのは、その印だけ。
  await title(page, "そらさんは、いま遊べません");
  const after = await records(page);
  for (const data of [before, after]) {
    const { closed, ...state } = Object.values(JSON.parse(data["mq-family:sync-v1"]).users)[0];
    assert.equal(Boolean(closed), data === after);
    data["mq-family:sync-v1"] = Object.fromEntries(Object.entries(state).sort());
  }
  assert.deepEqual(after, before);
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

// MQ-197：使えなくなった家庭・お子さまは、端末に記録が残っていても、トップ画面で止める。
test("利用停止・ログイン切れ・データを消した家庭は、トップ画面で止まる。再開すると戻る (MQ-197)", async (t) => {
  const home = await newFamily();
  const page = await openDevice(t);
  await join(page, home.invite);
  await play(page);
  await earn(page, 2);
  await boot(page);
  const earned = await points(page);
  await waitCloud(home, earned);
  const stopped = () => title(page, "そらさんは、いま遊べません");
  const playable = async () => { await ready(page); await page.waitForTimeout(1500); assert.equal(await page.locator("#family-overlay").isVisible(), false); };

  // 遊んでいる途中では止めず、トップ画面に戻ったときに止める。
  await page.locator("#start-button").click();
  await page.locator("#mode-select-screen.active").waitFor();
  await operator.setAccountStatus(home.id, "suspended");
  const checked = page.waitForResponse((response) => response.url().endsWith("/api/v1/account"));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  assert.equal((await checked).status(), 403);
  await page.waitForTimeout(1500);
  assert.equal(await page.locator("#family-overlay").isVisible(), false);
  await page.locator("#mode-select-back").click();
  await stopped();
  await ready(page);
  await shot(page, "14");
  // 閉じて抜けることも、通信を切って開き直すこともできない。
  await press(page, "コードを入れて、この端末で遊ぶ");
  await press(page, "もどる");
  await press(page, "もどる");
  await stopped();
  apiDown = true;
  t.after(() => { apiDown = false; });
  await boot(page);
  await stopped();
  apiDown = false;
  assert.equal(await points(page), earned, "端末の記録は消さない");

  // 間違えて止めたときは、再開すれば、コードを入れずに続きから遊べる。
  await operator.setAccountStatus(home.id, "active");
  await boot(page);
  await playable();
  await earn(page, 3);
  await boot(page);
  const more = await points(page);
  assert.ok(more > earned);
  await waitCloud(home, more);

  // 通信できないときと、サーバーの不調では止めない。
  apiDown = true;
  await boot(page);
  await playable();
  apiDown = false;
  await page.route("**/api/v1/**", (route) => route.fulfill({ status: 500, json: { error: "internal" } }));
  await boot(page);
  await playable();
  await page.unroute("**/api/v1/**");

  // ログインの期限が切れたら止まる。コードを入れると、続きから遊べる。
  serverDb.sqlite.prepare("UPDATE sessions SET expires_at = 1 WHERE account_id = ?").run(home.id);
  await boot(page);
  await stopped();
  const again = await operator.createInvite(home.id);
  await press(page, "コードを入れて、この端末で遊ぶ");
  await press(page, "もどる");
  await page.fill("#family-code", again.code);
  await page.fill("#family-passphrase", again.passphrase);
  await press(page, "次へ");
  await title(page, "復旧コードをメモしてください");
  await press(page, "次へ");
  await title(page, "この端末で遊ぶお子さま");
  await Promise.all([page.waitForEvent("load"), press(page, "この端末で遊ぶ")]);
  await page.locator("#start-screen.active").waitFor();
  await playable();
  assert.equal(await points(page), more);

  // 家庭のデータを消した後（MQ-105 の手順）。
  await operator.revokeAllSessions(home.id);
  await operator.setAccountStatus(home.id, "suspended");
  const { checkStatement, deletePlan } = await import("../scripts/family-delete/run.mjs");
  const { sql, params } = checkStatement(home.number);
  const { batch } = deletePlan(home.number, await serverDb.prepare(sql).bind(...params).first(), { immediate: true });
  await serverDb.batch(batch.map((item) => serverDb.prepare(item.sql).bind(...item.params)));
  await boot(page);
  await stopped();
  assert.equal(await points(page), more);
  assert.deepEqual(page.errors, []);
});

test("1人だけ止めたり、登録を消したりしたら、その子だけが遊べない。きょうだいは遊べて、保存も続く (MQ-197)", async (t) => {
  for (const way of ["suspended", "deleted"]) {
    const home = await newFamily();
    const page = await openDevice(t);
    await join(page, home.invite);
    await press(page, "＋ もう1人登録する");
    await addChild(page, "うみ");
    await title(page, "登録できました");
    await play(page);
    const [sora, umi] = (await family.getAccount(home.id)).users;
    if (way === "suspended") await operator.setUserStatus(home.id, sora.id, "suspended");
    else for (const table of ["held_saves", "saves", "save_links", "user_devices", "user_numbers", "users"]) {
      serverDb.sqlite.prepare(`DELETE FROM ${table} WHERE ${table === "users" ? "id" : "user_id"} = ?`).run(sora.id);
    }
    await boot(page);
    await title(page, "そらさんは、いま遊べません");
    await Promise.all([page.waitForEvent("load"), press(page, "うみさんで遊ぶ")]);
    await page.locator("#start-screen.active").waitFor();
    await ready(page);
    await earn(page, 2);
    await boot(page);
    for (let i = 0; i < 50 && !((await saves.getSave(home.id, umi.id))?.points > 0); i += 1) await new Promise((resolve) => setTimeout(resolve, 100));
    assert.ok((await saves.getSave(home.id, umi.id)).points > 0, way);
    assert.equal(await page.locator("#family-overlay").isVisible(), false);
    await openManager(page);
    await title(page, "おうちのアカウント");
    assert.equal(players(await storage(page)).length, 2, "端末の記録は消さない");
    assert.deepEqual(page.errors, []);
  }
});

// MQ-160：プレイヤーを消す。名前を入力して確かめ、クラウド→端末の順に消し、勝手に戻らない。
const unlockDeveloperTools = async (page) => {
  await page.locator("#admin-settings-button").click();
  await page.locator("#admin-pin-overlay").waitFor({ state: "visible" });
  for (const digit of "3710") await page.locator(`[data-admin-pin-digit="${digit}"]`).click();
  await page.locator("#admin-panel-overlay").waitFor({ state: "visible" });
};
const openDelete = async (page) => {
  await unlockDeveloperTools(page);
  await page.locator("#player-delete-open").click();
  await page.locator("#player-delete-overlay").waitFor({ state: "visible" });
};
// 端末の記録を、何もしていない頃の記録に戻す（ポイントも、育てた車もなし）。
const rollBack = (page) => page.evaluate(() => {
  const store = window.MQProfileStorage.createProfileStorage(localStorage);
  const [profile] = store.listProfiles();
  const empty = profile.progress.rewardProgressPhase1.map(() => ({ discovered: false, friendship: 0, friendly: false, stage: 1, energy: 0, masterMedal: false }));
  store.putProfile({ ...profile, pointLedger: undefined, progress: { ...profile.progress, rewardProgressPhase1: empty } });
});

test("記録が食い違ったら、おうちの人に聞かずに、ポイントが多い方の記録で再開する (MQ-167)", async (t) => {
  const home = await newFamily();
  const page = await openDevice(t);
  await join(page, home.invite);
  await play(page);
  await earn(page, 3);
  const earned = await points(page);
  assert.ok(earned > 0);
  await boot(page);
  await waitCloud(home, earned);
  const userId = (await family.getAccount(home.id)).users[0].id;
  const state = async () => JSON.parse((await storage(page))["mq-family:sync-v1"]).users[userId];

  // クラウドのほうが多い：ほかの画面が開いている間（遊んでいる途中と同じ扱い）は、入れ替えない。
  await rollBack(page);
  assert.equal(await points(page), 0);
  await openManager(page);
  await page.locator(".family-row", { hasText: "クラウドの記録に切り替えます" }).waitFor();
  await shot(page, "mq167-waiting");
  await page.waitForTimeout(2_500);
  assert.equal(await points(page), 0, "画面を開いている間は入れ替えない");
  assert.equal((await cloudSave(home)).points, earned, "クラウドは上書きしない");
  assert.equal((await state()).stopped, "save_decreased");
  assert.equal(await page.locator("#parent-settings-button.family-attention").count(), 0, "おうちの人に知らせる印は付けない");
  // トップ画面に戻ると、クラウドの記録に入れ替わり、読み込み直す。端末にあった記録は控えに残る。
  await Promise.all([page.waitForEvent("load"), press(page, "もどる")]);
  await page.locator("#start-screen.active").waitFor();
  await ready(page);
  assert.equal(await points(page), earned);
  assert.equal((await state()).stopped, null);
  const backup = JSON.parse((await storage(page))[`mq-family:backup-v1:${userId}`]);
  assert.equal(backup.profile.pointLedger ?? null, null, "入れ替える前の記録が控えにある");
  assert.equal(players(await storage(page))[0].displayName, "そら");
  assert.equal((await cloudSave(home)).points, earned);
  await openManager(page);
  await page.locator(".family-row", { hasText: "最後の保存：今日" }).waitFor();
  await press(page, "もどる");

  // 起動したときに止まっていても、同じように入れ替わる。
  await rollBack(page);
  await Promise.all([page.waitForEvent("load"), page.reload()]); // 起動
  await page.waitForEvent("load"); // 入れ替えたあとの読み込み直し
  await page.locator("#start-screen.active").waitFor();
  await ready(page);
  assert.equal(await points(page), earned);

  // 端末のほうが多い：端末の記録はそのままで、クラウドへ保存する。クラウドの前の版も残る。
  await rollBack(page);
  await openManager(page);
  await page.locator(".family-row", { hasText: "クラウドの記録に切り替えます" }).waitFor();
  await earn(page, 8);
  const more = await points(page);
  assert.ok(more > earned);
  await press(page, "もどる");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await waitCloud(home, more);
  assert.equal(await points(page), more, "端末の記録は入れ替えない");
  assert.equal((await state()).stopped, null);
  const { saves: versions } = await saves.listSaves(home.id, userId);
  assert.ok(versions.some((version) => version.points === earned), "クラウドの前の版が履歴にある");
  assert.deepEqual(page.errors, []);
});

const cloudRows = (DB, userId) => Object.fromEntries(["saves", "held_saves", "save_links", "user_devices"]
  .map((table) => [table, DB.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`).get(userId).n]));

test("プレイヤーを消すと、端末とクラウドの両方から消え、きょうだいの記録は変わらず、勝手に戻らない (MQ-160)", async (t) => {
  const home = await newFamily();
  const page = await openDevice(t);
  if (process.env.SHOTS) await page.setViewportSize({ width: 1194, height: 834 });
  await join(page, home.invite);
  await press(page, "＋ もう1人登録する");
  await addChild(page, "うみ");
  await title(page, "登録できました");
  await play(page);
  await earn(page, 3);
  const earned = await points(page);
  await boot(page);
  await waitCloud(home, earned);
  const [sora, umi] = (await family.getAccount(home.id)).users;
  const links = JSON.parse((await storage(page))["mq-family:links-v1"]).links;
  // 2人とも、プロフィールの外にも記録がある。うみも1回保存しておく。
  await page.evaluate(([soraId, umiId]) => {
    for (const [id, n] of [[soraId, 1], [umiId, 2]]) localStorage.setItem(window.MQDolchTest.historyKey(id, "part1"), JSON.stringify({ version: 1, runs: [{ n }], words: {} }));
    localStorage.setItem("maique:vehicle-requests-v1", JSON.stringify([{ profileId: soraId, date: "2027-01-01" }, { profileId: umiId, date: "2027-01-02" }]));
  }, [links[sora.id], links[umi.id]]);
  // うみで1回開いておく（初めて開いたときにアプリが書く初期値を、消す前に済ませる）。そのあと、そらに戻す。
  for (const userId of [umi.id, sora.id]) {
    await page.evaluate((id) => window.MQProfileStorage.createProfileStorage(localStorage).setActiveProfile(id), links[userId]);
    await boot(page);
    await ready(page);
  }
  await openManager(page);
  await title(page, "おうちのアカウント");
  await page.locator(".family-row", { hasText: "うみ" }).locator("small", { hasText: "最後の保存：今日" }).waitFor();
  await press(page, "もどる");
  await page.locator("#family-overlay").waitFor({ state: "hidden" });
  const DB = serverDb;
  assert.ok(cloudRows(DB, sora.id).saves >= 1);
  assert.deepEqual([cloudRows(DB, sora.id).save_links, cloudRows(DB, sora.id).user_devices], [1, 1]);
  const umiRows = () => DB.sqlite.prepare("SELECT * FROM saves WHERE user_id = ? ORDER BY version").all(umi.id).map((row) => JSON.stringify(row));
  const umiCloud = umiRows();
  assert.ok(umiCloud.length >= 1);
  const before = await storage(page);
  const others = (data) => JSON.stringify(Object.entries(data).filter(([key]) => !key.startsWith("mq-family:") && !key.startsWith("warizan-robot:") && key !== "maique:vehicle-requests-v1"
    && !key.includes(encodeURIComponent(links[sora.id]))).sort());
  const umiProfile = (data) => JSON.stringify(players(data).find((item) => item.profileId === links[umi.id])).replace(/"updatedAt":"[^"]*"|"recentVehicles":\[[^\]]*\]/g, "");

  await openDelete(page);
  const confirm = page.locator("#player-delete-confirm");
  const shotDialog = async (name) => { if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, `mq160-${name}.png`) }); };
  assert.match(await page.locator("#player-delete-lead").textContent(), /「そら」の記録を、すべて消します/);
  assert.deepEqual(await page.locator("#player-delete-list li").allTextContents(),
    ["レベル・ポイント・集めたのりもの・リクエスト", "すべての学習モードの記録（算数・英語など）と設定", "この端末にある控え（バックアップ）", "クラウド（おうちのアカウント）に保存した記録"]);
  assert.equal(await confirm.isDisabled(), true);
  await shotDialog("1-empty");
  await page.locator("#player-delete-name").fill("うみ");
  assert.equal(await confirm.isDisabled(), true);
  await shotDialog("2-wrong-name");
  await page.locator("#player-delete-name").fill("そら");
  assert.equal(await confirm.isDisabled(), false);
  await shotDialog("3-matching-name");

  // 通信できないときは、端末の記録も消さず、理由を表示する。
  apiDown = true;
  t.after(() => { apiDown = false; });
  const finalConfirm = page.locator("#player-delete-final-confirm");
  await confirm.click();
  // 最後の確認。ここまでは、何も消していない。
  assert.equal(await page.locator("#player-delete-final-title").textContent(), "本当に「そら」を消しますか？");
  await shotDialog("6-final");
  assert.deepEqual(await storage(page), before);
  assert.equal(cloudRows(DB, sora.id).save_links, 1);
  await finalConfirm.click();
  await page.locator("#player-delete-error", { hasText: "通信できなかったので、何も消していません" }).waitFor();
  await shotDialog("4-offline");
  assert.deepEqual(await storage(page), before);
  assert.equal(cloudRows(DB, sora.id).save_links, 1);
  apiDown = false;

  await confirm.click();
  await Promise.all([page.waitForEvent("load"), finalConfirm.click()]);
  await page.locator("#start-screen.active").waitFor();
  await ready(page);
  // クラウド：そらの控えは1行も残らない。子どもの登録と、うみの控えはそのまま。
  assert.deepEqual(cloudRows(DB, sora.id), { saves: 0, held_saves: 0, save_links: 0, user_devices: 0 });
  assert.equal(await saves.getSave(home.id, sora.id), null);
  assert.deepEqual(umiRows().slice(0, umiCloud.length), umiCloud); // うみの版は1つも消えない（遊び続ければ、後ろに増える）
  assert.equal(DB.sqlite.prepare("SELECT COUNT(*) AS n FROM save_links WHERE user_id = ?").get(umi.id).n, 1);
  assert.deepEqual((await family.getAccount(home.id)).users.map((user) => user.nickname), ["そら", "うみ"]);
  // 端末：そらの分はどこにも残らず、うみの分は変わらない。
  let after = await storage(page);
  assert.ok(!JSON.stringify(after).includes(links[sora.id]));
  assert.ok(!JSON.stringify(after).includes(sora.id));
  assert.deepEqual(players(after).map((item) => item.displayName), ["うみ"]);
  assert.equal(umiProfile(after), umiProfile(before));
  assert.equal(others(after), others(before));
  assert.deepEqual(JSON.parse(after["maique:vehicle-requests-v1"]), [{ profileId: links[umi.id], date: "2027-01-02" }]);
  assert.deepEqual(JSON.parse(after["mq-family:links-v1"]).links, { [umi.id]: links[umi.id] });
  assert.equal(await page.locator("#active-profile-name").textContent(), "うみ");

  // 時間がたっても、開き直しても、「おうちのアカウント」を開いて戻っても、そらは勝手に戻らない。
  await page.waitForTimeout(1500);
  await boot(page);
  await ready(page);
  await openManager(page);
  await title(page, "おうちのアカウント");
  await page.locator(".family-row", { hasText: "そら" }).locator("small", { hasText: "この端末では使っていません" }).waitFor();
  await press(page, "もどる");
  await page.locator("#family-overlay").waitFor({ state: "hidden" });
  await page.waitForTimeout(500);
  after = await storage(page);
  assert.deepEqual(players(after).map((item) => item.displayName), ["うみ"]);
  assert.equal(await saves.getSave(home.id, sora.id), null);

  // 保護者が選び直したときだけ、同じ子が最初から始まる（前の記録は戻らない）。
  await openManager(page);
  await press(page, "この端末で遊ぶお子さまを選ぶ");
  await title(page, "この端末で遊ぶお子さま");
  await Promise.all([page.waitForEvent("load"), press(page, "この端末で遊ぶ")]);
  await page.locator("#start-screen.active").waitFor();
  after = await storage(page);
  const again = players(after).find((item) => item.displayName === "そら");
  assert.ok(again);
  assert.notEqual(again.profileId, links[sora.id]);
  assert.equal(again.pointLedger?.total ?? 0, 0);
  assert.equal((await saves.getSave(home.id, sora.id)).points, 0);
  assert.equal(umiProfile(after), umiProfile(before));
  assert.deepEqual(page.errors, []);
});

test("別の端末に移った子は、古い端末では端末の記録だけを消せる。クラウドと新しい端末の記録は残る (MQ-160)", async (t) => {
  const home = await newFamily();
  const first = await openDevice(t);
  if (process.env.SHOTS) await first.setViewportSize({ width: 1194, height: 834 });
  await join(first, home.invite);
  await press(first, "＋ もう1人登録する");
  await addChild(first, "うみ");
  await title(first, "登録できました");
  await play(first);
  await earn(first, 3);
  const earned = await points(first);
  await boot(first);
  await waitCloud(home, earned);
  const [sora] = (await family.getAccount(home.id)).users;
  await openManager(first);
  await press(first, "コードを出す");
  const code = await first.locator("#family-device-code").textContent();
  const second = await openDevice(t);
  await title(second, "マイクエへ ようこそ");
  await press(second, "ほかのコードを使う（復旧・買い替え）");
  await second.fill("#family-code", code);
  await press(second, "次へ");
  await title(second, "この端末で遊ぶお子さま");
  await press(second, "そら");
  await Promise.all([second.waitForEvent("load"), press(second, "この端末で遊ぶ")]);
  await second.locator("#start-screen.active").waitFor();

  // 古い端末：そらは遊べなくなっているが、記録は残っている。
  await boot(first);
  await title(first, "そらさんは、この端末では遊べません");
  await Promise.all([first.waitForEvent("load"), press(first, "うみさんで遊ぶ")]);
  await first.locator("#start-screen.active").waitFor();
  await ready(first);
  const before = await storage(first);
  assert.equal(players(before).length, 2);
  const soraLocal = players(before).find((item) => item.displayName === "そら").profileId;
  const cloudBefore = JSON.stringify(serverDb.sqlite.prepare("SELECT * FROM saves WHERE user_id = ?").all(sora.id));

  await openDelete(first);
  await first.locator("#player-delete-select").selectOption(soraLocal);
  await first.locator("#player-delete-name").fill("そら");
  const confirm = first.locator("#player-delete-confirm");
  const finalConfirm = first.locator("#player-delete-final-confirm");
  await confirm.click();
  await finalConfirm.click();
  // 1回目は何も消さず、消せる範囲を説明して、選び直してもらう。
  await first.locator("#player-delete-lead", { hasText: "いま別の端末で遊んでいます" }).waitFor();
  assert.equal(await confirm.textContent(), "この端末の記録だけ消す");
  if (process.env.SHOTS) await first.screenshot({ path: path.join(process.env.SHOTS, "mq160-5-device-only.png") });
  assert.deepEqual(await storage(first), before);
  assert.equal(JSON.stringify(serverDb.sqlite.prepare("SELECT * FROM saves WHERE user_id = ?").all(sora.id)), cloudBefore);
  await confirm.click();
  assert.match(await first.locator("#player-delete-final-lead").textContent(), /この端末にある記録/);
  await Promise.all([first.waitForEvent("load"), finalConfirm.click()]);
  await first.locator("#start-screen.active").waitFor();
  const after = await storage(first);
  assert.deepEqual(players(after).map((item) => item.displayName), ["うみ"]);
  assert.ok(!JSON.stringify(after).includes(soraLocal));
  // クラウドと、新しい端末の記録はそのまま。新しい端末は遊び続けられる。
  assert.equal(JSON.stringify(serverDb.sqlite.prepare("SELECT * FROM saves WHERE user_id = ?").all(sora.id)), cloudBefore);
  assert.equal(await points(second), earned);
  await boot(second);
  await ready(second);
  await second.waitForTimeout(1000);
  assert.equal(await second.locator("#family-overlay").isVisible(), false);
  assert.equal(await points(second), earned);
  assert.deepEqual([...first.errors, ...second.errors], []);
});

// MQ-132：今日のクエストを全部終えたのと同じ記録を、本物の保存の部品で作る。
async function finishQuest(page) {
  await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage), profile = store.getActiveProfile();
    const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format();
    const text = JSON.parse(localStorage.getItem(window.MQProfileStorage.keys.profiles));
    text.profiles.find((item) => item.profileId === profile.profileId).progress.dailyMission = { date, completedCounts: { normal: 1 }, questRewardLevel: 1 };
    localStorage.setItem(window.MQProfileStorage.keys.profiles, JSON.stringify(text));
  });
  await page.reload();
  await ready(page);
}

test("お友達が今日のクエストを終えると、別の家庭のトップ画面の真ん中に、1回だけお知らせが出る（MQ-132）", async (t) => {
  const [homeA, homeB] = [await newFamily(), await newFamily()];
  const a = await openDevice(t);
  await join(a, homeA.invite, "はると");
  await play(a);
  await finishQuest(a);
  await a.waitForFunction(() => localStorage.getItem("mq-family:friend-news-v1")?.includes('"sent":"2'), null, { timeout: 20_000 });
  assert.equal(serverDb.sqlite.prepare("SELECT COUNT(*) AS n FROM quest_clears").get().n, 1);
  assert.equal(await a.locator(".friend-news").count(), 0); // 自分のことは、自分には出ない

  const b = await openDevice(t);
  await join(b, homeB.invite, "ゆい");
  await play(b);
  const band = b.locator(".friend-news");
  await band.waitFor({ timeout: 10_000 });
  assert.equal(await band.innerText().then((text) => text.replace(/\s+/g, " ")), "はると が きょうの クエスト おわったよ！");
  const [box, logo] = [await band.locator(".friend-news-box").boundingBox(), await b.locator("#start-screen .start-layer").boundingBox()];
  assert.ok(Math.abs(box.x + box.width / 2 - (logo.x + logo.width / 2)) <= 1);
  await b.locator("#start-button").click(); // お知らせが出ていても、すぐに遊べる
  await band.waitFor({ state: "detached", timeout: 3_000 });
  await b.reload();
  await ready(b);
  await b.waitForTimeout(3_000);
  assert.equal(await band.count(), 0);
  assert.deepEqual([...a.errors, ...b.errors], []);
  // 端末に、お友達の名前は残さない。
  assert.ok(!Object.values(await storage(b)).some((value) => value.includes("はると")));
});
