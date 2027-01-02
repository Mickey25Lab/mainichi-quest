const test = require("node:test");
const assert = require("node:assert/strict");
const { runApp } = require("./app-runtime-helper.cjs");

// MQ-155: the real rarity table, vehicle list and draw of app.js run with a hand-made child.
// stage … the growth stage of every vehicle. ctx.random.next answers for Math.random.
function setup(medalIndexes = [], streak = 0, history = [], { stage = 1 } = {}) {
  const state = {
    correctStreak: streak,
    recentVehicleHistory: history.slice(),
    currentVehicleIndex: -1,
    currentStage: stage,
    vehicleChallengeQuestionCount: 0
  };
  const medalSet = new Set(medalIndexes), random = { next: Math.random };
  const math = Object.create(Math);
  math.random = () => random.next();
  const app = runApp({ take:["rarityConfig", "vehicles", "isRestingVehicle", "activeVehicles", "vehicleDrawWeight", "candidatesForDraw", "chooseNextVehicle"], page:false, globals:() => ({
    Math: math, state,
    vehicleProgress: (index) => ({ masterMedal: medalSet.has(index), stage }),
    preloadVehicleVisuals() {}, currentStageForVehicle: () => stage, saveRecentVehicles() {}
  }) });
  assert.deepEqual(app.autoNames, [], "nothing of the draw is left out");
  return { state, random, ...Object.fromEntries(["vehicles", "activeVehicles", "vehicleDrawWeight", "candidatesForDraw", "chooseNextVehicle"].map((name) => [name, app.get(name)])) };
}

test("rarity weights and the 20 vehicles on show match approved design", () => {
  const ctx = setup();
  assert.equal(ctx.activeVehicles.length, 20);
  const expected = {
    normal: [100, 50, 10],
    special: [30, 100, 5],
    rare: [5, 30, 3],
    "super-rare": [1, 10, 2]
  };
  for (const [rarity, [underFive, fivePlus, count]] of Object.entries(expected)) {
    const vehicles = Array.from(ctx.activeVehicles).filter(v => v.rarity === rarity);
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
  // The excavator owns the last 100/1110 of tickets at 5, and the airplane the 10 just before the
  // bike, the taxi (50 each) and the excavator. Below 5 the airplane has one ticket of 1167.
  const airplane = (streak) => streak >= 5 ? 1 - (200 + 5) / 1110 : 1 - (230 + .5) / 1167;
  ctx.random.next = () => airplane(5);
  ctx.chooseNextVehicle();
  assert.equal(ctx.state.currentStage, 1);
  assert.equal(ctx.state.currentVehicleIndex, 19);
  const drawAt = (streak, random) => {
    ctx.state.correctStreak = streak;
    ctx.state.recentVehicleHistory = [];
    ctx.random.next = () => random;
    ctx.chooseNextVehicle();
    return ctx.state.currentVehicleIndex;
  };
  assert.equal(drawAt(4, airplane(4)), 19);
  assert.equal(drawAt(5, airplane(5)), 19);
  // Nine tickets earlier it is still the airplane at 5 or more in a row, but not below 5.
  assert.equal(drawAt(5, airplane(5) - 4 / 1110), 19);
  assert.equal(drawAt(4, airplane(4) - 4 / 1167), 18);
  assert.equal(drawAt(5, .999999), 22);
});

test("stage-five special-case no longer exists", () => {
  // The same child, once with every vehicle at stage 1 and once at stage 5: the draw is the same.
  const draws = (stage) => [0, 5].flatMap((streak) => Array.from({ length:40 }, (_, step) => {
    const ctx = setup([2, 17], streak, [4, 9], { stage });
    ctx.random.next = () => (step + .5) / 40;
    ctx.chooseNextVehicle();
    return ctx.state.currentVehicleIndex;
  }));
  assert.deepEqual(draws(5), draws(1));
  const weights = (stage) => { const ctx = setup([2, 17], 0, [], { stage }); return Array.from(ctx.vehicles, (vehicle) => ctx.vehicleDrawWeight(vehicle)); };
  assert.deepEqual(weights(5), weights(1));
});

test("MQ-62 a resting vehicle is never drawn, whatever the streak, the medals or the history", () => {
  const resting = [11, 12, 14];
  for (const streak of [0, 5]) for (const medals of [[], resting, Array.from({ length:23 }, (_, index) => index).filter((index) => !resting.includes(index))]) {
    const drawn = new Set();
    for (let step = 0; step < 2400; step += 1) {
      const ctx = drawn.ctx ||= setup(medals, streak);
      ctx.state.recentVehicleHistory = step % 2 ? resting.slice() : [];
      ctx.random.next = () => (step + .5) / 2400;
      ctx.chooseNextVehicle();
      drawn.add(ctx.state.currentVehicleIndex);
    }
    assert.deepEqual([...drawn].filter((index) => resting.includes(index)), []);
    assert.ok([20, 21, 22].every((index) => drawn.has(index)), "the new ones are drawn");
  }
});
