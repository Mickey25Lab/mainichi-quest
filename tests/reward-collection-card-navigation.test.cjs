const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const app = fs.readFileSync(path.resolve(__dirname, "../dist/app.js"), "utf8");
const start = app.indexOf("function openNormalCollectionAfterPhonicsReward(");
const end = app.indexOf("function finishDailyQuestBonusToCollection(", start);
assert.ok(start >= 0 && end > start, "reward handoff function exists");
const code = app.slice(start, end);

test("reward handoff re-enables all 20 collection cards for normal browsing", () => {
  const cards = Array.from({ length: 20 }, (_, index) => ({
    dataset: { vehicle: String(index), stage: "2" },
    disabled: true,
    attributes: new Map([["aria-disabled", "true"]]),
    removeAttribute(name) { this.attributes.delete(name); },
    getAttribute(name) { return this.attributes.get(name) ?? null; },
    querySelector() { return null; },
    classList: { add() {} }
  }));
  const cls = { remove() {} };
  const elements = {
    "collection-grid": { querySelectorAll(selector) { assert.equal(selector, ".collection-card"); return cards; } },
    "collection-screen": { classList: cls },
    "reward-screen": { classList: cls },
    "collection-item-count": { textContent: "" }
  };
  const state = {
    collectionClosing: true,
    collectionMode: "phonics-reward-select",
    phonicsLastRewardVehicleIndex: -1,
    collectionTimerId: null
  };
  const context = {
    normalCollectionDurationMs: 60000,
    garageEntryPending: null,
    playGarageEntryMovie: prepare => prepare(),
    updateCapsuleHeader() {},
    requiredEnergyForProgress: () => 30,
    activeEnergy: () => 0,
    state,
    $: id => { assert.ok(elements[id], id); return elements[id]; },
    document: { getElementById: () => null },
    window: { setInterval: () => 1 },
    stopCollectionTimer() {},
    setBackgroundMusicDucked() {},
    setCollectionPresentationMode(mode) { state.collectionMode = mode; },
    resetCapsuleDialog() {},
    availableEnergyCapsuleCount: () => 0,
    prepareCollectionCategoryTabs() {},
    setCollectionCategory() {},
    vehicleProgress: () => ({ discovered: true, friendly: true, energy: 0, stage: 2, masterMedal: false }),
    sizeCollectionStage() {},
    showScreen() {},
    updateCollectionClock() {}
  };
  vm.runInNewContext(code + "\nopenNormalCollectionAfterPhonicsReward();", context);
  assert.equal(state.collectionMode, "browse");
  for (const card of cards) {
    assert.equal(card.disabled, false, "normal browsing must enable each card");
    assert.equal(card.getAttribute("aria-disabled"), null, "accessibility state is restored");
  }
});

test("reward input lock persists beyond animation until presentation changes", () => {
  const start = app.indexOf("function rewardCardsLocked()");
  const end = app.indexOf("function timeEnergyAllocation()", start);
  const cards = Array.from({length:20}, () => ({disabled:false, setAttribute(name,value) { this[name]=value; }}));
  const context = {
    state:{collectionMode:"phonics-reward-select",rewardCardInputLocked:false},
    questBonusSelecting:false, timeEnergySelecting:false,
    document: { getElementById: () => null, createElement: () => ({setAttribute() {},style:{}}), body:{append() {}} },
    $: () => ({querySelectorAll: () => cards})
  };
  vm.createContext(context);
  vm.runInContext(app.slice(start,end),context);
  const locked = () => vm.runInContext("rewardCardsLocked()",context);
  assert.equal(locked(),true,"random phonics selection is never interactive");
  context.timeEnergySelecting = true;
  assert.equal(locked(),false,"manual bonus selection is interactive");
  vm.runInContext("lockRewardCards()",context);
  assert.ok(cards.every(card => card.disabled && card["aria-disabled"] === "true"));
  assert.equal(locked(),true);
  context.timeEnergySelecting = false;
  context.questBonusSelecting = true;
  assert.equal(locked(),true,"changing bonus flags does not release the lock");
  context.state.collectionMode = "browse";
  assert.equal(locked(),false,"browsing restores interaction");
});

test("both reward animation entries lock existing cards and render respects lock", () => {
  for (const [start,end] of [
    ["async function animateSelectedVehicleCharge(", "function endTimeEnergyAllocationUi("],
    ["async function runPhonicsCrossScan(", "function phonicsGrowthAmounts("]
  ]) {
    assert.ok(app.includes(start) && app.indexOf(end) > app.indexOf(start), start);
    const flow = app.slice(app.indexOf(start),app.indexOf(end));
    assert.match(flow,/lockRewardCards\(\)/);
  }
  // Time and quest bonuses both charge through the first entry.
  const select = app.slice(app.indexOf("function selectDailyBonusVehicle("),app.indexOf("function selectTimeEnergyVehicleOnTimeout("));
  assert.equal((select.match(/animateSelectedVehicleCharge\(/g) || []).length,2);
  assert.match(app,/const selectionDisabled = rewardCardsLocked\(\)/);
  assert.match(app,/if \(rewardCardsLocked\(\)\) return;\s*const vehicleIndex = Number\(card.dataset.vehicle\)/);
  const presentation = app.slice(app.indexOf("function setCollectionPresentationMode("),app.indexOf("function seedPatrolCarForPhonicsRewardIfNeeded("));
  assert.match(presentation,/state\.collectionMode = mode;[^}]*?state\.rewardCardInputLocked = false;\s*setRewardScreenInputLock\(false\);/);
});

test("full-screen input shield blocks gestures only during locked reward presentation", () => {
  const start = app.indexOf("function setRewardScreenInputLock(");
  const end = app.indexOf("function lockRewardCards()",start);
  let shield = null;
  const context = {state:{},document:{
    getElementById: () => shield,
    createElement: () => ({style:{},setAttribute(){},remove(){shield=null;}}),
    body:{append(node){shield=node;}}
  }};
  vm.createContext(context);
  vm.runInContext(app.slice(start,end),context);
  const event = {cancelable:true, prevented:0, stopped:0, preventDefault(){this.prevented++;},stopImmediatePropagation(){this.stopped++;}};
  context.event=event;
  vm.runInContext("setRewardScreenInputLock(true); blockRewardScreenInput(event);",context);
  assert.equal(shield.id,"reward-input-shield");
  assert.match(shield.style.cssText,/touch-action:none/);
  assert.equal(event.prevented,1);
  assert.equal(event.stopped,1);
  vm.runInContext("setRewardScreenInputLock(false); blockRewardScreenInput(event);",context);
  assert.equal(shield,null);
  assert.equal(event.stopped,1);
  assert.ok(app.indexOf("window.addEventListener(type, blockRewardScreenInput") < app.indexOf('window.addEventListener("pointerdown", () => primeBackgroundMusicFromGesture()'));
});
