const test = require("node:test");
const assert = require("node:assert/strict");
const { loadModeSelect, startOf, modeEntry, tapStarts, missionTargets, shownModes, loadModeRuntime } = require("./mode-select-helper.cjs");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
let chromium;
try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }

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

function installMockPlayer() {
  window.__ytPlayers = [];
  window.YT = {
    PlayerState: { ENDED: 0, PLAYING: 1, PAUSED: 2 },
    Player: function Player(id, options) {
      const player = {
        id, options, currentTime: 0, state: -1, playCalls: 0, pauseCalls: 0, seekCalls: [], destroyed: false, volume: 100, volumeCalls: [],
        getPlayerState() { return this.state; },
        getCurrentTime() { return this.currentTime; },
        seekTo(seconds) { this.seekCalls.push(seconds); this.currentTime = seconds; },
        playVideo() { this.playCalls += 1; this.state = window.YT.PlayerState.PLAYING; options.events.onStateChange({ data: this.state, target: this }); },
        pauseVideo() { this.pauseCalls += 1; this.state = window.YT.PlayerState.PAUSED; options.events.onStateChange({ data: this.state, target: this }); },
        setVolume(value) { this.volume = value; this.volumeCalls.push(value); },
        stopVideo() { this.state = -1; },
        destroy() { this.destroyed = true; },
        finish() { this.state = window.YT.PlayerState.ENDED; options.events.onStateChange({ data: this.state, target: this }); }
      };
      window.__ytPlayers.push(player);
      window.setTimeout(() => options.events.onReady({ target: player }), 0);
      return player;
    }
  };
}

test("phonics Part 2 repeats G-K normally, then moves to the next frame seamlessly", async (t) => {
  if (!chromium) {
    t.skip("Playwright is not installed in this local checkout; run this browser test in CI or with the project browser-test dependency.");
    return;
  }
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 834, height: 1112 }, isMobile: true, hasTouch: true });
  await context.addInitScript(installMockPlayer);
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(baseUrl);
  await page.locator("#profile-setup-name").fill("動画確認");
  await page.locator("#profile-setup-form button[type=submit]").click();
  await page.locator("#profile-setup-overlay").waitFor({ state: "hidden" });
  await page.locator("#start-button").click();
  await page.waitForFunction(() => window.__ytPlayers.length === 1);
  await page.locator("#mode-select-phonics-part-2").click();
  await page.locator("#phonics-intro-screen.active").waitFor();
  const introStart = page.locator("#phonics-intro-start");
  assert.equal(await introStart.isDisabled(), true);
  assert.equal(await introStart.textContent(), "ちょっとまってね");
  assert.match(await page.locator("#phonics-intro-line").textContent(), /GHIJKを発音(?:はつおん)?するよ/);
  await page.waitForTimeout(3100);
  await page.waitForFunction(() => !document.querySelector("#phonics-intro-start").disabled);
  assert.equal(await introStart.textContent(), "やってみる！");
  await introStart.click();
  await page.locator("#phonics-countdown:not([hidden])").waitFor();
  assert.equal(await page.locator("#phonics-countdown-number").textContent(), "3");
  await page.waitForFunction(() => document.querySelector("#phonics-countdown-number").textContent === "2");
  await page.waitForFunction(() => document.querySelector("#phonics-countdown-number").textContent === "1");
  await page.locator("#phonics-youtube-screen.active").waitFor();
  await page.waitForFunction(() => window.__ytPlayers[0].playCalls >= 2);
  const completionButton = page.locator("#phonics-youtube-end");
  assert.equal(await completionButton.isVisible(), true);
  assert.equal(await completionButton.isDisabled(), false);
  assert.equal(await completionButton.evaluate((button) => button.classList.contains("is-pending")), true);

  // MQ-117: tapping during the video asks first, below the player, without touching playback.
  const confirm = page.locator("#phonics-youtube-confirm");
  const playback = () => page.evaluate(() => { const p = window.__ytPlayers[0]; return [p.state, p.playCalls, p.pauseCalls, p.seekCalls.length]; });
  const playing = await playback();
  await completionButton.click();
  await confirm.waitFor();
  assert.equal(await page.locator("#phonics-youtube-finished-question").isVisible(), true);
  assert.equal(await page.locator("#phonics-youtube-quit-question").isVisible(), false);
  const boxes = await page.evaluate(() => {
    const box = (id) => document.querySelector(id).getBoundingClientRect();
    return { player: box(".phonics-youtube-player-frame").bottom, panel: box("#phonics-youtube-confirm").top, stay: box("#phonics-youtube-confirm-stay"), end: box("#phonics-youtube-end") };
  });
  assert.ok(boxes.panel >= boxes.player, "the panel must not cover the YouTube player");
  const endCenter = (boxes.end.left + boxes.end.right) / 2;
  assert.ok(boxes.stay.left < endCenter && endCenter < boxes.stay.right, "a double tap lands on まだ見てるよ");
  await page.locator("#phonics-youtube-confirm-stay").click();
  assert.equal(await confirm.isVisible(), false);
  await page.locator("#phonics-youtube-back").click();
  assert.equal(await page.locator("#phonics-youtube-quit-question").isVisible(), true);
  await page.locator("#phonics-youtube-confirm-stay").click();
  assert.equal(await page.locator("#phonics-youtube-screen.active").count(), 1);
  assert.deepEqual(await playback(), playing);
  await completionButton.click();
  await confirm.waitFor();

  const playerOptions = await page.evaluate(() => window.__ytPlayers[0].options);
  assert.equal(playerOptions.videoId, "ChqnN3cKzXQ");
  assert.equal(playerOptions.host, "https://www.youtube-nocookie.com");
  assert.equal(playerOptions.playerVars.controls, 0);
  const expectedFrames = [
    ["G-1", 60.14, 65.19, 60.53], ["G-2", 65.19, 70.24, 65.58],
    ["H-1", 70.24, 75.29, 70.63], ["H-2", 75.29, 80.34, 75.68],
    ["I-1", 80.34, 85.39, 80.73], ["I-2", 85.39, 90.44, 85.78],
    ["J-1", 90.44, 95.49, 90.83], ["J-2", 95.49, 100.54, 95.88],
    ["K-1", 100.54, 105.59, 100.93], ["K-2", 105.59, 110.64, 105.98]
  ];
  assert.deepEqual(await page.evaluate(() => window.__ytPlayers[0].seekCalls), [60.14, 60.14]);
  // The intro tap primes playback (play, pause, seek); the countdown then starts it.

  for (let index = 0; index < expectedFrames.length; index += 1) {
    const [id, start, end, repeatStart] = expectedFrames[index];
    await page.evaluate((time) => { window.__ytPlayers[0].currentTime = time; }, end);
    await page.waitForFunction((length) => window.__ytPlayers[0].seekCalls.length === length, index + 3);
    assert.deepEqual(await page.evaluate((call) => window.__ytPlayers[0].seekCalls[call], index + 2), repeatStart);
    assert.equal(await page.evaluate(() => window.__ytPlayers[0].pauseCalls), 1);
    assert.equal(await page.evaluate(() => window.__ytPlayers[0].playCalls), 2);

    // The second pass reaches the frame end, then continues into the next
    // first pass without any pause, play, or seek command.
    await page.evaluate((time) => { window.__ytPlayers[0].currentTime = time; }, end);
    if (index < expectedFrames.length - 1) {
      await page.waitForFunction((nextId) => document.querySelector("#phonics-youtube-status").textContent.includes(nextId), expectedFrames[index + 1][0]);
      assert.deepEqual(await page.evaluate(() => window.__ytPlayers[0].seekCalls), [60.14, 60.14, ...expectedFrames.slice(0, index + 1).map(([, , , value]) => value)]);
    }
    assert.equal(start <= end, true, `${id} has an ordered frame`);
  }

  await page.waitForFunction(() => !document.querySelector("#phonics-youtube-end").classList.contains("is-pending"));
  assert.equal(await confirm.isVisible(), false, "the question closes when the video ends");
  assert.equal(await completionButton.isVisible(), true);
  assert.equal(await completionButton.isDisabled(), false);
  assert.equal(await completionButton.textContent(), "動画を見たよ");
  assert.match(await page.locator("#phonics-youtube-status").textContent(), /パート2（G〜K）が終わりました/);

  const remainingBefore = await page.locator("#mode-select-phonics-part-2 .mode-select-remaining-number").textContent();
  await completionButton.click();
  await page.locator("#collection-screen.active").waitFor();
  // MQ-109: one line for this viewing: the letters watched, in order, and the time.
  const watched = await page.evaluate(() => window.MQLearningRecords.read(localStorage, localStorage.getItem("warizan-robot:active-profile-id-v1")));
  assert.equal(watched.length, 1);
  assert.equal(watched[0].mode, "phonics-part-2");
  assert.ok(Math.abs(watched[0].startedAt - Date.now() / 1000) < 300);
  assert.deepEqual(watched[0].answers.map((entry) => entry.problem + entry.outcome), expectedFrames.map(([id]) => id + "p"));
  assert.ok(watched[0].result && watched[0].result.total === 0);
  assert.equal(await page.locator("#collection-screen").evaluate((node) => node.classList.contains("is-phonics-reward-select")), true);
  assert.match(await page.locator("#collection-header-title").innerHTML(), /どののりものが<ruby>育<rt>そだ<\/rt><\/ruby>つかな？/);
  await page.locator("#phonics-reward-intro:not([hidden])").waitFor();
  assert.equal(await page.locator("#phonics-reward-intro-title").textContent(), "よくがんばったね！");
  assert.match(await page.locator("#phonics-reward-intro").innerHTML(), /どののりものが<ruby>育<rt>そだ<\/rt><\/ruby>つかな？/);
  assert.equal(await page.locator("#collection-seconds").textContent(), "60");
  assert.equal(await page.locator("#collection-screen").evaluate((node) => node.classList.contains("is-phonics-reward-intro-open")), true);
  assert.equal(await page.locator("#collection-grid").evaluate((node) => getComputedStyle(node).pointerEvents), "none");
  assert.equal(await page.locator('#collection-grid .collection-card[data-vehicle="0"]').isDisabled(), true);
  await page.locator("#phonics-reward-intro-continue").click();
  assert.equal(await page.locator("#phonics-reward-intro").getAttribute("hidden"), "");
  assert.equal(await page.locator("#collection-screen").evaluate((node) => node.classList.contains("is-phonics-reward-intro-open")), false);
  assert.equal(await page.locator("#collection-grid .collection-card").count(), 20);
  assert.equal(await page.locator("#collection-grid .collection-card:not(.locked)").count(), 1);
  // The scanner chooses the target; users cannot choose a collection card.
  await page.waitForFunction(() => !!document.querySelector("#phonics-cross-scan"), null, { timeout: 4000 }).catch(() => {});
  assert.equal(await page.locator("#phonics-grow-confirm").isVisible(), false);
  await page.waitForFunction(() => {
    const collection = document.querySelector("#collection-screen");
    const reward = document.querySelector("#reward-screen");
    return collection.classList.contains("active")
      && !collection.classList.contains("is-phonics-reward-select")
      && !reward.classList.contains("active");
  }, null, { timeout: 60000 });
  const markerCount = await page.locator("#collection-grid .collection-card.is-new, #collection-grid .collection-card.is-up").count();
  assert.equal(markerCount, 1);
  await page.locator("#collection-exit").click();
  await page.locator("#collection-exit-yes").click();
  await page.locator("#mode-select-screen.active").waitFor();
  const remainingAfter = await page.locator("#mode-select-phonics-part-2 .mode-select-remaining").textContent();
  assert.equal(Number(remainingBefore), 1);
  assert.match(remainingAfter, /できた！/);
  assert.deepEqual(pageErrors, []);
});

test("all five phonics parts use the shared playback-only timing model", () => {
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.match(app, /const appVersion = "\d+\.\d+\.\d+"/);
  assert.match(app, /videoId: "ChqnN3cKzXQ"/);
  assert.match(app, /a1FrameSeconds: 4\.59/);
  assert.match(app, /followingFrameSeconds: 5\.05/);
  assert.match(app, /jumpStartOffsetSeconds: 0\.39/);
  assert.match(app, /id:"part-1"[\s\S]*letters:"A〜F"/);
  assert.match(app, /id:"part-2"[\s\S]*letters:"G〜K"/);
  assert.match(app, /id:"part-3"[\s\S]*letters:"L〜P"/);
  assert.match(app, /id:"part-4"[\s\S]*letters:"Q〜U"/);
  assert.match(app, /id:"part-5"[\s\S]*letters:"V〜Z"/);
  assert.match(app, /sourceStart:-0\.4, start:0, jumpEnd:4\.84, jumpStart:0, end:4\.84/);
  assert.match(app, /host: "https:\/\/www\.youtube-nocookie\.com"/);
  assert.match(app, /playsinline: 1/);
  assert.match(app, /controls: 0/);
  assert.match(app, /player\.seekTo\?\.\(frame\.jumpStart, true\)/);
  assert.match(app, /onAutoplayBlocked/);
  assert.match(app, /autoplay; encrypted-media; picture-in-picture/);
  assert.match(app, /function leavePhonicsYoutube\(\)[\s\S]*preparePhonicsYoutubePlayback\(\)/);
  assert.match(app, /pausePhonicsYoutubeForLifecycle/);
  assert.match(app, /parent-energy-unavailable/);
  assert.match(app, /energy\.className = "mode-select-energy energy-disabled"/);
  // MQ-155: the names the child really sees on the quest list (table → screen).
  const shownPhonics = Object.fromEntries(Object.entries(shownModes({ dailyTargetCounts:{ phonics:1 } })).map(([id, shown]) => [id, { title:shown.title, detail:shown.detail }]));
  assert.match(loadModeSelect().markup, /data-mode="phonics-part-1" data-phonics-lesson="part-1"/);
  assert.deepEqual(shownPhonics["phonics-part-1"], { title:"フォニックス", detail:"パート1　A〜F" });
  assert.match(loadModeSelect().markup, /data-mode="phonics-part-2" data-phonics-lesson="part-2"/);
  assert.deepEqual(shownPhonics["phonics-part-2"], { title:"フォニックス", detail:"パート2　G〜K" });
  assert.match(loadModeSelect().markup, /data-mode="phonics-part-3" data-phonics-lesson="part-3"/);
  assert.deepEqual(shownPhonics["phonics-part-3"], { title:"フォニックス", detail:"パート3　L〜P" });
  assert.match(loadModeSelect().markup, /data-mode="phonics-part-4" data-phonics-lesson="part-4"/);
  assert.deepEqual(shownPhonics["phonics-part-4"], { title:"フォニックス", detail:"パート4　Q〜U" });
  assert.match(loadModeSelect().markup, /data-mode="phonics-part-5" data-phonics-lesson="part-5"/);
  assert.deepEqual(shownPhonics["phonics-part-5"], { title:"フォニックス", detail:"パート5　V〜Z" });
  assert.match(loadModeSelect().markup, /id="mode-select-phonics-part-2"[^<]*>\s*<span class="mode-select-name"><\/span><span class="mode-select-remaining"><\/span><span class="mode-select-energy"><\/span>/);
  assert.match(html, /id="phonics-intro-screen"/);
  assert.match(html, /3分の<ruby>動画<rt>どうが<\/rt><\/ruby>を見ながら、<\/span><br>[\s\S]*いっしょに<ruby>声<rt>こえ<\/rt><\/ruby>に出そう！/);
  assert.match(html, /id="phonics-intro-letters"/);
  assert.doesNotMatch(html, /phonics-intro-lead|これから、/);
  assert.match(html, /id="phonics-intro-letters"[^>]*><\/span><span class="phonics-intro-pronounce">を<ruby>発音/);
  assert.match(app, /function renderPhonicsIntroLetters\(\)[\s\S]*phonics-intro-letter/);
  assert.doesNotMatch(app, /phonics-intro-comma|comma\.textContent = "、"/);
  assert.match(css, /\.phonics-intro-letters \{[\s\S]*font:1000 58px/);
  assert.match(css, /\.phonics-intro-cta \{[\s\S]*text-align:center/);
  assert.match(css, /\.phonics-intro-gesture \{[\s\S]*margin:24px auto 0[\s\S]*font:1000 58px\/1\.2[\s\S]*white-space:nowrap/);
  assert.match(css, /\.phonics-intro-gesture-child \{[\s\S]*position:absolute[\s\S]*right:-18px[\s\S]*top:-350px[\s\S]*width:432px/);
  assert.match(css, /\.phonics-intro-start \{[\s\S]*display:block[\s\S]*width:var\(--phonics-cta-width\)[\s\S]*margin:28px auto 0/);
  assert.match(css, /--phonics-cta-width: 420px;\s*--phonics-cta-height: 88px;/);
  assert.match(css, /\.phonics-intro-start:disabled \{[\s\S]*opacity:1[\s\S]*background:linear-gradient\(180deg,#a9b0b8,#7f8790\)/);
  assert.doesNotMatch(html, />説明を読んでね</);
  assert.doesNotMatch(app, /status\.textContent = "説明を読んでね"|status\.textContent = "じゅんびOK！"|status\.textContent = "動画を準備しています…"/);
  assert.match(html, /<ruby>手<rt>て<\/rt><\/ruby>と<ruby>口<rt>くち<\/rt><\/ruby>のうごきも、まねしてみよう！/);
  assert.match(html, /phonics_intro_gesture_child\.webp/);
  assert.match(html, /id="phonics-intro-start"[^>]*>ちょっとまってね<\/button>/);
  // MQ-155: a tap on a part opens the intro with that part's lesson and mode id.
  assert.deepEqual(tapStarts("phonics-part-2"), ["showPhonicsIntro", "part-2", "phonics-part-2"]);
  assert.equal(startOf("phonics-part-2"), "phonics-video");
  assert.match(app, /introMinimumElapsed = true[\s\S]*updatePhonicsIntroReadyState\(\)/);
  assert.match(html, /id="phonics-countdown"[\s\S]*id="phonics-countdown-number">3/);
  assert.match(css, /@keyframes phonics-countdown-drain[\s\S]*stroke-dashoffset:477\.52/);
  assert.match(css, /\.phonics-countdown-progress \{[\s\S]*stroke:#59c7ff/);
  assert.match(app, /function startPhonicsFromIntroGesture\(\)[\s\S]*playVideo\?\.\(\)[\s\S]*pauseVideo\?\.\(\)[\s\S]*startPhonicsIntroCountdown\(\)/);
  assert.match(app, /function startPhonicsIntroCountdown\(\)[\s\S]*countdownValue = 3[\s\S]*setTimeout\(advance, 1000\)/);
  assert.match(app, /function finishPhonicsIntroCountdown\(\)[\s\S]*showScreen\("phonics-youtube-screen"\)[\s\S]*beginPhonicsYoutubePlayback\(\)/);
  assert.match(html, /id="collection-header-title"/);
  assert.match(html, /id="collection-header-title"><ruby>秘密基地<rt>ひみつきち<\/rt><\/ruby><\/h2>/);
  assert.match(css, /#collection-medal-count-block \{ display:none !important; \}/);
  assert.match(css, /\.collection-header h2 rt \{[\s\S]*font-size:\.38em/);
  assert.match(app, /const fanfareSoundPaths = \["\.\/assets\/audio\/correct-grand-fanfare\.wav"/);
  assert.match(app, /function preloadFanfareSounds\(\)/);
  assert.match(app, /function playFanfareSound\(\)/);
  assert.doesNotMatch(app, /function playCorrectSound\(\)/);
  assert.match(app, /function judge\(answer\)[\s\S]*playSimpleCorrectSound\(\)/);
  assert.match(app, /function showReward\([\s\S]*showRewardOverCollection\(\)[\s\S]*playFanfareSound\(\)/);
  assert.match(app, /function renderCollectionBaseTitle\(\)[\s\S]*getActiveProfile\(\)[\s\S]*displayName[\s\S]*秘密基地[\s\S]*ひみつきち[\s\S]*createTextNode\(`\$\{playerName\}の`\), ruby/);
  assert.match(app, /if \(selectionMode\) \$\("collection-header-title"\)\.innerHTML = "どののりものが<ruby>育<rt>そだ<\/rt><\/ruby>つかな？";[\s\S]*else renderCollectionBaseTitle\(\)/);
  assert.match(html, /id="phonics-grow-confirm"[\s\S]*id="phonics-grow-amount"[\s\S]*♥ \+5/);
  assert.match(html, /id="phonics-reward-intro"[\s\S]*よくがんばったね！[\s\S]*どののりものが<ruby>育<rt>そだ<\/rt><\/ruby>つかな？[\s\S]*サーチライトを[\s\S]*スタート/);
  assert.match(html, /class="answer-confirm quit-confirm phonics-reward-intro" id="phonics-reward-intro"[\s\S]*answer-confirm-card quit-confirm-card/);
  assert.match(css, /\.phonics-reward-intro \{ z-index:46; pointer-events:auto; \}/);
  assert.match(css, /\.collection-screen\.is-phonics-reward-intro-open \.collection-grid[\s\S]*pointer-events:none/);
  assert.match(css, /\.phonics-reward-intro \.quit-confirm-cancel[\s\S]*background:linear-gradient\(#8f98a2,#626b75\)/);
  assert.match(css, /\.phonics-reward-intro \.quit-confirm-continue[\s\S]*color:#fff[\s\S]*background:linear-gradient\(#59d7ff,#159bd8\)/);
  assert.match(app, /function startPhonicsRewardVehicleSelection\(\)[\s\S]*runPhonicsCrossScan\(\)/);
  assert.match(app, /function openPhonicsRewardSelection\([^)]*\)[\s\S]*collectionDeadline = 0[\s\S]*phonics-reward-intro/);
  assert.match(app, /rewardAlmostZero: false/);
  assert.match(app, /const missionAtStart = missionOverview\(\)[\s\S]*rewardAlmostZero = missionAtStart\.allComplete[\s\S]*freePlayEnergyMode === "almost-zero"/);
  assert.match(app, /function phonicsGrowthAmounts\(\)[\s\S]*friendship:1, energy:5[\s\S]*friendship:5, energy:15/);
  assert.match(app, /progress\.friendship \+ amounts\.friendship/);
  assert.match(app, /applyEnergyGain\(progress, vehicleIndex, amounts\.energy\)/);
  assert.match(css, /\.collection-screen\.is-phonics-reward-select \.collection-categories[\s\S]*display:none/);
  assert.match(app, /function completePhonicsYoutubeAndLeave\(\)[\s\S]*openPhonicsRewardSelection\(\)/);
  assert.match(app, /const phonicsBackgroundPath = playBackgroundPath\(Math\.floor\(Math\.random\(\) \* vehicles\.length\)\)[\s\S]*phonics-intro-background[\s\S]*phonics-youtube-background/);
  assert.match(app, /function openPhonicsRewardSelection\([^)]*\)[\s\S]*collectionNewVehicleIndexes = new Set\(\)[\s\S]*resultStartProgress = state\.rewardProgress\.map/);
  assert.match(app, /function seedPatrolCarForPhonicsRewardIfNeeded\(\)[\s\S]*vehicleProgress\(0\)[\s\S]*discovered = true/);
  assert.match(app, /function applyPhonicsRewardGrowth\(vehicleIndex, onFinished[^{]*\{[\s\S]*friendship \+ amounts\.friendship[\s\S]*applyEnergyGain\(progress, vehicleIndex, amounts\.energy\)/);
  assert.match(app, /const stops=\[0,span,0,targetCenter\]/);
  assert.match(app, /const scaleX = stageRect\.width \/ stage\.offsetWidth/);
  assert.match(app, /paintMask\(axis,center,radius\)/);
    assert.match(css, /phonics-scan-darkness/);
  assert.match(css, /phonics-scan-showcase/);
  assert.match(app, /function runPhonicsCrossScan\([^)]*\)[\s\S]*randomPhonicsRewardVehicleIndex\(\)[\s\S]*scanPause\(290\)[\s\S]*is-revealed/);
  assert.match(app, /function openNormalCollectionAfterPhonicsReward\(durationMs = normalCollectionDurationMs[,)]/);
  assert.match(app, /const normalCollectionDurationMs = 60000;/);
  assert.match(app, /playBackgroundPath\(Math\.floor\(Math\.random\(\) \* vehicles\.length\)\)/);
  // MQ-155: the child's quest list counts the same target the parent screen
  // shows, including the old shared "phonics" setting for a part that has no
  // setting of its own yet.
  const phonicsParts = ["phonics-part-1", "phonics-part-2", "phonics-part-3", "phonics-part-4", "phonics-part-5"];
  const targetsOf = (settings) => { const targets = missionTargets(settings); assert.deepEqual(targets.child, targets.parent); return targets.child; };
  const legacy = targetsOf({ dailyTargetCounts:{ phonics:3, "phonics-part-2":0, "phonics-review":0 }, enabledModes:{ "phonics-part-4":true } });
  assert.deepEqual(phonicsParts.map((id) => legacy[id]), [3, 0, 3, 1, 3], "own target, own on/off, or the shared setting");
  assert.equal(legacy["phonics-review"], 0, "まとめ never uses the shared setting");
  assert.deepEqual(phonicsParts.map((id) => targetsOf({ enabledModes:{ phonics:false } })[id]), [0, 0, 0, 0, 0], "shared OFF");
  assert.deepEqual(phonicsParts.map((id) => targetsOf({})[id]), [1, 1, 1, 1, 1], "nothing saved");
  assert.equal(targetsOf({ enabledModes:{ phonics:false } })["phonics-review"], 1);
  assert.deepEqual(modeEntry("phonics-part-1"), { id:"phonics-part-1", label:"フォニックス", detail:"パート1　A〜F", button:"phonics-part-1", look:"phonics", start:"phonics-video", phonicsLesson:"part-1", onFor:"everyone" });
  assert.deepEqual(modeEntry("phonics-part-5"), { id:"phonics-part-5", label:"フォニックス", detail:"パート5　V〜Z", button:"phonics-part-5", look:"phonics", start:"phonics-video", phonicsLesson:"part-5", onFor:"everyone" });
  // Phonics parts show an energy level on the quest list, not "なし".
  const shownEnergy = shownModes({ dailyTargetCounts:{ phonics:1 }, energyMultipliers:{ "phonics-part-1":"large", "phonics-part-5":"small" } });
  assert.match(shownEnergy["phonics-part-1"].energyClass, /^mode-select-energy energy-level-\d$/);
  assert.match(shownEnergy["phonics-part-5"].energyClass, /^mode-select-energy energy-level-\d$/);
  assert.notEqual(shownEnergy["phonics-part-1"].energyClass, shownEnergy["phonics-part-5"].energyClass);
  assert.doesNotMatch(html, /ためしてみる/);
  assert.match(html, /class="quit-button" id="phonics-youtube-back"[^>]*>やめる<\/button>/);
  assert.match(html, /class="phonics-youtube-end is-pending"[^>]*>動画を見たよ<\/button>/);
  assert.doesNotMatch(html, /phonics-youtube-header/);
  assert.match(css, /\.phonics-youtube-stage[\s\S]*width:1400px;[\s\S]*height:1050px;[\s\S]*scale\(var\(--stage-scale,1\)\)/);
  assert.match(app, /const stageCanvasWidth = 1400;[\s\S]*const stageCanvasHeight = 1050;/);
  assert.match(app, /function sizeStages\(\{ width, height, includePlay = false, includeCollection = false \}\)[\s\S]*stageScaleFor\(width, height\)/);
  assert.match(css, /\.play-screen \.game-area \{[\s\S]*left: 741px; width: 619px;/);
  assert.match(css, /\.phonics-youtube-background[\s\S]*width:100%;[\s\S]*height:100%;[\s\S]*object-fit:contain/);
  assert.match(css, /\.phonics-youtube-player-frame[\s\S]*width:1218px;[\s\S]*overflow:hidden;[\s\S]*transform:translate\(-50%,-50%\)/);
  assert.match(html, /class="phonics-youtube-player-scale"[\s\S]*id="phonics-youtube-player"/);
  assert.match(css, /\.phonics-youtube-player-frame[\s\S]*width:1218px;[\s\S]*height:685\.125px;[\s\S]*overflow:hidden/);
  assert.match(css, /\.phonics-youtube-player-scale \{[\s\S]*width:1522\.5px;[\s\S]*height:856\.40625px;[\s\S]*transform:scale\(\.8\);[\s\S]*transform-origin:top left/);
  assert.match(css, /\.phonics-youtube-player-scale > div,[\s\S]*iframe[\s\S]*width:100%;[\s\S]*height:100%;/);
  assert.match(css, /\.play-screen \.progress-badge,\s*\.phonics-words-screen \.progress-badge \{\s*width:166px/);
  assert.match(css, /\.phonics-youtube-screen \.quit-button \{\s*left:auto;\s*right:42px;\s*bottom:34px;\s*width:var\(--play-quit-width\);\s*white-space:nowrap;/);
  assert.match(css, /\.play-screen \.quit-button,\s*\.phonics-intro-screen \.quit-button,\s*\.phonics-youtube-screen \.quit-button,\s*\.play-screen \.assist-button \{[\s\S]*width: var\(--play-corner-control-width\);[\s\S]*height: var\(--play-corner-control-height\);/);
  assert.match(css, /\.phonics-youtube-end \{[\s\S]*width:var\(--phonics-cta-width\);[\s\S]*height:var\(--phonics-cta-height\);[\s\S]*border-radius:var\(--play-corner-radius\);[\s\S]*font-size:34px/);
  assert.match(css, /\.play-screen \.quit-button,[\s\S]*\.phonics-youtube-screen \.quit-button/);
  assert.match(app, /energy\.classList\.toggle\("disabled", Boolean\(mode\.energyDisabled\)\)/);
  assert.match(css, /\.phonics-youtube-status \{ display:none; \}/);
  assert.match(css, /\.phonics-youtube-end\.is-pending/);
  assert.match(css, /\.parent-energy-unavailable/);
  assert.match(css, /\.mode-select-energy\.energy-disabled/);
  const pocSection = app.slice(app.indexOf("const phonicsYoutube ="), app.indexOf("function stageScaleFor"));
  const prepareSection = app.slice(app.indexOf("function preparePhonicsYoutubePlayback"), app.indexOf("function beginPhonicsYoutubePlayback"));
  assert.doesNotMatch(prepareSection, /data-phonics-lesson/);
  assert.doesNotMatch(pocSection, /setVolume\?\.\(40\)/);
  assert.doesNotMatch(pocSection, /setReward|scaledEnergyGain/);
  // MQ-155: the video remembers which mode opened it, counts that mode when
  // the child finishes, then opens the reward selection and forgets the mode.
  loadModeRuntime({ real:["phonicsYoutube", "showPhonicsIntro", "completePhonicsYoutubeAndLeave"], spies:["openPhonicsRewardSelection", "stopAndDestroyPhonicsYoutube"], settings:{ dailyTargetCounts:{ "phonics-part-3":1 } } }, (runtime) => {
    assert.equal(runtime.get("phonicsYoutube.activeModeId"), null);
    runtime.get("showPhonicsIntro")("part-3", "phonics-part-3");
    assert.equal(runtime.get("phonicsYoutube.activeModeId"), "phonics-part-3");
    runtime.events.length = 0;
    runtime.get("completePhonicsYoutubeAndLeave")();
    assert.deepEqual(runtime.events.filter((event) => event[0] !== "stopAndDestroyPhonicsYoutube"), [["save-mission", { "phonics-part-3":1 }], ["openPhonicsRewardSelection"]], "counted first, then the reward selection");
    assert.equal(runtime.spies.stopAndDestroyPhonicsYoutube.calls.length, 1);
    assert.equal(runtime.get("phonicsYoutube.activeModeId"), null);
  });
  assert.match(app, /phonics-youtube-end"\)\.addEventListener\("click", pressPhonicsYoutubeEnd\)/);
});
