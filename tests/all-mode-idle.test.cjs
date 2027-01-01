const test = require("node:test");
const assert = require("node:assert/strict");
const { loadFlowRuntime } = require("./quest-flow-helper.cjs");

// MQ-155: the real idle check from app.js runs on the stand-in page. The
// clock is moved by hand; the once-a-second check and the child's touches are
// the ones app.js itself registers at startup.
const minute = 60 * 1000;
const lessonQuits = ["MQWordLesson", "MQPhonicsLesson", "MQEnglishTalk"];
const cleanup = ["closeLessonQuitConfirmation", "stopAndDestroyPhonicsYoutube", "clearPhonicsIntroTimer", "clearPhonicsCountdown", "endToStart", "silenceBackgroundMusicForIdle"];
const idle = (body) => loadFlowRuntime({
  startup:["checkAllModeIdleTimeout", "recordModeInput"],
  real:["lastModeInputAt", "wasOnActivityScreen", "isActivityScreen", "recordModeInput", "checkAllModeIdleTimeout", "visualRequestId"],
  spies:cleanup,
  globals:{ phonicsYoutube:{ activeModeId:"phonics-part-1" } },
  windowProperties:(test) => Object.fromEntries(lessonQuits.map((name) => [name, { quit:() => test.events.push([name + ".quit"]) }]))
}, (runtime) => {
  // The check runs once a second, from the interval app.js started.
  assert.deepEqual(runtime.intervals.map((entry) => entry.delay), [1000]);
  const second = () => runtime.tick(1000);
  const timedOut = () => runtime.spies.endToStart.calls.length;
  return body({ ...runtime, second, timedOut });
});

test("all activity screens share a 5-minute input-based timeout", () => {
  const activityScreens = (runtime) => runtime.get("screens").filter((id) => id !== "start-screen" && id !== "mode-select-screen");
  // Every screen other than TOP and mode select times out after exactly five minutes without input.
  idle((runtime) => {
    assert.ok(activityScreens(runtime).length >= 8);
    assert.equal(runtime.get("activityIdleTimeoutMs"), 5 * minute);
    for (const screenId of [...activityScreens(runtime)]) {
      const before = runtime.timedOut();
      runtime.show("start-screen"); runtime.second();
      runtime.show(screenId); runtime.second();
      runtime.wait(5 * minute - 1); runtime.second();
      assert.equal(runtime.timedOut(), before, screenId + ": not yet");
      runtime.wait(1); runtime.second();
      assert.equal(runtime.timedOut(), before + 1, screenId + ": times out at five minutes");
      runtime.second();
      assert.equal(runtime.timedOut(), before + 1, screenId + ": only once");
    }
  });
  // TOP and mode select never time out here, and time spent there does not count against the next activity.
  idle((runtime) => {
    for (const screenId of ["start-screen", "mode-select-screen"]) {
      runtime.show(screenId); runtime.second();
      runtime.wait(20 * minute); runtime.second(); runtime.second();
      assert.equal(runtime.timedOut(), 0, screenId);
    }
    runtime.show("play-screen"); runtime.second();
    runtime.wait(4 * minute); runtime.second();
    assert.equal(runtime.timedOut(), 0, "a fresh five minutes after entering");
    runtime.wait(minute); runtime.second();
    assert.equal(runtime.timedOut(), 1);
  });
  // A touch or a key press restarts the five minutes.
  for (const input of ["pointerdown", "touchstart", "keydown"]) {
    idle((runtime) => {
      runtime.show("play-screen"); runtime.second();
      runtime.wait(4 * minute); runtime.second();
      assert.equal(runtime.fire(input), 1, input + ": one listener on the document");
      runtime.wait(4 * minute); runtime.second();
      assert.equal(runtime.timedOut(), 0, input + " restarts the wait");
      runtime.wait(minute - 1); runtime.second();
      assert.equal(runtime.timedOut(), 0, input);
      runtime.wait(1); runtime.second();
      assert.equal(runtime.timedOut(), 1, input);
    });
  }
  // Things that are not input (e.g. a click event made by code) do not restart it.
  idle((runtime) => {
    runtime.show("play-screen"); runtime.second();
    runtime.wait(4 * minute);
    for (const other of ["click", "pointermove", "visibilitychange"]) assert.equal(runtime.fire(other), 0, other);
    runtime.wait(minute); runtime.second();
    assert.equal(runtime.timedOut(), 1);
  });
});

test("mode timeout cancels lesson playback and routes to TOP with BGM silent", () => {
  const timeOutOn = (screenId, body) => idle((runtime) => {
    runtime.get("state").rewardProgress = [{ discovered:true, energy:10 }];
    runtime.show(screenId); runtime.second();
    runtime.get("beginDailyMissionAttempt")("normal");
    runtime.get("beginRoundTransaction")();
    runtime.get("state").rewardProgress[0].energy = 99;
    const pictureRequest = runtime.get("visualRequestId");
    runtime.events.length = 0;
    runtime.wait(5 * minute); runtime.second();
    return body(runtime, pictureRequest);
  });
  timeOutOn("play-screen", (runtime, pictureRequest) => {
    // Pictures still loading for the abandoned mode are made stale.
    assert.equal(runtime.get("visualRequestId"), pictureRequest + 1);
    // The video, its timers, the open confirmation, the quest attempt and the round are all dropped…
    for (const name of ["closeLessonQuitConfirmation", "stopAndDestroyPhonicsYoutube", "clearPhonicsIntroTimer", "clearPhonicsCountdown"]) assert.equal(runtime.spies[name].calls.length, 1, name);
    assert.equal(runtime.get("phonicsYoutube").activeModeId, null);
    assert.equal(runtime.get("activeMissionAttempt"), null);
    assert.equal(runtime.get("roundTransaction"), null);
    assert.equal(runtime.get("state").rewardProgress[0].energy, 10, "the unfinished round's rewards are undone");
    assert.deepEqual(runtime.eventNames().filter((name) => /^(save|commit|credit)-/.test(name)), [], "nothing is saved");
    // The music is silenced before anything else, and the app goes to TOP at the end.
    assert.deepEqual(runtime.spies.endToStart.calls, [[]]);
    assert.equal(runtime.eventNames()[0], "silenceBackgroundMusicForIdle");
    assert.equal(runtime.eventNames().at(-1), "endToStart");
    // The game screen belongs to no lesson, so no lesson is told to quit.
    assert.deepEqual(runtime.eventNames().filter((name) => name.endsWith(".quit")), []);
  });
  // Each lesson screen quits its own lesson before the app goes to TOP.
  for (const [screenId, lesson] of [["word-lesson-screen", "MQWordLesson"], ["dolch-test-screen", "MQWordLesson"], ["phonics-words-screen", "MQPhonicsLesson"], ["english-talk-screen", "MQEnglishTalk"]]) {
    timeOutOn(screenId, (runtime) => {
      const names = runtime.eventNames();
      assert.deepEqual(names.filter((name) => name.endsWith(".quit")), [lesson + ".quit"], screenId);
      assert.ok(names.indexOf(lesson + ".quit") < names.indexOf("endToStart"), screenId);
      assert.deepEqual([names[0], names.at(-1)], ["silenceBackgroundMusicForIdle", "endToStart"], screenId);
    });
  }
});
