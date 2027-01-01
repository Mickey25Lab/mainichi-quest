const test = require("node:test");
const assert = require("node:assert/strict");
const { withModes, loadModeSelect, loadModeKinds, loadModeRuntime, tapStarts, shownModes, missionTargets, questionSourceOf } = require("./mode-select-helper.cjs");
const { runApp, namesReachedFrom, runStartupUntil, createPage, plain } = require("./app-runtime-helper.cjs");
const { loadPlayPanel, columnQuestion, twoDigitQuestion } = require("./play-panel-helper.cjs");
const { loadRewardFlow, friendVehicle } = require("./reward-flow-helper.cjs");
const { loadWordPage } = require("./word-page-helper.cjs");
const learningRecords = require("../dist/scripts/learning-records.js");
const { createProfileStorage } = require("../dist/scripts/profile-storage.js");
const { createFamilySync } = require("../dist/scripts/family-sync.js");
const { createPlayerDelete } = require("../dist/scripts/player-delete.js");

// MQ-147: the mode-select buttons are generated from parentModeDefinitions.
// This pins the generated markup to the buttons that were hand-written in
// index.html before the change.

// The opening tags exactly as they were hand-written in index.html before MQ-147.
const frozenButtonTags = [
  '<button class="mode-select-choice mode-select-number-cards" id="mode-select-number-cards" type="button" data-mode="numbercards">',
  '<button class="mode-select-choice mode-select-count-five" id="mode-select-count-five" type="button" data-mode="countfive">',
  '<button class="mode-select-choice mode-select-counting-1" id="mode-select-counting-1" type="button" data-mode="counting1">',
  '<button class="mode-select-choice mode-select-counting-2" id="mode-select-counting-2" type="button" data-mode="counting2">',
  '<button class="mode-select-choice mode-select-multiplication" id="mode-select-addition1" type="button" data-mode="addition1">',
  '<button class="mode-select-choice mode-select-multiplication" id="mode-select-addition2" type="button" data-mode="addition2">',
  '<button class="mode-select-choice mode-select-multiplication" id="mode-select-subtraction1" type="button" data-mode="subtraction1">',
  '<button class="mode-select-choice mode-select-multiplication" id="mode-select-subtraction2" type="button" data-mode="subtraction2">',
  '<button class="mode-select-choice mode-select-multiplication" id="mode-select-subtraction" type="button" data-mode="subtraction">',
  '<button class="mode-select-choice mode-select-multiplication" id="mode-select-multiplication" type="button" data-mode="multiplication">',
  '<button class="mode-select-choice mode-select-multiplication-2x2" id="mode-select-multiplication-2x2" type="button" data-mode="multiplication2x2">',
  '<button class="mode-select-choice mode-select-multiplication-2x2" id="mode-select-multiplication-2x2-unguided" type="button" data-mode="multiplication2x2-unguided">',
  '<button class="mode-select-choice mode-select-multiplication-2x2" id="mode-select-multiplication-2x2-zero" type="button" data-mode="multiplication2x2-zero">',
  '<button class="mode-select-choice mode-select-multiplication-2x2" id="mode-select-multiplication-3x2" type="button" data-mode="multiplication3x2">',
  '<button class="mode-select-choice mode-select-normal" id="mode-select-normal" type="button" data-mode="normal">',
  '<button class="mode-select-choice mode-select-long-division" id="mode-select-long-division" type="button" data-mode="longdivision">',
  '<button class="mode-select-choice mode-select-phonics" id="mode-select-phonics-part-1" type="button" data-mode="phonics-part-1" data-phonics-lesson="part-1">',
  '<button class="mode-select-choice mode-select-phonics" id="mode-select-phonics-part-2" type="button" data-mode="phonics-part-2" data-phonics-lesson="part-2">',
  '<button class="mode-select-choice mode-select-phonics" id="mode-select-phonics-part-3" type="button" data-mode="phonics-part-3" data-phonics-lesson="part-3">',
  '<button class="mode-select-choice mode-select-phonics" id="mode-select-phonics-part-4" type="button" data-mode="phonics-part-4" data-phonics-lesson="part-4">',
  '<button class="mode-select-choice mode-select-phonics" id="mode-select-phonics-part-5" type="button" data-mode="phonics-part-5" data-phonics-lesson="part-5">',
  '<button class="mode-select-choice mode-select-phonics" id="mode-select-phonics-review" type="button" data-mode="phonics-review" data-phonics-lesson="review">',
  '<button class="mode-select-choice mode-select-phonics" id="mode-select-phonics-words" type="button" data-mode="phonics-words">',
  '<button class="mode-select-choice mode-select-phonics" id="mode-select-dolch-basic" type="button" data-mode="dolch-basic">',
  '<button class="mode-select-choice mode-select-phonics" id="mode-select-dolch-part2" type="button" data-mode="dolch-part2">',
  '<button class="mode-select-choice mode-select-phonics" id="mode-select-dolch-part3" type="button" data-mode="dolch-part3">',
  '<button class="mode-select-choice mode-select-phonics" id="mode-select-english-talk-part1" type="button" data-mode="english-talk-part1">'
];
const frozenInner = '<span class="mode-select-name"></span><span class="mode-select-remaining"></span>';

test("the table makes one button per mode, with unique ids", () => {
  const { definitions, buttons } = loadModeSelect();
  assert.equal(definitions.length, 27);
  assert.equal(buttons.length, definitions.length);
  assert.deepEqual(buttons.map((button) => button.mode), definitions.map((mode) => mode.id));
  assert.equal(new Set(buttons.map((button) => button.id)).size, buttons.length, "button ids must be unique");
  assert.equal(new Set(definitions.map((mode) => mode.id)).size, definitions.length, "mode ids must be unique");
  for (const mode of definitions) {
    assert.match(mode.button, /^[a-z0-9-]+$/, `${mode.id}: button`);
    assert.match(mode.look, /^[a-z0-9-]+$/, `${mode.id}: look`);
  }
});

test("the generated buttons are identical to the hand-written ones they replaced", () => {
  const { markup } = loadModeSelect();
  const expected = "\n" + frozenButtonTags.map((tag) => `          ${tag}\n            ${frozenInner}\n          </button>\n`).join("") + "        ";
  assert.equal(markup, expected);
});

test("index.html no longer hand-writes the buttons and app.js fills the list before any other use", () => {
  // The page as shipped, before app.js runs: an empty list and no button of a mode anywhere.
  const shipped = createPage().document;
  assert.equal(shipped.getElementById("mode-select-list").innerHTML, "");
  assert.equal(shipped.querySelectorAll(".mode-select-choice").length, 0);
  // MQ-155: run app.js from its first statement on the shipped page until the list is filled.
  const filled = runStartupUntil((app) => app.document.getElementById("mode-select-list").children.length > 0);
  // Filling the list is the very first thing app.js does with the page, so
  // nothing can have looked up a button before it was made. (The check above
  // looks up the same list, so it adds no other entry.)
  assert.deepEqual([...new Set(filled.lookups.map((lookup) => lookup.join(" ")))], ["getElementById mode-select-list"]);
  const list = filled.document.getElementById("mode-select-list");
  const { definitions } = loadModeSelect();
  assert.deepEqual(list.children.map((button) => button.id), definitions.map((mode) => "mode-select-" + mode.button));
  assert.deepEqual(list.children.map((button) => button.dataset.mode), definitions.map((mode) => mode.id));
  assert.ok(list.children.every((button) => button.tagName === "BUTTON" && button.classList.contains("mode-select-choice")));
});

test("every mode starts through a launcher named in the table", () => {
  const { definitions, launcherKeys } = loadModeSelect();
  for (const mode of definitions) assert.ok(launcherKeys.includes(mode.start), `${mode.id}: unknown start "${mode.start}"`);
  assert.deepEqual([...new Set(definitions.map((mode) => mode.start))].sort(), [...launcherKeys].sort(), "no unused launcher");
  // MQ-155: tap every button on the stand-in page and see what really starts.
  // A launcher gets the table entry, never the click event (a PointerEvent
  // passed as the mode id once broke the word lessons), so the arguments are
  // compared exactly.
  for (const mode of definitions) {
    const expected = {
      "game":["startGameFromGesture", mode.id],
      "phonics-video":["showPhonicsIntro", mode.phonicsLesson, mode.id],
      "phonics-words":["startPhonicsWordMode", mode.id],
      "word-lesson":["startWordLessonMode", mode.id],
      "english-talk":["startEnglishTalkMode", mode.id]
    }[mode.start];
    assert.deepEqual(tapStarts(mode.id), expected, `${mode.id}: what a tap starts`);
  }
  const starts = Object.fromEntries(definitions.map((mode) => [mode.id, mode.phonicsLesson ? `${mode.start}:${mode.phonicsLesson}` : mode.start]));
  assert.deepEqual(starts, {
    numbercards:"game", countfive:"game", counting1:"game", counting2:"game", addition1:"game", addition2:"game", subtraction1:"game", subtraction2:"game", subtraction:"game",
    multiplication:"game", multiplication2x2:"game", "multiplication2x2-unguided":"game", "multiplication2x2-zero":"game", multiplication3x2:"game", normal:"game", longdivision:"game",
    "phonics-part-1":"phonics-video:part-1", "phonics-part-2":"phonics-video:part-2", "phonics-part-3":"phonics-video:part-3", "phonics-part-4":"phonics-video:part-4", "phonics-part-5":"phonics-video:part-5", "phonics-review":"phonics-video:review",
    "phonics-words":"phonics-words", "dolch-basic":"word-lesson", "dolch-part2":"word-lesson", "dolch-part3":"word-lesson", "english-talk-part1":"english-talk"
  });
});

// MQ-152: code asks the table which kind a mode is instead of listing mode ids.
// These are the id lists exactly as they were written in app.js before MQ-152.
const frozenKinds = {
  column:["multiplication", "subtraction", "addition1", "addition2", "subtraction1", "subtraction2"],
  column2x2:["multiplication3x2", "multiplication2x2", "multiplication2x2-unguided", "multiplication2x2-zero"],
  counting:["countfive", "counting1", "counting2"],
  longDivision:["longdivision"],
  numberCards:["numbercards"],
  countToFive:["countfive", "counting1"],
  numberPick:["countfive", "numbercards", "counting1", "counting2"],
  calculation:["addition1", "addition2", "subtraction1", "subtraction2", "subtraction", "normal", "longdivision", "multiplication", "multiplication2x2", "multiplication2x2-unguided", "multiplication2x2-zero", "multiplication3x2"],
  horizontal:["addition1", "addition2", "subtraction1", "subtraction2"]
};
const frozenWordLessonParts = { "dolch-basic":"part1", "dolch-part2":"part2", "dolch-part3":"part3" };

test("the kind lookups give the same mode ids as the lists they replaced", () => {
  const { definitions } = loadModeSelect();
  const kinds = loadModeKinds(definitions.map((mode) => mode.id));
  for (const [kind, ids] of Object.entries(frozenKinds)) {
    assert.deepEqual(kinds.filter((mode) => mode[kind]).map((mode) => mode.id).sort(), [...ids].sort(), kind);
  }
  assert.deepEqual(Object.fromEntries(kinds.filter((mode) => mode.wordLessonPart).map((mode) => [mode.id, mode.wordLessonPart])), frozenWordLessonParts);
});

test("every game mode has a play kind, and only game modes have one", () => {
  const { definitions } = loadModeSelect();
  const playKinds = ["numbercards", "counting", "column", "column2x2", "division", "longdivision"];
  for (const mode of definitions) {
    if (mode.start === "game") assert.ok(playKinds.includes(mode.play), `${mode.id}: play "${mode.play}"`);
    else assert.equal(mode.play, undefined, `${mode.id}: only game modes have play`);
    assert.equal(Boolean(mode.horizontal), frozenKinds.horizontal.includes(mode.id), `${mode.id}: horizontal`);
    if (mode.horizontal) assert.equal(mode.play, "column", `${mode.id}: horizontal is only for column modes`);
    assert.equal(mode.start === "word-lesson", Boolean(mode.wordLessonPart), `${mode.id}: wordLessonPart`);
  }
  assert.deepEqual(Object.fromEntries(definitions.filter((mode) => mode.play).map((mode) => [mode.id, mode.play])), {
    numbercards:"numbercards", countfive:"counting", counting1:"counting", counting2:"counting", addition1:"column", addition2:"column", subtraction1:"column", subtraction2:"column", subtraction:"column",
    multiplication:"column", multiplication2x2:"column2x2", "multiplication2x2-unguided":"column2x2", "multiplication2x2-zero":"column2x2", multiplication3x2:"column2x2", normal:"division", longdivision:"longdivision"
  });
});

test("an id that is not a mode matches no kind", () => {
  // Ids that exist only in saved data or on Object.prototype must not match.
  for (const mode of loadModeKinds(["", "phonics", "dolch-basic-test", "constructor", "toString", "__proto__"])) {
    assert.deepEqual(mode, { id:mode.id, play:null, column:false, column2x2:false, counting:false, horizontal:false,
      longDivision:false, numberCards:false, countToFive:false, numberPick:false, calculation:false, wordLessonPart:null });
  }
});

// MQ-155: which question maker a round of each game mode really uses. This is
// what the per-mode comparisons in beginRound decide.
test("a round of each game mode takes its questions from that mode's maker", () => {
  const { definitions } = loadModeSelect();
  const sources = Object.fromEntries(definitions.filter((mode) => mode.start === "game").map((mode) => [mode.id, questionSourceOf(mode.id)]));
  assert.deepEqual(sources, {
    numbercards:["makeNumberCardQuestions"], countfive:["makeCountingQuestions", 5, true], counting1:["makeCountingQuestions", 5], counting2:["makeCountingQuestions", 10],
    addition1:["makeBasicArithmeticQuestions", "addition1"], addition2:["makeBasicArithmeticQuestions", "addition2"],
    subtraction1:["makeBasicArithmeticQuestions", "subtraction1"], subtraction2:["makeBasicArithmeticQuestions", "subtraction2"],
    subtraction:["makeSubtractionQuestions"], multiplication:["makeMultiplicationQuestions"],
    multiplication2x2:["makeTwoDigitMultiplicationQuestions", false, false],
    "multiplication2x2-unguided":["makeTwoDigitMultiplicationQuestions", true, false],
    "multiplication2x2-zero":["makeTwoDigitMultiplicationQuestions", false, true],
    multiplication3x2:["makeThreeDigitGuidedMultiplicationQuestions"], normal:["makeQuestions"], longdivision:["makeLongDivisionQuestions"]
  });
});

// MQ-152: what a row must say. One that was forgotten, or written on the wrong kind of mode, fails here.
test("every row of the table says what its kind of mode needs, and nothing else", () => {
  const app = runApp({ take:namesReachedFrom(["parentModeDefinitions", "phonicsYoutubeLessons"]) });
  const modes = app.get("parentModeDefinitions");
  const always = ["id", "label", "detail", "button", "look", "start", "onFor"];
  const byStart = { "game":["play", "questions"], "phonics-video":["phonicsLesson"], "phonics-words":[], "word-lesson":["wordLessonPart"], "english-talk":[] };
  const byPlay = { counting:["countTo"], column2x2:["guides"] };
  const optional = { column:["horizontal"], column2x2:["zeroInOneRow"] };
  const lessons = Object.keys(app.get("phonicsYoutubeLessons"));
  for (const mode of modes) {
    const needed = [...always, ...byStart[mode.start], ...(byPlay[mode.play] || [])];
    assert.deepEqual(needed.filter((field) => mode[field] === undefined), [], `${mode.id}: fields the row lacks`);
    assert.deepEqual(Object.keys(mode).filter((field) => ![...needed, ...(optional[mode.play] || [])].includes(field)), [], `${mode.id}: fields the row should not have`);
    assert.ok(["everyone", "new-players"].includes(mode.onFor), `${mode.id}: onFor "${mode.onFor}"`);
    if (mode.start === "phonics-video") assert.ok(lessons.includes(mode.phonicsLesson), `${mode.id}: no video lesson "${mode.phonicsLesson}"`);
    if (mode.play === "counting") assert.ok([5, 10].includes(mode.countTo), `${mode.id}: countTo`);
    if (mode.play === "column2x2") assert.equal(typeof mode.guides, "boolean", `${mode.id}: guides`);
    if (mode.start !== "game") continue;
    // The real makers, several rounds: the questions are of the kind that the mode's panel can show.
    const kinds = { numbercards:["numbercards"], counting:["counting"], column:mode.horizontal ? ["addition", "basic-subtraction"] : ["multiplication", "subtraction"], column2x2:["multiplication2x2"], division:[undefined], longdivision:[undefined] }[mode.play];
    const questions = Array.from({ length:20 }, () => [...mode.questions(mode)]).flat();
    assert.ok(questions.length >= 100, `${mode.id}: at least five questions a round`);
    assert.ok(questions.every((question) => kinds.includes(question.kind)), `${mode.id}: questions of another kind`);
    if (mode.play === "counting") assert.equal(Math.max(...questions.map((question) => question.value)), mode.countTo, `${mode.id}: the largest number`);
    if (mode.play === "column2x2") assert.equal(questions.some((question) => question.multiplier % 10 === 0), Boolean(mode.zeroInOneRow), `${mode.id}: zeroInOneRow goes with multipliers that end in 0`);
  }
  assert.deepEqual(app.autoNames, []);
});

test("which 2x2 modes point out the digits, and which write ×20 in one row", () => {
  const chosen = (field, value) => loadModeSelect().definitions.filter((mode) => mode[field] === value).map((mode) => mode.id);
  assert.deepEqual(chosen("guides", true), ["multiplication2x2", "multiplication3x2"]);
  assert.deepEqual(chosen("guides", false), ["multiplication2x2-unguided", "multiplication2x2-zero"]);
  assert.deepEqual(chosen("zeroInOneRow", true), ["multiplication2x2-zero"]);
});

// MQ-152: the ids exactly as they were listed in app.js. A mode added later must never be on by itself for a child who already plays.
const onForEveryone = ["numbercards", "counting1", "counting2", "multiplication", "multiplication2x2", "multiplication2x2-unguided", "normal", "longdivision",
  "phonics-part-1", "phonics-part-2", "phonics-part-3", "phonics-part-4", "phonics-part-5", "phonics-review"];

// The modes that are on for a player made now, as saved by the real profile store.
const modesOfNewPlayer = () => runApp({ take:["parentModeDefinitions", "createNewPlayer"], page:false, globals:() => {
  const texts = new Map();
  return { profileStore:createProfileStorage({ getItem:(key) => texts.get(key) ?? null, setItem:(key, value) => { texts.set(key, String(value)); }, removeItem:(key) => { texts.delete(key); } }) };
} }, (app, { profileStore }) => {
  const { profileId } = app.get("createNewPlayer")("あたらしい");
  return Object.entries(profileStore.getProfileLearningSettings(profileId).dailyTargetCounts).filter(([, target]) => target === 1).map(([id]) => id);
});

test("which modes are on before a parent has chosen anything", () => {
  const ids = loadModeSelect().definitions.map((mode) => mode.id);
  const { parent, child } = missionTargets({});
  assert.deepEqual(child, parent);
  // えいごのことば パート1 is on through the test it was merged with: that one was never in the list of later modes. Intended (Kimi, 2026-12-31).
  assert.deepEqual(ids.filter((id) => parent[id] === 1), ids.filter((id) => onForEveryone.includes(id) || id === "dolch-basic"));
  assert.deepEqual(ids.filter((id) => parent[id] !== 1 && parent[id] !== 0), []);
  assert.deepEqual(modesOfNewPlayer(), ids); // Every mode, たし算 and ひき算 パート1・2 included (Kimi, 2026-12-31).
});

test("the modes that app.js still names one by one are in the table", () => {
  const { definitions } = loadModeSelect();
  const app = runApp({ take:["defaultGameModeId", "mergedModeIds"], page:false });
  assert.equal(definitions.find((mode) => mode.id === app.get("defaultGameModeId"))?.start, "game", "the mode before one is chosen");
  // Saved data: a merged mode keeps reading the setting of the mode it took over, which is no longer a mode itself.
  assert.deepEqual(plain(app.get("mergedModeIds")), { "dolch-basic":"dolch-basic-test", "dolch-part2":"dolch-part2-test", "dolch-part3":"dolch-part3-test" });
  for (const [id, old] of Object.entries(app.get("mergedModeIds"))) assert.deepEqual([id, old].map((name) => definitions.some((mode) => mode.id === name)), [true, false], id);
});

// MQ-152: places outside the table that name every part of えいごのことば by hand (the word lists and the saved results in
// scripts/word-lesson.js and dolch-test.js, the copy for the cloud in family-sync.js, deleting a player in player-delete.js).
test("every part of the word lessons has its own words and results, which are backed up and deleted with the player", async () => {
  const parts = loadModeSelect().definitions.filter((mode) => mode.start === "word-lesson").map((mode) => ({ part:mode.wordLessonPart, words:Number(/(\d+) words/.exec(mode.detail)?.[1]) }));
  const texts = new Map();
  const storage = { get length() { return texts.size; }, key:(index) => [...texts.keys()][index] ?? null, getItem:(key) => texts.get(key) ?? null, setItem:(key, value) => { texts.set(key, String(value)); }, removeItem:(key) => { texts.delete(key); } };
  const store = createProfileStorage(storage);
  const { profileId } = store.createProfile("そら");
  store.createProfile("うみ");
  const asked = new Set();
  for (const { part, words } of parts) {
    const page = loadWordPage();
    page.start(profileId, part);
    await page.flush();
    await page.answerAll();
    const list = Object.keys(JSON.parse(page.storage.get(page.api.historyKey(profileId, part))).runs[0].mistakes);
    assert.equal(list.length, words, `${part}: as many words as the mode says`);
    asked.add([...list].sort().join());
    page.storage.forEach((value, key) => { assert.ok(!texts.has(key), `${part}: writes over ${key}`); texts.set(key, value); });
  }
  assert.equal(asked.size, parts.length, "no two parts ask the same words");
  let sent = null;
  const sync = createFamilySync({ storage, createStore:createProfileStorage, readLinks:() => ({ user:profileId }), api:async (method, _, body) => { sent = body.profile; return { save:{ version:1, savedAt:1 } }; } });
  assert.equal(await sync.save("user"), "saved");
  assert.equal(Object.keys(sent.deviceRecords.dolch).length, parts.length, "family-sync.js: DOLCH_PARTS");
  assert.equal((await createPlayerDelete({ storage, api:async () => ({ ok:true }) }).remove({ profileId, typedName:"そら" })).status, "deleted");
  assert.deepEqual([...texts.keys()].filter((key) => key.includes(profileId) && !key.startsWith("mq-family:")), [], "player-delete.js: DOLCH_PARTS");
});

// MQ-152: adding a mode is adding a row to the table. A new row of each kind is put into the
// running app; it must work exactly like the mode it was copied from. Code that still
// listed the known ids of a kind would treat the new one differently.
const newModeId = "brand-new-mode";
const asModel = (value, model) => JSON.parse(JSON.stringify(plain(value)).replaceAll(newModeId, model));

test("a mode added to the table is played like the others of its kind", async () => {
  // hint … tap ヒント first; answers … the keys tapped, one after the other
  const play = (mode, { questions, hint, answers }) => loadPlayPanel({
    real:["setupCounting", "renderCounting", "updateAssistButton", "inputCountingAnswer", "useAssist"], startup:["inputCountingAnswer", "useAssist"]
  }, async (panel) => {
    const seen = [], { document } = panel;
    // The whole play screen, and what the round has noted so far.
    const look = () => seen.push([document.getElementById("play-screen").innerHTML, panel.state("current")]);
    const tap = (digit) => document.getElementById("counting-keypad-grid").hidden ? panel.press(digit) : document.querySelectorAll(".counting-key").find((key) => key.dataset.countingNumber === digit).click();
    await panel.start(mode, questions); look();
    if (hint) { document.getElementById("assist-button").click(); look(); }
    for (const digit of answers) { tap(digit); look(); panel.elapse(800); look(); }
    panel.elapse(10000); look();
    return plain({ seen, spies:Object.fromEntries(Object.entries(panel.spies).map(([name, spy]) => [name, spy.calls.length])) });
  });
  const counting = (value) => ({ kind:"counting", id:`counting-10-${value}`, value, quotient:value, remainder:0 });
  const cases = [
    ["addition1", [columnQuestion("addition", 3, 4, 7), columnQuestion("addition", 2, 4, 6)], "7", "8"],
    ["subtraction", [columnQuestion("subtraction", 503, 315, 188), columnQuestion("subtraction", 83, 47, 36)], "881", "981"],
    ["multiplication", [columnQuestion("multiplication", 12, 3, 36), columnQuestion("multiplication", 11, 3, 33)], "63", "64"],
    ["multiplication2x2", [twoDigitQuestion(24, 13), twoDigitQuestion(31, 12)], "2742213", "28"],
    ["multiplication2x2-unguided", [twoDigitQuestion(24, 13), twoDigitQuestion(31, 12)], "2742213", "28"],
    ["multiplication2x2-zero", [twoDigitQuestion(24, 20), twoDigitQuestion(31, 12)], "0840", "1"],
    ["multiplication3x2", [twoDigitQuestion(124, 13), twoDigitQuestion(131, 12)], "273", "28"],
    ["counting1", [counting(3), counting(4)], "3", "5"],
    ["counting2", [counting(3), counting(4)], "3", "5"]
  ];
  for (const [model, questions, right, wrong] of cases) {
    for (const round of [{ answers:right }, { answers:wrong }, { hint:true, answers:"" }]) {
      const known = await play(model, { questions, ...round });
      assert.notDeepEqual(known.seen.at(-1), known.seen[0], `${model}: the round went on`);
      assert.deepEqual(await withModes([{ like:model, id:newModeId }], () => play(newModeId, { questions, ...round })), known, `${model} ${JSON.stringify(round)}`);
    }
  }
});

// A whole day with one mode, from the tap on its button to the bonus: a right answer, a wrong one, a hint, the review, the result.
// Everything between the page and the saved texts is the app's own code (tests/reward-flow-helper.cjs).
const playDay = (mode, { onSaved, ...old } = {}) => loadRewardFlow({
  saved:Object.fromEntries(Array.from({ length:20 }, (_, index) => [index, friendVehicle(4, 3)])), // Far from the next picture, so that no movie comes in between.
  entries:["modeSelectButtonsMarkup", "modeLaunchers", "windowStaysOpen", "renderModeSelectMission", "useAssist", "chooseNumberCard", "inputCountingAnswer", "openParentSettings", "changeParentTarget"],
  spies:["primeBackgroundMusicFromGesture", "playStartSound", "audioContext", "resumeAudioContext", "playNumberCardCorrectSound",
    "showPhonicsIntro", "startPhonicsWordMode", "startWordLessonMode", "startEnglishTalkMode", "renderParentFreePlaySettings"],
  startup:["modeSelectButtonsMarkup", "modeLaunchers"],
  globals:(device) => { device.window.MQLearningRecords = learningRecords; return {}; }
}, async (flow) => {
  const seen = {}, { state, store } = flow, profileId = store.getActiveProfileId();
  const ids = flow.get("parentModeDefinitions").map((row) => row.id);
  // The parent turns everything off, then this mode on, to once a day.
  const settings = { enabledModes:{}, energyMultipliers:{}, dailyTargetCounts:Object.fromEntries(ids.flatMap((id) => [[id, 0], [`${id}-test`, 0]])), ...old };
  store.setProfileLearningSettings(profileId, settings);
  flow.get("openParentSettings")();
  const row = () => flow.el("parent-mode-settings").children.find((line) => line.dataset.mode === mode);
  row().querySelector(".parent-target-control").lastElementChild.click();
  seen.parent = row().innerHTML;
  store.setProfileLearningSettings(profileId, plain(flow.get("parentSettingsDrafts").get(profileId)));
  onSaved?.(plain(store.getProfileLearningSettings(profileId)));
  flow.get("renderModeSelectMission")();
  const button = flow.document.querySelector(`.mode-select-choice[data-mode="${mode}"]`);
  seen.before = [button.innerHTML, flow.document.querySelectorAll(".mode-select-choice").filter((other) => !other.hidden).length];
  state.preparedInitialVehicleIndex = 0;
  button.click();
  state.questions = state.questions.slice(0, 3);
  const at = (index) => flow.passUntil(() => flow.ready() && state.initialIndex === index, 20000, `question ${index + 1}`);
  const look = (name) => { seen[name] = [flow.el("play-screen").innerHTML, state.mode, state.current]; };
  await at(0); look("first");
  flow.answer(); look("right");
  await at(1);
  if (state.numberCards) flow.get("chooseNumberCard")(2);
  else if (state.counting) flow.get("inputCountingAnswer")(state.current.value + 1);
  else flow.answer(false);
  await flow.pass(600); look("wrong");
  if (state.numberCards || state.counting) { await flow.passUntil(flow.ready, 5000, "another try"); flow.answer(); }
  await at(2);
  flow.get("useAssist")(); look("hint");
  flow.answer();
  // The review of the wrong and the helped question, where the mode has one.
  let reviewed = 0;
  while (!flow.active().includes("result-screen")) {
    await flow.passUntil(() => (state.phase === "retry" && flow.ready()) || flow.active().includes("result-screen"), 20000, "the review or the result");
    if (flow.active().includes("result-screen")) break;
    look(`review ${++reviewed}`);
    flow.answer();
  }
  const saved = flow.onDisk();
  Object.assign(seen, { reviewed, result:flow.el("result-screen").innerHTML, saved, bestTime:store.getBestTime(), records:learningRecords.read(flow.localStorage, profileId), counts:store.getDailyMission().completedCounts });
  flow.get("endToModeSelect")();
  await flow.pass(1000);
  seen.after = [button.innerHTML, button.classList.contains("is-complete"), flow.el("quest-bonus-continue").hidden];
  return plain(seen);
});

test("energy levels saved before MQ-39 are kept but change nothing", async () => {
  for (const mode of ["normal", "numbercards"]) {
    const plainDay = await playDay(mode);
    for (const level of ["almost-zero", "small", "large"]) {
      const kept = {};
      const day = await playDay(mode, { energyMultipliers:{ [mode]:level }, freePlayEnabled:true, freePlayEnergyMode:"almost-zero", onSaved:(settings) => Object.assign(kept, settings) });
      assert.deepEqual(day.saved, plainDay.saved, `${mode}, ${level}: the same energy as without a level`);
      assert.deepEqual([kept.energyMultipliers, kept.freePlayEnergyMode, kept.dailyTargetCounts[mode]], [{ [mode]:level }, "almost-zero", 1], `${mode}, ${level}: still in the save after the parent changes the target`);
    }
  }
});

test("a mode added to the table works from its button to the day's bonus", async () => {
  const games = loadModeSelect().definitions.filter((mode) => mode.start === "game");
  const reviewsNothing = ["countfive", "numbercards", "counting1", "counting2"];
  for (const { id:model, label, detail } of games) {
    const known = await playDay(model);
    // What one round does, so that the comparison below is not between two rounds in which nothing happened.
    assert.equal(known.before[1], 1, `${model}: the only mode on the list`);
    assert.equal(known.reviewed, reviewsNothing.includes(model) ? 0 : 2, `${model}: the questions reviewed`);
    assert.deepEqual(known.counts, { [model]:1 }, `${model}: counted once for today`);
    assert.deepEqual([known.records.length, known.records[0].mode, known.records[0].result.total], [1, model, 3], `${model}: the learning record`);
    assert.equal(typeof known.bestTime, "number", `${model}: the best time`);
    assert.ok(known.saved.progress[0].energy > 3 && known.saved.points > 0, `${model}: energy and points`);
    assert.equal(known.saved.timeEnergy > 0, !reviewsNothing.includes(model), `${model}: time energy for a quick answer`);
    assert.deepEqual(known.after.slice(1), [true, false], `${model}: done for today, and the bonus is offered`);
    const added = await withModes([{ like:model, id:newModeId }], () => playDay(newModeId));
    assert.deepEqual(asModel(added, model), known, `a copy of ${model}`);
    await withModes([{ like:model, id:newModeId, label:"あたらしい", ...(detail ? { detail:"ためし" } : {}) }], () => {
      assert.deepEqual(tapStarts(newModeId), ["startGameFromGesture", newModeId]);
      assert.equal(missionTargets({}).child[newModeId], 0, "off for a child who already plays");
      assert.ok(modesOfNewPlayer().includes(newModeId), "on for a new player");
      const shown = shownModes({ dailyTargetCounts:{ [newModeId]:1 } });
      assert.deepEqual([shown[newModeId].title, shown[newModeId].detail, shown[newModeId].hidden], ["あたらしい", detail ? "ためし" : "", false]);
      assert.equal(shown[model].title, label);
    });
  }
});

test("an English mode added to the table starts, is recorded and is counted under its own id", async () => {
  // The lesson itself has its own tests; here it only starts, and is finished or left.
  const run = (mode, finish) => {
    const lesson = { begin() {}, quit() {}, start:(options) => { lesson.options = options; return Promise.resolve(); } };
    const begun = [];
    const lessons = { MQPhonicsLesson:lesson, MQWordLesson:lesson, MQEnglishTalk:lesson, MQLearningRecords:{ begin:(_, profileId, id) => { begun.push(id); return { mark() {}, finish() { begun.push("finished"); }, quit() { begun.push("quit"); } }; } } };
    return loadModeRuntime({ real:["startPhonicsWordMode", "startWordLessonMode", "startEnglishTalkMode", "studyLog", "beginStudyLog", "finishStudyLog", "quitStudyLog"], spies:["openPhonicsRewardSelection"],
      settings:{ dailyTargetCounts:{ [mode]:1 } }, globals:() => { begun.length = 0; lesson.options = null; return { localStorage:{}, windowProperties:lessons }; } }, (runtime) => {
      runtime.tap(mode);
      assert.ok(lesson.options, `${mode}: the tap starts the lesson`);
      const { part = null } = lesson.options;
      runtime.events.length = 0;
      if (finish) lesson.options.onComplete(); else lesson.options.onQuit();
      return { part, begun:[...begun], events:plain(runtime.events) };
    });
  };
  for (const { id:model, start, phonicsLesson } of loadModeSelect().definitions.filter((mode) => mode.start !== "game")) {
    await withModes([{ like:model, id:newModeId }], () => {
      assert.deepEqual(asModel(tapStarts(newModeId), model), tapStarts(model), model);
      assert.equal(missionTargets({}).child[newModeId], 0, "off for a child who already plays");
      assert.ok(modesOfNewPlayer().includes(newModeId), "on for a new player");
      if (start === "phonics-video") { assert.deepEqual(tapStarts(newModeId), ["showPhonicsIntro", phonicsLesson, newModeId]); return; }
      for (const finish of [true, false]) {
        const added = run(newModeId, finish);
        assert.deepEqual(added.begun, [newModeId, finish ? "finished" : "quit"], `${model}: the learning record`);
        assert.deepEqual(added.events, finish ? [["save-mission", { [newModeId]:1 }], ["openPhonicsRewardSelection"]] : [], `${model}: counted when finished, not when left`);
        assert.deepEqual(asModel(added, model), run(model, finish), `a copy of ${model}`);
      }
    });
  }
});