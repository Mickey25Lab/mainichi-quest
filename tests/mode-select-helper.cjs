// MQ-147: the mode-select buttons are generated from parentModeDefinitions in
// dist/app.js instead of being hand-written in dist/index.html. Tests use this
// helper to run the real table and generator and look at the result.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const app = fs.readFileSync(path.resolve(__dirname, "../dist/app.js"), "utf8");

function sourceBetween(startMarker, endMarker) {
  const start = app.indexOf(startMarker);
  assert.ok(start >= 0, `${startMarker} is missing from app.js`);
  const end = app.indexOf(endMarker, start);
  assert.ok(end > start, `${endMarker} is missing after ${startMarker}`);
  return app.slice(start, end);
}

function loadModeSelect() {
  const table = sourceBetween("const parentModeDefinitions = Object.freeze([", "\n  ]);") + "\n  ]);";
  const generator = sourceBetween("function modeSelectButtonsMarkup(definitions) {", "\n  }\n") + "\n  }\n";
  const launchers = sourceBetween("const modeLaunchers = Object.freeze({", "\n  });") + "\n  });";
  const context = vm.createContext({});
  vm.runInContext(`${table}\n${generator}\n${launchers}\nthis.result = { definitions:parentModeDefinitions, markup:modeSelectButtonsMarkup(parentModeDefinitions), launcherKeys:Object.keys(modeLaunchers) };`, context);
  const { definitions, markup, launcherKeys } = context.result;
  const buttons = [...markup.matchAll(/<button ([^>]*)>/g)].map((match) => {
    const attributes = Object.fromEntries([...match[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]));
    return { tag:match[0], id:attributes.id, classes:attributes.class.split(" "), mode:attributes["data-mode"], attributes };
  });
  return { definitions:JSON.parse(JSON.stringify(definitions)), markup, buttons, launcherKeys, launchersSource:launchers };
}

function startOf(modeId) {
  const mode = loadModeSelect().definitions.find((definition) => definition.id === modeId);
  assert.ok(mode, `${modeId} is not in parentModeDefinitions`);
  return mode.start;
}

// MQ-152: the kind of each mode (which panel and input it uses) is looked up
// from the table. This runs the real lookups from app.js for the given ids.
function loadModeKinds(modeIds) {
  const table = sourceBetween("const parentModeDefinitions = Object.freeze([", "\n  ]);") + "\n  ]);";
  const lookups = sourceBetween("const modeDefinitionById = new Map(", "\n  const parentEnergyLevels");
  const context = vm.createContext({ modeIds:JSON.stringify(modeIds) });
  vm.runInContext(`${table}\n${lookups}\nthis.result = JSON.stringify(JSON.parse(modeIds).map((id) => ({ id, play:modePlayOf(id) ?? null, column:isColumnMode(id), column2x2:isColumn2x2Mode(id), counting:isCountingMode(id), horizontal:isHorizontalArithmeticMode(id), wordLessonPart:wordLessonPartOf(id) ?? null })));`, context);
  return JSON.parse(context.result);
}

// ---------------------------------------------------------------------------
// MQ-155: the modes at work. The real table, mode-select screen, launchers,
// today's-quest counting and parent settings from app.js run together on a
// stand-in page; only what lies beyond them (the game itself, the lessons,
// sound, saving) is replaced.
// ---------------------------------------------------------------------------
const { runApp, startupStatementsUsing, statementDeclaring, spy, plain } = require("./app-runtime-helper.cjs");

const modeCore = [
  "$", "parentModeDefinitions", "modeSelectButtonsMarkup", "modeDefinitionById", "modePlayOf", "isColumnMode", "isColumn2x2Mode", "isCountingMode",
  "isHorizontalArithmeticMode", "wordLessonPartOf", "parentEnergyLevels", "childEnergyPresentation", "mergedModeIds",
  "activeLearningSettings", "normalizedMissionTarget", "dailyMissionState", "missionOverview", "renderModeSelectMission", "isModeAvailableForMission",
  "activeMissionAttempt", "lastDailyMissionCompletion", "beginDailyMissionAttempt", "cancelDailyMissionAttempt", "dailyMissionCompletionTransition", "completeDailyMissionRound", "countDailyMission",
  "questStartTimer", "endQuestStart", "acceptQuestStart", "modeLaunchers",
  "parentModeSetting", "storedModeSetting", "cloneParentSettings", "parentSettingsProfileId", "parentSettingsDrafts", "parentDraftForProfile", "setAllParentTargetsToZero"
];
// The five ways a tap on a mode-select button can start a mode.
const modeStarters = ["startGameFromGesture", "showPhonicsIntro", "startPhonicsWordMode", "startWordLessonMode", "startEnglishTalkMode"];
const emptySettings = () => ({ enabledModes:{}, energyMultipliers:{}, dailyTargetCounts:{} });

// A stand-in for the profile store that keeps everything in memory and
// records what the app saved. No real storage is touched.
function makeProfileStore({ profileId = "profile-1", settings = {}, mission = null, pointTotal = 0, events = [] } = {}) {
  const store = {
    activeProfileId:profileId,
    settingsByProfile:{ [profileId]:{ ...emptySettings(), ...settings } },
    mission,
    savedMissions:[],
    savedSettings:[],
    getActiveProfileId:() => store.activeProfileId,
    getProfileLearningSettings:(id) => { store.settingsRequests.push(id); return JSON.parse(JSON.stringify(store.settingsByProfile[id] || emptySettings())); },
    setProfileLearningSettings:(id, value) => { store.savedSettings.push([id, plain(value)]); store.settingsByProfile[id] = plain(value); },
    getDailyMission:() => store.mission ? JSON.parse(JSON.stringify(store.mission)) : null,
    setDailyMission:(value) => { store.mission = plain(value); store.savedMissions.push(plain(value)); events.push(["save-mission", plain(value.completedCounts)]); },
    getPointLedger:() => ({ total:pointTotal }),
    getTimeEnergy:() => ({ balance:0, allocation:null }),
    getQuestBonusClaimDate:() => null,
    settingsRequests:[]
  };
  return store;
}

// real  … more names from app.js whose real code should run
// spies … names from app.js to replace by a recorder (they must still exist in app.js);
//         spyResult(name) is what the recorder returns
// The body receives the running app plus: store, spies, clock, definitions, button(id), tap(id),
// and events: what was saved and which spies were called, in the order it happened.
// extendStore(store, { events, clock }) … add what the test needs to the stand-in profile store
// startup … more names; the work app.js does at startup with each of them also runs
// globals … an object, or a function of { clock, store, events } returning one
function loadModeRuntime({ real = [], spies = [], spyResult = () => undefined, settings = {}, mission = null, today = "2026-01-15", profileId = "profile-1", globals = {}, extendStore = null, startup:moreStartup = [] } = {}, body) {
  spies.forEach(statementDeclaring);
  const take = [...new Set([...modeCore, ...real])].filter((name) => !spies.includes(name) && !(name in globals));
  // The work app.js does at startup for the modes: fill the list, wire the
  // mode buttons, wire the parent's all-off button. (A test that depends on
  // one of them checks the result, e.g. the number of click listeners.)
  const startup = [
    ...startupStatementsUsing("modeSelectButtonsMarkup", "parentModeDefinitions"),
    ...startupStatementsUsing("modeLaunchers"),
    ...startupStatementsUsing("setAllParentTargetsToZero"),
    ...moreStartup.flatMap((name) => { const found = startupStatementsUsing(name); assert.ok(found.length, `app.js does nothing with "${name}" at startup`); return found; })
  ];
  const make = () => {
    const clock = { today };
    const events = [];
    const store = makeProfileStore({ profileId, settings, mission, events });
    if (extendStore) extendStore(store, { events, clock });
    const recorders = Object.fromEntries(spies.map((name) => [name, spy(spyResult(name), (args) => events.push([name, ...plain(args)]))]));
    return {
      profileStore:store, japanDateKey:() => clock.today, qaDailyBonusScenario:() => false, qaProgressModeEnabled:() => false,
      questBonusClaimedDate:() => null, levelSystem:{ levelAt:() => 1 },
      ...recorders, ...(typeof globals === "function" ? globals({ clock, store, events }) : globals),
      __test:{ clock, store, recorders, events }
    };
  };
  return runApp({ take, startup, globals:make }, (app, supplied) => {
    const { clock, store, recorders, events } = supplied.__test;
    const definitions = plain(app.get("parentModeDefinitions"));
    const button = (modeId) => {
      const mode = definitions.find((definition) => definition.id === modeId);
      assert.ok(mode, `${modeId} is not in parentModeDefinitions`);
      const element = app.document.getElementById("mode-select-" + mode.button);
      assert.ok(element, `${modeId}: the mode-select button is missing`);
      return element;
    };
    // Every call made to a spy so far, in order: [name, ...arguments].
    const spyCalls = () => spies.flatMap((name) => recorders[name].calls.map((args) => [name, ...args]));
    return body({ ...app, store, clock, events, spies:recorders, spyCalls, definitions, button, tap:(modeId) => button(modeId).click() });
  });
}

// One entry of the mode table, as plain data.
function modeEntry(modeId) {
  const mode = loadModeSelect().definitions.find((definition) => definition.id === modeId);
  assert.ok(mode, `${modeId} is not in parentModeDefinitions`);
  return mode;
}

// What a tap on the mode's button starts: [function name, ...arguments].
// Exactly one starter must be called, once.
function tapStarts(modeId) {
  return loadModeRuntime({ spies:modeStarters }, (runtime) => {
    assert.equal(runtime.button(modeId).listenerCount("click"), 1, `${modeId}: one click listener`);
    runtime.tap(modeId);
    const calls = runtime.spyCalls();
    assert.equal(calls.length, 1, `${modeId}: a tap must start exactly one thing`);
    return plain(calls[0]);
  });
}

// What the child sees on each mode-select button with the given parent
// settings: { [modeId]: { title, detail, hidden, energyClass } }.
function shownModes(settings = {}) {
  return loadModeRuntime({ settings }, (runtime) => {
    runtime.get("renderModeSelectMission")();
    return Object.fromEntries(runtime.definitions.map((mode) => {
      const element = runtime.button(mode.id);
      const name = element.querySelector(".mode-select-name");
      return [mode.id, {
        title:name.querySelector("b")?.textContent ?? null,
        detail:name.querySelector("small")?.textContent ?? "",
        nameText:name.textContent,
        hidden:element.hidden,
        energyClass:element.querySelector(".mode-select-energy").className
      }];
    }));
  });
}

// Today's target of every mode with the given saved settings, as the parent
// screen sees it and as the child's quest list counts it (0 = not offered).
function missionTargets(settings = {}) {
  return loadModeRuntime({ settings }, (runtime) => {
    const stored = plain(runtime.get("activeLearningSettings")());
    const overview = runtime.get("missionOverview")();
    const parent = {}, child = {};
    for (const mode of runtime.definitions) {
      runtime.context.__mode = mode.id;
      runtime.context.__settings = JSON.stringify(stored);
      parent[mode.id] = runtime.get("parentModeSetting(JSON.parse(__settings), __mode).target");
      child[mode.id] = plain(overview.items).find((item) => item.id === mode.id)?.target ?? 0;
    }
    return { parent, child };
  });
}

// Which question maker a round of the mode uses: [maker name, ...arguments].
const questionMakers = ["makeLongDivisionQuestions", "makeNumberCardQuestions", "makeBasicArithmeticQuestions", "makeSubtractionQuestions", "makeMultiplicationQuestions",
  "makeThreeDigitGuidedMultiplicationQuestions", "makeTwoDigitMultiplicationQuestions", "makeCountingQuestions", "makeQuestions"];
function questionSourceOf(modeId) {
  return loadModeRuntime({ real:["beginRound"], spies:questionMakers, spyResult:() => [{}], globals:() => {
    const state = { mode:null, runId:0, rewardProgress:[] };
    return { state, setGameMode:(mode) => { state.mode = mode; } };
  } }, (runtime) => {
    for (const name of questionMakers) runtime.spies[name].calls.length = 0;
    runtime.get("beginRound")(modeId);
    const calls = runtime.spyCalls();
    assert.equal(calls.length, 1, `${modeId}: a round must take its questions from exactly one maker`);
    return plain(calls[0]);
  });
}

module.exports = { loadModeSelect, loadModeKinds, startOf, loadModeRuntime, modeEntry, tapStarts, shownModes, missionTargets, questionSourceOf, modeStarters, makeProfileStore };
