const test = require("node:test");
const assert = require("node:assert/strict");
const { loadFlowRuntime } = require("./quest-flow-helper.cjs");
const { plain } = require("./app-runtime-helper.cjs");

// MQ-155: the real QA preset from app.js runs against a stand-in store.
const presetParts = ["seedPreviewQaProgressPreset", "vehicles", "collectionDisplayOrder", "emptyVehicleProgress", "normalizeVehicleProgress",
  "energyRequirementsByStage", "requiredEnergyForStage", "requiredEnergyForProgress", "energyStageForProgress", "isFused", "activeEnergy"];
const preset = (body) => loadFlowRuntime({ real:presetParts }, body);
const savedProgress = (runtime) => runtime.events.filter((event) => event[0] === "save-progress").map((event) => event[1]);
const withoutIncubator = ({ incubator: _, ...rest }) => rest; // opened for the preset eggs

test("QA default progression uses revised stage thresholds", () => {
  preset((runtime) => {
    runtime.store.qaState = { qaEnabled:true };
    const startVehicle = runtime.get("seedPreviewQaProgressPreset")();
    const [progress] = savedProgress(runtime);
    assert.ok(progress, "the preset is saved as reward progress");
    assert.equal(progress.length, runtime.get("vehicles").length);
    const order = plain(runtime.get("collectionDisplayOrder"));
    // Every vehicle in the garage is met, and no resting one. The garage shows, in display order, one vehicle per stage, each one step before its next change.
    assert.ok(progress.every((entry, index) => entry.discovered === order.includes(index)));
    const shown = order.slice(0, 9).map((vehicleIndex) => progress[vehicleIndex]);
    assert.deepEqual(shown.map((entry) => [entry.stage, entry.energy, entry.masterMedal, Boolean(entry.egg), entry.hatched ? entry.fusionEnergy : null]), [
      [2, 0, false, false, null], [2, 29, false, false, null], [3, 49, false, false, null], [4, 99, false, false, null], [5, 199, false, false, null],
      [5, 499, true, false, null], [5, 199, true, true, null], [5, 200, true, true, 299], [5, 200, true, true, 300]
    ]);
    assert.deepEqual([shown[0].friendship, shown[0].friendly, shown[8].beastEnergy], [4, false, 0]);
    assert.equal(startVehicle, order[1]);
    // Energy needed per stage: 30, 50, 100, 200, then 500 for the medal holder's egg.
    const needed = (entry) => { runtime.context.__entry = JSON.stringify(entry); return runtime.get("requiredEnergyForProgress(JSON.parse(__entry))"); };
    assert.deepEqual([2, 3, 4, 5].map((stage) => needed({ stage })), [30, 50, 100, 200]);
    assert.equal(needed({ stage:5, masterMedal:true }), 500);
    const missing = (entry) => { runtime.context.__entry = JSON.stringify(entry); return needed(entry) - runtime.get("activeEnergy(JSON.parse(__entry))"); };
    assert.deepEqual(shown.slice(1).map(missing), [1, 1, 1, 1, 1, 1, 1, 1000]);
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
    assert.deepEqual(withoutIncubator(runtime.store.qaState), { qaEnabled:true, backupInitialized:true, progressBackup:{ points:120, note:"the child's real progress" }, presetApplied:true });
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
    assert.deepEqual(withoutIncubator(runtime.store.qaState), { qaEnabled:true, backupInitialized:true, progressBackup:{ kept:true }, presetApplied:true });
  });
});
