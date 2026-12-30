const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadModeSelect } = require("./mode-select-helper.cjs");

// MQ-147: the mode-select buttons are generated from parentModeDefinitions.
// This pins the generated markup to the buttons that were hand-written in
// index.html before the change.
const app = fs.readFileSync(path.resolve(__dirname, "../dist/app.js"), "utf8");
const html = fs.readFileSync(path.resolve(__dirname, "../dist/index.html"), "utf8");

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
  assert.match(html, /<div class="mode-select-list" id="mode-select-list"><\/div>/);
  assert.doesNotMatch(html, /mode-select-choice/);
  const fill = app.indexOf('$("mode-select-list").innerHTML = modeSelectButtonsMarkup(parentModeDefinitions);');
  assert.ok(fill >= 0);
  const table = app.indexOf("const parentModeDefinitions = Object.freeze([");
  assert.ok(table > 0 && table < fill);
  assert.doesNotMatch(app.slice(0, table).replace(/^\s*\/\/.*$/gm, ""), /mode-select-|querySelector/, "nothing may look up the buttons before they are made");
  assert.doesNotMatch(app.slice(table, fill), /querySelector|getElementById|\$\(/, "the list is filled right after the table");
});

test("every mode starts through a launcher named in the table", () => {
  const { definitions, launcherKeys, launchersSource } = loadModeSelect();
  for (const mode of definitions) assert.ok(launcherKeys.includes(mode.start), `${mode.id}: unknown start "${mode.start}"`);
  assert.deepEqual([...new Set(definitions.map((mode) => mode.start))].sort(), [...launcherKeys].sort(), "no unused launcher");
  assert.match(app, /parentModeDefinitions\.forEach\(\(mode\) => \$\("mode-select-" \+ mode\.button\)\.addEventListener\("click", \(\) => modeLaunchers\[mode\.start\]\(mode\)\)\);/);
  // Launchers receive the table entry, never the click event (a PointerEvent
  // passed as the mode id once broke the word lessons).
  assert.match(launchersSource, /"game": \(mode\) => startGameFromGesture\(mode\.id\)/);
  assert.match(launchersSource, /"phonics-video": \(mode\) => showPhonicsIntro\(mode\.phonicsLesson, mode\.id\)/);
  assert.match(launchersSource, /"phonics-words": \(\) => startPhonicsWordMode\(\)/);
  assert.match(launchersSource, /"word-lesson": \(mode\) => startWordLessonMode\(mode\.id\)/);
  assert.match(launchersSource, /"english-talk": \(\) => startEnglishTalkMode\(\)/);
  const starts = Object.fromEntries(definitions.map((mode) => [mode.id, mode.phonicsLesson ? `${mode.start}:${mode.phonicsLesson}` : mode.start]));
  assert.deepEqual(starts, {
    numbercards:"game", counting1:"game", counting2:"game", addition1:"game", addition2:"game", subtraction1:"game", subtraction2:"game", subtraction:"game",
    multiplication:"game", multiplication2x2:"game", "multiplication2x2-unguided":"game", "multiplication2x2-zero":"game", multiplication3x2:"game", normal:"game", longdivision:"game",
    "phonics-part-1":"phonics-video:part-1", "phonics-part-2":"phonics-video:part-2", "phonics-part-3":"phonics-video:part-3", "phonics-part-4":"phonics-video:part-4", "phonics-part-5":"phonics-video:part-5", "phonics-review":"phonics-video:review",
    "phonics-words":"phonics-words", "dolch-basic":"word-lesson", "dolch-part2":"word-lesson", "dolch-part3":"word-lesson", "english-talk-part1":"english-talk"
  });
});
