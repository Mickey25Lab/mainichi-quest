const test = require("node:test");
const assert = require("node:assert/strict");
const { loadFlowRuntime } = require("./quest-flow-helper.cjs");
const { plain } = require("./app-runtime-helper.cjs");

// MQ-155: the real idle-music code from app.js runs on the stand-in page,
// with a clock moved by hand and the timers/listeners app.js itself registers.
const minute = 60 * 1000;
const bgmParts = ["idleBgmSilenced", "lastIdleInteractionAt", "lastIdleScreenId", "isIdleBgmScreen", "silenceBackgroundMusicForIdle", "recordIdleBgmInteraction", "checkIdleBgmTimeout",
  "canPlayBackgroundMusic", "activeBgmGroup", "bgmConfig", "garageEntryBgmBlocked"];
const bgm = (options, body) => loadFlowRuntime({
  startup:["checkIdleBgmTimeout", "recordIdleBgmInteraction"], real:bgmParts,
  spies:["stopBackgroundMusic", "recordBgmDiagnostic", "primeBackgroundMusicFromGesture", "resumeAudioAfterVisible"], ...options
}, (runtime) => {
  runtime.document.hidden = false;
  const second = () => runtime.tick(1000);
  const silenced = () => runtime.get("idleBgmSilenced");
  return body({ ...runtime, second, silenced });
});

test("the music of TOP and mode select stops after two minutes without a touch", () => {
  bgm({}, (runtime) => {
    assert.equal(runtime.get("idleBgmTimeoutMs"), 2 * minute);
    // On TOP the music stops at exactly two minutes without a touch.
    assert.deepEqual(runtime.intervals.map((entry) => entry.delay), [1000]);
    runtime.show("start-screen"); runtime.second();
    runtime.wait(2 * minute - 1); runtime.second();
    assert.equal(runtime.silenced(), false);
    assert.deepEqual(runtime.spies.stopBackgroundMusic.calls, []);
    runtime.wait(1); runtime.second();
    assert.equal(runtime.silenced(), true);
    // The parent's music setting is kept: only the sound stops.
    assert.deepEqual(plain(runtime.spies.stopBackgroundMusic.calls), [[{ clearDesired:false }]]);
    runtime.wait(minute); runtime.second();
    assert.equal(runtime.spies.stopBackgroundMusic.calls.length, 1, "stopped once");
  });
});

test("only top and mode-select inactivity is eligible", () => {
  bgm({}, (runtime) => {
    const quietScreens = ["start-screen", "mode-select-screen"];
    for (const screenId of plain(runtime.get("screens"))) {
      runtime.set("idleBgmSilenced", false);
      runtime.show(screenId); runtime.second();
      runtime.wait(2 * minute); runtime.second();
      assert.equal(runtime.silenced(), quietScreens.includes(screenId), screenId);
    }
    // Time spent in an activity does not count: back on mode select a fresh two minutes start.
    runtime.set("idleBgmSilenced", false);
    runtime.show("play-screen"); runtime.second();
    runtime.wait(30 * minute); runtime.second();
    runtime.show("mode-select-screen"); runtime.second();
    assert.equal(runtime.silenced(), false);
    runtime.wait(2 * minute - 1); runtime.second();
    assert.equal(runtime.silenced(), false);
    runtime.wait(1); runtime.second();
    assert.equal(runtime.silenced(), true);
  });
});

test("idle suppression is checked at audio start and cleared by gesture", () => {
  const silenceOn = (screenId, runtime) => { runtime.show(screenId); runtime.second(); runtime.wait(2 * minute); runtime.second(); assert.equal(runtime.silenced(), true); };
  for (const gesture of ["pointerdown", "touchstart"]) {
    bgm({}, (runtime) => {
      runtime.get("state").bgmEnabled = true;
      runtime.show("start-screen");
      const group = runtime.get("activeBgmGroup")();
      assert.ok(group, "TOP has music");
      // Music may start on TOP, but not while it is silenced for idleness.
      assert.equal(runtime.get("canPlayBackgroundMusic")(group), true);
      assert.equal(runtime.get("canPlayBackgroundMusic")(group === "collection" ? "heroic" : "collection"), false, "not the music of another screen");
      silenceOn("start-screen", runtime);
      assert.equal(runtime.get("canPlayBackgroundMusic")(group), false);
      // A touch lifts the silence and starts the music of the screen on display.
      assert.deepEqual(runtime.spies.primeBackgroundMusicFromGesture.calls, []);
      assert.equal(runtime.fire(gesture), 1, gesture + ": one listener on the document");
      assert.equal(runtime.silenced(), false);
      assert.equal(runtime.get("canPlayBackgroundMusic")(group), true);
      assert.deepEqual(runtime.spies.primeBackgroundMusicFromGesture.calls, [[group]]);
      // A touch while the music is not silenced starts nothing again.
      runtime.fire(gesture);
      assert.equal(runtime.spies.primeBackgroundMusicFromGesture.calls.length, 1);
      // A touch also restarts the two minutes.
      runtime.wait(1.5 * minute); runtime.second();
      runtime.fire(gesture);
      runtime.wait(1.5 * minute); runtime.second();
      assert.equal(runtime.silenced(), false);
    });
    // With the parent's music setting off, a touch lifts the silence but starts no music.
    bgm({}, (runtime) => {
      runtime.get("state").bgmEnabled = false;
      silenceOn("mode-select-screen", runtime);
      runtime.fire(gesture);
      assert.equal(runtime.silenced(), false);
      assert.deepEqual(runtime.spies.primeBackgroundMusicFromGesture.calls, []);
    });
    // Away from TOP and mode select, a touch lifts the silence but leaves the music to that screen.
    bgm({}, (runtime) => {
      runtime.get("state").bgmEnabled = true;
      silenceOn("mode-select-screen", runtime);
      runtime.show("play-screen");
      runtime.fire(gesture);
      assert.equal(runtime.silenced(), false);
      assert.deepEqual(runtime.spies.primeBackgroundMusicFromGesture.calls, []);
    });
  }
});
