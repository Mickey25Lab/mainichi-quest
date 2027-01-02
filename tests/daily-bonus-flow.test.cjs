const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { loadFlowRuntime, finishedDay, onlyThese } = require("./quest-flow-helper.cjs");
const { plain } = require("./app-runtime-helper.cjs");

// MQ-155: these tests run the real bonus flow from app.js (see
// tests/quest-flow-helper.cjs) instead of reading its source text.
const today = "2026-01-15";
const resolved = () => () => Promise.resolve();
const bonusButton = (runtime) => runtime.document.getElementById("quest-bonus-continue");
const banner = (runtime) => runtime.document.getElementById("mode-select-mission-complete");
// One vehicle the child already has, as saved progress.
const friendlyVehicle = (more = {}) => ({ discovered:true, friendship:5, friendly:true, stage:2, energy:0, masterMedal:false, ...more });
const chargeParts = ["applyTimeEnergyCharge", "endTimeEnergyAllocationUi", "requiredEnergyForProgress", "requiredEnergyForStage", "energyRequirementsByStage",
  "energyStageForProgress", "isFused", "activeEnergy", "acquisitionDefinitions", "collectionStageForProgress", "chargeMedalOrEgg", "eggReward"];
const growthParts = ["applyPhonicsRewardGrowth", "phonicsGrowthAmounts", "vehicleProgress", "emptyVehicleProgress", "saveCollectionProgress", "saveRewardProgress",
  "syncCollectionFromRewardProgress", "saveCollection", "saveRecentVehicles", "collectionStageForProgress", "playIncubatorAchievements", "finishDailyQuestBonusToCollection", "selectDailyBonusVehicle", "rewardCardsLocked"];
const flowSpies = ["openTimeEnergyAllocation", "openPhonicsRewardSelection", "endToModeSelect", "openNormalCollectionAfterPhonicsReward", "showReward", "animateSelectedVehicleCharge",
  "applyEnergyGain", "commitAcquisition", "applyIncubatorSession", "recordCommittedAcquisition", "stopCollectionTimer", "playFusionLight"];
const flowResult = (name) => name === "openTimeEnergyAllocation" || name === "openPhonicsRewardSelection" ? resolved()
  : name === "applyEnergyGain" ? () => ({ reward:null }) : name === "applyIncubatorSession" ? () => [] : undefined;
const fusionLab = { light:() => null, normalize:() => ({ invited:false }) };
const bonusFlow = (options, body) => loadFlowRuntime({ ...finishedDay(today), startup:["beginDailyBonusFlow"], real:[...chargeParts, ...growthParts], spies:flowSpies, spyResult:flowResult,
  windowProperties:{ MQFusionLab:fusionLab }, globals:{ phonicsYoutube:{} }, ...options }, body);
// The allocation the store holds once the time-energy screen has opened.
const openAllocation = (runtime, amount) => { runtime.store.timeEnergy = { balance:amount, allocation:{ id:"allocation-1", amount, deadline:runtime.clock.now + 30000, vehicleIndex:null } }; runtime.set("timeEnergySelecting", true); };

test("WS2 PR7 reuses existing mode-complete popup and starts from its button", () => {
  // Every quest done: the existing completion banner shows, with the bonus button on it.
  bonusFlow({}, (runtime) => {
    runtime.get("renderModeSelectMission")();
    assert.equal(banner(runtime).hidden, false);
    assert.equal(bonusButton(runtime).hidden, false);
    assert.equal(bonusButton(runtime).textContent, "ボーナスをもらう！");
    assert.equal(bonusButton(runtime).parentElement.id, "mode-select-mission-complete");
    // A tap on the button starts the bonus flow.
    assert.equal(bonusButton(runtime).listenerCount("click"), 1);
    bonusButton(runtime).click();
    assert.equal(runtime.get("dailyBonusFlow"), true);
    assert.deepEqual(runtime.spies.openPhonicsRewardSelection.calls.map(plain), [[{ quest:true }]]);
  });
  // A quest still open: no banner, no button, and a tap starts nothing.
  bonusFlow({ settings:onlyThese({ normal:2 }) }, (runtime) => {
    runtime.get("renderModeSelectMission")();
    assert.equal(banner(runtime).hidden, true);
    assert.equal(bonusButton(runtime).hidden, true);
    // Waiting time energy does not bring the button forward before the day is done.
    runtime.store.timeEnergy.balance = 2;
    runtime.get("renderModeSelectMission")();
    assert.equal(bonusButton(runtime).hidden, true);
    bonusButton(runtime).click();
    assert.equal(runtime.get("dailyBonusFlow"), false);
    assert.deepEqual(runtime.spyCalls(), []);
  });
  // Bonus already taken today and no time energy left: the button is hidden.
  bonusFlow({}, (runtime) => {
    runtime.store.questBonusClaimDate = today;
    runtime.get("renderModeSelectMission")();
    assert.equal(banner(runtime).hidden, false);
    assert.equal(bonusButton(runtime).hidden, true);
    // Time energy still waiting: the button is there again.
    runtime.store.timeEnergy.balance = 2;
    runtime.get("renderModeSelectMission")();
    assert.equal(bonusButton(runtime).hidden, false);
  });
});

test("WS2 PR7 allocates time energy before quest, then opens final 120-second collection", async () => {
  // Time energy waiting: its allocation opens first; the quest bonus is not offered yet.
  bonusFlow({}, (runtime) => {
    runtime.store.timeEnergy.balance = 3;
    bonusButton(runtime).click();
    assert.deepEqual(runtime.spyCalls().map((call) => call[0]), ["openTimeEnergyAllocation"]);
    assert.equal(runtime.get("questBonusSelecting"), false);
    // A second tap while the flow runs starts nothing more.
    bonusButton(runtime).click();
    assert.equal(runtime.spies.openTimeEnergyAllocation.calls.length, 1);
    // The time energy is given to a vehicle; then the quest bonus selection opens (not the collection).
    runtime.get("state").rewardProgress = [friendlyVehicle()];
    openAllocation(runtime, 3);
    assert.equal(runtime.get("applyTimeEnergyCharge")(0), true);
    assert.deepEqual(runtime.eventNames().slice(-3), ["commit-time-allocation", "save-mission", "openPhonicsRewardSelection"]);
    assert.deepEqual(plain(runtime.spies.openPhonicsRewardSelection.calls), [[{ quest:true }]]);
    assert.equal(runtime.get("questBonusSelecting"), true);
    assert.deepEqual(runtime.spies.openNormalCollectionAfterPhonicsReward.calls, []);
    assert.deepEqual(runtime.spies.endToModeSelect.calls, []);
  });
  // An allocation that was already open (no balance left) also comes first.
  bonusFlow({}, (runtime) => {
    openAllocation(runtime, 0);
    runtime.set("timeEnergySelecting", false);
    bonusButton(runtime).click();
    assert.deepEqual(runtime.spyCalls().map((call) => call[0]), ["openTimeEnergyAllocation"]);
  });
  // The time charge earns a reward picture (a new friend, or an egg): the quest bonus follows when that picture is done.
  for (const [vehicle, kind] of [[friendlyVehicle({ friendship:4, friendly:false }), "friend"], [friendlyVehicle({ stage:5, masterMedal:true, energy:498 }), "egg"]]) {
    bonusFlow({}, (runtime) => {
      runtime.store.timeEnergy.balance = 5;
      bonusButton(runtime).click();
      runtime.get("state").rewardProgress = [vehicle];
      openAllocation(runtime, 5);
      assert.equal(runtime.get("applyTimeEnergyCharge")(0), true, kind);
      assert.equal(runtime.spies.showReward.calls.length, 1, kind);
      assert.equal(plain(runtime.spies.showReward.calls[0][0]).kind, kind === "egg" ? "egg" : plain(runtime.get("acquisitionDefinitions")).friendship_complete.rewardKind);
      assert.deepEqual(runtime.spies.openPhonicsRewardSelection.calls, [], kind);
      runtime.spies.showReward.calls[0][2]();
      assert.deepEqual(plain(runtime.spies.openPhonicsRewardSelection.calls), [[{ quest:true }]], kind);
      assert.deepEqual(runtime.spies.openNormalCollectionAfterPhonicsReward.calls, [], kind);
    });
    // The same reward picture outside the daily bonus flow ends in the normal collection.
    bonusFlow({}, (runtime) => {
      runtime.get("state").rewardProgress = [vehicle];
      openAllocation(runtime, 5);
      runtime.get("applyTimeEnergyCharge")(0);
      runtime.spies.showReward.calls[0][2]();
      assert.deepEqual(runtime.spies.openNormalCollectionAfterPhonicsReward.calls, [[]], kind);
      assert.deepEqual(runtime.spies.openPhonicsRewardSelection.calls, [], kind);
    });
  }
  // Quest bonus already taken: after the time charge the flow ends on mode select.
  bonusFlow({}, (runtime) => {
    runtime.store.questBonusClaimDate = today;
    runtime.store.timeEnergy.balance = 3;
    bonusButton(runtime).click();
    runtime.get("state").rewardProgress = [friendlyVehicle()];
    openAllocation(runtime, 3);
    runtime.get("applyTimeEnergyCharge")(0);
    assert.deepEqual(runtime.spies.endToModeSelect.calls, [[]]);
    assert.deepEqual(runtime.spies.openPhonicsRewardSelection.calls, []);
    assert.equal(runtime.get("dailyBonusFlow"), false);
  });
  // Time energy used outside the daily bonus flow goes to the normal collection.
  bonusFlow({}, (runtime) => {
    runtime.get("state").rewardProgress = [friendlyVehicle()];
    openAllocation(runtime, 3);
    runtime.get("applyTimeEnergyCharge")(0);
    assert.deepEqual(runtime.spies.openNormalCollectionAfterPhonicsReward.calls, [[]]);
    assert.deepEqual(runtime.spies.openPhonicsRewardSelection.calls, []);
    assert.deepEqual(runtime.spies.endToModeSelect.calls, []);
  });
  // The quest bonus is given to a vehicle: the collection then opens for 120 seconds.
  bonusFlow({}, (runtime) => {
    runtime.get("state").rewardProgress = [friendlyVehicle()];
    bonusButton(runtime).click();
    runtime.get("selectDailyBonusVehicle")(0);
    assert.equal(runtime.spies.animateSelectedVehicleCharge.calls.length, 1);
    runtime.spies.animateSelectedVehicleCharge.calls[0][2]();
    assert.deepEqual(runtime.spies.openNormalCollectionAfterPhonicsReward.calls, [[120000]]);
    assert.equal(runtime.get("missionCollectionDurationMs"), 120000);
    assert.equal(runtime.get("dailyBonusFlow"), false);
    assert.equal(runtime.get("questBonusSelecting"), false);
  });
  // With a crystal light to show first, the collection still opens for 120 seconds, behind that scene.
  await bonusFlow({ spyResult:(name) => name === "playFusionLight" ? () => Promise.resolve("light-scene") : flowResult(name),
    windowProperties:{ MQFusionLab:{ ...fusionLab, light:(saved, date) => ({ state:{ litOn:date } }) } } }, async (runtime) => {
    runtime.get("state").rewardProgress = [friendlyVehicle()];
    bonusButton(runtime).click();
    runtime.get("selectDailyBonusVehicle")(0);
    runtime.spies.animateSelectedVehicleCharge.calls[0][2]();
    assert.deepEqual(plain(runtime.spies.playFusionLight.calls), [[{ state:{ litOn:today } }]]);
    assert.equal(runtime.get("fusionLightToShow"), null);
    await Promise.resolve();
    assert.deepEqual(runtime.spies.openNormalCollectionAfterPhonicsReward.calls, [[120000, "light-scene"]]);
  });
  // A reward outside the quest bonus (a phonics video) opens the collection for the normal 60 seconds.
  bonusFlow({ spies:[...flowSpies.filter((name) => name !== "openNormalCollectionAfterPhonicsReward"), "playGarageEntryMovie"], real:[...chargeParts, ...growthParts, "openNormalCollectionAfterPhonicsReward"] }, (runtime) => {
    runtime.get("state").rewardProgress = [friendlyVehicle()];
    runtime.get("applyPhonicsRewardGrowth")(0);
    assert.equal(runtime.spies.playGarageEntryMovie.calls.length, 1);
    assert.equal(runtime.spies.playGarageEntryMovie.calls[0][1], 60000);
    assert.equal(runtime.get("normalCollectionDurationMs"), 60000);
  });
  // The vehicle search that ends a phonics video hands its vehicle to the same growth step,
  // to finish in the normal collection.
  await bonusFlow({ spies:[...flowSpies.filter((name) => name !== "openNormalCollectionAfterPhonicsReward"), "playGarageEntryMovie", "scanPause", "showChargeScene", "lockRewardCards"],
    real:[...chargeParts, ...growthParts, "openNormalCollectionAfterPhonicsReward", "runPhonicsCrossScan"],
    spyResult:(name) => name === "scanPause" || name === "showChargeScene" ? resolved() : flowResult(name) }, async (runtime) => {
    runtime.get("state").rewardProgress = [0, 1, 2, 3].map(() => friendlyVehicle({ discovered:false })).concat(friendlyVehicle({ energy:10 }));
    runtime.get("state").collectionMode = "phonics-reward-select";
    runtime.document.getElementById("collection-grid").innerHTML = '<button class="collection-card" data-vehicle="4"></button>';
    await runtime.get("runPhonicsCrossScan")({ selectedVehicleIndex:4, skipSearch:true });
    assert.deepEqual(plain(runtime.spies.applyEnergyGain.calls.map((call) => call[1])), [4], "the found vehicle grows");
    assert.equal(runtime.spies.playGarageEntryMovie.calls.length, 1);
    assert.equal(runtime.spies.playGarageEntryMovie.calls[0][1], 60000);
  });
});

test("WS2 PR7 leaves existing earning formulas and atomic storage paths intact", () => {
  // The quest bonus is 5 hearts or 9 + the level energy, with the level fixed when the quests were finished.
  bonusFlow({ mission:{ date:today, completedCounts:{ normal:1 }, questRewardLevel:4 }, globals:{ levelSystem:{ levelAt:(total) => 1 + Math.floor(total / 100) } } }, (runtime) => {
    runtime.store.pointTotal = 650;
    runtime.set("questBonusSelecting", true);
    assert.deepEqual(plain(runtime.get("phonicsGrowthAmounts")()), { friendship:5, energy:13 });
  });
  // Without a fixed level, the level of the points the child has now is used.
  bonusFlow({ globals:{ levelSystem:{ levelAt:(total) => 1 + Math.floor(total / 100) } } }, (runtime) => {
    runtime.store.pointTotal = 650;
    runtime.set("questBonusSelecting", true);
    assert.deepEqual(plain(runtime.get("phonicsGrowthAmounts")()), { friendship:5, energy:16 });
  });
  // Time energy is given to the vehicle by one store call that carries the new progress.
  bonusFlow({}, (runtime) => {
    runtime.get("state").rewardProgress = [friendlyVehicle({ energy:10 })];
    openAllocation(runtime, 3);
    assert.equal(runtime.get("applyTimeEnergyCharge")(0), true);
    const commits = runtime.events.filter((event) => event[0] === "commit-time-allocation");
    assert.equal(commits.length, 1);
    assert.equal(commits[0][1], "allocation-1");
    assert.equal(commits[0][2][0].energy, 13);
    assert.deepEqual(runtime.events.filter((event) => event[0] === "commit-progress" || event[0] === "save-progress"), []);
  });
  // The quest bonus charge and its once-a-day claim are saved by one store call.
  bonusFlow({}, (runtime) => {
    runtime.get("state").rewardProgress = [friendlyVehicle()];
    bonusButton(runtime).click();
    runtime.get("selectDailyBonusVehicle")(0);
    runtime.spies.animateSelectedVehicleCharge.calls[0][2]();
    const commits = runtime.events.filter((event) => event[0] === "commit-progress");
    assert.equal(commits.length, 1);
    assert.equal(commits[0][2].questBonusClaimDate, today);
    assert.equal(runtime.store.questBonusClaimDate, today);
    assert.equal(runtime.get("questBonusClaimPendingDate"), null);
  });
  // A save outside the quest bonus carries no claim.
  bonusFlow({}, (runtime) => {
    runtime.get("state").rewardProgress = [friendlyVehicle()];
    runtime.get("saveRewardProgress")();
    const commits = runtime.events.filter((event) => event[0] === "commit-progress");
    assert.equal(commits.length, 1);
    assert.equal(commits[0][2].questBonusClaimDate, null);
  });
});

test("WS2 PR7 keeps bonus action inside visible completion panel", () => {
  // Kept as text: these are CSS rules; nothing runs them outside a browser.
  const css = fs.readFileSync("dist/styles.css", "utf8");
  assert.match(css, /\.mode-select-screen > \.mode-select-mission-complete \{\s*gap:12px;\s*padding:32px 42px;/);
  assert.match(css, /\.mode-select-screen > \.mode-select-mission-complete #quest-bonus-continue:not\(\[hidden\]\)/);
  // The banner says which of the bonus states it shows.
  const status = (prepare, options = {}) => bonusFlow(options, (runtime) => { prepare(runtime); runtime.get("renderModeSelectMission")(); return banner(runtime).dataset.bonusStatus; });
  assert.equal(status(() => {}), "claimable");
  assert.equal(status(() => {}, { settings:onlyThese({ normal:2 }) }), "incomplete");
  assert.equal(status((runtime) => { runtime.store.questBonusClaimDate = today; }), "already-claimed");
  assert.equal(status((runtime) => { runtime.store.qaState = { qaEnabled:true }; }), "qa");
});

// The developer panel's QA samples: the real menu is built, and a sample is
// started the way the app starts it after the reload that follows a tap.
const qaSample = (key) => (runtime) => runtime.created.find((element) => element.dataset.qaScenario === key);
const qaMenu = (options, body) => bonusFlow({ real:[...chargeParts, ...growthParts, "setupTimeEnergyQaControls", "vehicles", "collectionDisplayOrder"], ...options }, body);

test("WS2 PR7 QA scenario starts from developer panel with eight isolated time energy", () => {
  qaMenu({}, (runtime) => {
    runtime.store.qaState = { qaEnabled:true, backupInitialized:true, progressBackup:{ kept:"backup" }, rewardProgressBackup:[{ kept:"rewards" }] };
    runtime.get("setupTimeEnergyQaControls")();
    const sample = qaSample("daily")(runtime);
    assert.ok(sample, "the developer panel offers the daily-bonus sample");
    assert.match(sample.textContent, /QA：ミッションぜんぶクリア → ボーナスをもらう！/);
    // A tap stores which sample to start (keeping the backup of the real progress) and reloads.
    sample.click();
    assert.deepEqual(runtime.store.qaState, { qaEnabled:true, launchScenario:"daily", backupInitialized:true, progressBackup:{ kept:"backup" }, rewardProgressBackup:[{ kept:"rewards" }] });
    assert.deepEqual(runtime.eventNames().filter((name) => name !== "save-qa"), [], "a tap alone starts nothing");
    // After the reload the sample starts: an all-clear day for today, no claim yet,
    // an emptied time-energy record with 8 credited, and the mode-select screen.
    runtime.events.length = 0;
    runtime.set("dailyBonusFlow", true);
    runtime.document.getElementById("startup-loader").hidden = true;
    runtime.get("setupTimeEnergyQaControls")();
    assert.deepEqual(runtime.store.qaState.dailyBonusScenario, { date:today, questClaimDate:null });
    assert.deepEqual(runtime.store.qaState.timeEnergy, { balance:0, allocation:null, completed:[] });
    assert.equal("launchScenario" in runtime.store.qaState, false, "the sample starts once");
    assert.deepEqual(runtime.events.filter((event) => event[0] === "credit-time-energy"), [["credit-time-energy", 8, "qa-daily-bonus-" + today]]);
    assert.equal(runtime.get("dailyBonusFlow"), false);
    assert.deepEqual(runtime.eventNames().slice(-2), ["credit-time-energy", "endToModeSelect"]);
    // In the sample every quest counts as done, without one saved completion.
    runtime.store.mission = { date:today, completedCounts:{} };
    runtime.store.settingsByProfile["profile-1"] = onlyThese({ normal:2, counting1:1 });
    const overview = runtime.get("missionOverview")();
    assert.equal(overview.allComplete, true);
    assert.deepEqual(plain(overview.items).map((item) => [item.id, item.completed, item.remaining]).sort(), [["counting1", 1, 0], ["normal", 2, 0]]);
  });
  // The sample waits until the startup screen is gone. If QA was switched off meanwhile, it does not start.
  const waiting = [];
  qaMenu({ windowProperties:{ MQFusionLab:fusionLab, addEventListener:(type, listener) => waiting.push([type, listener]) } }, (runtime) => {
    waiting.length = 0;
    runtime.store.qaState = { qaEnabled:true, backupInitialized:true, launchScenario:"daily" };
    runtime.document.getElementById("startup-loader").hidden = false;
    runtime.get("setupTimeEnergyQaControls")();
    assert.deepEqual(waiting.map((entry) => entry[0]), ["mique-startup-finished"]);
    assert.deepEqual(runtime.eventNames(), ["save-qa"]);
    runtime.store.qaState = { qaEnabled:false };
    waiting[0][1]();
    assert.deepEqual(runtime.eventNames(), ["save-qa"]);
    assert.deepEqual(runtime.store.qaState, { qaEnabled:false });
  });
  // QA switched off: a stored sample does not start.
  qaMenu({}, (runtime) => {
    runtime.store.qaState = { qaEnabled:false, backupInitialized:true, launchScenario:"daily" };
    runtime.document.getElementById("startup-loader").hidden = true;
    runtime.get("setupTimeEnergyQaControls")();
    assert.deepEqual(runtime.events, []);
  });
});

test("WS2 PR7 QA quest bonus is claimed only in QA state and does not mutate the real claim date", () => {
  const qaDay = { qaEnabled:true, dailyBonusScenario:{ date:today, questClaimDate:null } };
  // In the QA sample the quest bonus can be taken, and taking it is written to the QA state only.
  bonusFlow({}, (runtime) => {
    runtime.store.qaState = { ...qaDay };
    runtime.store.questBonusClaimDate = "2026-01-10";
    runtime.get("state").rewardProgress = [friendlyVehicle()];
    assert.equal(runtime.get("questBonusClaimedDate")(), null);
    assert.equal(runtime.get("questBonusAvailable")(), true);
    bonusButton(runtime).click();
    runtime.get("selectDailyBonusVehicle")(0);
    runtime.spies.animateSelectedVehicleCharge.calls[0][2]();
    assert.deepEqual(runtime.store.qaState.dailyBonusScenario, { date:today, questClaimDate:today });
    assert.equal(runtime.store.questBonusClaimDate, "2026-01-10", "the real claim date is untouched");
    assert.deepEqual(runtime.events.filter((event) => event[0] === "commit-progress"), []);
    assert.equal(runtime.get("questBonusClaimPendingDate"), null);
    // Now the sample counts as claimed today; the real date still does not decide.
    assert.equal(runtime.get("questBonusClaimedDate")(), today);
    assert.equal(runtime.get("questBonusAvailable")(), false);
  });
  // Outside QA the real claim date decides.
  bonusFlow({}, (runtime) => {
    assert.equal(runtime.get("questBonusClaimedDate")(), null);
    assert.equal(runtime.get("questBonusAvailable")(), true);
    runtime.store.questBonusClaimDate = today;
    assert.equal(runtime.get("questBonusClaimedDate")(), today);
    assert.equal(runtime.get("questBonusAvailable")(), false);
  });
  // QA without the sample: no quest bonus. While a vehicle is being chosen, or a round is open: none either.
  bonusFlow({}, (runtime) => {
    runtime.store.qaState = { qaEnabled:true };
    assert.equal(runtime.get("questBonusAvailable")(), false);
    runtime.store.qaState = {};
    assert.equal(runtime.get("questBonusAvailable")(), true);
    runtime.set("questBonusSelecting", true);
    assert.equal(runtime.get("questBonusAvailable")(), false);
    runtime.set("questBonusSelecting", false);
    runtime.get("state").rewardProgress = [];
    runtime.get("beginRoundTransaction")();
    assert.equal(runtime.get("questBonusAvailable")(), false);
  });
  // A QA save outside the sample writes no claim into the QA state.
  bonusFlow({}, (runtime) => {
    runtime.store.qaState = { qaEnabled:true };
    runtime.get("state").rewardProgress = [friendlyVehicle()];
    runtime.set("questBonusClaimPendingDate", today);
    runtime.get("saveRewardProgress")();
    assert.equal("dailyBonusScenario" in runtime.store.qaState, false);
    assert.equal(runtime.get("questBonusClaimPendingDate"), null);
    assert.deepEqual(runtime.events.filter((event) => event[0] === "commit-progress"), []);
  });
});

test("WS2 PR7 QA complete-day override never writes production daily mission", () => {
  bonusFlow({ mission:{ date:"2026-01-14", completedCounts:{ normal:1 } }, globals:{ levelSystem:{ levelAt:(total) => 1 + Math.floor(total / 100) } } }, (runtime) => {
    runtime.store.qaState = { qaEnabled:true, dailyBonusScenario:{ date:today, questClaimDate:null } };
    runtime.store.pointTotal = 320;
    assert.deepEqual(plain(runtime.get("dailyMissionState")()), { date:today, completedCounts:{}, questRewardLevel:4 });
    runtime.get("missionOverview")();
    runtime.get("renderModeSelectMission")();
    assert.deepEqual(runtime.store.savedMissions, []);
    assert.deepEqual(runtime.store.mission, { date:"2026-01-14", completedCounts:{ normal:1 } });
    // Without the sample, a day change starts a fresh saved mission as before.
    runtime.store.qaState = {};
    assert.deepEqual(plain(runtime.get("dailyMissionState")()), { date:today, completedCounts:{} });
    assert.deepEqual(runtime.store.savedMissions, [{ date:today, completedCounts:{} }]);
  });
});

test("WS2 PR7 removes stale dark scan overlay before opening the next bonus card grid", async () => {
  const leftovers = ["phonics-reward-scrim", "phonics-scan-showcase"];
  const pending = ["is-phonics-reward-handoff-pending", "is-phonics-winner-selected", "is-phonics-scanning"];
  await bonusFlow({ spies:[...flowSpies.filter((name) => name !== "openPhonicsRewardSelection"), "renderCollectionGrid", "preloadCollectionVehicleArtwork", "preloadFanfareSounds", "startQuestBonusTimer", "showScreen"],
    real:[...chargeParts, ...growthParts, "openPhonicsRewardSelection"],
    spyResult:(name) => name === "preloadCollectionVehicleArtwork" || name === "preloadFanfareSounds" ? resolved() : flowResult(name) }, async (runtime) => {
    // What the previous charge animation left on the collection screen.
    const stage = runtime.document.getElementById("collection-stage");
    const screen = runtime.document.getElementById("collection-screen");
    for (const id of leftovers) { const element = runtime.document.createElement("div"); element.id = id; stage.append(element); }
    screen.classList.add(...pending);
    let seenWhenGridWasDrawn = null;
    const drawGrid = runtime.spies.renderCollectionGrid;
    runtime.context.renderCollectionGrid = (...args) => { seenWhenGridWasDrawn = { leftovers:leftovers.filter((id) => runtime.document.getElementById(id)), pending:pending.filter((name) => screen.classList.contains(name)) }; return drawGrid(...args); };
    await runtime.get("openPhonicsRewardSelection")({ quest:true });
    // The cards come at once, with no "let us look at the collection" step in between.
    assert.equal(runtime.document.querySelector("body").textContent.includes("コレクションを見てみよう"), false);
    assert.deepEqual(plain(drawGrid.calls), [[{ showSessionMarkers:false }]]);
    assert.deepEqual(seenWhenGridWasDrawn, { leftovers:[], pending:[] });
    assert.deepEqual(leftovers.filter((id) => runtime.document.getElementById(id)), []);
    assert.deepEqual(plain(runtime.spies.showScreen.calls), [["collection-screen"]]);
  });
});

// MQ-71: with a home quest still open, the day's claim is saved with a note and the crystal waits.
test("home quests: the crystal waits for an open home quest, and lights at once without one", () => {
  const homeQuest = require("../dist/scripts/home-quest.js"), lab = require("../dist/scripts/fusion-lab.js");
  for (const open of [true, false]) bonusFlow({ spyResult:(name) => name === "playFusionLight" ? () => Promise.resolve(null) : flowResult(name), windowProperties:{ MQFusionLab:lab } }, (runtime) => {
    runtime.store.getFusionLab = () => ({ invited:true, lights:0, lastLightDate:null });
    const registered = homeQuest.saveQuest({ on:true, quests:[] }, { title:"はみがき" }, today, "q1").state;
    runtime.store.getHomeQuests = () => open ? registered : homeQuest.report(registered, "q1", today, 1).state;
    runtime.get("state").rewardProgress = [friendlyVehicle()];
    bonusButton(runtime).click();
    runtime.get("selectDailyBonusVehicle")(0);
    runtime.spies.animateSelectedVehicleCharge.calls[0][2]();
    const [, , saved] = runtime.events.find((event) => event[0] === "commit-progress");
    assert.equal(saved.questBonusClaimDate, today);
    assert.equal(Boolean(saved.fusionLab), !open);
    assert.equal(Boolean(saved.homeQuests?.days[today]?.lab), open);
  });
});
