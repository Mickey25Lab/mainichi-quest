const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const app = fs.readFileSync(path.resolve(__dirname, "../dist/app.js"), "utf8");
const configStart = app.indexOf("const rarityConfig = Object.freeze(");
const configEnd = app.indexOf("const profileStore =", configStart);
const vehiclesStart = app.indexOf("const vehicles = window.MQVehicleMaster.vehicles.map(");
const vehiclesEnd = app.indexOf("// Keep stable vehicle IDs", vehiclesStart);
const drawStart = app.indexOf("function vehicleDrawWeight(");
const drawEnd = app.indexOf("function prepareInitialVehicle()", drawStart);
assert.ok(configStart >= 0 && configEnd > configStart, "rarity configuration exists");
assert.ok(vehiclesStart >= 0 && vehiclesEnd > vehiclesStart, "vehicle master exists");
assert.ok(drawStart >= 0 && drawEnd > drawStart, "vehicle drawing functions exist");

function setup(medalIndexes = [], streak = 0, history = []) {
  const state = {
    correctStreak: streak,
    recentVehicleHistory: history.slice(),
    currentVehicleIndex: -1,
    currentStage: 1,
    vehicleChallengeQuestionCount: 0
  };
  const medalSet = new Set(medalIndexes);
  const ctx = {
    Set, Math, Object, state, window: { MQVehicleMaster: require("../dist/scripts/vehicle-master.js") },
    vehicleProgress(index) { return { masterMedal: medalSet.has(index) }; },
    preloadVehicleVisuals() {}, currentStageForVehicle() { return 1; }, saveRecentVehicles() {}
  };
  vm.runInNewContext(
    app.slice(configStart, configEnd).replace("const rarityConfig =", "var rarityConfig =")
      + app.slice(vehiclesStart, vehiclesEnd).replace("const vehicles =", "var vehicles =")
      + app.slice(drawStart, drawEnd),
    ctx
  );
  return ctx;
}

test("rarity weights and stable 20-vehicle population match approved design", () => {
  const ctx = setup();
  assert.equal(ctx.vehicles.length, 20);
  const expected = {
    normal: [100, 50, 10],
    special: [30, 100, 5],
    rare: [5, 30, 3],
    "super-rare": [1, 10, 2]
  };
  for (const [rarity, [underFive, fivePlus, count]] of Object.entries(expected)) {
    const vehicles = Array.from(ctx.vehicles).filter(v => v.rarity === rarity);
    assert.equal(vehicles.length, count, rarity + " count");
    for (const vehicle of vehicles) {
      assert.equal(ctx.vehicleDrawWeight(vehicle, 0), underFive, rarity + " under five");
      assert.equal(ctx.vehicleDrawWeight(vehicle, 4), underFive, rarity + " four");
      assert.equal(ctx.vehicleDrawWeight(vehicle, 5), fivePlus, rarity + " five");
      assert.equal(ctx.vehicleDrawWeight(vehicle, 9), fivePlus, rarity + " nine");
    }
  }
  assert.equal(ctx.vehicles[0].stem, "01_patrol_car");
  assert.equal(ctx.vehicles[19].stem, "20_airplane");
});

test("medal discount is 1/5 of each vehicle weight without an undiscovered bonus", () => {
  const ctx = setup([0, 15, 16]);
  assert.equal(ctx.vehicleDrawWeight(ctx.vehicles[0], 0), 20);
  assert.equal(ctx.vehicleDrawWeight(ctx.vehicles[0], 5), 10);
  assert.equal(ctx.vehicleDrawWeight(ctx.vehicles[15], 4), 0.2);
  assert.equal(ctx.vehicleDrawWeight(ctx.vehicles[15], 5), 2);
  assert.equal(ctx.vehicleDrawWeight(ctx.vehicles[16], 4), 1);
  assert.equal(ctx.vehicleDrawWeight(ctx.vehicles[16], 5), 6);
  assert.equal(ctx.vehicleDrawWeight(ctx.vehicles[17], 5), 30);
});

test("only the last 3 selected vehicles are excluded; never backfill excluded vehicles", () => {
  const ctx = setup([], 5, [0, 1, 2, 3]);
  const candidates = Array.from(ctx.candidatesForDraw(5));
  assert.ok(!candidates.some(v => [1, 2, 3].includes(v.index)));
  assert.ok(candidates.some(v => v.index === 0));
  assert.equal(candidates.length, 17);
  const underFive = Array.from(ctx.candidatesForDraw(4));
  assert.equal(underFive.length, 17); // all 20 are eligible - three recent
  assert.equal(underFive.filter(v => v.rarity === "super-rare").length, 2);
});

test("weighted draw can select super-rare in both bands, with a smaller share below 5", () => {
  const ctx = setup([], 5);
  const originalRandom = ctx.Math.random;
  // Deterministic random at final ticket: last eligible is airplane.
  ctx.Math = Object.create(Math);
  ctx.Math.random = () => 0.999999;
  ctx.chooseNextVehicle();
  assert.equal(ctx.state.currentStage, 1);
  assert.equal(ctx.state.currentVehicleIndex, 19);
  const drawAt = (streak, random) => {
    ctx.state.correctStreak = streak;
    ctx.state.recentVehicleHistory = [];
    ctx.Math.random = () => random;
    ctx.chooseNextVehicle();
    return ctx.state.currentVehicleIndex;
  };
  assert.equal(drawAt(4, 0.999999), 19);
  // Airplane owns the last 10/1110 of tickets at 5, but only 1/1167 at 4.
  assert.equal(drawAt(5, 0.9985), 19);
  assert.equal(drawAt(4, 0.9985), 18);
  ctx.Math.random = originalRandom;
});

test("stage-five special-case no longer exists", () => {
  assert.doesNotMatch(app, /afterStage5/);
  assert.doesNotMatch(app, /raritiesForDraw/);
});
