const test = require("node:test");
const assert = require("node:assert/strict");
const { runApp, namesReachedFrom } = require("./app-runtime-helper.cjs");
const { loadGarage, friendVehicle, medalVehicle } = require("./garage-helper.cjs");

test("all evolution stages use the same energy threshold table", () => {
  runApp({ take:namesReachedFrom(["requiredEnergyForProgress"]) }, (app) => {
    const required = (stage, masterMedal = false) => app.get("requiredEnergyForProgress")({ stage, masterMedal });
    assert.equal(required(2), 30);
    assert.equal(required(3), 50);
    assert.equal(required(4), 100);
    assert.equal(required(5), 200);
    assert.equal(required(5, true), 500);
  });
});

// MQ-155 (step 7): wherever a gauge is shown or filled, it is as long as the
// table says. Each vehicle stands 3 (or 4) short of the next step.
const steps = [
  { needed:30, at:(energy) => friendVehicle(2, energy), next:{ stage:3 } },
  { needed:50, at:(energy) => friendVehicle(3, energy), next:{ stage:4 } },
  { needed:100, at:(energy) => friendVehicle(4, energy), next:{ stage:5 } },
  { needed:200, at:(energy) => friendVehicle(5, energy), next:{ masterMedal:true } },
  { needed:500, at:(energy) => medalVehicle(energy), next:{ egg:true } }
];
const has = (progress, next) => Object.entries(next).every(([key, value]) => progress[key] === value);

test("all charge and display paths derive required energy from progress", async () => {
  // The cards in the garage.
  await loadGarage({ saved:Object.fromEntries(steps.map(({ needed, at }, index) => [index, at(needed / 2)])) }, (garage) => {
    steps.forEach(({ needed }, index) => {
      const meter = garage.card(index).querySelector(".collection-card-energy");
      assert.deepEqual([meter.getAttribute("aria-label"), meter.querySelector("i").style.height], [`エネルギー ${needed / 2} / ${needed}`, "50%"]);
    });
  });
  for (const { needed, at, next } of steps) {
    // A right answer gives 3: the gauge beside the question, and the step it leads to.
    for (const [short, reached] of [[4, false], [3, true]]) {
      await loadGarage({ saved:{ 0:at(needed - short) }, closed:true }, async (garage) => {
        await garage.round({ questions:1 });
        assert.deepEqual([garage.el("energy-current").textContent, garage.el("energy-required").textContent], [String(needed - short), String(needed)]);
        garage.answer();
        const progress = garage.state.rewardProgress[0];
        assert.equal(has(progress, next), reached, `an answer ${short} short of ${needed}`);
        if (!reached) assert.equal(progress.energy, needed - 1);
      });
    }
    // Saved-up time energy: the gauge in the charge animation, and the step.
    for (const [short, reached] of [[5, false], [4, true]]) {
      await loadGarage({ saved:{ 0:at(needed - short) }, closed:true, entries:["openTimeEnergyAllocation", "selectDailyBonusVehicle"] }, async (garage) => {
        const charges = [];
        garage.window.MQCharge = (asked) => new Promise((resolve) => { charges.push({ ...asked, end:resolve }); });
        garage.store.creditTimeEnergy(4, "round-1");
        void garage.get("openTimeEnergyAllocation")();
        await garage.settle();
        garage.get("selectDailyBonusVehicle")(0);
        await garage.settle();
        const [charge] = charges, values = charge.holder.querySelectorAll(".energy-value span").map((value) => value.textContent);
        assert.deepEqual([values[0], values.at(-1)], [String(needed - short), String(needed)]);
        charge.paint(4);
        assert.equal(charge.holder.querySelector(".energy-fill").style.height, `${(needed - short + 4) / needed * 100}%`);
        charge.end();
        await garage.settle();
        const progress = garage.onDisk().progress[0];
        assert.equal(has(progress, next), reached, `a bonus ${short} short of ${needed}`);
        if (!reached) assert.equal(progress.energy, needed - 1);
      });
    }
  }
});
