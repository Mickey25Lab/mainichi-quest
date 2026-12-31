const test = require("node:test");
const assert = require("node:assert/strict");
const { loadModeSelect, loadModeKinds, tapStarts, questionSourceOf } = require("./mode-select-helper.cjs");
const { runStartupUntil, createPage, plain } = require("./app-runtime-helper.cjs");
const { loadPlayPanel, columnQuestion, twoDigitQuestion } = require("./play-panel-helper.cjs");

// MQ-147: the mode-select buttons are generated from parentModeDefinitions.
// This pins the generated markup to the buttons that were hand-written in
// index.html before the change.

// The opening tags exactly as they were hand-written in index.html before MQ-147.
const frozenButtonTags = [
  '<button class="mode-select-choice mode-select-number-cards" id="mode-select-number-cards" type="button" data-mode="numbercards">',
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
const frozenInner = '<span class="mode-select-name"></span><span class="mode-select-remaining"></span><span class="mode-select-energy"></span>';

test("the table makes one button per mode, with unique ids", () => {
  const { definitions, buttons } = loadModeSelect();
  assert.equal(definitions.length, 26);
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
      "phonics-words":["startPhonicsWordMode"],
      "word-lesson":["startWordLessonMode", mode.id],
      "english-talk":["startEnglishTalkMode"]
    }[mode.start];
    assert.deepEqual(tapStarts(mode.id), expected, `${mode.id}: what a tap starts`);
  }
  const starts = Object.fromEntries(definitions.map((mode) => [mode.id, mode.phonicsLesson ? `${mode.start}:${mode.phonicsLesson}` : mode.start]));
  assert.deepEqual(starts, {
    numbercards:"game", counting1:"game", counting2:"game", addition1:"game", addition2:"game", subtraction1:"game", subtraction2:"game", subtraction:"game",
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
  counting:["counting1", "counting2"],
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
    numbercards:"numbercards", counting1:"counting", counting2:"counting", addition1:"column", addition2:"column", subtraction1:"column", subtraction2:"column", subtraction:"column",
    multiplication:"column", multiplication2x2:"column2x2", "multiplication2x2-unguided":"column2x2", "multiplication2x2-zero":"column2x2", multiplication3x2:"column2x2", normal:"division", longdivision:"longdivision"
  });
});

test("an id that is not a mode matches no kind", () => {
  // Ids that exist only in saved data or on Object.prototype must not match.
  for (const mode of loadModeKinds(["", "phonics", "dolch-basic-test", "constructor", "toString", "__proto__"])) {
    assert.deepEqual(mode, { id:mode.id, play:null, column:false, column2x2:false, counting:false, horizontal:false, wordLessonPart:null });
  }
});

// MQ-155: which question maker a round of each game mode really uses. This is
// what the per-mode comparisons in beginRound decide.
test("a round of each game mode takes its questions from that mode's maker", () => {
  const { definitions } = loadModeSelect();
  const sources = Object.fromEntries(definitions.filter((mode) => mode.start === "game").map((mode) => [mode.id, questionSourceOf(mode.id)]));
  assert.deepEqual(sources, {
    numbercards:["makeNumberCardQuestions"], counting1:["makeCountingQuestions", 5], counting2:["makeCountingQuestions", 10],
    addition1:["makeBasicArithmeticQuestions", "addition1"], addition2:["makeBasicArithmeticQuestions", "addition2"],
    subtraction1:["makeBasicArithmeticQuestions", "subtraction1"], subtraction2:["makeBasicArithmeticQuestions", "subtraction2"],
    subtraction:["makeSubtractionQuestions"], multiplication:["makeMultiplicationQuestions"],
    multiplication2x2:["makeTwoDigitMultiplicationQuestions", false, false],
    "multiplication2x2-unguided":["makeTwoDigitMultiplicationQuestions", true, false],
    "multiplication2x2-zero":["makeTwoDigitMultiplicationQuestions", false, true],
    multiplication3x2:["makeThreeDigitGuidedMultiplicationQuestions"], normal:["makeQuestions"], longdivision:["makeLongDivisionQuestions"]
  });
});

// MQ-152: adding a mode is adding a row to the table. A new row of each kind is put into the
// running app; it must be played exactly like the mode it was copied from. Code that still
// listed the known ids of a kind would treat the new one differently.
test("a mode added to the table is played like the others of its kind", async () => {
  // hint … tap ヒント first; answers … the keys tapped, one after the other
  const play = (model, added, { questions, hint, answers }) => loadPlayPanel({
    real:["setupCounting", "renderCounting", "updateAssistButton", "inputCountingAnswer", "useAssist"], startup:["inputCountingAnswer", "useAssist"]
  }, async (panel) => {
    if (added) { panel.context.__added = added; panel.get(`modeDefinitionById.set(__added, { ...modeDefinitionById.get(${JSON.stringify(model)}), id:__added })`); }
    const seen = [], { document } = panel;
    // The whole play screen, and what the round has noted so far.
    const look = () => seen.push([document.getElementById("play-screen").innerHTML, panel.state("current")]);
    const tap = (digit) => document.getElementById("counting-keypad-grid").hidden ? panel.press(digit) : document.querySelectorAll(".counting-key").find((key) => key.dataset.countingNumber === digit).click();
    await panel.start(added || model, questions); look();
    if (hint) { document.getElementById("assist-button").click(); look(); }
    for (const digit of answers) { tap(digit); look(); panel.elapse(800); look(); }
    panel.elapse(10000); look();
    return plain({ seen, spies:Object.fromEntries(Object.entries(panel.spies).map(([name, spy]) => [name, spy.calls.length])) });
  });
  const counting = (value) => ({ kind:"counting", id:`counting-10-${value}`, value, quotient:value, remainder:0 });
  const cases = [
    ["addition1", [columnQuestion("addition", 3, 4, 7), columnQuestion("addition", 2, 4, 6)], "7", "8"],
    ["multiplication", [columnQuestion("multiplication", 12, 3, 36), columnQuestion("multiplication", 11, 3, 33)], "63", "64"],
    ["multiplication2x2", [twoDigitQuestion(24, 13), twoDigitQuestion(31, 12)], "2742213", "28"],
    ["counting2", [counting(3), counting(4)], "3", "5"]
  ];
  for (const [model, questions, right, wrong] of cases) {
    for (const round of [{ answers:right }, { answers:wrong }, { hint:true, answers:"" }]) {
      const known = await play(model, null, { questions, ...round });
      assert.notDeepEqual(known.seen.at(-1), known.seen[0], `${model}: the round went on`);
      assert.deepEqual(await play(model, "brand-new-mode", { questions, ...round }), known, `${model} ${JSON.stringify(round)}`);
    }
  }
});
