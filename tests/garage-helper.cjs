// MQ-155 (step 7): the garage (コレクション) at work. The child opens it, taps
// the tabs, swipes, holds and drags, or uses an energy capsule; the real code
// of dist/app.js answers on the stand-in page with the REAL profile store (see
// tests/reward-flow-helper.cjs). Only the door movie is left out: it has its
// own test (tests/garage-entry-movie.test.cjs).
const assert = require("node:assert/strict");
const { loadRewardFlow, newVehicle, metVehicle, friendVehicle, medalVehicle, plain } = require("./reward-flow-helper.cjs");
const { loadVehicleScripts } = require("./vehicle-data-helper.cjs");
const styles = require("node:fs").readFileSync(require("node:path").join(__dirname, "../dist/styles.css"), "utf8");
const fusionLab = require("../dist/scripts/fusion-lab.js");

// Where the child's touches enter app.js. Everything these use runs for real.
const garageEntries = ["openCollection", "openNormalCollectionAfterPhonicsReward", "setCollectionCategory", "sizeCollectionStage", "setCollectionCategoryPage", "collectionCategoryPageCount",
  "beginCollectionDrag", "moveCollectionDrag", "finishCollectionDrag", "cancelCollectionDrag", "suppressCollectionClick", "collectionDragScene", "cancelCharacterInfoTap",
  "openCapsuleInventory", "closeCapsuleInventory", "startCapsuleSelection", "beginCapsuleVehicleChoice", "cancelCapsuleSelection",
  "exitCollection", "closeCollectionExit", "acknowledgeCollectionCategoryTabs", "goBackInCollection", "rewardCardsLocked", "openPhonicsRewardSelection"];
// app.js wires its buttons at startup; the wiring that uses these names runs too.
const garageWiring = ["openCollection", "setCollectionCategory", "setCollectionCategoryPage", "collectionCategoryPageCount", "beginCollectionDrag", "moveCollectionDrag", "finishCollectionDrag", "cancelCollectionDrag", "suppressCollectionClick",
  "openCapsuleInventory", "closeCapsuleInventory", "startCapsuleSelection", "beginCapsuleVehicleChoice", "cancelCapsuleSelection", "exitCollection", "closeCollectionExit", "acknowledgeCollectionCategoryTabs", "goBackInCollection"];

// A vehicle whose buddy has hatched, and one that has become a beast.
const buddyVehicle = (fusionEnergy = 0) => ({ ...medalVehicle(200), egg:true, hatched:true, fusionEnergy });
const beastVehicle = (beastEnergy = 0) => ({ ...buddyVehicle(300), beastEnergy });
// The same progress for each of the given vehicles.
const each = (indexes, progress) => Object.fromEntries(indexes.map((index) => [index, progress]));

// saved, storage … what the child has (see loadRewardFlow)
// events         … [vehicle index, acquisition type] of what was won so far, oldest first
// before(garage) … runs before the garage is opened
// closed         … true: the body opens the garage itself (await garage.enter())
// The body receives the page of loadRewardFlow plus:
//   enter()       … the child opens the garage and it is on show
//   tab(category) … taps that tab; tabs() … the visible ones; newTabs() … those marked as new
//   shown()       … what is on the page of the category, in order: { vehicle, src, x, feet, size, shadowY, flipped, … }
//   background()  … the file name of the picture behind it
//   pages()       … { count, current } of the page dots (count 0: no dots)
//   touch(type, { x, y, vehicle }) … a finger on the scene, at a place or on a vehicle
//   swipe(from, to) … a quick swipe; slid() … the slide of a page ends
//   card(vehicle) … that vehicle's card on the summary page
function loadGarage({ events = [], before = () => {}, closed = false, entries = [], spies = [], spyResult = () => undefined, startup = [], globals = () => ({}), ...options } = {}, body) {
  return loadRewardFlow({
    ...options,
    entries:[...garageEntries, ...entries], startup:[...garageWiring, ...startup],
    spies:["playGarageEntryTransition", ...spies],
    spyResult:(name) => spyResult(name) ?? (name === "playGarageEntryTransition" ? (prepare) => prepare() : undefined),
    // The real names and pictures of the buddies.
    globals:(device) => {
      device.window.BuddyHatch = loadVehicleScripts().BuddyHatch;
      // A size the garage reads from the style sheet ("--name:160px") is the one written there.
      const plainStyle = device.window.getComputedStyle;
      const getComputedStyle = (element) => ({ ...plainStyle(element), getPropertyValue:(name) => element.style?.getPropertyValue(name) || new RegExp(`${name}:([^;}]+)`).exec(styles)?.[1] || "" });
      device.window.getComputedStyle = getComputedStyle;
      return { getComputedStyle, ...globals(device) };
    }
  }, async (flow) => {
    const { document, clock, el } = flow;
    const vehicles = plain(flow.get("vehicles"));
    // The guide to the three touches has its own days; it was read today. The invitation to the fusion lab came earlier, too.
    flow.store.setCollectionGuideLastShownJst(flow.get("japanDateKey")());
    flow.store.setFusionLab(fusionLab.invite());
    flow.store.setCapsulePowerUpShownJst("2026-12-31");
    for (const [vehicle, acquisitionType] of events) flow.store.appendAcquisitionHistory({ vehicleId:vehicles[vehicle].stem, acquisitionType, mode:"normal", displayStage:1 });
    flow.events.length = 0;
    const scene = el("collection-category-scene"), items = el("collection-category-items");
    const px = (element, name) => Number.parseFloat(element.style.getPropertyValue(name));
    const cards = () => items.querySelectorAll(".collection-scene-item");
    const boxOf = (item) => { const size = px(item, "--item-size"); return { left:px(item, "--item-x") - size / 2, top:px(item, "--item-y"), width:size, height:size }; };
    // The scene fills the page at its own size, with the page arrows at its two edges.
    flow.place("collection-category-scene", { width:1400, height:1050 });
    scene.offsetWidth = 1400;
    flow.place("collection-series-prev", { left:0, top:450, width:60, height:150 });
    flow.place("collection-series-next", { left:1340, top:450, width:60, height:150 });
    // What lies under a point: the vehicles there, the front one first, then the scene.
    document.elementsFromPoint = (x, y) => [...cards().filter((item) => { const box = boxOf(item); return x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height; })
      .sort((a, b) => Number(b.style.getPropertyValue("z-index")) - Number(a.style.getPropertyValue("z-index"))), scene];
    const middle = (vehicle) => {
      const item = cards().find((entry) => Number(entry.dataset.vehicle) === vehicle);
      assert.ok(item, `vehicle ${vehicle} is not on this page`);
      const box = boxOf(item);
      return { x:box.left + box.width / 2, y:box.top + box.height / 2 };
    };
    // The browser gives the event to the scene's listeners until one of them stops it.
    const touch = (type, { vehicle = null, ...at }) => {
      const { x, y } = vehicle === null ? at : middle(vehicle);
      let stopped = false;
      const event = { type, clientX:x, clientY:y, pointerId:1, isPrimary:true, button:0, target:document.elementsFromPoint(x, y)[0], preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() { stopped = true; } };
      for (const listener of [...(scene.__node.listeners.get(type) || [])]) { if (stopped) break; listener(event); }
    };
    const slid = async () => { flow.flights.splice(0).forEach((flight) => flight.finish()); await flow.settle(); };
    const swipe = async (from, to) => { touch("pointerdown", { x:from, y:1000 }); touch("pointerup", { x:to, y:1000 }); await slid(); };
    const enter = async () => { el("collection-button").click(); await flow.passUntil(() => flow.active().includes("collection-screen") && flow.state.collectionTimerId !== null, 2000, "the garage"); };
    const stageTabs = () => el("collection-screen").querySelectorAll(".category-button");
    const garage = {
      ...flow, vehicles, enter, touch, swipe, slid, middle,
      tab:(category) => { const found = stageTabs().find((button) => button.dataset.category === category); assert.ok(found && !found.hidden, `the tab ${category} cannot be tapped`); found.click(); },
      tabs:() => stageTabs().filter((button) => !button.hidden).map((button) => button.dataset.category),
      newTabs:() => stageTabs().filter((button) => !button.hidden && button.classList.contains("is-new-category")).map((button) => button.dataset.category),
      order:() => cards().map((item) => Number(item.dataset.vehicle)),
      shown:() => cards().map((item) => {
        const art = item.querySelector(".collection-scene-art");
        return { vehicle:Number(item.dataset.vehicle), src:art.getAttribute("src"), x:px(item, "--item-x"), top:px(item, "--item-y"), size:px(item, "--item-size"), shadowX:px(item, "--shadow-x"), shadowY:px(item, "--shadow-y"),
          shadow:item.querySelector(".collection-scene-shadow") !== null, flipped:art.classList.contains("is-flipped"), gray:art.classList.contains("is-pre-friendship") };
      }),
      background:() => /([^/]+)"\)$/.exec(scene.style.backgroundImage)[1],
      pages:() => { const dots = el("collection-page-indicator"); if (dots.hidden) return { count:0, current:0 }; const buttons = dots.querySelectorAll("button"); return { count:buttons.length, current:buttons.findIndex((button) => button.classList.contains("selected")) }; },
      card:(vehicle) => { const found = document.querySelector(`#collection-grid .collection-card[data-vehicle="${vehicle}"]`); assert.ok(found, `no card of vehicle ${vehicle}`); return found; }
    };
    await before(garage);
    if (!closed) await enter();
    return body(garage);
  });
}

module.exports = { loadGarage, each, newVehicle, metVehicle, friendVehicle, medalVehicle, buddyVehicle, beastVehicle, plain };
