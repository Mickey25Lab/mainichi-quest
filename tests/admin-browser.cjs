// 管理画面を、架空の家庭とメモリ上のデータベースで確かめる。SHOTS=フォルダ で画面を保存する。
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const PASSWORD = "test-only-password-1234";
const UMI = process.env.SHOTS ? "うみ" : "<b>うみ</b>"; // 記号入りの名前でも、画面の部品にならないこと
let server, baseUrl, browser, store, env;

test.before(async () => {
  const { createTestDb } = await import("./server/d1.mjs");
  const { createStore } = await import("../server/src/store.mjs");
  const { handleAdmin } = await import("../server/src/admin.mjs");
  const html = fs.readFileSync(path.join(__dirname, "../admin/page.html"), "utf8");
  env = { DB: createTestDb(), ADMIN_PASSWORD: PASSWORD, APP_URL: "https://app.example/", TESTING: "true" };
  store = createStore(env.DB);
  server = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const result = await handleAdmin(new Request(new URL(request.url, baseUrl), {
      method: request.method, headers: request.headers, body: chunks.length ? Buffer.concat(chunks) : undefined
    }), env, html);
    response.writeHead(result.status, Object.fromEntries(result.headers));
    response.end(await result.text());
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://localhost:${server.address().port}`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

async function shot(page, name) {
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, `${name}.png`), fullPage: true });
}

test("ログインから招待、詳細の操作まで", async () => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 760 }, deviceScaleFactor: 2, permissions: ["clipboard-read", "clipboard-write"], baseURL: baseUrl });
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (item) => { if (item.type() === "error" && !/401|400|409/.test(item.text())) problems.push(item.text()); });
  const press = (name) => page.getByRole("button", { name, exact: true }).click();
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());

  await page.goto("/");
  await page.fill("#password", "wrong");
  await press("ひらく");
  await page.getByText("パスワードが違います。").waitFor();
  await shot(page, "1_入り口");
  await page.fill("#password", PASSWORD);
  await press("ひらく");
  await page.getByText("まだ家庭がありません").waitFor();

  // 共通の合言葉
  await press("決める");
  await page.getByRole("dialog").getByRole("textbox").fill("あ");
  await press("保存する");
  await page.getByText("合言葉は、アルファベットか数字で4〜20文字にしてください。").waitFor();
  await page.getByRole("dialog").getByRole("textbox").fill("Sample");
  await press("保存する");
  await page.getByText("sample", { exact: true }).waitFor();

  // 招待。画面に出たコードと合言葉で、実際にログインできる
  const add = async (label) => {
    await press("＋ 新しい家庭を招待する");
    assert.equal(await page.getByRole("dialog").getByRole("textbox").inputValue(), label);
    if (label === "家庭01") await shot(page, "2_目印を決める");
    await press("招待コードを作る");
    await page.getByRole("heading", { name: `${label}を招待する` }).waitFor();
    await page.getByRole("button", { name: "コピー" }).first().click();
    await page.getByRole("button", { name: "コピーしました" }).waitFor();
    const text = await clipboard();
    assert.ok(text.includes("https://app.example/"));
    return text.match(/招待コード：(\S+)/)[1];
  };
  const code = await add("家庭01");
  assert.equal(await page.locator("#passphrase").innerText(), "sample");
  await page.waitForTimeout(2100);
  await shot(page, "3_招待_共通の合言葉");
  const { token } = await store.family.redeemCode({ code, passphrase: "SAMPLE" });
  const { accountId, sessionId } = await store.family.authenticate(token);
  const child = { gender: "girl", birthYear: 2020, birthMonth: 4 };
  const sora = await store.family.addUser(accountId, sessionId, { ...child, nickname: "そら" });
  await store.family.addUser(accountId, sessionId, { gender: "boy", birthYear: 2022, birthMonth: 9, nickname: UMI });
  await store.saves.putSave(accountId, sessionId, sora.id, { baseVersion: 0, profile: { profileId: "p", collection: {}, progress: {} } });

  await press("← 一覧にもどる");
  const second = await add("家庭02");
  await press("合言葉をランダムな数字にする");
  await page.getByText("この家庭だけの合言葉です。").waitFor();
  const digits = await page.locator("#passphrase").innerText();
  assert.match(digits, /^[0-7]{6}$/);
  assert.ok((await page.locator(".text").innerText()).includes(second)); // 招待コードは同じまま
  await page.waitForTimeout(2100);
  await shot(page, "4_招待_ランダムな数字");
  await store.family.redeemCode({ code: second, passphrase: digits });
  await press("← 一覧にもどる");
  await add("家庭03");
  await press("← 一覧にもどる");
  await page.getByRole("heading", { name: "家庭の一覧" }).waitFor();
  await shot(page, "5_家庭の一覧");

  // さがす：お子さまの番号でも家庭が見つかる
  await page.getByRole("searchbox").fill(sora.number.toLowerCase().replaceAll("-", ""));
  assert.equal(await page.locator(".box").first().locator(".row").count(), 1);
  await press("家庭01をひらく");
  await page.getByText(UMI, { exact: true }).waitFor();
  await shot(page, "6_家庭の詳細");

  // 止める・再開する・変更する
  const dialog = page.getByRole("dialog");
  await page.locator(".row", { hasText: "そら" }).getByRole("button").click();
  await dialog.getByRole("button", { name: "やめる" }).click();
  assert.equal((await store.family.getAccount(accountId, sessionId)).users[0].status, "active");
  await page.locator(".row", { hasText: "そら" }).getByRole("button").click();
  await shot(page, "7_確認の窓");
  assert.match(await dialog.innerText(), /トップ画面で止まり、遊べなくなります。/); // アプリの動き（MQ-197）と合わせる
  await dialog.getByRole("button", { name: "利用を止める" }).click();
  await page.locator(".row", { hasText: "そら" }).getByRole("button", { name: "再開する" }).click();
  await page.locator(".row", { hasText: "そら" }).getByRole("button", { name: "利用を止める" }).waitFor();
  await page.locator(".row", { hasText: "登録できる人数" }).getByRole("button").click();
  await dialog.getByRole("spinbutton").fill("4");
  await press("保存する");
  await page.getByText("4人まで", { exact: true }).waitFor();
  await page.locator(".row", { hasText: "目印" }).getByRole("button").click();
  await dialog.getByRole("textbox").fill("ひよこ");
  await press("保存する");
  await page.getByRole("heading", { name: "ひよこ" }).waitFor();
  await press("出し直す");
  await dialog.getByRole("button", { name: "出し直す" }).click();
  await page.getByRole("heading", { name: "ひよこを招待する" }).waitFor();
  await store.family.authenticate(token); // 新しいコードを使うまでは、今の端末のまま
  await press("← 一覧にもどる");
  await press("ひよこをひらく");
  await page.locator(".row", { hasText: "すべての端末をログアウト" }).getByRole("button").click();
  await dialog.getByRole("button", { name: "ログアウト" }).click();
  await dialog.waitFor({ state: "detached" });
  await assert.rejects(store.family.authenticate(token), { code: "signed_out" });

  // ログインが切れていたら、操作の途中でも入り口に戻る
  env.DB.sqlite.exec("DELETE FROM operator_sessions");
  await press("← 一覧にもどる");
  await page.getByRole("heading", { name: "管理画面をひらく" }).waitFor();
  assert.deepEqual(problems, []);
  await context.close();
});

test("画面を開き直してもログインが続き、ログアウトすると入り口に戻る", async () => {
  const context = await browser.newContext({ baseURL: baseUrl, viewport: { width: 390, height: 800 } });
  const page = await context.newPage();
  await page.goto("/");
  await page.fill("#password", PASSWORD);
  await page.getByRole("button", { name: "ひらく" }).click();
  await page.getByRole("heading", { name: "家庭の一覧" }).waitFor();
  await page.reload();
  await page.getByRole("heading", { name: "家庭の一覧" }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await shot(page, "8_スマホの一覧");
  await page.getByRole("button", { name: "ログアウト" }).click();
  await page.getByRole("heading", { name: "管理画面をひらく" }).waitFor();
  await page.reload();
  await page.getByRole("heading", { name: "管理画面をひらく" }).waitFor();
  await context.close();
});
