const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const app = fs.readFileSync(path.join(__dirname, "../dist/app.js"), "utf8");
const section = (from, to) => app.slice(app.indexOf(from), app.indexOf(to));

test("MQ-92: leaving the app fades every sound once and suspends without waiting for page timers", () => {
  const hide = section("function suspendAudioNow", "// Keep foreground restoration in one place.");
  assert.match(app, /const audioHandoffFadeSeconds = 0\.024;/);
  assert.match(hide, /marker\.onended = /);
  assert.match(hide, /ctx\.suspend\(\)/);
  assert.match(hide, /cancelBgmTransitionForLifecycle\(\)/);
  assert.match(hide, /rampAudioParam\(ctx, ctx\.mqOutput\.gain, 0, audioHandoffFadeSeconds\)/);
  assert.ok(hide.indexOf("if (audioHandoffActive) {") < hide.indexOf("rampAudioParam("), "a repeated event must not restart the fade");
  for (const reason of ["pagehide", "blur", "visibilitychange:hidden"]) assert.ok(app.includes(`suspendAudioForBackground("${reason}")`), reason);
});

test("MQ-92: every Web Audio sound goes through the output that is faded on leaving", () => {
  const files = ["app.js", ...fs.readdirSync(path.join(__dirname, "../dist/scripts")).filter((f) => f.endsWith(".js")).map((f) => "scripts/" + f)];
  const direct = [];
  let contexts = 0;
  for (const file of files) {
    const source = fs.readFileSync(path.join(__dirname, "../dist", file), "utf8");
    contexts += (source.match(/new \(?(window\.)?(webkit)?AudioContext|=window\.AudioContext/g) || []).length;
    for (const line of source.split("\n")) {
      if (/connect\([^)]*\.destination\)/.test(line) && !/mqOutput/.test(line)) direct.push(file + ": " + line.trim());
    }
  }
  assert.deepEqual(direct, ["app.js: marker.connect(silence).connect(ctx.destination);"]);
  assert.equal(contexts, 1, "a second AudioContext would keep running after leaving");
});

test("foreground restoration is shared by resume and AudioContext running events", () => {
  const restore = section("function restoreForegroundBackgroundMusic", "function resumeAudioAfterVisible");
  const resume = section("function resumeAudioAfterVisible", "function audioContext");
  const context = section("function handleAudioStateChange", "function loadBgmEnabledPreference");
  assert.match(restore, /restoreAudioGainAfterVisibility\(\)/);
  assert.match(restore, /if \(!document\.hidden\) syncBackgroundMusicForActiveScreen\(\)/);
  assert.match(resume, /Promise\.resolve\(resumed\)\.finally\(restoreForegroundBackgroundMusic\)/);
  assert.match(context, /if \(!document\.hidden\) restoreForegroundBackgroundMusic\(\)/);
  assert.doesNotMatch(resume, /stopBackgroundMusic\(/);
  assert.doesNotMatch(resume, /disconnectBackgroundMusicSource\(/);
});

test("user gestures remain able to retry suspended AudioContext resume", () => {
  const resumeContext = section("function resumeAudioContext", "function clearAudioVisibilitySuspendTimer");
  assert.match(resumeContext, /Promise\.resolve\(ctx\.resume\(\)\)/);
  assert.doesNotMatch(resumeContext, /if \(audioResumePromise\) return/);
  assert.match(app, /window\.addEventListener\("pointerdown", \(\) => \{ endAudioHandoff\(\); primeBackgroundMusicFromGesture\(\); \}/);
  assert.match(app, /window\.addEventListener\("touchstart", \(\) => \{ endAudioHandoff\(\); primeBackgroundMusicFromGesture\(\); \}/);
});

test("screen transitions share invalidation without changing fade time", () => {
  const invalidate = section("function invalidateBgmFadeTransition", "function cancelBgmTransitionForLifecycle");
  const transition = section("function transitionBackgroundMusic", "function setBackgroundMusicDucked");
  const select = section("function setDesiredBgmGroup", "function syncBackgroundMusicForActiveScreen");
  assert.match(invalidate, /state\.bgmTransitionId \+= 1/);
  assert.match(invalidate, /clearBgmFadeTimer\(\)/);
  assert.match(transition, /const transitionId = invalidateBgmFadeTransition\(\)/);
  assert.match(transition, /bgmConfig\.transitionDurationSeconds \* 1000/);
  assert.match(select, /invalidateBgmFadeTransition\(\)/);
  assert.match(transition, /isBgmTransitionObsolete\(transitionId\)/);
  const guard = app.slice(app.indexOf("function isBgmTransitionObsolete"), app.indexOf("function isBgmStartRequestObsolete"));
  assert.match(guard, /transitionId !== state\.bgmTransitionId \|\| document\.hidden \|\| audioMutedForBackground/);
});

test("pending BGM starts use the same state validity contract", () => {
  const guard = section("function isBgmStartRequestObsolete", "function transitionBackgroundMusic");
  const start = section("function startBackgroundMusic", "function setDesiredBgmGroup");
  assert.match(guard, /requestId !== state\.bgmRequestId \|\| state\.desiredBgmGroup !== group/);
  assert.match(start, /isBgmStartRequestObsolete\(requestId, group\)/);
});
