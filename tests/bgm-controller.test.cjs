const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(root, "dist/app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "dist/index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "dist/styles.css"), "utf8");

test("screen groups select the intended BGM through one controller", () => {
  const mappings = [
    ['"start-screen": "heroic"'],
    ['"mode-select-screen": "heroic"'],
    ['"result-screen": "heroic"'],
    ['"play-screen": "game"'],
    ['"collection-screen": "collection"'],
    ['"collection-detail-screen": "collection"']
  ];
  mappings.flat().forEach((mapping) => assert.match(app, new RegExp(mapping.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))));
  const showScreen = app.slice(app.indexOf("function showScreen"), app.indexOf("function showRewardOverPlay"));
  assert.match(showScreen, /setDesiredBgmGroup\(bgmConfig\.screenGroups\[id\]/);
  assert.doesNotMatch(showScreen, /\.play\(|\.pause\(/);
});

test("same-group transitions keep the active source and track changes crossfade it", () => {
  const starter = app.slice(app.indexOf("function startDecodedBackgroundMusic"), app.indexOf("function updateBgmToggleButton"));
  const transition = app.slice(app.indexOf("function transitionBackgroundMusic"), app.indexOf("function setBackgroundMusicDucked"));
  const selector = app.slice(app.indexOf("function setDesiredBgmGroup"), app.indexOf("function syncBackgroundMusicForActiveScreen"));
  assert.match(starter, /state\.bgmSource && state\.bgmGroup === group\) return/);
  assert.match(app, /transitionDurationSeconds: 0\.5/);
  assert.match(starter, /setValueAtTime\(0\.0001/);
  assert.match(starter, /linearRampToValueAtTime\(backgroundMusicVolume\(group\)/);
  assert.match(transition, /linearRampToValueAtTime\(0\.0001/);
  assert.match(transition, /bgmConfig\.transitionDurationSeconds \* 1000/);
  assert.match(selector, /state\.bgmGroup !== normalized\) \{ transitionBackgroundMusic\(normalized\); return; \}/);
  assert.doesNotMatch(selector, /stopBackgroundMusic/);
  assert.match(app, /source\.loop = true/);
});

test("one saved preference drives the collection speaker button", () => {
  assert.match(app, /storageKey: "warizan-robot:bgm-enabled-v1"/);
  assert.equal((html.match(/data-bgm-toggle/g) || []).length, 1);
  assert.match(app, /querySelectorAll\("\[data-bgm-toggle\]"\)/);
  assert.match(app, /localStorage\.setItem\(bgmConfig\.storageKey/);
});

test("startup audio unlock retries on user gestures instead of reusing a blocked resume", () => {
  const resume = app.slice(app.indexOf("function resumeAudioContext"), app.indexOf("function suspendAudioForBackground"));
  const context = app.slice(app.indexOf("function audioContext"), app.indexOf("function loadBgmEnabledPreference"));
  assert.doesNotMatch(resume, /if \(audioResumePromise\) return/);
  assert.doesNotMatch(context, /resumeAudioContext\(\)/);
  assert.match(app, /window\.addEventListener\("pointerdown", \(\) => primeBackgroundMusicFromGesture\(\), \{ capture: true, passive: true \}\)/);
  assert.match(app, /window\.addEventListener\("touchstart", \(\) => primeBackgroundMusicFromGesture\(\), \{ capture: true, passive: true \}\)/);
  assert.doesNotMatch(app, /primeBackgroundMusicFromGesture\(\).*once: true/);
});

test("background handoff cancels pending screen BGM transitions before fading", () => {
  const cancel = app.slice(app.indexOf("function cancelBgmTransitionForLifecycle"), app.indexOf("function disconnectBackgroundMusicSource"));
  assert.match(cancel, /state\.bgmRequestId \+= 1/);
  assert.match(cancel, /invalidateBgmFadeTransition\(\)/);
  const invalidate = app.slice(app.indexOf("function invalidateBgmFadeTransition"), app.indexOf("function cancelBgmTransitionForLifecycle"));
  assert.match(invalidate, /state\.bgmTransitionId \+= 1/);
  assert.match(invalidate, /clearBgmFadeTimer\(\)/);

  const suspend = app.slice(app.indexOf("function suspendAudioForBackground"), app.indexOf("function resumeAudioAfterVisible"));
  assert.match(suspend, /cancelBgmTransitionForLifecycle\(\)/);
  assert.match(suspend, /cancelBgmGainAutomation\(ctx, state\.bgmGain\)/);
});

test("screen transition timer cannot stop or restart BGM during background handoff", () => {
  const transition = app.slice(app.indexOf("function transitionBackgroundMusic"), app.indexOf("function setBackgroundMusicDucked"));
  assert.match(transition, /isBgmTransitionObsolete\(transitionId\)/);
  const guard = app.slice(app.indexOf("function isBgmTransitionObsolete"), app.indexOf("function isBgmStartRequestObsolete"));
  assert.match(guard, /transitionId !== state\.bgmTransitionId \|\| document\.hidden \|\| audioMutedForBackground/);
});

test("foreground resume re-syncs BGM for the active screen", () => {
  const resume = app.slice(app.indexOf("function resumeAudioAfterVisible"), app.indexOf("function audioContext"));
  const restore = app.slice(app.indexOf("function restoreForegroundBackgroundMusic"), app.indexOf("function resumeAudioAfterVisible"));
  assert.match(resume, /restoreForegroundBackgroundMusic/);
  assert.match(restore, /syncBackgroundMusicForActiveScreen\(\)/);
});

test("pagehide fades and suspends audio instead of abruptly stopping the BGM source", () => {
  const lifecycle = app.slice(app.indexOf('window.addEventListener("pageshow"'), app.indexOf('window.addEventListener("pointerdown"'));
  assert.match(lifecycle, /window\.addEventListener\("pagehide", \((?:event)?\) => \{/);
  assert.match(lifecycle, /suspendAudioForBackground\("pagehide", \{ requireHidden: false, fadeMs: 24, suspendDelayMs: 40 \}\)/);
  assert.doesNotMatch(lifecycle, /pagehide[^\n]*stopBackgroundMusic/);
});

test("top screen has no BGM toggle and developer credit remains removed", () => {
  assert.doesNotMatch(html, /id="top-bgm-toggle-button"/);
  assert.doesNotMatch(html, /開発者: Papa, Chuppy and Minato/);
  assert.doesNotMatch(css, /(^|\n)button\s*\{/);
});

test("audio balance preserves quieter BGM and reward fanfare", () => {
  const music = app.slice(app.indexOf("const bgmConfig"), app.indexOf("const state"));
  assert.match(music, /normalVolume: 0\.15/);
  assert.match(music, /heroic_loop\.mp3", normalVolume: 0\.063/);
  assert.match(music, /collection_sci_fi_loop\.mp3", normalVolume: 0\.045/);
  const fanfare = app.slice(app.indexOf("function playFanfareSound"), app.indexOf("function playSimpleCorrectSound"));
  assert.match(fanfare, /gain\.gain\.value = 0\.20/);
  assert.match(fanfare, /tone\(660, 0, \.15, "sine", \.18\)/);
  assert.match(fanfare, /tone\(880, \.16, \.3, "sine", \.18\)/);
});

test("all configured BGM assets exist", () => {
  ["bgm_pynchon.mp3", "heroic_loop.mp3", "collection_sci_fi_loop.mp3"].forEach((name) => {
    const file = path.join(root, "dist/assets/audio", name);
    assert.equal(fs.existsSync(file), true, `${name} is missing`);
    assert.ok(fs.statSync(file).size > 0, `${name} is empty`);
  });
});

// Model WebKit activation: touchstart/pointerdown can be too early; release
// must retry synchronously even when a previous resume is still pending.
test("MQ-127: trusted touch release and click retry audio unlock; synthetic events do not", () => {
  const vm = require("node:vm");
  const from = app.indexOf('  window.addEventListener("pointerdown", () => primeBackgroundMusicFromGesture()');
  const to = app.indexOf('  window.addEventListener("keydown", () => primeBackgroundMusicFromGesture()', from);
  assert.ok(from >= 0 && to > from);
  const listeners = new Map();
  let attempts = 0;
  vm.runInNewContext(app.slice(from, to), {
    window: { addEventListener(type, callback, options) { listeners.set(type, { callback, options }); } },
    primeBackgroundMusicFromGesture() { attempts++; }
  });
  for (const type of ["pointerup", "touchend", "click"]) {
    const listener = listeners.get(type);
    assert.ok(listener, type);
    assert.equal(listener.options.capture, true);
    assert.equal(listener.options.passive, true);
    const before = attempts;
    listener.callback({ isTrusted: false, pointerType: "touch" });
    assert.equal(attempts, before);
    listener.callback({ isTrusted: true, pointerType: "touch" });
    assert.equal(attempts, before + 1);
  }
  const before = attempts;
  listeners.get("pointerup").callback({ isTrusted: true, pointerType: "mouse" });
  assert.equal(attempts, before);
});

test("MQ-91: the page is declared as media playback so silent mode does not mute Web Audio", () => {
  const vm = require("node:vm");
  const source = app.slice(app.indexOf("  function allowAudioInSilentMode"), app.indexOf("  function audioContext() {"));
  const run = (navigator) => vm.runInNewContext(`${source}\nallowAudioInSilentMode();`, { navigator });
  const session = { type: "auto" };
  run({ audioSession: session });
  assert.equal(session.type, "playback");
  assert.doesNotThrow(() => run({}));
  assert.doesNotThrow(() => run({ audioSession: { get type() { return "auto"; }, set type(_) { throw new Error("unsupported"); } } }));
});

test("MQ-128: the top BGM stays small and its original recording is kept", () => {
  assert.ok(fs.statSync(path.join(root, "dist/assets/audio/heroic_loop.mp3")).size < 2 * 1024 * 1024);
  assert.ok(fs.existsSync(path.join(root, "asset-source/audio/heroic_loop.wav")));
  assert.equal(fs.existsSync(path.join(root, "dist/assets/audio/heroic_loop.wav")), false);
});

test("MQ-128: known loop points are used, with detection as the fallback", () => {
  const vm = require("node:vm");
  const source = app.slice(app.indexOf("  function bgmLoopBounds"), app.indexOf("  function detectBgmLoopBounds"));
  const bounds = (duration, group) => vm.runInNewContext(`${source}\nbgmLoopBounds({ duration: ${duration} }, "${group}");`, {
    bgmTrack: (name) => name === "heroic" ? { loop: { startSeconds: 0.5, durationSeconds: 60 } } : {},
    detectBgmLoopBounds: () => "detected"
  });
  assert.deepEqual({ ...bounds(61, "heroic") }, { start: 0.5, end: 60.5 });
  assert.equal(bounds(50, "heroic"), "detected");
  assert.equal(bounds(61, "game"), "detected");
});

test("MQ-128: a failed BGM load is retried, while a pending or loaded one is shared", async () => {
  const vm = require("node:vm");
  const source = app.slice(app.indexOf("  function ensureBackgroundMusic"), app.indexOf("  function ensureBgmGain"));
  let requests = 0, online = false;
  const ensure = vm.runInNewContext(`${source}\nensureBackgroundMusic;`, {
    state: { bgmBuffers: {}, bgmBufferPromises: {} },
    console: { error() {} },
    bgmTrack: () => ({ filePath: "bgm" }),
    audioContext: () => ({}),
    decodeAudio: async () => "buffer",
    fetch: async () => { requests += 1; if (!online) throw new Error("offline"); return { ok: true, arrayBuffer: async () => null }; }
  });
  assert.deepEqual(await Promise.all([ensure("heroic"), ensure("heroic")]), [null, null]);
  assert.equal(requests, 1);
  online = true;
  assert.equal(await ensure("heroic"), "buffer");
  assert.equal(await ensure("heroic"), "buffer");
  assert.equal(requests, 2);
});
