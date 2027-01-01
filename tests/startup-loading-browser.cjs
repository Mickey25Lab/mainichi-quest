// MQ-1: what the startup screen loads, what waits until it has closed, and the time limit.
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../dist");
const types = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".png":"image/png", ".webp":"image/webp", ".svg":"image/svg+xml", ".mp3":"audio/mpeg", ".wav":"audio/wav" };
let server, baseUrl, browser;

test.before(async () => {
  server = http.createServer((request, response) => {
    const name = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    const file = path.resolve(root, name === "/" ? "index.html" : name.slice(1));
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); response.end(); return; }
    response.setHeader("content-type", types[path.extname(file)] || "application/octet-stream");
    fs.createReadStream(file).pipe(response);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
test.after(async () => { await browser.close(); await new Promise((resolve) => server.close(resolve)); });

async function openRegistered(t) {
  const setup = await browser.newContext();
  const first = await setup.newPage();
  await first.goto(baseUrl);
  await first.locator("#profile-setup-name").fill("きどう");
  await first.locator("#profile-setup-form button[type=submit]").click();
  await first.locator("#profile-setup-overlay").waitFor({ state:"hidden" });
  const storageState = await setup.storageState();
  await setup.close();
  const context = await browser.newContext({ storageState });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  return page;
}
const opened = (page) => page.locator("#startup-loader").waitFor({ state:"hidden", timeout:20000 });

test("the startup screen loads the top screen and one vehicle; the rest follows one by one", async (t) => {
  const page = await openRegistered(t);
  await page.addInitScript(() => window.addEventListener("mique-startup-finished", () => { window.startupFinishedAt = performance.now(); }));
  await page.goto(baseUrl);
  await opened(page);
  const isBackground = (entry) => entry.name.includes("/backgrounds/play/");
  await page.waitForFunction(() => performance.getEntriesByType("resource").filter((entry) => entry.name.includes("/backgrounds/play/")).length >= 10, null, { timeout:20000 });
  const { finishedAt, entries } = await page.evaluate(() => ({ finishedAt:window.startupFinishedAt,
    entries:performance.getEntriesByType("resource").map(({ name, startTime, responseEnd }) => ({ name, startTime, responseEnd })) }));
  const before = entries.filter((entry) => entry.startTime < finishedAt);
  const after = entries.filter((entry) => entry.startTime >= finishedAt);
  assert.equal(before.filter(isBackground).length, 1, "only the first vehicle's background");
  for (const name of ["heroic_loop.mp3", "mode_select_background.webp", "vehicle_transition_miss.webp", "collection_tab_vehicle.png"]) {
    assert.equal(before.some((entry) => entry.name.endsWith(name)), false, `${name} waits until the top screen`);
    assert.equal(after.some((entry) => entry.name.endsWith(name)), true, `${name} is loaded afterwards`);
  }
  const backgrounds = after.filter(isBackground).sort((left, right) => left.startTime - right.startTime);
  backgrounds.slice(1).forEach((entry, index) => assert.ok(entry.startTime >= backgrounds[index].responseEnd, "backgrounds are read one at a time"));
  assert.equal(await page.locator('img[loading="lazy"][src]').count(), 0, "no hidden picture is left to pop in");
  assert.equal(await page.evaluate(() => [...document.querySelectorAll("img[src]")].filter((image) => image.getAttribute("src") && !image.naturalWidth).length), 0);
});

test("a stalled picture does not keep the app on the startup screen", async (t) => {
  const page = await openRegistered(t);
  await page.route("**/top_button_start.webp", () => {}); // Never answered.
  // Older Chromium keeps document.fonts.ready pending in this state. Make every version behave that way.
  await page.addInitScript(() => Object.defineProperty(document.fonts, "ready", { get:() => new Promise(() => {}) }));
  await page.goto(baseUrl, { waitUntil:"commit" });
  await opened(page);
  await page.locator("#start-button").click();
  await page.locator("#mode-select-screen.active").waitFor({ timeout:15000 });
});

// On an iPad the page is shrunk to fit, and stays small, when it is larger than the screen even for a moment.
test("the page is never larger than the screen while styles.css is on its way", async (t) => {
  const page = await openRegistered(t);
  await page.setViewportSize({ width:1194, height:834 });
  await page.route("**/styles.css", async (route) => { await new Promise((resolve) => setTimeout(resolve, 2000)); await route.continue(); });
  await page.addInitScript(() => {
    window.pageSizes = [];
    const sample = () => {
      const root = document.documentElement;
      if (root) window.pageSizes.push({ width:root.scrollWidth, height:root.scrollHeight, styled:!root.classList.contains("mq-startup-unstyled") });
      if (!window.startupFinished) setTimeout(sample, 50);
    };
    window.addEventListener("mique-startup-finished", () => { window.startupFinished = true; });
    sample();
  });
  await page.goto(baseUrl, { waitUntil:"commit" });
  await opened(page);
  const sizes = await page.evaluate(() => window.pageSizes);
  assert.ok(sizes.filter((size) => !size.styled).length >= 10, "the test must observe the time before styles.css arrives");
  assert.ok(sizes.some((size) => size.styled), "the mark is removed once styles.css has arrived");
  const tooLarge = sizes.filter((size) => size.width > 1194 || size.height > 834);
  assert.deepEqual(tooLarge.slice(0, 3), [], "the page must fit the screen at every moment of startup");
  // After startup the top screen is laid out by styles.css as before.
  const top = await page.evaluate(() => { const box = document.getElementById("start-screen").getBoundingClientRect(); return [box.width, box.height, getComputedStyle(document.getElementById("app")).position]; });
  assert.deepEqual(top.slice(0, 2), [1194, 834]);
  assert.notEqual(top[2], "fixed", "the startup-only rule no longer applies");
});

test("an old or cut-off styles.css is fetched once more, and startup never loops", async (t) => {
  const full = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.match(full, /:root \{ --mq-styles-complete:1; \}\s*$/, "the mark must stay the last rule");
  for (const always of [false, true]) {
    const page = await openRegistered(t), asked = [];
    await page.route("**/styles.css*", (route) => {
      const again = route.request().url().includes("retry=");
      asked.push(again);
      return again && !always ? route.continue() : route.fulfill({ contentType:"text/css", body:full.slice(0, full.length / 2) });
    });
    await page.goto(baseUrl);
    await page.locator("#startup-loader").waitFor({ state:"hidden", timeout:30000 });
    assert.equal(asked.filter(Boolean).length, 1, "exactly one more try");
    const mark = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--mq-styles-complete").trim());
    assert.equal(mark, always ? "" : "1");
  }
});

test("QA mode opens the top screen without the vehicle; everyone else still sees it", async (t) => {
  const page = await openRegistered(t);
  await page.addInitScript(() => window.addEventListener("mique-startup-finished", () => { window.startupFinishedAt = performance.now(); }));
  const startup = async () => {
    await page.goto(baseUrl);
    await opened(page);
    assert.equal(await page.locator("#top-start-button-image").evaluate((image) => image.complete && image.naturalWidth > 0), true, "the top screen is ready");
    return page.evaluate(() => ({ time:window.startupFinishedAt, vehicle:document.getElementById("startup-loader-car").hasAttribute("src") }));
  };
  const setQa = (qaEnabled) => page.evaluate((enabled) => window.MQProfileStorage.createProfileStorage(localStorage).setActiveQaState(enabled ? { qaEnabled:true } : {}), qaEnabled);
  const usual = await startup();
  assert.ok(usual.vehicle && usual.time >= 3000, `the whole show (${usual.time} ms)`);
  await setQa(true);
  const qa = await startup();
  assert.equal(qa.vehicle, false);
  assert.ok(qa.time < 3000, `no waiting for the show (${qa.time} ms)`);
  t.diagnostic(`usual ${Math.round(usual.time)} ms, QA ${Math.round(qa.time)} ms`);
  await setQa(false);
  assert.equal((await startup()).vehicle, true);
});

test("a Preview starts as the player テスト without the vehicle, and leaves an existing player alone", async (t) => {
  const { preparePreviewPage } = await import("../.github/scripts/preview-page.mjs");
  const dist = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "mq-preview-"));
  fs.copyFileSync(path.join(root, "index.html"), path.join(dist, "index.html"));
  preparePreviewPage(dist, []);
  const body = fs.readFileSync(path.join(dist, "index.html"), "utf8");
  const names = (page) => page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).listProfiles().map((profile) => profile.displayName));
  const context = await browser.newContext();
  t.after(() => context.close());
  for (const [page, expected] of [[await context.newPage(), "テスト"], [await openRegistered(t), "きどう"]]) {
    await page.route((url) => url.pathname === "/", (route) => route.fulfill({ contentType:"text/html", body }));
    await page.addInitScript(() => window.addEventListener("mique-startup-finished", () => { window.startupFinishedAt = performance.now(); }));
    for (let visit = 0; visit < 2; visit += 1) {
      await page.goto(baseUrl);
      await opened(page);
      assert.equal(await page.locator("#startup-loader-car").getAttribute("src"), null, "no vehicle");
      assert.ok(await page.evaluate(() => window.startupFinishedAt) < 3000, "no waiting for it");
      assert.equal(await page.locator("#top-start-button-image").evaluate((image) => image.complete && image.naturalWidth > 0), true, "the top screen is ready");
      assert.equal(await page.locator("#profile-setup-overlay").isHidden(), true);
      assert.equal(await page.locator("#active-profile-name").innerText(), expected);
      assert.deepEqual(await names(page), [expected]);
    }
  }
  // A branch about the startup screen itself shows the same show as production.
  fs.copyFileSync(path.join(root, "index.html"), path.join(dist, "index.html"));
  preparePreviewPage(dist, ["Previewの起動画面: 出す"]);
  assert.equal(fs.readFileSync(path.join(dist, "index.html"), "utf8").includes("<html data-preview"), false);
  // The same quests as a player made by hand.
  const page = await openRegistered(t);
  await page.goto(baseUrl);
  const settings = (target) => target.evaluate(() => { const store = window.MQProfileStorage.createProfileStorage(localStorage); return JSON.stringify(store.getProfileLearningSettings(store.getActiveProfileId())); });
  assert.equal(await settings(context.pages()[0]), await settings(page));
});
