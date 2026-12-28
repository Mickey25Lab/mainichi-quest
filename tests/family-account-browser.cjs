// 登録画面と「おうちのアカウント」画面を、架空の家庭とメモリ上のデータベースで確かめる。
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../dist");
const TYPES = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".png":"image/png", ".webp":"image/webp", ".svg":"image/svg+xml" };
let server, baseUrl, browser, operator, family, apiDown = false, apiCalls = 0;

test.before(async () => {
  const { createTestDb } = await import("./server/d1.mjs");
  const { createStore } = await import("../server/src/store.mjs");
  const { onRequest } = await import("../functions/api/[[path]].js");
  const DB = createTestDb();
  ({ family } = createStore(DB));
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

test("本番のURLでは、目印を付けても動かない", async (t) => {
  const context = await browser.newContext();
  t.after(() => context.close());
  const page = await context.newPage();
  await page.route(/^https:/, async (route) => {
    const url = new URL(route.request().url());
    if (!url.hostname.endsWith("mainichi-quest-63c.pages.dev")) return route.abort();
    const response = await fetch(baseUrl + url.pathname);
    return route.fulfill({ status: response.status, contentType: response.headers.get("content-type") ?? undefined, body: Buffer.from(await response.arrayBuffer()) });
  });
  for (const [host, shown] of [["mainichi-quest-63c.pages.dev", 0], ["x.mainichi-quest-63c.pages.dev", 1]]) {
    await page.goto(`https://${host}/?family=1`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.MQCreatePlayer);
    assert.equal(await page.locator("#family-account-button").count(), shown, host);
  }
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
  await title(first, "別の端末で使うコード");
  await shot(first, "6");
  const deviceCode = await first.locator("#family-device-code").textContent();
  await press(first, "もどる");

  const second = await openDevice(t);
  await title(second, "マイクエへ ようこそ");
  await press(second, "ほかのコードを使う（復旧・別の端末）");
  await shot(second, "7");
  await second.fill("#family-code", deviceCode);
  await press(second, "次へ");
  await title(second, "登録できました");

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
  await press(second, "ほかのコードを使う（復旧・別の端末）");
  await second.fill("#family-code", oldRecovery);
  await press(second, "次へ");
  await second.locator(".family-error", { hasText: "コードを確認できませんでした" }).waitFor();
  await second.fill("#family-code", recovery);
  await press(second, "次へ");
  await title(second, "復旧コードをメモしてください");
  await openManager(first);
  await title(first, "マイクエへ ようこそ");
  assert.deepEqual([...first.errors, ...second.errors], []);
});

test("前からの記録がある端末では、登録を進めず、記録も変えない", async (t) => {
  const page = await openDevice(t, "");
  await page.locator("#profile-setup-overlay").waitFor();
  await ready(page);
  await page.fill("#profile-setup-name", "まえから");
  await page.click("#profile-setup-form button[type=submit]");
  await page.locator("#start-screen.active").waitFor();
  await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).setRewardProgress(Array.from({ length: 20 }, (_, i) => (
    { discovered: i < 5, friendship: i < 5 ? 5 : 0, friendly: i < 5, stage: i < 5 ? 2 : 1, energy: i < 5 ? 7 : 0, masterMedal: false }))));
  await page.reload(); // アプリが2回目の起動で行う初期設定を済ませる
  await page.locator("#start-screen.active").waitFor();
  const before = await records(page);
  await page.goto(`${baseUrl}/?family=1`);
  await ready(page);
  assert.equal(await page.locator("#family-overlay").isVisible(), false);
  await openManager(page);
  await title(page, "この端末には学習の記録があります");
  await press(page, "もどる");
  assert.deepEqual(await records(page), before);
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
