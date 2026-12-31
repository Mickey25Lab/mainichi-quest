const test = require("node:test");
const assert = require("node:assert/strict");
const { loadGarage, beastVehicle } = require("./garage-helper.cjs");
const { metVehicle, friendVehicle, medalVehicle } = require("./reward-flow-helper.cjs");

// MQ-188: a card that grows while the garage stays mounted must look exactly like a card drawn afresh.
// Each form has its own pictures and scale, so a new image address alone left the equipped robot far too large.
const look = (card) => ({
  stage:card.dataset.stage, complete:card.classList.contains("complete"), label:card.getAttribute("aria-label"),
  pictures:[...card.querySelectorAll(".vehicle-area img")].map((image) => [image.getAttribute("src"), image.className.trim()])
});
const forms = [metVehicle(4), friendVehicle(2), friendVehicle(3), friendVehicle(4), friendVehicle(5), medalVehicle(), beastVehicle()];
const vehicle = 12;

for (const [step, before] of forms.slice(0, -1).entries()) {
  test(`MQ-188: form ${step + 1} to ${step + 2} is drawn like a fresh card, after a bonus and after a capsule`, async () => {
    const after = forms[step + 1];
    const fresh = await loadGarage({ saved:{ [vehicle]:after } }, async (garage) => look(garage.card(vehicle)));
    assert.ok(fresh.pictures.length);
    for (const way of ["bonus", "capsule"]) {
      const grown = await loadGarage({ saved:{ [vehicle]:before }, entries:["refreshChargedCard"] }, async (garage) => {
        const { state } = garage;
        assert.notDeepEqual(look(garage.card(vehicle)), fresh);
        state.rewardProgress[vehicle] = { ...state.rewardProgress[vehicle], ...after };
        if (way === "capsule") garage.get("refreshChargedCard")(vehicle);
        else {
          // The time bonus, the quest bonus and the searchlight all come back to the garage this way.
          state.phonicsLastRewardVehicleIndex = vehicle;
          garage.get("openNormalCollectionAfterPhonicsReward")();
        }
        return look(garage.card(vehicle));
      });
      assert.deepEqual(grown, fresh, way);
    }
  });
}
