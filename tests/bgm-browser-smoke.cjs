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

async function waitForBgmGroup(page, group) {
  await page.waitForFunction((expected) => document.documentElement.dataset.bgmGroup === expected, group, { timeout: 30000 });
}
async function bgmStarts(page) { return page.evaluate(() => window.__bgmStarts || 0); }

test("BGM follows screens, persists OFF, and does not restart inside a group", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}), args: ["--autoplay-policy=user-gesture-required"] });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1400, height: 1050 } });
  await context.addInitScript(() => {
    window.__bgmStarts = 0;
    // Chromium has no Audio Session API: model it to check the order of setup.
    const session = { type: "auto" };
    Object.defineProperty(navigator, "audioSession", { configurable: true, value: session });
    window.__audioSessionTypesAtContextCreation = [];
    const NativeAudioContext = window.AudioContext;
    window.AudioContext = class extends NativeAudioContext {
      constructor(...args) { window.__audioSessionTypesAtContextCreation.push(session.type); super(...args); }
    };
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor || AudioCtor.prototype.__mqBgmInstrumented) return;
    const create = AudioCtor.prototype.createBufferSource;
    AudioCtor.prototype.createBufferSource = function instrumentedCreateBufferSource(...args) {
      window.__bgmAudioContext = this;
      const source = create.apply(this, args);
      const start = source.start;
      source.start = function instrumentedStart(...startArgs) {
        window.__bgmStarts += 1;
        return start.apply(this, startArgs);
      };
      return source;
    };
    AudioCtor.prototype.__mqBgmInstrumented = true;
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(baseUrl);
  await page.locator("#profile-setup-name").fill("BGM確認");
  await page.locator("#profile-setup-form button[type=submit]").click();
  await page.locator("#profile-setup-overlay").waitFor({ state: "hidden" });

  await waitForBgmGroup(page, "heroic");
  await page.waitForFunction(() => window.__bgmAudioContext?.state === "running");
  assert.deepEqual(await page.evaluate(() => window.__audioSessionTypesAtContextCreation), ["playback"]);
  const heroicStartCount = await bgmStarts(page);
  assert.ok(heroicStartCount >= 1);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow")));
  await page.waitForTimeout(50);
  assert.equal(await bgmStarts(page), heroicStartCount);
  assert.equal(await page.locator(".start-developer").count(), 0);
  assert.equal(await page.locator("#top-bgm-toggle-button").count(), 0);
  const reloadBox = await page.locator("#top-reload-button").boundingBox();
  const settingsBox = await page.locator("#admin-settings-button").boundingBox();
  assert.ok(reloadBox && settingsBox);
  assert.ok(reloadBox.x + reloadBox.width < settingsBox.x);
  assert.ok(settingsBox.x - (reloadBox.x + reloadBox.width) <= 16, `reload/settings gap=${settingsBox.x - (reloadBox.x + reloadBox.width)}, reload=${JSON.stringify(reloadBox)}, settings=${JSON.stringify(settingsBox)}`);
  assert.equal(reloadBox.y, settingsBox.y);

  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.locator("#top-reload-button").click()
  ]);
  await page.locator("#start-screen.active").waitFor();
  await waitForBgmGroup(page, "heroic");
  await page.locator("#start-title").click({ position: { x: 20, y: 20 } });
  await page.waitForFunction(() => window.__bgmAudioContext?.state === "running");
  assert.equal(await page.evaluate(() => document.documentElement.dataset.bgmGroup), "heroic");
  const reloadedHeroicStartCount = await bgmStarts(page);

  await page.locator("#start-button").click();
  await page.locator("#mode-select-screen.active").waitFor();
  await waitForBgmGroup(page, "heroic");
  assert.equal(await bgmStarts(page), reloadedHeroicStartCount);

  await page.locator("#mode-select-normal").click();
  await page.locator("#play-screen.active").waitFor();
  await waitForBgmGroup(page, "game");
  const gameSpeakerBox = await page.locator("#bgm-toggle-button").boundingBox();
  assert.ok(gameSpeakerBox);

  assert.equal(await bgmStarts(page), reloadedHeroicStartCount + 1);
  assert.equal(await page.locator("#bgm-toggle-button").getAttribute("aria-pressed"), "true");


  await page.locator("#bgm-toggle-button").click();
  await waitForBgmGroup(page, "");
  assert.equal(await page.evaluate(() => localStorage.getItem("warizan-robot:bgm-enabled-v1")), "false");

  await page.locator("#bgm-toggle-button").click();
  await waitForBgmGroup(page, "game");

  await page.locator("#quit-button").click();
  await page.locator("#quit-confirm-cancel").click();
  await page.locator("#mode-select-screen.active").waitFor();
  await waitForBgmGroup(page, "heroic");
  await page.locator("#mode-select-back").click();
  await page.locator("#start-screen.active").waitFor();
  const beforeTopCollection = await bgmStarts(page);

  await page.locator("#top-collection-button").click();
  await page.locator("#collection-screen.active").waitFor({ timeout: 30000 });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.bgmGroup), "heroic");
  // The switch can complete within 250ms on fast canvases; assert eventual state.
  await waitForBgmGroup(page, "collection");
  const collectionStartCount = await bgmStarts(page);
  assert.equal(collectionStartCount, beforeTopCollection + 1);
  await page.locator(".collection-card").first().click();
  await page.locator("#collection-detail-screen.active").waitFor();
  await waitForBgmGroup(page, "collection");
  assert.equal(await bgmStarts(page), collectionStartCount);
  await page.locator("#detail-back").click();
  await page.locator("#collection-detail-screen.active").waitFor();
  await page.locator(".collection-detail-stage #collection-exit-confirm").waitFor({ state: "visible" });
  await page.locator("#collection-exit-no").click();
  await page.locator("#collection-exit-confirm").waitFor({ state: "hidden" });
  await page.locator("#collection-detail-screen.active").waitFor();
  assert.equal(await bgmStarts(page), collectionStartCount);

  await page.locator("#detail-back").click();
  await page.locator(".collection-detail-stage #collection-exit-confirm").waitFor({ state: "visible" });
  await page.locator("#collection-exit-yes").click();
  await page.locator("#mode-select-screen.active").waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.bgmGroup), "collection");
  // Do not require the old track to persist for a fixed delay.
  await waitForBgmGroup(page, "heroic");
  await page.locator("#mode-select-back").click();
  await page.locator("#start-screen.active").waitFor();
  await page.locator("#start-button").click();
  await page.locator("#mode-select-normal").click();
  await page.locator("#play-screen.active").waitFor();
  await page.locator("#bgm-toggle-button").click();
  await waitForBgmGroup(page, "");
  assert.equal(await page.evaluate(() => document.documentElement.dataset.bgmGroup || ""), "");
  assert.equal(await page.locator("#bgm-toggle-button").getAttribute("aria-pressed"), "false");
  assert.deepEqual(pageErrors, []);
});

test("MQ-128: BGM starts on the next tap after its first download fails", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}), args: ["--autoplay-policy=user-gesture-required"] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1400, height: 1050 } });
  let requests = 0, online = false;
  await page.route("**/heroic_loop.mp3", (route) => { requests += 1; return online ? route.continue() : route.abort(); });
  await page.goto(baseUrl);
  await page.locator("#profile-setup-name").fill("BGM再試行");
  await page.locator("#profile-setup-form button[type=submit]").click();
  await page.locator("#profile-setup-overlay").waitFor({ state: "hidden" });
  await page.waitForTimeout(300);
  assert.ok(requests >= 1);
  assert.notEqual(await page.evaluate(() => document.documentElement.dataset.bgmGroup), "heroic");
  online = true;
  await page.locator("#start-title").click({ position: { x: 20, y: 20 } });
  await waitForBgmGroup(page, "heroic");
});

test("MQ-92: leaving the app silences BGM and effects before page timers slow down, and returning restores them", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}), args: ["--autoplay-policy=no-user-gesture-required"] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1400, height: 1050 } });
  await page.addInitScript(() => {
    const Native = window.AudioContext, connect = AudioNode.prototype.connect, timer = window.setTimeout;
    window.AudioContext = class extends Native {
      constructor(...args) {
        super(...args);
        window.testContext = this;
        const speaker = this.testSpeaker = this.createAnalyser();
        speaker.fftSize = 2048;
        connect.call(speaker, this.destination);
      }
    };
    AudioNode.prototype.connect = function (target, ...args) {
      return connect.call(this, target === this.context.destination ? this.context.testSpeaker : target, ...args);
    };
    // iOS can freeze a hidden page before any of its timers fire.
    let hidden = false;
    Object.defineProperty(document, "hidden", { get: () => hidden });
    window.setTimeout = (callback, ms, ...args) => timer(() => { if (!hidden) callback(...args); }, ms);
    window.testWait = (ms) => new Promise((resolve) => timer(resolve, ms));
    window.testHidden = (value) => { hidden = value; document.dispatchEvent(new Event("visibilitychange")); };
    window.testPeak = () => {
      const data = new Float32Array(2048);
      window.testContext.testSpeaker.getFloatTimeDomainData(data);
      return Math.max(...data.map(Math.abs));
    };
  });
  await page.goto(baseUrl);
  await page.locator("#profile-setup-name").fill("おわる音");
  await page.locator("#profile-setup-form button[type=submit]").click();
  await waitForBgmGroup(page, "heroic");
  await page.waitForFunction(() => window.testContext.state === "running" && window.testPeak() > 0.005);

  for (const order of [["hidden"], ["blur", "hidden", "pagehide"]]) {
    const left = await page.evaluate(async (order) => {
      const ctx = window.testContext, effect = ctx.createOscillator(), gain = ctx.createGain();
      gain.gain.value = 0.2;
      effect.connect(gain).connect(ctx.mqOutput);
      effect.start();
      await window.testWait(120);
      const before = window.testPeak();
      for (const type of order) {
        if (type === "hidden") window.testHidden(true);
        else window.dispatchEvent(new Event(type));
      }
      await window.testWait(400);
      const state = ctx.state;
      // A resume that completes after leaving must be undone in silence.
      await ctx.resume();
      await window.testWait(100);
      const result = { before, state, lateState: ctx.state, output: ctx.mqOutput.gain.value };
      effect.stop();
      window.testHidden(false);
      return result;
    }, order);
    assert.ok(left.before > 0.1, JSON.stringify(left));
    assert.equal(left.state, "suspended", order.join(" > "));
    assert.equal(left.lateState, "suspended", order.join(" > "));
    assert.equal(left.output, 0, order.join(" > "));
    await page.waitForFunction(() => window.testContext.state === "running" && window.testContext.mqOutput.gain.value === 1 && window.testPeak() > 0.005);
  }

  // Back within the short fade: the pending suspend must not leave it silent.
  for (const gap of [0, 15, 25, 30, 40]) {
    await page.evaluate(async (gap) => {
      window.dispatchEvent(new Event("blur"));
      await window.testWait(gap);
      window.dispatchEvent(new Event("focus"));
      await window.testWait(150);
    }, gap);
    await page.waitForFunction(() => window.testContext.state === "running" && window.testContext.mqOutput.gain.value === 1 && window.testPeak() > 0.005, null, { timeout: 5000 });
  }
});
