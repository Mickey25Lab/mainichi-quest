const test = require("node:test");
const assert = require("node:assert/strict");
const { loadFlowRuntime } = require("./quest-flow-helper.cjs");
const { plain } = require("./app-runtime-helper.cjs");

// MQ-155: the real QA preset from app.js runs against a stand-in store.
const presetParts = ["seedPreviewQaProgressPreset", "vehicles", "collectionDisplayOrder", "emptyVehicleProgress", "normalizeVehicleProgress",
  "energyRequirementsByStage", "requiredEnergyForStage", "requiredEnergyForProgress", "energyStageForProgress", "isFused"];
const preset = (body) => loadFlowRuntime({ real:presetParts }, body);
const savedProgress = (runtime) => runtime.events.filter((event) => event[0] === "save-progress").map((event) => event[1]);

test("QA default progression uses revised stage thresholds", () => {
  preset((runtime) => {
    runtime.store.qaState = { qaEnabled:true };
    const startVehicle = runtime.get("seedPreviewQaProgressPreset")();
    const [progress] = savedProgress(runtime);
    assert.ok(progress, "the preset is saved as reward progress");
    assert.equal(progress.length, runtime.get("vehicles").length);
    const order = plain(runtime.get("collectionDisplayOrder"));
    // The garage shows, in display order, one vehicle just short of each next step.
    const shown = order.slice(0, 7).map((vehicleIndex) => progress[vehicleIndex]);
    assert.deepEqual(shown.map((entry) => [entry.discovered, entry.stage, entry.energy, entry.masterMedal]), [
      [false, 1, 0, false], [true, 2, 0, false], [true, 2, 23, false], [true, 3, 39, false], [true, 4, 79, false], [true, 5, 179, false], [true, 5, 100, true]
    ]);
    assert.equal(startVehicle, order[3]);
    // Energy needed per stage: 30, 50, 100, 200, then 500 for the medal holder's egg.
    const needed = (entry) => { runtime.context.__entry = JSON.stringify(entry); return runtime.get("requiredEnergyForProgress(JSON.parse(__entry))"); };
    assert.deepEqual([2, 3, 4, 5].map((stage) => needed({ stage })), [30, 50, 100, 200]);
    assert.equal(needed({ stage:5, masterMedal:true }), 500);
    // Every prepared vehicle is still below what its stage needs.
    for (const entry of shown.filter((item) => item.discovered && item.friendly)) assert.ok(entry.energy < needed(entry), JSON.stringify(entry));
    assert.deepEqual(shown.slice(2, 6).map((entry) => needed(entry) - entry.energy), [7, 11, 21, 21]);
  });
});

test("QA preset only applies once and preserves backup/restore semantics", () => {
  // QA off: nothing is read into a backup and nothing is written.
  preset((runtime) => {
    assert.equal(runtime.get("seedPreviewQaProgressPreset")(), null);
    assert.deepEqual(runtime.events, []);
  });
  preset((runtime) => {
    runtime.store.qaState = { qaEnabled:true };
    runtime.store.progressSnapshot = { points:120, note:"the child's real progress" };
    // First time: the real progress is backed up before the preset is written.
    assert.notEqual(runtime.get("seedPreviewQaProgressPreset")(), null);
    assert.deepEqual(runtime.eventNames(), ["save-qa", "save-progress", "save-qa"]);
    assert.deepEqual(runtime.events[0][1], { qaEnabled:true, backupInitialized:true, progressBackup:{ points:120, note:"the child's real progress" } });
    assert.deepEqual(runtime.store.qaState, { qaEnabled:true, backupInitialized:true, progressBackup:{ points:120, note:"the child's real progress" }, presetApplied:true });
    // Second time: nothing is written, and the backup is not replaced by the preset.
    runtime.events.length = 0;
    runtime.store.progressSnapshot = { points:999, note:"QA progress" };
    assert.equal(runtime.get("seedPreviewQaProgressPreset")(), null);
    assert.deepEqual(runtime.events, []);
    assert.deepEqual(runtime.store.qaState.progressBackup, { points:120, note:"the child's real progress" });
  });
  // A backup that already exists is kept even when the preset has not been applied yet.
  preset((runtime) => {
    runtime.store.qaState = { qaEnabled:true, backupInitialized:true, progressBackup:{ kept:true } };
    runtime.store.progressSnapshot = { points:999 };
    assert.notEqual(runtime.get("seedPreviewQaProgressPreset")(), null);
    assert.deepEqual(runtime.eventNames(), ["save-progress", "save-qa"]);
    assert.deepEqual(runtime.store.qaState, { qaEnabled:true, backupInitialized:true, progressBackup:{ kept:true }, presetApplied:true });
  });
});
