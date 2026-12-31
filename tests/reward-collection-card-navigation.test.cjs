const test = require("node:test");
const assert = require("node:assert/strict");
const { loadGarage, each, friendVehicle } = require("./garage-helper.cjs");
const { onlyThese } = require("./quest-flow-helper.cjs");

// MQ-155 (step 7): from choosing a vehicle for a bonus back to looking around in
// the garage. The real code runs (tests/garage-helper.cjs); only the charge
// animation is a stand-in that lasts until the test ends it.
const first = (count) => Array.from({ length:count }, (_, index) => index);
const bonuses = {
  // Today's quest is done; the child chooses who gets the bonus.
  quest:{ manual:true, start(garage) {
    garage.store.setProfileLearningSettings(garage.store.getActiveProfileId(), onlyThese({ normal:1 }));
    garage.store.setDailyMission({ date:"2026-01-15", completedCounts:{ normal:1 } });
    garage.get("beginDailyBonusFlow")();
  } },
  // Time energy that was saved up.
  time:{ manual:true, start(garage) { garage.store.creditTimeEnergy(4, "round-1"); void garage.get("openTimeEnergyAllocation")(); } },
  // After a phonics video the searchlight chooses.
  search:{ manual:false, start(garage) { void garage.get("openPhonicsRewardSelection")(); } }
};
function bonus(kind, body) {
  return loadGarage({
    saved:each(first(6), friendVehicle(2)), closed:true,
    entries:["beginDailyBonusFlow", "openTimeEnergyAllocation", "selectDailyBonusVehicle", "applyPhonicsRewardGrowth", "startPhonicsRewardVehicleSelection", "closePhonicsGrowConfirm", "blockRewardScreenInput", "renderCollectionGrid"],
    startup:["blockRewardScreenInput", "primeBackgroundMusicFromGesture", "startPhonicsRewardVehicleSelection", "selectDailyBonusVehicle"],
    // The crystal of the fusion lab has its own scene and its own test.
    spies:["primeBackgroundMusicFromGesture", "openVehicleDetail", "playFusionLight"], spyResult:(name) => name === "playFusionLight" ? () => Promise.resolve(null) : undefined
  }, async (garage) => {
    const { el, document, device, spies } = garage, charges = [];
    garage.window.MQCharge = (asked) => new Promise((resolve) => { charges.push({ ...asked, end:resolve }); });
    const cards = () => document.querySelectorAll("#collection-grid .collection-card");
    // The browser gives a touch to the window's listeners first, until one of them stops it.
    const touchScreen = (type = "pointerdown") => {
      const heard = spies.primeBackgroundMusicFromGesture.calls.length;
      let prevented = false, stopped = false;
      for (const { handler } of device.listeners.window.get(type) || []) {
        if (stopped) break;
        handler({ type, target:el("collection-stage"), cancelable:true, isTrusted:true, pointerType:"touch", preventDefault() { prevented = true; }, stopImmediatePropagation() { stopped = true; } });
      }
      return { prevented, stopped, heard:spies.primeBackgroundMusicFromGesture.calls.length > heard };
    };
    bonuses[kind].start(garage);
    await garage.settle();
    assert.deepEqual(garage.active(), ["collection-screen"], kind);
    return body({ ...garage, charges, cards, touchScreen,
      disabled:() => cards().filter((card) => card.disabled && card.getAttribute("aria-disabled") === "true").length,
      covered:() => document.getElementById("reward-input-shield") !== null,
      pick:async (vehicle) => { garage.card(vehicle).click(); el("phonics-grow-accept").click(); await garage.settle(); },
      search:async () => { el("phonics-reward-intro-continue").click(); await garage.settle(); }
    });
  });
}
const free = { prevented:false, stopped:false, heard:true }, blocked = { prevented:true, stopped:true, heard:false };

test("reward handoff re-enables all 20 collection cards for normal browsing", async () => {
  for (const kind of ["quest", "time", "search"]) {
    await bonus(kind, async (garage) => {
      if (bonuses[kind].manual) await garage.pick(2);
      else { await garage.search(); await garage.passUntil(() => garage.charges.length === 1, 20000, "the searchlight"); }
      assert.equal(garage.disabled(), 20);
      garage.charges[0].end();
      await garage.passUntil(() => garage.state.collectionTimerId !== null, 1000, "the garage");
      assert.deepEqual(garage.cards().map((card) => [card.disabled, card.getAttribute("aria-disabled")]), Array(20).fill([false, null]), `${kind}: normal browsing must enable each card and restore accessibility`);
      garage.card(3).click();
      assert.deepEqual(garage.spies.openVehicleDetail.calls, [[3]], "a card leads to its vehicle again");
    });
  }
});

test("reward input lock persists beyond animation until presentation changes", async () => {
  // The searchlight chooses by itself: no card can be tapped, before or during it.
  await bonus("search", async (garage) => {
    assert.equal(garage.disabled(), 20);
    garage.card(1).click();
    assert.equal(garage.el("phonics-grow-confirm").hidden, true, "random phonics selection is never interactive");
  });
  for (const kind of ["quest", "time"]) {
    await bonus(kind, async (garage) => {
      // The vehicles met so far can be chosen, and the choice can be changed.
      assert.equal(garage.disabled(), 14, kind);
      garage.card(1).click();
      assert.equal(garage.el("phonics-grow-confirm").hidden, false);
      assert.equal(garage.el("phonics-grow-vehicle-name").textContent, garage.vehicles[1].nameJa);
      garage.get("closePhonicsGrowConfirm")();
      await garage.pick(2);
      assert.equal(garage.disabled(), 20);
      // The animation ends and the reward is on its way: still locked.
      const locked = garage.get("rewardCardsLocked");
      const seen = [];
      const watch = garage.store.commitRewardProgressWithPoints;
      garage.store.commitRewardProgressWithPoints = (...args) => { seen.push(locked()); return watch(...args); };
      const allocate = garage.store.commitTimeEnergyAllocation;
      garage.store.commitTimeEnergyAllocation = (...args) => { seen.push(locked()); return allocate(...args); };
      garage.charges[0].end();
      await garage.passUntil(() => garage.state.collectionTimerId !== null, 1000, "the garage");
      assert.ok(seen.length > 0 && seen.every(Boolean), `${kind}: locked while the reward is saved`);
      assert.equal(locked(), false, "browsing restores interaction");
    });
  }
});

test("both reward animation entries lock existing cards and render respects lock", async () => {
  for (const kind of ["quest", "time", "search"]) {
    await bonus(kind, async (garage) => {
      const before = garage.cards();
      if (bonuses[kind].manual) {
        assert.equal(garage.covered(), false);
        await garage.pick(2);
        assert.equal(garage.charges.length, 1, `${kind}: straight to the charge`);
      } else await garage.search();
      assert.ok(garage.covered(), `${kind}: the screen is covered from the first moment`);
      assert.equal(garage.disabled(), 20);
      assert.ok(garage.cards().every((card, index) => card === before[index]), "the cards themselves stay");
      // Nor does a tap that slips through, or a fresh drawing of the cards, choose another one.
      const tries = async () => { for (const vehicle of [1, 4]) garage.card(vehicle).click(); garage.el("phonics-grow-accept").click(); await garage.settle(); };
      const running = garage.charges.length;
      await tries();
      garage.get("renderCollectionGrid")();
      assert.equal(garage.disabled(), 20, "drawn again, they are still locked");
      await tries();
      assert.deepEqual([garage.el("phonics-grow-confirm").hidden, garage.charges.length, garage.spies.openVehicleDetail.calls.length], [true, running, 0]);
    });
  }
});

test("full-screen input shield blocks gestures only during locked reward presentation", async () => {
  await bonus("quest", async (garage) => {
    assert.deepEqual([garage.covered(), garage.touchScreen()], [false, free]);
    await garage.pick(2);
    // Nothing else hears a touch, not even the listeners that wake the music.
    assert.match(garage.el("reward-input-shield").style.cssText, /touch-action:none/);
    for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "touchstart", "touchmove", "touchend", "touchcancel", "mousedown", "mousemove", "mouseup", "click", "dblclick", "contextmenu", "wheel",
      "gesturestart", "gesturechange", "gestureend", "keydown", "keyup"]) assert.deepEqual(garage.touchScreen(type), blocked, type);
    garage.charges[0].end();
    await garage.passUntil(() => garage.state.collectionTimerId !== null, 1000, "the garage");
    assert.deepEqual([garage.covered(), garage.touchScreen()], [false, free]);
  });
});
