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
