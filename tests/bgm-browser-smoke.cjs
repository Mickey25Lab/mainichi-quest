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
    window.__doorStarts = 0; // MQ-196: the garage doors (a 2-second file) are played the same way as the music.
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
        if (Math.abs(this.buffer.duration - 2) < 0.1) window.__doorStarts += 1;
        else window.__bgmStarts += 1;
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
  // MQ-51：歯車は右上の端、再読み込みは右下で「おうちの人へ」のすぐ左。
  const parentBox = await page.locator("#parent-settings-button").boundingBox();
  assert.ok(settingsBox.y + settingsBox.height < reloadBox.y);
  const gap = parentBox.x - (reloadBox.x + reloadBox.width);
  assert.ok(gap > 0 && gap <= 16, `reload/parent gap=${gap}`);
  assert.ok(Math.abs(reloadBox.y - parentBox.y) < 1);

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
  assert.equal(await page.evaluate(() => window.__doorStarts), 0);

  await page.locator("#top-collection-button").click();
  await page.locator("#collection-screen.active").waitFor({ timeout: 30000 });
  // The top track fades out in 250ms and stays silent during the garage entry movie, so a slow
  // runner may already see "" here. Assert the eventual state.
  await waitForBgmGroup(page, "collection");
  const collectionStartCount = await bgmStarts(page);
  assert.equal(collectionStartCount, beforeTopCollection + 1);
  assert.equal(await page.evaluate(() => window.__doorStarts), 1, "the garage doors are heard once");
  await page.locator(".collection-card").first().click();
  await page.locator("#collection-detail-screen.active").waitFor();
  await waitForBgmGroup(page, "collection");
  assert.equal(await bgmStarts(page), collectionStartCount);
  await page.locator("#detail-exit").click();
  await page.locator("#collection-detail-screen.active").waitFor();
  await page.locator(".collection-detail-stage #collection-exit-confirm").waitFor({ state: "visible" });
  await page.locator("#collection-exit-no").click();
  await page.locator("#collection-exit-confirm").waitFor({ state: "hidden" });
  await page.locator("#collection-detail-screen.active").waitFor();
  assert.equal(await bgmStarts(page), collectionStartCount);

  await page.locator("#detail-exit").click();
  await page.locator(".collection-detail-stage #collection-exit-confirm").waitFor({ state: "visible" });
  await page.locator("#collection-exit-yes").click();
  await page.locator("#mode-select-screen.active").waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.bgmDesiredGroup), "heroic");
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
  await page.waitForFunction(() => window.testContext.state === "running" && window.testPeak() > 0.002);

  for (const order of [["hidden"], ["blur", "hidden", "pagehide"], ["hidden"], ["blur", "hidden", "pagehide"], ["blur", "hidden"]]) {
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
      const result = { before, state, lateState: ctx.state, output: ctx.mqMaster.gain.value };
      effect.stop();
      window.testHidden(false);
      return result;
    }, order);
    assert.ok(left.before > 0.03, JSON.stringify(left));
    assert.equal(left.state, "suspended", order.join(" > "));
    assert.equal(left.lateState, "suspended", order.join(" > "));
    assert.equal(left.output, 0, order.join(" > "));
    await page.waitForFunction(() => window.testContext.state === "running" && window.testContext.mqMaster.gain.value === 1 && window.testPeak() > 0.002);
  }

  // Back within the short fade: the pending suspend must not leave it silent.
  for (const gap of [0, 15, 25, 30, 40]) {
    await page.evaluate(async (gap) => {
      window.dispatchEvent(new Event("blur"));
      await window.testWait(gap);
      window.dispatchEvent(new Event("focus"));
      await window.testWait(150);
    }, gap);
    await page.waitForFunction(() => window.testContext.state === "running" && window.testContext.mqMaster.gain.value === 1 && window.testPeak() > 0.002, null, { timeout: 5000 });
  }
});

test("MQ-205: after two idle minutes the real sound sinks for three seconds, then a touch brings it back", async (t) => {
  const browser = await chromium.launch({ headless: true, ...(browserExecutable ? { executablePath: browserExecutable } : {}), args: ["--autoplay-policy=no-user-gesture-required"] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1400, height: 1050 } });
  await page.addInitScript(() => {
    // Follows the volume the browser really gives the music.
    const start = AudioBufferSourceNode.prototype.start, connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (target, ...args) {
      if (this instanceof AudioBufferSourceNode && target instanceof GainNode) this.testTarget = target;
      return connect.call(this, target, ...args);
    };
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.loop && this.testTarget) {
        window.testMusic = this;
        this.addEventListener("ended", () => { window.testMusicEnded = performance.now(); });
      }
      return start.apply(this, args);
    };
    window.testLevel = () => window.testMusic.testTarget.gain.value;
    const now = Date.now.bind(Date);
    window.testSkip = 0;
    Date.now = () => now() + window.testSkip;
  });
  await page.goto(baseUrl);
  await page.locator("#profile-setup-name").fill("しずか");
  await page.locator("#profile-setup-form button[type=submit]").click();
  await waitForBgmGroup(page, "heroic");
  await page.locator("#startup-loader").waitFor({ state:"hidden", timeout:20000 });
  await page.waitForTimeout(4500); // The opening of the top music has settled.
  const levels = await page.evaluate(async () => {
    const usual = window.testLevel(), seen = [];
    window.testSkip = 2 * 60 * 1000;
    const from = performance.now();
    while (!window.testMusicEnded && performance.now() - from < 8000) {
      seen.push([performance.now(), window.testLevel()]);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const sinking = seen.filter(([, level]) => level < usual * 0.99);
    return { usual, seconds:(window.testMusicEnded - sinking[0][0]) / 1000, half:sinking.filter(([, level]) => level > usual * 0.4 && level < usual * 0.6).length, lastLevel:seen.at(-1)[1],
      largestStep:Math.max(...seen.slice(1).map(([, level], index) => seen[index][1] - level)) };
  });
  assert.ok(levels.usual > 0, JSON.stringify(levels));
  assert.ok(levels.seconds > 2.5 && levels.seconds < 3.5, JSON.stringify(levels));
  assert.ok(levels.half >= 3 && levels.largestStep < levels.usual * 0.3, "it sinks step by step: " + JSON.stringify(levels));
  assert.equal(await page.evaluate(() => document.documentElement.dataset.bgmGroup), "");
  t.diagnostic(JSON.stringify(levels));
  await page.locator("#start-title").click({ position: { x: 20, y: 20 } });
  await waitForBgmGroup(page, "heroic");

  // A question left alone for five minutes: its music sinks first, then TOP opens in silence.
  await page.locator("#start-button").click();
  await page.locator("#mode-select-normal").click();
  await page.locator("#play-screen.active").waitFor();
  await waitForBgmGroup(page, "game");
  await page.waitForTimeout(2500);
  const question = await page.evaluate(async () => {
    const usual = window.testLevel(), seen = [];
    window.testMusicEnded = 0;
    window.testSkip += 5 * 60 * 1000;
    const from = performance.now();
    while (!document.querySelector("#start-screen.active") && performance.now() - from < 8000) {
      if (!window.testMusicEnded) seen.push(window.testLevel());
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return { usual, lastLevel:seen.at(-1), seconds:seen.filter((level) => level < usual * 0.99).length * 0.05, top:Boolean(document.querySelector("#start-screen.active")), endedFirst:window.testMusicEnded > 0 };
  });
  t.diagnostic(JSON.stringify(question));
  assert.ok(question.top && question.endedFirst && question.usual > 0 && question.lastLevel < question.usual * 0.1 && question.seconds > 2, JSON.stringify(question));
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.bgmGroup), "", "TOP stays silent");
  await page.locator("#start-title").click({ position: { x: 20, y: 20 } });
  await waitForBgmGroup(page, "heroic");
});
