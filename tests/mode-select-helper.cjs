// MQ-147: the mode-select buttons are generated from parentModeDefinitions in
// dist/app.js instead of being hand-written in dist/index.html. Tests use this
// helper to run the real table and generator and look at the result.
const assert = require("node:assert/strict");
const { runApp, withEditedStatement, startupStatementsUsing, statementDeclaring, spy, plain } = require("./app-runtime-helper.cjs");

function loadModeSelect() {
  const app = runApp({ take:["parentModeDefinitions", "modeSelectButtonsMarkup", "modeLaunchers"], page:false });
  const definitions = plain(app.get("parentModeDefinitions"));
  const markup = app.get("modeSelectButtonsMarkup(parentModeDefinitions)");
  const launcherKeys = plain(app.get("Object.keys(modeLaunchers)"));
  const buttons = [...markup.matchAll(/<button ([^>]*)>/g)].map((match) => {
    const attributes = Object.fromEntries([...match[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]));
    return { tag:match[0], id:attributes.id, classes:attributes.class.split(" "), mode:attributes["data-mode"], attributes };
  });
  return { definitions, markup, buttons, launcherKeys };
}

function startOf(modeId) {
  const mode = loadModeSelect().definitions.find((definition) => definition.id === modeId);
  assert.ok(mode, `${modeId} is not in parentModeDefinitions`);
  return mode.start;
}

const modeLookups = ["modeDefinitionById", "modePlayOf", "isColumnMode", "isColumn2x2Mode", "isLongDivisionMode", "isNumberCardsMode", "isCountingMode", "isCountToFiveMode",
  "isNumberPickMode", "isCalculationMode", "isHorizontalArithmeticMode", "wordLessonPartOf", "defaultGameModeId"];

// MQ-152: the kind of each mode (which panel and input it uses) is looked up
// from the table. This runs the real lookups from app.js for the given ids.
function loadModeKinds(modeIds) {
  const app = runApp({ take:["parentModeDefinitions", ...modeLookups], page:false });
  const ask = (name, id) => app.get(name)(id);
  return modeIds.map((id) => ({ id, play:ask("modePlayOf", id) ?? null, column:ask("isColumnMode", id), column2x2:ask("isColumn2x2Mode", id), counting:ask("isCountingMode", id), horizontal:ask("isHorizontalArithmeticMode", id),
    longDivision:ask("isLongDivisionMode", id), numberCards:ask("isNumberCardsMode", id), countToFive:ask("isCountToFiveMode", id), numberPick:ask("isNumberPickMode", id), calculation:ask("isCalculationMode", id), wordLessonPart:ask("wordLessonPartOf", id) ?? null }));
}

// ---------------------------------------------------------------------------
// MQ-155: the modes at work. The real table, mode-select screen, launchers,
// today's-quest counting and parent settings from app.js run together on a
// stand-in page; only what lies beyond them (the game itself, the lessons,
// sound, saving) is replaced.
// ---------------------------------------------------------------------------

const modeCore = [
  "$", "parentModeDefinitions", "modeSelectButtonsMarkup", ...modeLookups, "mergedModeIds",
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
      state:{ showingOtherWindowSave:false }, // MQ-211
      profileStore:store, japanDateKey:() => clock.today, qaDailyBonusScenario:() => false, qaProgressModeEnabled:() => false,
      questBonusClaimedDate:() => null, levelSystem:{ levelAt:() => 1 },
      homeQuestScreen:{ render:() => ({ total:0, open:0 }), listOpen:() => false, openList() {}, closeList() {} },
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
// settings: { [modeId]: { title, detail, hidden } }.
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
        hidden:element.hidden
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
  return loadModeRuntime({ real:["beginRound", "makeModeQuestions"], spies:questionMakers, spyResult:() => [{}], globals:() => {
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

// MQ-152: runs `run` with rows added to the mode table, as if they had been written in app.js.
// rows … [{ like, id, ...changes }]: a copy of the row of `like` with another id, a button of its own, and the rule for a new mode
//        (onFor:"new-players"). changes replaces more of its fields; undefined leaves the field out.
async function withModes(rows, run) {
  return withEditedStatement("parentModeDefinitions", (text) => {
    const lines = text.split("\n"), rowOf = (id) => lines.find((line) => line.includes(`{ id:"${id}",`));
    const added = rows.map(({ like, id, ...changes }) => {
      let row = rowOf(like);
      assert.ok(row, `${like} is not in parentModeDefinitions`);
      for (const [field, value] of Object.entries({ id, button:id, onFor:"new-players", ...changes })) {
        const written = new RegExp(`(, | )${field}:("[^"]*"|[^,"]+?)(?=, | \\}\\))`);
        assert.match(row, written, `${like}: ${field}`);
        row = row.replace(written, (_, gap) => value === undefined ? "" : `${gap}${field}:${JSON.stringify(value)}`);
      }
      return row.replace(/,?$/, "");
    });
    const end = text.lastIndexOf("\n  ]);");
    assert.ok(end > 0, "the end of the mode table");
    return `${text.slice(0, end)},\n${added.join(",\n")}${text.slice(end)}`;
  }, run);
}

module.exports = { withModes, loadModeSelect, loadModeKinds, startOf, loadModeRuntime, modeEntry, tapStarts, shownModes, missionTargets, questionSourceOf, modeStarters, makeProfileStore };
