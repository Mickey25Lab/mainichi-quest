const test = require("node:test");
const assert = require("node:assert/strict");
const { runApp, plain } = require("./app-runtime-helper.cjs");
const { loadFlowRuntime } = require("./quest-flow-helper.cjs");

// MQ-155: the round transaction is the real code from dist/app.js, taken by
// name (not cut out between two lines of text). Saving goes to a stand-in store.
const transactionParts = ["roundTransaction", "roundIsStillTheirs", "discardRoundTransaction", "beginRoundTransaction", "commitRoundTransaction", "saveRewardProgress", "unsavedRound", "noteProgressSaved"];

function createHarness(persisted = { progress: [{ energy: 10 }], collection: [2], recent: ["a"], history: [] }) {
  let harness = null;
  const app = runApp({ take:transactionParts, page:false, globals:() => {
    const data = structuredClone(persisted);
    let activeProfile = "child-one";
    const calls = [];
    const credited = new Set();
    data.timeBalance ??= 0;
    const store = {
      getActiveProfileId: () => activeProfile,
      setRewardProgress: (value) => { calls.push("qa-save"); data.progress = structuredClone(plain(value)); },
      commitRewardProgressWithPoints: (value) => { calls.push("commit-points"); data.progress = structuredClone(plain(value)); },
      appendAcquisitionHistory: (value) => { calls.push("history"); data.history.push(structuredClone(plain(value))); },
      creditTimeEnergy: (amount, id) => { if (credited.has(id)) return false; credited.add(id); data.timeBalance += amount; calls.push("time-credit"); return true; }
    };
    const state = { rewardProgress: structuredClone(data.progress), collection: [...data.collection], recentVehicleHistory: [...data.recent] };
    harness = { data, calls, switchProfile(id) { activeProfile = id; } };
    return {
      profileStore: store,
      state,
      capsuleSpendPending: false,
      incubatorPending: null,
      questBonusClaimPendingDate: null, homeQuestGiftPending: null,
      fusionLightToShow: null,
      applyIncubatorSession: () => [],
      markIncubatorTrigger: () => {},
      takeSavedProgress: () => false, noteSavedProgress: () => {}, // Two windows: tests/two-windows.test.cjs.
      qaProgressModeEnabled: () => false,
      saveCollectionProgress() {
        app.get("saveRewardProgress()");
        data.collection = structuredClone(plain(state.collection));
        calls.push("collection");
      },
      saveRecentVehicles() { data.recent = structuredClone(plain(state.recentVehicleHistory)); calls.push("recent"); },
      console
    };
  } });
  return { ...harness, context:app.context, execute(code) { return app.get(code); } };
}

test("incomplete rounds never write points, progress, collection or acquisitions", () => {
  const h = createHarness();
  h.execute("beginRoundTransaction(); state.rewardProgress[0].energy = 90; state.collection[0] = 4; state.recentVehicleHistory.push('b'); roundTransaction.acquisitionHistory.push({ vehicleId: 'b' }); saveRewardProgress()");
  assert.equal(h.data.progress[0].energy, 10);
  assert.deepEqual(h.data.collection, [2]);
  assert.deepEqual(h.data.history, []);
  assert.deepEqual(h.calls, []);
  h.execute("discardRoundTransaction()");
  assert.equal(h.context.state.rewardProgress[0].energy, 10);
  assert.equal(h.context.state.collection[0], 2);
  assert.deepEqual(Array.from(h.context.state.recentVehicleHistory), ["a"]);
});

test("finishing a round commits its rewards once and then records acquisitions", () => {
  const h = createHarness();
  h.execute("beginRoundTransaction(); state.rewardProgress[0].energy = 90; state.collection[0] = 4; roundTransaction.acquisitionHistory.push({ vehicleId: 'b' }); saveRewardProgress(); commitRoundTransaction(); commitRoundTransaction()");
  assert.equal(h.data.progress[0].energy, 90);
  assert.deepEqual(h.data.collection, [4]);
  assert.deepEqual(h.data.history, [{ vehicleId: "b" }]);
  assert.deepEqual(h.calls, ["commit-points", "collection", "recent", "history"]);
});

test("reload leaves only previously committed state", () => {
  const h = createHarness();
  h.execute("beginRoundTransaction(); state.rewardProgress[0].energy = 90; saveRewardProgress()");
  const next = createHarness(h.data);
  assert.equal(next.context.state.rewardProgress[0].energy, 10);
});

test("a profile change cannot commit another child's pending rewards", () => {
  const h = createHarness();
  h.execute("beginRoundTransaction(); state.rewardProgress[0].energy = 999");
  h.switchProfile("child-two");
  assert.throws(() => h.execute("commitRoundTransaction()"), /Active profile changed/);
  assert.equal(h.data.progress[0].energy, 10);
  assert.deepEqual(h.calls, []);
});

test("round lifecycle is wired to start, normal completion and quit", () => {
  const vehicle = () => ({ discovered:true, friendship:5, friendly:true, stage:2, energy:10, masterMedal:false });
  const inRound = (runtime) => runtime.get("roundTransaction") !== null;
  const writes = (runtime) => runtime.eventNames().filter((name) => name.startsWith("save-") || name.startsWith("commit-") || name.startsWith("credit-"));
  // Starting a round opens a transaction that keeps a copy of the saved progress.
  loadFlowRuntime({ real:["beginRound"], globals:{ setGameMode() {} } }, (runtime) => {
    runtime.get("state").rewardProgress = [vehicle()];
    assert.equal(inRound(runtime), false);
    runtime.get("beginRound")("normal");
    assert.equal(inRound(runtime), true);
    assert.deepEqual(plain(runtime.get("roundTransaction").rewardProgress), [vehicle()]);
    assert.deepEqual(writes(runtime), []);
  });
  // Finishing the round commits it first, and only then counts the quest.
  loadFlowRuntime({ real:["finishRound"], spies:["commitRoundTransaction", "completeDailyMissionRound", "playIncubatorAchievements"], spyResult:(name) => name === "commitRoundTransaction" ? () => ["incubator-reward"] : undefined }, (runtime) => {
    runtime.get("state").mode = "counting2";
    runtime.get("finishRound")();
    assert.deepEqual(runtime.eventNames().slice(0, 2), ["commitRoundTransaction", "completeDailyMissionRound"]);
    assert.deepEqual(runtime.spies.completeDailyMissionRound.calls, [["counting2"]]);
    assert.deepEqual(plain(runtime.spies.playIncubatorAchievements.calls[0][0]), ["incubator-reward"]);
  });
  // With the real transaction: the round's rewards are written when it is finished.
  loadFlowRuntime({ real:["beginRound", "finishRound", "saveCollectionProgress", "saveRewardProgress", "syncCollectionFromRewardProgress", "saveCollection", "saveRecentVehicles", "collectionStageForProgress"],
    spies:["completeDailyMissionRound", "playIncubatorAchievements", "applyIncubatorSession", "markIncubatorTrigger"], spyResult:(name) => name === "applyIncubatorSession" ? () => [] : undefined, globals:{ setGameMode() {} } }, (runtime) => {
    runtime.get("state").rewardProgress = [vehicle()];
    runtime.get("beginRound")("normal");
    runtime.get("state").rewardProgress[0].energy = 25;
    runtime.get("finishRound")();
    assert.equal(inRound(runtime), false);
    const commits = runtime.events.filter((event) => event[0] === "commit-progress");
    assert.equal(commits.length, 1);
    assert.equal(commits[0][1][0].energy, 25);
    assert.ok(runtime.eventNames().indexOf("commit-progress") < runtime.eventNames().indexOf("completeDailyMissionRound"));
  });
  // Quitting to mode select drops the quest attempt and the round, restoring what was saved, and writes nothing.
  loadFlowRuntime({ real:["endToModeSelect"], spies:["showFixedScreenWhenReady"] }, (runtime) => {
    runtime.get("state").rewardProgress = [vehicle()];
    runtime.get("state").collection = [2];
    runtime.get("beginDailyMissionAttempt")("normal");
    runtime.get("beginRoundTransaction")();
    runtime.get("state").rewardProgress[0].energy = 99;
    runtime.get("state").collection[0] = 5;
    runtime.get("endToModeSelect")();
    assert.equal(runtime.get("activeMissionAttempt"), null);
    assert.equal(inRound(runtime), false);
    assert.deepEqual(plain(runtime.get("state").rewardProgress), [vehicle()]);
    assert.deepEqual(plain(runtime.get("state").collection), [2]);
    assert.deepEqual(writes(runtime).filter((name) => name !== "save-mission"), []);
    assert.equal(runtime.spies.showFixedScreenWhenReady.calls[0][0], "mode-select-screen");
  });
  // While a round is open, the collection and the recent vehicles are not saved; outside a round they are.
  loadFlowRuntime({ real:["saveCollection", "saveRecentVehicles"] }, (runtime) => {
    runtime.get("state").rewardProgress = [vehicle()];
    runtime.get("state").collection = [3];
    runtime.get("state").recentVehicleHistory = [7];
    runtime.get("beginRoundTransaction")();
    runtime.get("saveCollection")();
    runtime.get("saveRecentVehicles")();
    assert.deepEqual(writes(runtime), []);
    runtime.get("discardRoundTransaction")();
    runtime.get("saveCollection")();
    runtime.get("saveRecentVehicles")();
    assert.deepEqual(runtime.events.filter((event) => event[0].startsWith("save-")), [["save-collection", [3]], ["save-recent", [7]]]);
  });
  // A vehicle won during a round is held in the round and reaches the history only when it is committed.
  loadFlowRuntime({ real:["recordCommittedAcquisition", "vehicles", "currentStageForVehicle", "vehicleProgress", "emptyVehicleProgress"],
    spies:["saveCollectionProgress", "saveRecentVehicles", "applyIncubatorSession", "markIncubatorTrigger"], spyResult:(name) => name === "applyIncubatorSession" ? () => [] : undefined }, (runtime) => {
    runtime.get("state").rewardProgress = [vehicle()];
    runtime.get("state").mode = "normal";
    const won = { vehicleIndex:0, acquisitionType:"robot", source:"normal", definition:{ displayForm:"robot" } };
    const record = { vehicleId:runtime.get("vehicles")[0].stem, mode:"normal", source:"normal", acquisitionType:"robot", displayForm:"robot" };
    runtime.get("beginRoundTransaction")();
    runtime.get("recordCommittedAcquisition")(won);
    assert.deepEqual(writes(runtime), []);
    assert.equal(runtime.get("roundTransaction").acquisitionHistory.length, 1);
    runtime.get("commitRoundTransaction")();
    const saved = runtime.events.filter((event) => event[0] === "save-acquisition");
    assert.equal(saved.length, 1);
    assert.deepEqual({ ...saved[0][1], displayStage:undefined }, { ...record, displayStage:undefined });
    // Outside a round it goes straight to the history.
    runtime.get("recordCommittedAcquisition")(won);
    assert.equal(runtime.events.filter((event) => event[0] === "save-acquisition").length, 2);
  });
});

test("pink time energy remains provisional until the whole round completes", () => {
  const h = createHarness();
  h.execute("beginRoundTransaction(); roundTransaction.timeEnergyAmount += 3");
  assert.equal(h.data.timeBalance, 0);
  h.execute("discardRoundTransaction()");
  assert.equal(h.data.timeBalance, 0);
  h.execute("beginRoundTransaction(); roundTransaction.timeEnergyAmount += 2; commitRoundTransaction(); commitRoundTransaction()");
  assert.equal(h.data.timeBalance, 2);
  assert.equal(h.calls.filter(x => x === "time-credit").length, 1);
});

test("provisional pink energy stays with original profile and does not survive reload", () => {
  const h = createHarness();
  h.execute("beginRoundTransaction(); roundTransaction.timeEnergyAmount += 9");
  h.switchProfile("child-two");
  assert.throws(() => h.execute("commitRoundTransaction()"), /Active profile changed/);
  assert.equal(h.data.timeBalance, 0);
  const fresh = createHarness(h.data);
  assert.equal(fresh.data.timeBalance, 0);
});

test("failed pink credit retains completed round for a safe retry", () => {
  const h = createHarness();
  h.execute("beginRoundTransaction(); roundTransaction.timeEnergyAmount = 4");
  const credit = h.context.profileStore.creditTimeEnergy;
  h.context.profileStore.creditTimeEnergy = () => { throw new Error("storage unavailable"); };
  assert.throws(() => h.execute("commitRoundTransaction()"), /storage unavailable/);
  assert.equal(h.data.timeBalance, 0);
  assert.equal(h.execute("roundTransaction.timeEnergyAmount"), 4);
  h.context.profileStore.creditTimeEnergy = credit;
  h.execute("commitRoundTransaction(); commitRoundTransaction()");
  assert.equal(h.data.timeBalance, 4);
  assert.equal(h.calls.filter(x => x === "time-credit").length, 1);
});
