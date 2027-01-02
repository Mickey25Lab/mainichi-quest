// MQ-155 (step 2): today's quest, its bonus and one round of play, at work.
// The real functions from dist/app.js run together on the stand-in page (see
// tests/app-runtime-helper.cjs and tests/mode-select-helper.cjs). Saving goes
// to a stand-in store that keeps everything in memory; the clock is a number
// the test moves by hand, so nothing waits and nothing real is touched.
const assert = require("node:assert/strict");
const { loadModeRuntime, loadModeSelect } = require("./mode-select-helper.cjs");
const { plain } = require("./app-runtime-helper.cjs");
const homeQuest = require("../dist/scripts/home-quest.js");

const copy = (value) => value === undefined || value === null ? value : JSON.parse(JSON.stringify(value));

// The parts of app.js that hold the state of a quest, a bonus and a round.
// Their real code always runs; a flag left to a dummy would read as "on".
const flowCore = [
  "state", "screens", "activeScreenId",
  "normalCollectionDurationMs", "missionCollectionDurationMs", "activityIdleTimeoutMs", "idleBgmTimeoutMs",
  "qaProgressModeEnabled", "qaDailyBonusScenario", "questBonusClaimedDate",
  "roundTransaction", "discardRoundTransaction", "beginRoundTransaction", "commitRoundTransaction", "unsavedRound", "noteProgressSaved", "retryUnsavedRound", "capsuleSpendPending", "incubatorPending",
  "timeEnergySelecting", "timeEnergyTimer", "timeEnergyScanRunning", "clearTimeEnergyTimer", "timeEnergyAllocation",
  "dailyBonusFlow", "questBonusSelecting", "questBonusClaimPendingDate", "homeQuestGiftPending", "questBonusSelectionDate", "questBonusSelectionProfileId", "questBonusTimerId", "questBonusDeadline", "stopQuestBonusTimer",
  "questBonusAvailable", "promptQuestBonusIfAvailable", "beginDailyBonusFlow", "finishDailyTimeBonusFlow",
  "fusionLightToShow", "savedFusionLab", "vehicleRequestHandoff", "garageEntryPending"
];

// Adds to the stand-in profile store what the quest, bonus and round code
// uses. Every write is remembered in store.* and in the shared list of events.
function extendFlowStore(store, { events }) {
  const write = (name, ...args) => events.push([name, ...plain(args)]);
  Object.assign(store, {
    qaState:{}, timeEnergy:{ balance:0, allocation:null }, questBonusClaimDate:null, pointTotal:0, progressSnapshot:{ snapshot:"before-qa" },
    getActiveQaState:() => copy(store.qaState),
    setActiveQaState:(value) => { store.qaState = plain(value); write("save-qa", value); },
    getTimeEnergy:() => copy(store.timeEnergy),
    getQuestBonusClaimDate:() => store.questBonusClaimDate,
    getPointLedger:() => ({ total:store.pointTotal }),
    getFusionLab:() => null,
    getHomeQuests:() => null,
    getProgressSnapshot:() => copy(store.progressSnapshot),
    getActiveProfile:() => ({ displayName:"テスト" }),
    creditTimeEnergy:(amount, eventId) => { write("credit-time-energy", amount, eventId); store.timeEnergy.balance += amount; return true; },
    beginTimeEnergyAllocation:(id, deadline) => { write("begin-time-allocation", id, deadline); store.timeEnergy.allocation = { id, amount:store.timeEnergy.balance, deadline, vehicleIndex:null }; return copy(store.timeEnergy.allocation); },
    lockTimeEnergyVehicle:(id, vehicleIndex) => { const allocation = store.timeEnergy.allocation; if (!allocation || allocation.id !== id) return null; if (allocation.vehicleIndex === null) allocation.vehicleIndex = vehicleIndex; return copy(allocation); },
    commitTimeEnergyAllocation:(id, next, before, options) => { write("commit-time-allocation", id, next); store.timeEnergy = { balance:0, allocation:null }; return true; },
    commitRewardProgressWithPoints:(progress, options) => { write("commit-progress", progress, options); if (options && options.questBonusClaimDate) store.questBonusClaimDate = options.questBonusClaimDate; },
    setRewardProgress:(progress) => write("save-progress", progress),
    setCollectionStages:(stages) => write("save-collection", stages),
    setRecentVehicles:(recent) => write("save-recent", recent),
    appendAcquisitionHistory:(acquisition) => write("save-acquisition", acquisition)
  });
}

// A clock the test moves by hand. Code that asks Date.now() or new Date()
// gets clock.now (milliseconds).
function handClock(clock) {
  return class HandDate extends Date {
    constructor(...args) { if (args.length) super(...args); else super(clock.now); }
    static now() { return clock.now; }
  };
}

const lessonScreens = ["phonics-words-screen", "word-lesson-screen", "dolch-test-screen", "english-talk-screen"];

// Parent settings in which only the given modes have a target today.
const onlyThese = (targets) => ({ dailyTargetCounts:{ ...Object.fromEntries(loadModeSelect().definitions.flatMap((mode) => [[mode.id, 0], [mode.id + "-test", 0]])), ...targets }, enabledModes:{} });

// Like loadModeRuntime, with the quest/bonus/round state real, the larger
// store and a hand-moved clock. The body also receives:
//   set(name, value) … write one of app.js's own variables (e.g. a flag)
//   show(screenId)   … make that screen the one on display
//   eventNames()     … the names of everything saved or spied so far, in order
//   wait(ms)         … move the clock forward
// globals and windowProperties may be functions of { clock, store, events }.
function loadFlowRuntime({ real = [], spies = [], globals = {}, windowProperties = {}, now = Date.UTC(2026, 0, 15, 3), allowErrors = false, ...options } = {}, body) {
  return loadModeRuntime({
    ...options,
    spies,
    real:[...flowCore.filter((name) => !spies.includes(name)), ...real],
    extendStore:extendFlowStore,
    globals:(test) => {
      test.clock.now = now;
      // What the code reports with console.error is kept in events, so a test can see a swallowed failure.
      // A name the pieces still lack must not be swallowed by the app's own try/catch: pass it on, so runApp can add it.
      const report = (...args) => {
        const unknown = args.find((arg) => arg && arg.name === "ReferenceError");
        if (unknown) throw unknown;
        test.events.push(["console.error", ...args.map((arg) => arg && arg.stack ? String(arg.stack) : String(arg))]);
      };
      return { Date:handClock(test.clock), console:{ log() {}, info() {}, warn() {}, debug() {}, error:report }, localStorage:{ getItem:() => null, setItem() {}, removeItem() {} },
        windowProperties:{ MQHomeQuest:homeQuest, ...(typeof windowProperties === "function" ? windowProperties(test) : windowProperties) }, ...(typeof globals === "function" ? globals(test) : globals) };
    }
  }, (runtime) => {
    const set = (name, value) => { runtime.context.__value = value === undefined ? "undefined" : JSON.stringify(value); runtime.get(`${name} = ${value === undefined ? "undefined" : "JSON.parse(__value)"}`); };
    const show = (screenId) => {
      const ids = plain(runtime.get("screens"));
      assert.ok(ids.includes(screenId), `${screenId} is not one of the app's screens`);
      ids.forEach((id) => {
        let element = runtime.document.getElementById(id);
        // The lesson screens are not in index.html: the lesson scripts add them to the page when they load.
        if (!element) { assert.ok(lessonScreens.includes(id), `${id}: the screen is missing from index.html`); element = runtime.document.createElement("section"); element.id = id; element.className = "screen"; runtime.document.getElementById("app").append(element); }
        element.classList.toggle("active", id === screenId);
      });
    };
    // Nothing may fail quietly: an error the app only reported fails the test,
    // unless the test asked for it (allowErrors) and checks events itself.
    const noQuietErrors = (result) => { if (!allowErrors) assert.deepEqual(runtime.events.filter((event) => event[0] === "console.error"), [], "the app reported an error"); return result; };
    const result = body({ ...runtime, set, show, wait:(milliseconds) => { runtime.clock.now += milliseconds; }, eventNames:() => runtime.events.map((event) => event[0]) });
    return result instanceof Promise ? result.then(noQuietErrors) : noQuietErrors(result);
  });
}

// A day on which every quest is done: one mode with a target of 1, played once.
const finishedDay = (today = "2026-01-15") => ({ settings:onlyThese({ normal:1 }), mission:{ date:today, completedCounts:{ normal:1 } }, today });

module.exports = { loadFlowRuntime, extendFlowStore, onlyThese, finishedDay, flowCore };
