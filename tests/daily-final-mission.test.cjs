const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { loadModeRuntime, loadModeSelect } = require("./mode-select-helper.cjs");
const { plain } = require("./app-runtime-helper.cjs");
const app = fs.readFileSync(require("node:path").join(__dirname, "../dist/app.js"), "utf8");
const first = app.indexOf("  function dailyMissionCompletionTransition(");
const last = app.indexOf("  function completeDailyMissionRound(", first);
assert.ok(first >= 0 && last > first);
const sandbox = vm.createContext({});
vm.runInContext(app.slice(first,last), sandbox);
const detect = (items, mode) => vm.runInContext("dailyMissionCompletionTransition(" + JSON.stringify(items) + "," + JSON.stringify(mode) + ")", sandbox);
test("final incomplete target is detected exactly once", () => {
  assert.equal(detect([{id:"normal",remaining:1},{id:"counting1",remaining:0}], "normal"), true);
  assert.equal(detect([{id:"normal",remaining:0},{id:"counting1",remaining:0}], "normal"), false);
});
test("earlier rounds and other enabled targets are not final", () => {
  assert.equal(detect([{id:"normal",remaining:2},{id:"counting1",remaining:0}], "normal"), false);
  assert.equal(detect([{id:"normal",remaining:1},{id:"counting1",remaining:1}], "normal"), false);
  assert.equal(detect([{id:"normal",remaining:1}], "counting1"), false);
  assert.equal(detect([], "normal"), false);
});
// MQ-155: the next tests run the real quest counting from app.js with a
// stand-in profile store (see tests/mode-select-helper.cjs).
const twoTargets = { dailyTargetCounts:{ normal:2, counting1:1 }, enabledModes:{} };
const onlyThese = (targets) => ({ dailyTargetCounts:{ ...Object.fromEntries(loadModeSelect().definitions.flatMap((mode) => [[mode.id, 0], [mode.id + "-test", 0]])), ...targets }, enabledModes:{} });

test("daily completion respects start context and complete-round hooks", () => {
  // Starting a game mode begins an attempt for that mode, today, for the active profile.
  loadModeRuntime({ real:["startGameFromGesture"], spies:["beginRound"], settings:onlyThese({ normal:1 }) }, (runtime) => {
    runtime.get("startGameFromGesture")("normal");
    assert.deepEqual(plain(runtime.get("activeMissionAttempt")), { mode:"normal", date:"2026-01-15", profileId:"profile-1" });
    assert.deepEqual(runtime.spies.beginRound.calls, [["normal"]]);
  });
  // Opening a phonics video begins an attempt for the mode id (not the lesson id).
  loadModeRuntime({ real:["showPhonicsIntro"], settings:onlyThese({ "phonics-part-2":1 }), globals:() => ({ phonicsYoutube:{} }) }, (runtime) => {
    runtime.get("showPhonicsIntro")("part-2", "phonics-part-2");
    assert.deepEqual(plain(runtime.get("activeMissionAttempt")), { mode:"phonics-part-2", date:"2026-01-15", profileId:"profile-1" });
  });
  // Finishing a round counts it for the mode that was played.
  loadModeRuntime({ real:["finishRound"], spies:["completeDailyMissionRound"], globals:() => ({ state:{ mode:"counting2" } }) }, (runtime) => {
    runtime.get("finishRound")();
    assert.deepEqual(runtime.spies.completeDailyMissionRound.calls, [["counting2"]]);
  });
  // Finishing a phonics video counts it for the mode the video was opened from.
  loadModeRuntime({ real:["completePhonicsYoutubeAndLeave"], spies:["completeDailyMissionRound"], globals:() => ({ phonicsYoutube:{ activeModeId:"phonics-part-4" } }) }, (runtime) => {
    runtime.get("completePhonicsYoutubeAndLeave")();
    assert.deepEqual(runtime.spies.completeDailyMissionRound.calls, [["phonics-part-4"]]);
  });
  // An attempt begun on another day does not count.
  loadModeRuntime({ settings:onlyThese({ normal:2, counting1:1 }) }, (runtime) => {
    runtime.get("beginDailyMissionAttempt")("normal");
    runtime.clock.today = "2026-01-16";
    assert.equal(runtime.get("completeDailyMissionRound")("normal"), false);
    assert.deepEqual(runtime.store.savedMissions.filter((mission) => Object.keys(mission.completedCounts).length), []);
  });
  // An attempt begun by another profile does not count.
  loadModeRuntime({ settings:onlyThese({ normal:2, counting1:1 }) }, (runtime) => {
    runtime.store.settingsByProfile["profile-2"] = onlyThese({ normal:2, counting1:1 });
    runtime.get("beginDailyMissionAttempt")("normal");
    runtime.store.activeProfileId = "profile-2";
    assert.equal(runtime.get("completeDailyMissionRound")("normal"), false);
    assert.deepEqual(runtime.store.savedMissions.filter((mission) => Object.keys(mission.completedCounts).length), []);
  });
});

test("parent target changes only update completion state; they do not trigger an award", () => {
  assert.equal(detect([{id:"normal",remaining:0},{id:"counting1",remaining:1}], "normal"), false);
  assert.equal(detect([{id:"normal",remaining:0},{id:"counting1",remaining:1}], "counting1"), true);
  assert.equal(detect([{id:"normal",remaining:0}], "normal"), false);
  assert.equal(detect([{id:"normal",remaining:1}], "normal"), true);
});
test("only a completed attempt can save completion and emit a final signal", () => {
  const counted = (runtime) => runtime.store.savedMissions.filter((mission) => Object.keys(mission.completedCounts).length).map((mission) => mission.completedCounts);
  // No attempt, or an attempt for another mode: nothing is saved.
  loadModeRuntime({ settings:onlyThese({ normal:2, counting1:1 }) }, (runtime) => {
    assert.equal(runtime.get("completeDailyMissionRound")("normal"), false);
    runtime.get("beginDailyMissionAttempt")("counting1");
    assert.equal(runtime.get("completeDailyMissionRound")("normal"), false);
    assert.deepEqual(counted(runtime), []);
    // That failed call used up the attempt: counting1 cannot be completed with it either.
    assert.equal(runtime.get("completeDailyMissionRound")("counting1"), false);
    assert.deepEqual(counted(runtime), []);
  });
  // A matching attempt is saved once per round; only the round that finishes
  // the whole day reports "final" and leaves the completion signal.
  loadModeRuntime({ settings:onlyThese({ normal:2, counting1:1 }) }, (runtime) => {
    const round = (mode) => { runtime.get("beginDailyMissionAttempt")(mode); return runtime.get("completeDailyMissionRound")(mode); };
    assert.equal(round("normal"), false);
    assert.equal(runtime.get("lastDailyMissionCompletion"), null);
    assert.equal(round("counting1"), false);
    assert.equal(runtime.get("lastDailyMissionCompletion"), null);
    assert.equal(round("normal"), true);
    assert.deepEqual(plain(runtime.get("lastDailyMissionCompletion")), { date:"2026-01-15", profileId:"profile-1", mode:"normal" });
    assert.deepEqual(counted(runtime), [{ normal:1 }, { normal:1, counting1:1 }, { normal:2, counting1:1 }]);
    // The day is complete: another round is not counted and clears the signal.
    assert.equal(round("normal"), false);
    assert.equal(runtime.get("lastDailyMissionCompletion"), null);
    assert.equal(counted(runtime).length, 3);
  });
  // Going back to the quest list, or leaving a phonics video, drops the attempt.
  for (const leave of ["endToModeSelect", "leavePhonicsYoutube"]) {
    loadModeRuntime({ real:[leave], settings:onlyThese({ normal:2, counting1:1 }), globals:() => ({ phonicsYoutube:{ activeModeId:"normal" } }) }, (runtime) => {
      runtime.get("beginDailyMissionAttempt")("normal");
      runtime.get(leave)();
      assert.equal(runtime.get("activeMissionAttempt"), null, leave);
      assert.equal(runtime.get("completeDailyMissionRound")("normal"), false, leave);
      assert.deepEqual(counted(runtime), [], leave);
    });
  }
  // With no target at all there is nothing to finish.
  assert.equal(detect([], "normal"), false);
});

test("parent can set every mode to zero without persisting before Save", () => {
  const saved = { dailyTargetCounts:{ normal:3, phonics:2, "dolch-basic-test":1 }, enabledModes:{ counting1:true }, energyMultipliers:{ normal:"large" } };
  loadModeRuntime({ spies:["renderParentModeSettings"], settings:{ dailyTargetCounts:{ normal:9 } } }, (runtime) => {
    runtime.store.settingsByProfile["profile-2"] = JSON.parse(JSON.stringify(saved));
    const button = runtime.document.getElementById("parent-all-modes-off");
    assert.ok(button, "the shipped page has the all-off button");
    assert.equal(button.listenerCount("click"), 1);
    // Without a child chosen in the parent screen, the button does nothing.
    button.click();
    assert.deepEqual(runtime.store.settingsRequests, []);
    assert.equal(runtime.spies.renderParentModeSettings.calls.length, 0);
    // The parent is editing profile-2 (not the active profile).
    runtime.get('parentSettingsProfileId = "profile-2"');
    runtime.store.settingsRequests.length = 0;
    button.click();
    assert.deepEqual(runtime.store.settingsRequests, ["profile-2"], "the draft comes from the chosen child's saved settings");
    const draft = plain(runtime.get('parentSettingsDrafts.get("profile-2")'));
    for (const mode of runtime.definitions) {
      assert.equal(draft.dailyTargetCounts[mode.id], 0, mode.id);
      assert.equal(draft.enabledModes[mode.id], false, mode.id);
      runtime.context.__draft = JSON.stringify(draft);
      runtime.context.__mode = mode.id;
      assert.deepEqual(plain(runtime.get("parentModeSetting(JSON.parse(__draft), __mode)")), { enabled:false, energy:mode.id === "normal" ? "large" : "medium", target:0 }, mode.id);
    }
    assert.equal(runtime.spies.renderParentModeSettings.calls.length, 1, "the parent screen shows the zeros");
    // Nothing is saved until the parent presses Save.
    assert.deepEqual(runtime.store.savedSettings, []);
    assert.deepEqual(runtime.store.settingsByProfile["profile-2"], saved);
    assert.equal(runtime.get("parentSettingsDrafts.size"), 1, "only the chosen child's draft changes");
  });
});

test("quest reward quantity and timer fallback remain separate from phonics", () => {
  assert.match(app, /if \(questBonusSelecting\) return \{ friendship:5, energy:9 \+ \(/);
  assert.match(app, /function startQuestBonusTimer\(\) \{[^]*?questBonusDeadline = Date\.now\(\) \+ 30000/);
  assert.match(app, /const displayed = remaining <= 10 \? remaining : Math\.ceil\(remaining \/ 10\) \* 10/);
  assert.match(app, /const candidates = collectionDisplayOrder\.filter\(index => vehicleProgress\(index\)\.discovered\)/);
  assert.match(app, /Math\.floor\(Math\.random\(\) \* candidates\.length\)/);
  assert.match(app, /const amounts ?= ?phonicsGrowthAmounts\(\)/);
});

test("tablet-only ruby and highest-priority quest action styles remain scoped", () => {
  const styles = fs.readFileSync(require("node:path").join(__dirname, "../dist/styles.css"), "utf8");
  assert.match(styles, /@media \(pointer:coarse\) and \(max-width:1199px\)/);
  assert.match(styles, /\.phonics-intro-screen ruby rt,[\s\S]*?\.phonics-intro-stage ruby rt/);
  assert.match(styles, /#quest-bonus-continue:not\(\[hidden\]\) \{[\s\S]*?z-index:10001 !important/);
});

test("quest chosen vehicle reuses shared spotlight zoom and charging", () => {
  const select = app.slice(app.indexOf("function selectDailyBonusVehicle("), app.indexOf("function selectTimeEnergyVehicleOnTimeout("));
  assert.match(select, /if \(questBonusSelecting\) \{[^]*?const amounts = phonicsGrowthAmounts\(\);\s*void animateSelectedVehicleCharge\(vehicleIndex, amounts, \(\) => applyPhonicsRewardGrowth\(vehicleIndex,/);
  // A timed-out choice enters the same charge flow, without a searchlight.
  const timer = app.slice(app.indexOf("function updateQuestBonusTimer("), app.indexOf("function startQuestBonusTimer("));
  assert.match(timer, /selectDailyBonusVehicle\(/);
  assert.doesNotMatch(timer, /runPhonicsCrossScan/);
});

test("quest button visibility is based on daily completion and active profile claim, not animations", () => {
  // MQ-155: draw the real quest list for each situation and read the button.
  const done = { date:"2026-01-15", completedCounts:{ normal:1 } };
  const shownButton = ({ mission = done, claimed = null, qa = false, balance = 0, allocation = null }) => loadModeRuntime({
    settings:onlyThese({ normal:1 }), mission,
    // Flags that belong to animations or to a round in progress say "busy"; the button must not care.
    globals:() => ({ questBonusClaimedDate:() => claimed, qaProgressModeEnabled:() => qa, questBonusSelecting:true, roundTransaction:{}, dailyBonusFlow:true })
  }, (runtime) => {
    runtime.store.getTimeEnergy = () => ({ balance, allocation });
    runtime.get("renderModeSelectMission")();
    const button = runtime.document.getElementById("quest-bonus-continue");
    return { hidden:button.hidden, reason:button.dataset.questReason, profile:button.dataset.questProfile, status:runtime.document.getElementById("mode-select-mission-complete").dataset.bonusStatus };
  });
  const profile = "profile-1";
  assert.deepEqual(shownButton({}), { hidden:false, reason:"available", profile, status:"claimable" });
  assert.deepEqual(shownButton({ mission:null }), { hidden:true, reason:"incomplete", profile, status:"incomplete" });
  assert.deepEqual(shownButton({ mission:null, balance:5, allocation:{} }), { hidden:true, reason:"incomplete", profile, status:"incomplete" });
  assert.deepEqual(shownButton({ claimed:"2026-01-15" }), { hidden:true, reason:"claimed-today", profile, status:"already-claimed" });
  assert.deepEqual(shownButton({ claimed:"2026-01-14" }), { hidden:false, reason:"available", profile, status:"claimable" });
  assert.deepEqual(shownButton({ claimed:"2026-01-15", balance:1 }), { hidden:false, reason:"claimed-today", profile, status:"claimable" });
  assert.deepEqual(shownButton({ claimed:"2026-01-15", allocation:{} }), { hidden:false, reason:"claimed-today", profile, status:"claimable" });
  assert.deepEqual(shownButton({ qa:true, balance:1, allocation:{} }), { hidden:true, reason:"qa", profile, status:"qa" });
});
