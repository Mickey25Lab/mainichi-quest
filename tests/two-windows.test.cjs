const test = require("node:test");
const assert = require("node:assert/strict");
const { loadRewardFlow, metVehicle, friendVehicle, medalVehicle, plain } = require("./reward-flow-helper.cjs");
const { loadGarage } = require("./garage-helper.cjs");
const { onlyThese } = require("./quest-flow-helper.cjs");
const { createProfileStorage } = require("../dist/scripts/profile-storage.js");
const { createPlayerDelete } = require("../dist/scripts/player-delete.js");

// MQ-186: the app is open in two windows of one device. Both run the real app
// (tests/reward-flow-helper.cjs) on the real profile store, and share what is
// saved. The other window plays while this one waits with what it has read
// before. No window is told anything: a sleeping iPad tab gets no event either.
// With real browser windows and events: tests/two-windows-browser.cjs.

const garage = (changes = {}) => Object.fromEntries(Array.from({ length:23 }, (_, index) => [index, changes[index] || friendVehicle(3)]));
const garageList = (changes) => Object.values(garage(changes));
const eggVehicle = (energy) => ({ ...medalVehicle(energy), egg:true });
const entries = ["beginDailyMissionAttempt", "openQuitConfirmation", "confirmQuitToModeSelect", "unsavedRound", "savedProgress", "openPhonicsRewardSelection", "applyPhonicsRewardGrowth",
  "openTimeEnergyAllocation", "applyTimeEnergyCharge", "updateTimeEnergyClock", "useCapsuleOnVehicle", "windowStaysOpen", "followOtherWindows", "followOtherWindowSave", "startupScreenActive", "gameInitialized", "modeSelectButtonsMarkup"];
const spies = ["finishCapsuleSelectionUi", "updateCapsuleHeader", "prepareLevelCelebration", "openPendingLevelCelebration", "updateActiveProfileUi", "refreshTopLevel", "updateTopCollectionButton"];

let otherIds = 0;
// The other window opens the app on what is saved now, does its part, and leaves its saves behind.
async function otherWindow(flow, play) {
  const texts = await loadRewardFlow({ entries, spies, storage:flow.storedTexts(), globals:() => ({ crypto:{ randomUUID:() => `other-${++otherIds}` } }) }, async (other) => { await play(other); return other.storedTexts(); });
  flow.storage.clear();
  Object.entries(texts).forEach(([key, value]) => flow.storage.set(key, value));
}
// This window: the app is open and has read the child's progress.
const openWindow = (saved, body) => loadRewardFlow({ entries, spies, saved, startup:["modeSelectButtonsMarkup"] }, async (flow) => {
  flow.store.bindActiveProfile();
  flow.get("gameInitialized = true");
  flow.el("startup-loader").hidden = true;
  return body(flow);
});
const onScreen = (flow, id) => flow.passUntil(() => flow.active().join() === id, 12000, id);
const toModeSelect = async (flow) => { flow.get("endToModeSelect")(); await onScreen(flow, "mode-select-screen"); };
const quit = async (flow) => { flow.get("openQuitConfirmation")(); flow.get("confirmQuitToModeSelect")(); await onScreen(flow, "mode-select-screen"); };
const playRound = async (flow, vehicle, { questions = 1, movies = 0, midway = async () => {} } = {}) => {
  flow.get("beginDailyMissionAttempt")("normal");
  await flow.round({ vehicle, questions });
  for (let question = 1; question <= questions; question += 1) {
    await flow.passUntil(flow.ready, 20000, "a question");
    flow.answer();
    if (question === 1) await midway();
    await flow.pass(100);
  }
  for (let shown = 0; shown < movies; shown += 1) { await flow.passUntil(() => flow.movies.length > shown, 9000, "the movie"); flow.movies[shown].end(); }
  await onScreen(flow, "result-screen");
};
const quests = (flow, targets, freePlayEnabled = true) => flow.store.setProfileLearningSettings(flow.store.getActiveProfileId(), { ...onlyThese(targets), freePlayEnabled });
const energies = (flow, ...indexes) => indexes.map((index) => flow.onDisk().progress[index].energy);
const pointsOf = (flow) => flow.onDisk().progress.reduce((sum, entry) => sum + flow.store.calculateVehiclePointValue(entry), 0);
const profiles = (flow) => JSON.parse(flow.storage.get("warizan-robot:profiles-v1")).profiles;
const expectReports = (flow, pattern) => { assert.ok(flow.errors.length); flow.errors.forEach((line) => assert.match(line, pattern)); flow.errors.length = 0; };

test("a store bound to its player keeps saving for that player, whoever is chosen elsewhere", () => {
  const texts = new Map();
  const device = { getItem:(key) => texts.has(key) ? texts.get(key) : null, setItem:(key, value) => texts.set(key, value), removeItem:(key) => texts.delete(key), get length() { return texts.size; }, key:(index) => [...texts.keys()][index] };
  const here = createProfileStorage(device), elsewhere = createProfileStorage(device);
  const x = here.createProfile("X").profileId;
  assert.equal(here.isBoundProfileSelected(), true, "not bound yet");
  assert.equal(here.bindActiveProfile(), x);
  assert.equal(here.isBoundProfileSelected(), true);
  const y = elsewhere.createProfile("Y").profileId;
  elsewhere.setRewardProgress([metVehicle(1)]);
  const saved = (id) => JSON.stringify(JSON.parse(texts.get(here.keys.profiles)).profiles.find((entry) => entry.profileId === id));
  const other = saved(y);
  assert.deepEqual([here.isBoundProfileSelected(), here.getActiveProfileId(), here.ensureActiveProfile(), here.getActiveProfile().displayName], [false, x, x, "X"]);
  here.setRewardProgress([friendVehicle(3, 10)]);
  here.commitRewardProgressWithPoints([friendVehicle(3, 12)]);
  here.creditTimeEnergy(3, "event");
  here.setBestTime(1000);
  here.setActiveQaState({ qaEnabled:true });
  assert.equal(saved(y), other, "nothing of Y changes");
  assert.deepEqual(Object.keys(JSON.parse(texts.get(here.keys.qaState))), [x]);
  here.setActiveQaState({});
  assert.equal(elsewhere.getActiveProfileId(), y, "the choice of the device is left alone");
  assert.equal(JSON.parse(saved(x)).progress.rewardProgressPhase1[0].energy, 12);
  // Choosing a player here is for the page that opens next.
  here.setActiveProfile(x);
  assert.equal(here.isBoundProfileSelected(), true);
  here.setActiveProfile(y);
  assert.equal(here.getActiveProfileId(), x);
  // X is deleted elsewhere: nothing is saved for anyone, and X does not come back.
  return createPlayerDelete({ storage:device }).remove({ profileId:x, typedName:"X" }).then(({ status }) => {
    assert.equal(status, "deleted");
    const left = JSON.stringify([...texts]);
    assert.deepEqual([here.getActiveProfileId(), here.ensureActiveProfile(), here.getActiveProfile(), here.isBoundProfileSelected()], [null, null, null, false]);
    for (const save of [() => here.setRewardProgress([metVehicle()]), () => here.commitRewardProgressWithPoints([metVehicle()]), () => here.setBestTime(1), () => here.creditTimeEnergy(1, "late"), () => here.setActiveQaState({ qaEnabled:true })]) assert.throws(save, /missing|not found/);
    assert.equal(JSON.stringify([...texts]), left);
    assert.equal(here.bindActiveProfile(), y, "opened again, the page is for the player who is left");
  });
});

test("another player is chosen elsewhere: rounds here are saved for the child on this screen, never for the other", async () => {
  await openWindow(garage(), async (flow) => {
    const x = flow.store.getActiveProfileId();
    const elsewhere = createProfileStorage(flow.localStorage);
    const y = elsewhere.createProfile("もうひとり").profileId;
    elsewhere.setRewardProgress([metVehicle(1)]);
    const record = (id) => JSON.stringify(profiles(flow).find((entry) => entry.profileId === id));
    const other = record(y);
    await playRound(flow, 0, { midway:async () => { flow.get("followOtherWindows")(); assert.equal(flow.reload.calls.length, 0, "not in a round"); } });
    assert.equal(record(y), other);
    assert.equal(profiles(flow).find((entry) => entry.profileId === x).progress.rewardProgressPhase1[0].energy, 3);
    assert.equal(flow.reload.calls.length, 0, "not on the result screen");
    await toModeSelect(flow);
    assert.equal(flow.reload.calls.length, 1, "opened again for the chosen player on a calm screen");
    flow.get("followOtherWindows")();
    flow.el("startup-loader").hidden = true;
    assert.equal(flow.get("windowStaysOpen")(), false);
    assert.equal(flow.reload.calls.length, 1, "asked for only once");
    assert.equal(record(y), other);
    assert.equal(elsewhere.getActiveProfileId(), y);
  });
});

test("another player is chosen elsewhere: the next tap on a calm screen opens the page again and starts nothing", async () => {
  const taps = { "start-button":"start-screen", "top-collection-button":"start-screen", "profile-switch-button":"start-screen", "quest-bonus-continue":"mode-select-screen", "mode-select-normal":"mode-select-screen" };
  const wired = ["modeSelectButtonsMarkup", "modeLaunchers", "openModeSelect", "openTopCollection", "openProfileManager", "beginDailyBonusFlow"];
  await loadRewardFlow({ entries:[...entries, ...wired], spies, saved:garage(), startup:wired }, async (flow) => {
    flow.store.bindActiveProfile();
    flow.get("gameInitialized = true");
    flow.el("startup-loader").hidden = true;
    const x = flow.store.getActiveProfileId();
    const elsewhere = createProfileStorage(flow.localStorage), y = elsewhere.createProfile("もうひとり").profileId;
    for (const [button, screen] of Object.entries(taps)) {
      elsewhere.setActiveProfile(x);
      flow.get("reopening = false");
      flow.get("showScreen")(screen);
      elsewhere.setActiveProfile(y);
      const before = flow.reload.calls.length, texts = JSON.stringify(flow.storedTexts());
      flow.el(button).click();
      await flow.pass(100);
      assert.equal(flow.reload.calls.length, before + 1, button);
      assert.deepEqual([flow.active(), flow.el("profile-manager-overlay").hidden, flow.get("roundTransaction"), JSON.stringify(flow.storedTexts()) === texts], [[screen], true, null, true], button);
    }
  });
});

test("the player is deleted elsewhere in the middle of a round: it ends on the result screen, and nobody gets it", async () => {
  // The egg is saved at once in the middle of a round.
  for (const first of [friendVehicle(3), medalVehicle(498)]) await openWindow(garage({ 0:first }), async (flow) => {
    const x = flow.store.getActiveProfileId();
    const elsewhere = createProfileStorage(flow.localStorage);
    const y = elsewhere.createProfile("もうひとり").profileId;
    elsewhere.setRewardProgress([metVehicle(1)]);
    flow.get("beginDailyMissionAttempt")("normal");
    await flow.round({ vehicle:0, questions:1 });
    const device = Object.assign(flow.localStorage, { key:(index) => [...flow.storage.keys()][index] });
    Object.defineProperty(device, "length", { configurable:true, get:() => flow.storage.size });
    assert.equal((await createPlayerDelete({ storage:device }).remove({ profileId:x, typedName:"テスト" })).status, "deleted");
    const left = JSON.stringify(profiles(flow));
    flow.answer();
    if (first.masterMedal) { await flow.passUntil(() => flow.movies.length || flow.active().join() === "result-screen", 20000, "the egg or the result"); flow.movies.at(-1)?.end(); }
    await onScreen(flow, "result-screen");
    assert.equal(JSON.stringify(profiles(flow)), left);
    await toModeSelect(flow);
    assert.equal(flow.reload.calls.length, 1);
    assert.equal(JSON.stringify(profiles(flow)), left);
    assert.equal(elsewhere.getActiveProfileId(), y);
    flow.errors.length = 0; // The round that belongs to nobody any more is reported.
  });
});

test("both windows show the same child: a round here keeps everything won in the other window", async () => {
  await openWindow(garage({ 1:friendVehicle(3, 48), 2:friendVehicle(3, 10) }), async (flow) => {
    const before = flow.onDisk().points;
    await otherWindow(flow, async (other) => { await playRound(other, 1, { movies:1 }); await playRound(other, 2); });
    const between = flow.onDisk();
    assert.deepEqual([between.progress[1], between.progress[2].energy, between.points > before], [friendVehicle(4), 13, true]);
    await playRound(flow, 5);
    const after = flow.onDisk();
    assert.deepEqual([after.progress[1], after.progress[2].energy, after.progress[5].energy], [friendVehicle(4), 13, 3]);
    assert.equal(after.points, between.points + 3, "the points of the other window are not counted twice");
    assert.deepEqual([after.collection[1], after.timeEnergy, after.history.length], [3, 3, 1]);
    await toModeSelect(flow);
    assert.equal(flow.reload.calls.length, 0, "the same child: the page is not opened again");
  });
});

test("the other window saves in the middle of a round here", async (t) => {
  await t.test("another vehicle: both are kept", () => openWindow(garage(), async (flow) => {
    await playRound(flow, 0, { midway:() => otherWindow(flow, (other) => playRound(other, 5)) });
    assert.deepEqual(energies(flow, 0, 5), [3, 3]);
    assert.equal(flow.onDisk().points, pointsOf(flow));
  }));
  await t.test("the same vehicle: what is already saved stays, and nothing is shown as won that is not kept", () => openWindow(garage({ 0:friendVehicle(3, 48) }), async (flow) => {
    flow.get("beginDailyMissionAttempt")("normal");
    await flow.round({ vehicle:0, questions:1 });
    await otherWindow(flow, async (other) => { other.store.commitRewardProgressWithPoints(garageList({ 0:friendVehicle(4, 20) })); });
    const between = flow.onDisk();
    flow.answer();
    await flow.passUntil(() => flow.movies.length === 1, 6000, "the movie"); flow.movies[0].end();
    await onScreen(flow, "result-screen");
    const after = flow.onDisk();
    assert.deepEqual([after.progress[0], after.points, after.history], [friendVehicle(4, 20), between.points, []]);
    assert.deepEqual([plain(flow.state.rewardProgress[0]), flow.state.sessionResultGets.length], [friendVehicle(4, 20), 0]);
    assert.equal(after.timeEnergy, 1, "energy that is added, not replaced, is kept");
    assert.equal(flow.el("result-gets-section").hidden, true);
    assert.equal(flow.el("result-progress-section").hidden, true, "nor the progress of the other window");
  }));
  await t.test("a round that is quit goes back to the newer progress", () => openWindow(garage({ 7:friendVehicle(3, 48) }), async (flow) => {
    await flow.round({ vehicle:0, questions:2 });
    flow.answer();
    await otherWindow(flow, (other) => playRound(other, 5));
    await flow.pass(100); await flow.passUntil(flow.ready, 8000, "the second question");
    await otherWindow(flow, async (other) => { await playRound(other, 7, { movies:1 }); });
    flow.get("takeSavedProgress")();
    await quit(flow);
    assert.deepEqual([energies(flow, 0, 5), flow.state.collection[7]], [[0, 3], 3]);
    await playRound(flow, 6);
    assert.deepEqual(energies(flow, 0, 5, 6), [0, 3, 3]);
  }));
  await t.test("an egg that is saved at once", () => openWindow(garage({ 0:medalVehicle(498) }), async (flow) => {
    await flow.round({ vehicle:0, questions:2 });
    await otherWindow(flow, (other) => playRound(other, 5));
    flow.answer();
    assert.deepEqual([flow.onDisk().progress[0], energies(flow, 5)], [{ ...medalVehicle(0), egg:true }, [3]]);
    await flow.passUntil(() => flow.movies.length === 1 || flow.ready(), 20000, "the next step");
    flow.movies[0]?.end();
    await flow.passUntil(flow.ready, 20000, "the second question");
    // The egg grows later in the same round.
    flow.state.rewardProgress[0].energy = 6;
    flow.answer();
    await onScreen(flow, "result-screen");
    assert.deepEqual([flow.onDisk().progress[0], energies(flow, 5)], [{ ...medalVehicle(6), egg:true }, [3]]);
  }));
});

test("a round that could not be saved is saved later on top of what the other window saved", async () => {
  await openWindow(garage({ 1:eggVehicle(50), 2:eggVehicle(50) }), async (flow) => {
    flow.get("beginDailyMissionAttempt")("normal");
    await flow.round({ vehicle:0, questions:1 });
    flow.fail("commitRewardProgressWithPoints");
    flow.answer();
    await onScreen(flow, "result-screen");
    // The other window sets an egg in the incubator, and plays.
    const incubator = { unlocked:1, announced:1, seen:{}, targets:[2, null, null] };
    await otherWindow(flow, async (other) => { other.store.setIncubator(incubator); await playRound(other, 5); });
    flow.heal();
    await toModeSelect(flow);
    assert.deepEqual(energies(flow, 0, 5), [3, 3]);
    assert.equal(flow.get("unsavedRound"), null);
    assert.deepEqual(flow.store.getIncubator().targets, [2, null, null], "the egg chosen there stays in the incubator");
    assert.equal(flow.onDisk().points, pointsOf(flow));
    expectReports(flow, /could not be saved/);
  });
});

test("a round that is quit while an earlier one waits to be saved leaves the incubator as the other window set it", async () => {
  await openWindow(garage({ 1:eggVehicle(50), 2:eggVehicle(50) }), async (flow) => {
    flow.fail("commitRewardProgressWithPoints");
    await playRound(flow, 0);
    await flow.round({ vehicle:6, questions:2 });
    assert.notEqual(flow.get("roundTransaction").incubatorPending, null);
    await otherWindow(flow, async (other) => { other.store.setIncubator({ unlocked:1, announced:1, seen:{}, targets:[2, null, null] }); await playRound(other, 5); });
    flow.get("takeSavedProgress")();
    flow.heal();
    await quit(flow);
    assert.deepEqual([energies(flow, 0, 5, 6), flow.store.getIncubator().targets], [[3, 3, 0], [2, null, null]]);
    expectReports(flow, /could not be saved/);
  });
});

test("progress that could not be read when the app opened is not replaced by an empty one", async () => {
  await openWindow(garage(), async (flow) => {
    const { getRewardProgress } = flow.store;
    flow.store.getRewardProgress = () => { throw new Error("storage unavailable"); };
    flow.get("loadRewardProgress")();
    flow.store.getRewardProgress = getRewardProgress;
    await playRound(flow, 5);
    assert.deepEqual([energies(flow, 5), flow.onDisk().progress.every((entry) => entry.friendly)], [[3], true]);
  });
});

test("a round that still cannot be saved keeps this window open", async () => {
  await openWindow(garage(), async (flow) => {
    await flow.round({ vehicle:0, questions:1 });
    flow.fail("commitRewardProgressWithPoints");
    flow.answer();
    await onScreen(flow, "result-screen");
    const x = flow.store.getActiveProfileId();
    createProfileStorage(flow.localStorage).createProfile("もうひとり");
    await toModeSelect(flow);
    assert.equal(flow.reload.calls.length, 0, "opening again would lose the round");
    flow.heal();
    flow.get("endToModeSelect")();
    await flow.passUntil(() => flow.reload.calls.length === 1, 2000, "the page is opened again");
    assert.equal(profiles(flow).find((entry) => entry.profileId === x).progress.rewardProgressPhase1[0].energy, 3);
    expectReports(flow, /could not be saved/);
  });
});

test("the time bonus is taken once, on top of the newer progress, and a bonus used elsewhere does not hold the child up", async () => {
  const open = async (flow) => { flow.get("dailyBonusFlow = true"); void flow.get("openTimeEnergyAllocation")(); await onScreen(flow, "collection-screen"); await flow.pass(100); };
  // The other window played before the bonus is opened here: it works at the first try.
  await openWindow(garage(), async (flow) => {
    flow.store.creditTimeEnergy(8, "earlier");
    await otherWindow(flow, (other) => playRound(other, 5));
    await open(flow);
    assert.equal(flow.get("applyTimeEnergyCharge")(0), true);
    assert.deepEqual([energies(flow, 0, 5), flow.onDisk().timeEnergy], [[9, 3], 0]);
    assert.equal(flow.onDisk().points, pointsOf(flow));
  });
  // The other window plays, or takes the bonus, while this one is choosing.
  await openWindow(garage(), async (flow) => {
    flow.store.creditTimeEnergy(8, "earlier");
    await open(flow);
    await otherWindow(flow, async (other) => { other.store.commitRewardProgressWithPoints(garageList({ 5:friendVehicle(3, 3) })); });
    assert.equal(flow.get("applyTimeEnergyCharge")(0), true);
    assert.deepEqual([energies(flow, 0, 5), flow.onDisk().timeEnergy], [[8, 3], 0]);
  });
  for (const next of ["applyTimeEnergyCharge", "updateTimeEnergyClock"]) await openWindow(garage(), async (flow) => {
    flow.store.creditTimeEnergy(8, "earlier");
    await open(flow);
    await otherWindow(flow, async (other) => { await open(other); assert.equal(other.get("applyTimeEnergyCharge")(5), true); });
    // Once a vehicle is chosen, the clock no longer runs behind the charging scene.
    if (next === "applyTimeEnergyCharge") flow.get("timeEnergyScanRunning = true; clearTimeEnergyTimer()");
    flow.get(next)(0);
    await onScreen(flow, "mode-select-screen");
    assert.deepEqual([flow.get("dailyBonusFlow"), flow.get("timeEnergySelecting"), energies(flow, 0, 5), flow.onDisk().timeEnergy], [false, false, [0, 8], 0]);
  });
});

test("the quest bonus is taken once a day, and one taken elsewhere does not hold the child up", async () => {
  const choose = async (flow) => {
    flow.get("questBonusSelectionDate = japanDateKey(); questBonusSelectionProfileId = profileStore.getActiveProfileId(); questBonusSelecting = true; dailyBonusFlow = true");
    void flow.get("openPhonicsRewardSelection")({ quest:true });
    await onScreen(flow, "collection-screen");
  };
  await openWindow(garage(), async (flow) => {
    await choose(flow);
    await otherWindow(flow, async (other) => { await choose(other); other.get("applyPhonicsRewardGrowth")(5); });
    const taken = flow.onDisk();
    assert.ok(taken.progress[5].energy > 0);
    flow.get("applyPhonicsRewardGrowth")(0);
    await onScreen(flow, "mode-select-screen");
    assert.deepEqual(flow.onDisk(), taken);
    assert.deepEqual([flow.get("dailyBonusFlow"), flow.get("questBonusSelecting"), flow.get("rewardCardsLocked()")], [false, false, false]);
  });
});

test("a lesson reward and a capsule are added to the newer progress", async () => {
  await openWindow(garage(), async (flow) => {
    await otherWindow(flow, (other) => playRound(other, 0));
    void flow.get("openPhonicsRewardSelection")();
    await onScreen(flow, "collection-screen");
    flow.get("applyPhonicsRewardGrowth")(0);
    assert.deepEqual(energies(flow, 0), [18]);
    flow.store.awardEnergyCapsulesThroughLevel(1); flow.store.awardEnergyCapsulesThroughLevel(2);
    await otherWindow(flow, (other) => playRound(other, 0));
    flow.get("capsuleSelecting = true");
    flow.get("useCapsuleOnVehicle")(0);
    // 21 so far, and a capsule gives this player, who is on level 5, 5 x 5 (MQ-170).
    assert.deepEqual([energies(flow, 0), flow.store.getEnergyCapsuleCount()], [[46], 0]);
    assert.equal(flow.onDisk().points, pointsOf(flow));
  });
  // The other window plays with the same vehicle while the child is choosing here.
  await openWindow(garage(), async (flow) => {
    void flow.get("openPhonicsRewardSelection")();
    await onScreen(flow, "collection-screen");
    await otherWindow(flow, (other) => playRound(other, 0));
    flow.get("applyPhonicsRewardGrowth")(0);
    assert.deepEqual(energies(flow, 0), [18]);
  });
  // A child whose first vehicle was found in the other window does not get the starting one.
  await openWindow({}, async (flow) => {
    await otherWindow(flow, async (other) => { await playRound(other, 7, { movies:1 }); });
    assert.equal(flow.onDisk().progress[7].discovered, true);
    void flow.get("openPhonicsRewardSelection")();
    await onScreen(flow, "collection-screen");
    assert.deepEqual([flow.onDisk().progress[0].discovered, flow.onDisk().progress[7].discovered], [false, true]);
  });
});

test("the garage opens with what the other window won", async () => {
  await loadGarage({ saved:garage({ 5:friendVehicle(3, 48) }), closed:true }, async (flow) => {
    await otherWindow(flow, (other) => playRound(other, 5, { movies:1 }));
    await flow.enter();
    // The medals are counted from state.collection.
    assert.deepEqual([flow.card(5).dataset.stage, flow.state.collection[5]], ["4", 3]);
  });
});

test("QA progress in one window never becomes real progress or points", async () => {
  await openWindow(garage(), async (flow) => {
    const real = flow.onDisk();
    // This window shows a QA sample that only it knows.
    const store = createProfileStorage(flow.localStorage);
    store.setActiveQaState({ qaEnabled:true, backupInitialized:true, progressBackup:store.getProgressSnapshot(), timeEnergyRewardProgress:garageList({ 3:friendVehicle(5, 100) }) });
    flow.get("loadRewardProgress")();
    flow.state.rewardProgress[4] = eggVehicle(199);
    // A sample need not be written the way the app writes progress: the time bonus is charged all the same.
    const { discovered, friendship, friendly, stage, energy, masterMedal } = friendVehicle(3);
    const sample = garageList().map(() => ({ masterMedal, energy, stage, friendly, friendship, discovered }));
    store.setActiveQaState({ ...store.getActiveQaState(), timeEnergyRewardProgress:sample });
    flow.state.rewardProgress = plain(sample);
    store.creditTimeEnergy(8, "sample");
    void flow.get("openTimeEnergyAllocation")();
    await onScreen(flow, "collection-screen");
    assert.equal(flow.get("applyTimeEnergyCharge")(3), true);
    await toModeSelect(flow);
    flow.state.rewardProgress[4] = eggVehicle(199);
    // QA is switched off in the other window, before a round and in the middle of one.
    store.setActiveQaState({});
    await playRound(flow, 0);
    assert.deepEqual(flow.onDisk().progress.slice(1), real.progress.slice(1));
    assert.equal(flow.onDisk().points, real.points + 3);
    const saved = flow.onDisk();
    await playRound(flow, 0, { midway:async () => { store.setActiveQaState({ qaEnabled:true, timeEnergyRewardProgress:garageList({ 3:friendVehicle(5, 100) }) }); } });
    assert.deepEqual(flow.onDisk().progress, saved.progress);
    assert.equal(store.getActiveQaState().timeEnergyRewardProgress[0].energy, 0);
    expectReports(flow, /could not be saved/);
  });
});

test("with one window the saved progress is never taken again and the page is never opened again", async () => {
  await openWindow(garage({ 0:friendVehicle(3, 48), 1:eggVehicle(199) }), async (flow) => {
    const steps = [
      () => playRound(flow, 0, { movies:1 }), () => toModeSelect(flow), () => playRound(flow, 5),
      async () => { flow.store.creditTimeEnergy(8, "earlier"); flow.get("dailyBonusFlow = true"); void flow.get("openTimeEnergyAllocation")(); await onScreen(flow, "collection-screen"); await flow.pass(100); flow.get("applyTimeEnergyCharge")(6); },
      () => toModeSelect(flow),
      async () => { flow.get("capsuleSelecting = true"); flow.store.awardEnergyCapsulesThroughLevel(1); flow.store.awardEnergyCapsulesThroughLevel(2); flow.get("useCapsuleOnVehicle")(7); await flow.pass(3000); },
      () => toModeSelect(flow),
      async () => { quests(flow, { normal:3 }); }
    ];
    for (const step of steps) {
      await step();
      // The saved texts this window remembers are those on the device.
      const known = plain(flow.get("savedProgress"));
      flow.context.__saved = JSON.stringify(flow.onDisk().progress);
      assert.deepEqual(known.vehicles, plain(flow.get("progressTexts(JSON.parse(__saved))")));
      assert.equal(flow.get("takeSavedProgress")(), false);
      flow.get("followOtherWindows")();
      assert.equal(flow.reload.calls.length, 0);
    }
  });
});

test("coming back on a calm screen shows what the other window saved, without opening the page again", async () => {
  await openWindow(garage(), async (flow) => {
    await toModeSelect(flow);
    quests(flow, { normal:3 });
    await otherWindow(flow, async (other) => { other.store.bindActiveProfile(); await playRound(other, 5); });
    const count = () => flow.el("mode-select-normal").querySelector(".mode-select-remaining-number")?.textContent;
    flow.document.hidden = true;
    flow.get("followOtherWindows")();
    assert.equal(flow.state.rewardProgress[5].energy, 0, "nothing while nobody is looking");
    flow.document.hidden = false;
    flow.get("followOtherWindows")();
    assert.deepEqual([flow.state.rewardProgress[5].energy, count(), flow.reload.calls.length], [3, "2", 0]);
    // In a round the memory is left alone until the round is saved.
    await flow.round({ vehicle:0, questions:1 });
    await otherWindow(flow, (other) => playRound(other, 6));
    flow.get("followOtherWindows")();
    assert.equal(flow.state.rewardProgress[6].energy, 0);
    flow.answer();
    await onScreen(flow, "result-screen");
    assert.deepEqual(energies(flow, 0, 5, 6), [3, 3, 3]);
  });
});

test("a window told of another window's save shows it and writes nothing back (MQ-211)", async () => {
  await openWindow(garage(), async (flow) => {
    await toModeSelect(flow);
    quests(flow, { normal:3 });
    const count = () => flow.el("mode-select-normal").querySelector(".mode-select-remaining-number")?.textContent;
    const key = "warizan-robot:profiles-v1";
    // today … the day's record already exists; otherwise this is the first round of a new day.
    for (const [vehicle, today, shown] of [[5, true, "2"], [6, false, "2"]]) {
      if (!today) flow.store.setDailyMission({ date:"2020-01-01", completedCounts:{ normal:3 } });
      const before = JSON.parse(flow.storage.get(key));
      await otherWindow(flow, async (other) => { other.store.bindActiveProfile(); await playRound(other, vehicle); });
      const finished = flow.storage.get(key);
      // The other window has saved the reward, but not yet today's count.
      const halfway = JSON.parse(finished);
      halfway.profiles[0].progress.dailyMission = before.profiles[0].progress.dailyMission;
      flow.storage.set(key, JSON.stringify(halfway));
      flow.get("followOtherWindowSave")();
      assert.equal(flow.storage.get(key), JSON.stringify(halfway), "nothing is written back");
      assert.equal(flow.state.rewardProgress[vehicle].energy, 3, "the new record is shown");
      flow.storage.set(key, finished);
      flow.get("followOtherWindowSave")();
      assert.equal(flow.storage.get(key), finished);
      assert.equal(count(), shown);
    }
    // The vehicle drawn meanwhile is not forgotten: it is saved with the next round.
    const drawn = flow.state.preparedInitialVehicleIndex;
    await playRound(flow, drawn);
    assert.ok(flow.store.getRecentVehicles().includes(drawn));
    assert.equal(flow.state.showingOtherWindowSave, false);
  });
});

test("parent settings: only what was changed here is saved, and a deleted player is passed over", async () => {
  await loadRewardFlow({ entries:[...entries, "saveParentSettings", "initializeParentSettingsDrafts", "parentDraftForProfile"], spies:[...spies, "closeParentSettings"], saved:garage() }, async (flow) => {
    const x = flow.store.getActiveProfileId();
    const elsewhere = createProfileStorage(flow.localStorage);
    const y = elsewhere.createProfile("ふたりめ").profileId, z = elsewhere.createProfile("さんにんめ").profileId;
    const settings = (id) => profiles(flow).find((entry) => entry.profileId === id);
    flow.get("initializeParentSettingsDrafts")();
    // Elsewhere: the settings of X change, and Y is deleted.
    elsewhere.setProfileLearningSettings(x, { dailyTargetCounts:{ normal:4 }, freePlayEnabled:true });
    flow.localStorage.setItem(elsewhere.keys.profiles, JSON.stringify({ schemaVersion:1, profiles:profiles(flow).filter((entry) => entry.profileId !== y) }));
    flow.get("parentDraftForProfile")(y).freePlayEnabled = true;
    flow.get("parentDraftForProfile")(z).freePlayEnabled = true;
    flow.get("saveParentSettings")();
    assert.deepEqual([settings(x).dailyTargetCounts.normal, settings(x).freePlayEnabled, settings(z).freePlayEnabled, settings(y)], [4, true, true, undefined]);
  });
});

test("closing a level-up does not put back a lower level than the other window has shown", async () => {
  await loadRewardFlow({ entries:[...entries, "closeLevelCelebration", "pendingLevelCelebration"], spies, globals:() => ({ levelUpCelebration:{ close() {} } }), saved:garage() }, async (flow) => {
    const close = (current) => { flow.get(`pendingLevelCelebration = { previous:1, current:${current}, points:0 }`); flow.get("closeLevelCelebration")(); return flow.store.getLevelAcknowledged(); };
    assert.equal(close(3), 3);
    createProfileStorage(flow.localStorage).setLevelAcknowledged(5);
    assert.equal(close(4), 5);
    assert.equal(close(6), 6);
  });
});
