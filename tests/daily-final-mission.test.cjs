const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { loadModeRuntime, loadModeSelect } = require("./mode-select-helper.cjs");
const { runApp, plain } = require("./app-runtime-helper.cjs");
const { loadRewardFlow, metVehicle, friendVehicle } = require("./reward-flow-helper.cjs");
const detect = (items, mode) => runApp({ take:["dailyMissionCompletionTransition"], page:false }, (app) => {
  app.context.__items = JSON.stringify(items);
  app.context.__mode = mode;
  return app.get("dailyMissionCompletionTransition(JSON.parse(__items), __mode)");
});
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

// MQ-155 (step 6): the quest bonus, from the choice of a vehicle to what is saved,
// with the real profile store (tests/reward-flow-helper.cjs). The garage's own
// look, the charge animation and the way back to the garage are recorders.
const garageParts = ["renderCollectionGrid", "setCollectionCategory", "prepareCollectionCategoryTabs", "sizeCollectionStage", "preloadCollectionVehicleArtwork", "openNormalCollectionAfterPhonicsReward", "playFusionLight"];
const today = "2026-01-15";
// random … what Math.random answers; level … the level the reward was fixed at when the last quest was done
function questBonus({ saved, random = 0, level = null }, body) {
  return loadRewardFlow({
    saved, spies:garageParts, entries:["beginDailyBonusFlow", "selectDailyBonusVehicle", "applyPhonicsRewardGrowth", "phonicsGrowthAmounts"],
    globals:() => { const math = Object.create(Math); math.random = () => random; return { Math:math }; }
  }, async (flow) => {
    const { store, document, events } = flow;
    store.setProfileLearningSettings(store.getActiveProfileId(), onlyThese({ normal:1 }));
    store.setDailyMission({ date:today, completedCounts:{ normal:1 }, ...(level ? { questRewardLevel:level } : {}) });
    for (let index = 0; index < 20; index += 1) { const card = document.createElement("button"); card.className = "collection-card"; card.dataset.vehicle = String(index); document.getElementById("collection-grid").append(card); }
    // The charge runs until the test ends it.
    const charges = [];
    flow.window.MQCharge = (asked) => new Promise((resolve) => { charges.push({ ...asked, end:resolve }); });
    const start = async () => { flow.get("beginDailyBonusFlow")(); await flow.settle(); events.length = 0; };
    const commits = () => flow.names().filter((name) => name === "commitRewardProgressWithPoints").length;
    const searching = () => document.getElementById("phonics-cross-scan") !== null;
    return body({ ...flow, charges, start, commits, searching, seconds:() => flow.el("collection-seconds").textContent, choose:(index) => flow.get("selectDailyBonusVehicle")(index) });
  });
}

test("quest reward quantity and timer fallback remain separate from phonics", async () => {
  const saved = { 2:friendVehicle(5), 5:friendVehicle(5), 9:friendVehicle(5) };
  // Left alone for 30 seconds, the bonus goes to one of the vehicles the child has met.
  for (const [random, chosen] of [[0, 2], [0.5, 5], [0.999999, 9]]) {
    await questBonus({ saved, random, level:3 }, async (bonus) => {
      await bonus.start();
      const shown = [bonus.seconds()];
      for (let second = 1; second < 30; second += 1) {
        await bonus.pass(1000);
        shown.push(bonus.seconds());
        assert.equal(bonus.searching(), false);
      }
      // In steps of ten, then every second.
      assert.deepEqual(shown.map(Number), [30, ...Array(9).fill(30), ...Array(10).fill(20), 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
      assert.deepEqual(bonus.charges, []);
      await bonus.pass(1000);
      assert.deepEqual([bonus.charges.length, bonus.searching()], [1, false], "straight to the charge, without the searchlight");
      assert.deepEqual([bonus.charges[0].kind, bonus.charges[0].amount], ["quest", 12]);
      bonus.charges[0].end();
      await bonus.pass(100);
      const { progress } = bonus.onDisk();
      assert.deepEqual([2, 5, 9].map((index) => progress[index].energy), [2, 5, 9].map((index) => index === chosen ? 12 : 0));
    });
  }
  // Nothing met yet: the app introduces the first vehicle, so the bonus is never lost.
  await questBonus({ saved:{} }, async (bonus) => {
    await bonus.start();
    await bonus.pass(30000);
    bonus.charges[0].end();
    await bonus.pass(100);
    assert.deepEqual(bonus.onDisk().progress.map((entry) => entry.discovered), Array.from({ length:20 }, (_, index) => index === 0));
    assert.equal(bonus.onDisk().progress[0].friendly, true);
    assert.equal(bonus.store.getQuestBonusClaimDate(), today);
  });
  // The quest gives 9 and the level; a phonics video gives its own fixed amounts.
  await questBonus({ saved }, async (bonus) => {
    const amounts = () => plain(bonus.get("phonicsGrowthAmounts")());
    const video = bonus.get("phonicsYoutube");
    assert.deepEqual(amounts(), { friendship:5, energy:15 });
    video.rewardAlmostZero = true;
    assert.deepEqual(amounts(), { friendship:1, energy:5 });
    bonus.get("applyPhonicsRewardGrowth")(2);
    assert.equal(bonus.onDisk().progress[2].energy, 5);
    assert.equal(bonus.store.getQuestBonusClaimDate(), null, "a video does not use up the quest bonus");
    // Without a level fixed at the last quest, today's level counts.
    await bonus.start();
    const points = bonus.onDisk().points;
    assert.deepEqual(amounts(), { friendship:5, energy:9 + bonus.get("levelSystem").levelAt(points) });
  });
});

test("tablet-only ruby and highest-priority quest action styles remain scoped", () => {
  // Kept as text: CSS. Nothing applies it outside a browser.
  const styles = fs.readFileSync(require("node:path").join(__dirname, "../dist/styles.css"), "utf8");
  assert.match(styles, /@media \(pointer:coarse\) and \(max-width:1199px\)/);
  assert.match(styles, /\.phonics-intro-screen ruby rt,[\s\S]*?\.phonics-intro-stage ruby rt/);
  assert.match(styles, /#quest-bonus-continue:not\(\[hidden\]\) \{[\s\S]*?z-index:10001 !important/);
});

test("quest chosen vehicle reuses shared spotlight zoom and charging", async () => {
  await questBonus({ saved:{ 2:friendVehicle(3), 5:friendVehicle(5) }, level:4 }, async (bonus) => {
    await bonus.start();
    await bonus.pass(3000);
    bonus.choose(7);
    await bonus.settle();
    assert.equal(bonus.charges.length, 0, "a vehicle not met yet cannot be chosen");
    bonus.choose(2);
    await bonus.settle();
    assert.deepEqual([bonus.charges.length, bonus.charges[0].kind, bonus.charges[0].amount, bonus.searching()], [1, "quest", 13, false]);
    assert.ok(bonus.document.getElementById("phonics-reward-scrim"), "the garage is dimmed around it");
    // While it charges nothing is saved, no other choice counts and the 30 seconds have stopped.
    const shown = bonus.seconds();
    bonus.choose(5);
    await bonus.pass(40000);
    assert.equal(bonus.seconds(), shown);
    assert.deepEqual([bonus.charges.length, bonus.commits(), bonus.onDisk().progress[2].energy], [1, 0, 0]);
    bonus.charges[0].end();
    await bonus.pass(100);
    // The energy that was shown is stored, together with today's claim, in one write.
    assert.deepEqual([bonus.commits(), bonus.onDisk().progress[2].energy, bonus.onDisk().progress[5].energy, bonus.store.getQuestBonusClaimDate()], [1, 13, 0, today]);
    assert.deepEqual(bonus.spies.openNormalCollectionAfterPhonicsReward.calls.map((call) => call[0]), [120000], "then two minutes in the garage");
    await bonus.pass(40000);
    bonus.choose(5);
    await bonus.settle();
    assert.deepEqual([bonus.charges.length, bonus.commits()], [1, 1]);
  });
  // A vehicle that is not a friend yet gets its hearts, and becomes one.
  await questBonus({ saved:{ 2:metVehicle(1) } }, async (bonus) => {
    await bonus.start();
    bonus.choose(2);
    await bonus.settle();
    assert.equal(bonus.charges[0].label, "♥5");
    bonus.charges[0].end();
    await bonus.pass(100);
    assert.deepEqual([bonus.onDisk().progress[2], bonus.onDisk().history.map((entry) => entry.acquisitionType)], [friendVehicle(2), ["friendship_complete"]]);
  });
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
