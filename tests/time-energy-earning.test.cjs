const test = require("node:test");
const assert = require("node:assert/strict");
const { runApp, namesReachedFrom } = require("./app-runtime-helper.cjs");
const { loadRewardFlow, friendVehicle } = require("./reward-flow-helper.cjs");

// MQ-155 (step 7): time energy is checked by playing rounds and reading what a
// fresh start of the app would find (tests/reward-flow-helper.cjs). When and in
// which writes a round is saved is not this test's business.
const nextIs = (flow, index) => flow.passUntil(() => flow.state.initialIndex === index && flow.ready(), 6000, `question ${index + 1}`);
const toTheEnd = (flow) => flow.passUntil(() => flow.active().includes("result-screen"), 15000, "the end of the round");

test("qualified time bonus is provisional pink energy, not blue energy", async () => {
  await loadRewardFlow({ saved:{ 0:friendVehicle(2, 3) } }, async (flow) => {
    const blue = () => flow.state.rewardProgress[0].energy;
    await flow.round({ questions:3 });
    flow.answer();
    assert.equal(blue(), 6, "a quick answer adds the 3 every right answer gives, and no more");
    assert.equal(flow.get("roundTransaction").timeEnergyAmount, 1);
    await nextIs(flow, 1);
    await flow.pass(60000);
    flow.answer();
    assert.deepEqual([blue(), flow.get("roundTransaction").timeEnergyAmount], [9, 1], "a slow one gives the same, without the pink");
    await nextIs(flow, 2);
    assert.deepEqual([flow.onDisk().timeEnergy, flow.store.getTimeEnergy().balance], [0, 0], "nothing is the child's yet");
  });
});

test("only completing a round credits pending time energy using an event ID", async () => {
  await loadRewardFlow({ saved:{ 0:friendVehicle(2) } }, async (flow) => {
    // Left before the end: the pink of the first answer is gone, and does not turn up in the next round.
    await flow.round({ questions:2 });
    flow.answer();
    await nextIs(flow, 1);
    assert.equal(flow.get("roundTransaction").timeEnergyAmount, 1);
    flow.get("endToModeSelect")();
    await flow.pass(1000);
    assert.equal(flow.onDisk().timeEnergy, 0);
    // The same when the next round begins straight away: it starts from what was saved.
    await flow.round({ questions:2 });
    flow.answer();
    assert.equal(flow.state.rewardProgress[0].energy, 3);
    await flow.round({ questions:1 });
    assert.deepEqual([flow.state.rewardProgress[0].energy, flow.get("roundTransaction").timeEnergyAmount], [0, 0]);
    flow.get("endToModeSelect")();
    await flow.pass(1000);
    for (const total of [1, 2]) {
      await flow.round({ questions:1 });
      assert.equal(flow.get("roundTransaction").timeEnergyAmount, 0, "a round starts with nothing");
      assert.equal(flow.onDisk().timeEnergy, total - 1);
      flow.answer();
      await toTheEnd(flow);
      await flow.pass(1000);
      // Every round has an ID of its own: the second one counts, too, and neither counts twice.
      assert.equal(flow.onDisk().timeEnergy, total);
      flow.get("endToModeSelect")();
      await flow.pass(1000);
      assert.equal(flow.onDisk().timeEnergy, total);
    }
  });
});

// The question is answered at 6000 ms; body gets what the app would give for it.
function timeBonusFor(question, { mode = "normal", phase = "initial", progress = {} } = {}) {
  const globals = () => ({
    state:{ phase, mode, currentVehicleIndex:0, current:question },
    vehicleProgress:() => ({ discovered:true, friendly:true, masterMedal:false, energy:3, stage:2, ...progress }),
    performance:{ now:() => 6000 }
  });
  return runApp({ take:namesReachedFrom(["getTimeBonusForCorrect"], ["state", "vehicleProgress"]), globals }, (app) => app.get("getTimeBonusForCorrect(state.current)"));
}
const valid = { kind:"normal", quotient:12, remainder:0, timeBonusStartedAt:1000 };

test("actual time qualification function handles thresholds, wrong answers and review", () => {
  assert.equal(timeBonusFor(valid).amount, 1); // exactly 5s qualifies
  assert.equal(timeBonusFor({ ...valid, timeBonusStartedAt:999 }), null);
  assert.equal(timeBonusFor({ ...valid, hadWrong:true }), null);
  assert.equal(timeBonusFor({ ...valid, hintUsed:true }), null);
  assert.equal(timeBonusFor({ ...valid, answerRevealed:true }), null);
  assert.equal(timeBonusFor({ ...valid, progressPenalty:true }), null);
  assert.equal(timeBonusFor({ ...valid, isReview:true }), null);
  assert.equal(timeBonusFor(valid, { mode:"counting1" }), null);
});

test("time bonus requires a vehicle in energy stage", () => {
  assert.equal(timeBonusFor(valid, { progress:{ friendly:false } }), null);
});
