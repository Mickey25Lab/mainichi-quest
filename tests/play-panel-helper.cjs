// MQ-155 (step 3): one question on the play screen, at work.
// The real code from dist/app.js that shows a question, takes the child's key
// presses, grades the answer and reviews a wrong one runs on the stand-in page
// (tests/app-runtime-helper.cjs, tests/quest-flow-helper.cjs). Pictures, sound,
// rewards and saving are replaced by recorders. Time is a number the test
// moves by hand; where things are on the screen is whatever the test says.
const assert = require("node:assert/strict");
const { loadFlowRuntime } = require("./quest-flow-helper.cjs");
const { runApp, namesReachedFrom, startupStatementsUsing, plain } = require("./app-runtime-helper.cjs");

// Where the play panel starts: showing a question, and what app.js wires at
// startup to the number keys and to つぎへ. Everything these use inside app.js
// runs as real code (found by following the names, see namesReachedFrom), up
// to the recorders listed below. So this helper does not name the parts in between.
const playPanelEntries = ["displayQuestion", "clearInput"];
const playPanelWiring = ["inputNumber", "wrong-answer-next"];
// What lies beyond the play panel. Each is replaced by a recorder; all of them
// must still exist in app.js. (They are named here, not left to be found one
// by one, because displayQuestion uses most of them after a promise.)
const playPanelSpies = [
  "advance", "startNextVehicleChallenge", "assignQuestionVisualContext", "prepareQuestionVisuals", "ensureGameplayFontsReady", "preloadPotentialReward",
  "playWrongSound", "playSimpleCorrectSound", "progressCollectionForCorrect", "showReward", "showFiveQuestionClearTransition",
  "recordVisualDiagnostic", "visualVehicleSnapshot", "clearIdleGuide", "clearRobotDissolveSparkle", "currentCharacterNeedsExit", "playCurrentCharacterExit",
  "transitionQuestionBackground", "commitQuestionVisuals", "renderVehicleProgressUi", "showScreen", "updateTimeEnergyHourglass", "playPreparedCharacterEntry",
  "startQuestionTimeout", "stopQuestionTimeout", "startBackgroundMusic", "updateAssistButton", "resumeGameTimer", "pauseGameTimer", "resetIdleGuideTimer", "noteQuestionActivity",
  "setupLongDivision", "setupNumberCards", "setupCounting", "renderNumberCards", "renderCounting", "renderLongDivision", "playEnergyOrbFlight", "playProgressGainAnimation",
  "preloadRewardVisuals", "playTimeBonusSequence", "flashFullGauge", "showProgressSpeechBubbleForCurrentQuestion", "showTimeBonusFastLabel",
  "renderInput", "inputLongDivisionNumber", "clearLongDivisionInput"
];

const box = ({ left = 0, top = 0, width = 0, height = 0 }) => ({ left, top, width, height, right:left + width, bottom:top + height, x:left, y:top });

// A question of each column mode, as the question makers of app.js write it.
const columnQuestion = (kind, multiplicand, multiplier, product, id = `${kind}-${multiplicand}-${multiplier}`) =>
  ({ kind, id, multiplicand, multiplier, product, quotient:product, remainder:0, hintUsed:false, answerRevealed:false, assistedCorrect:false, resultType:null, isReview:false });
const twoDigitQuestion = (multiplicand, multiplier, id = `q-${multiplicand}x${multiplier}`) =>
  ({ ...columnQuestion("multiplication2x2", multiplicand, multiplier, multiplicand * multiplier, id), partial1:multiplicand * (multiplier % 10), partial2:multiplicand * Math.floor(multiplier / 10) });

// options: real / spies / spyResult / globals as in loadFlowRuntime.
// The body receives the running app (see loadFlowRuntime) plus:
//   start(mode, questions, { phase, index })  … show questions[index] in that mode, as a round does (async)
//   press(...digits)       … tap number keys on the keypad
//   tapNext()              … tap つぎへ
//   elapse(ms)             … move the clock; every timer and interval that falls due runs, in order
//   settle()               … let promises finish (async)
//   setRect(target, rect)  … where an element is: target is an id, an element, or a test (element) => boolean
//                            for elements the code creates later; rect is { left, top, width, height } or a function of the element
//   setStyle(test, style)  … what window.getComputedStyle answers for the elements passing the test
//   slots(holderId)        … the answer boxes inside that element
//   onStage(selector)      … elements currently on the play stage
//   state(expression)      … a plain copy of state.<expression>
// Compare texts, counts and flags, never an element itself: a failed assertion
// on an element makes the test runner print the whole page behind it.
function loadPlayPanel({ real = [], spies = [], spyResult = () => undefined, globals = {}, windowProperties = {}, startup = [], ...options } = {}, body) {
  const allSpies = [...new Set([...playPanelSpies, ...spies])].filter((name) => !real.includes(name));
  const styles = [];
  return loadFlowRuntime({
    ...options,
    // profileStore is the stand-in store, never the app's own.
    real:[...namesReachedFrom([...playPanelEntries, ...real], [...allSpies, "profileStore"], playPanelWiring.flatMap((name) => startupStatementsUsing(name))), ...real],
    spies:allSpies,
    // What a key press and つぎへ do is wired by app.js itself at startup.
    startup:[...playPanelWiring, ...startup],
    spyResult:(name) => {
      const own = spyResult(name);
      if (own !== undefined) return own;
      if (name === "prepareQuestionVisuals") return (question) => Promise.resolve({ question, hasCharacter:false });
      if (name === "ensureGameplayFontsReady") return () => Promise.resolve();
      if (name === "progressCollectionForCorrect") return () => ({ reward:null, energyGain:0, friendshipGain:0, deferredTimeBonus:null, energyVisual:null, pinkGain:0 });
      if (name === "currentCharacterNeedsExit") return () => false;
      return undefined;
    },
    globals:(test) => ({ performance:{ now:() => test.clock.now - test.clock.startedAt }, ...(typeof globals === "function" ? globals(test) : globals) }),
    windowProperties:(test) => {
      test.clock.startedAt = test.clock.now;
      return { getComputedStyle:(element) => (styles.find((entry) => entry.test(element)) || { style:{ fontSize:"", lineHeight:"", fontWeight:"" } }).style, ...(typeof windowProperties === "function" ? windowProperties(test) : windowProperties) };
    }
  }, (runtime) => {
    styles.length = 0;
    const { document, clock } = runtime;
    // --- where things are -------------------------------------------------
    const rules = [];
    const rectOf = (rect, element) => box(typeof rect === "function" ? rect(element) : rect);
    const makeElement = document.createElement;
    document.createElement = (tagName) => {
      const element = makeElement(tagName);
      element.getBoundingClientRect = () => { const rule = rules.find((entry) => entry.test(element)); return rule ? rectOf(rule.rect, element) : box({}); };
      return element;
    };
    const setRect = (target, rect) => {
      if (typeof target === "function") { rules.unshift({ test:target, rect }); return; }
      const element = typeof target === "string" ? document.getElementById(target) : target;
      assert.ok(element, `${target}: no such element on the page`);
      element.getBoundingClientRect = () => rectOf(rect, element);
    };
    const setStyle = (test, style) => styles.unshift({ test, style });
    // --- time -------------------------------------------------------------
    // The timers the code asked for are the recorded ones (runtime.timers,
    // runtime.intervals). Each is due `delay` after the moment it was asked for.
    const stamp = () => {
      runtime.timers.forEach((timer) => { if (timer.at === undefined) timer.at = clock.now + (Number(timer.delay) || 0); });
      runtime.intervals.forEach((interval) => { if (interval.at === undefined) interval.at = clock.now + (Number(interval.delay) || 0); });
    };
    const elapse = (milliseconds) => {
      const end = clock.now + milliseconds;
      for (let guard = 0; guard < 100000; guard += 1) {
        stamp();
        const timer = runtime.timers.filter((entry) => !entry.cancelled && !entry.done && entry.at <= end).sort((a, b) => a.at - b.at)[0];
        const interval = runtime.intervals.filter((entry) => !entry.cancelled && entry.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!timer && !interval) { clock.now = end; return; }
        if (timer && (!interval || timer.at <= interval.at)) { clock.now = timer.at; timer.done = true; timer.callback(); }
        else { clock.now = interval.at; interval.at += Number(interval.delay) || 1; interval.callback(); }
      }
      assert.fail("timers never stopped");
    };
    const pendingTimers = () => { stamp(); return runtime.timers.filter((entry) => !entry.cancelled && !entry.done).map((entry) => entry.at - clock.now).sort((a, b) => a - b); };
    const settle = async () => { for (let turn = 0; turn < 5; turn += 1) await new Promise((resolve) => setImmediate(resolve)); };
    // --- the round --------------------------------------------------------
    const state = (expression) => plain(runtime.get(`state.${expression}`));
    const start = async (mode, questions, { phase = "initial", index = 0 } = {}) => {
      runtime.context.__questions = JSON.stringify(questions);
      runtime.set("state.mode", mode); runtime.set("state.phase", phase); runtime.set("state.initialIndex", index); runtime.set("state.transitioning", true);
      runtime.get("state.questions = JSON.parse(__questions); state.runId += 1; state.missed = []; state.queue = []; state.vehicleChallengeQuestionCount = 0; state.gaugeFlashUntil = 0;");
      const shownBefore = runtime.spies.startQuestionTimeout.calls.length;
      // displayQuestion shows the question after a promise. A name it uses there that is neither in app.js nor
      // supplied by this helper fails the test as an unhandled rejection that says which name is missing.
      runtime.get(`displayQuestion(state.questions[${index}])`);
      await settle();
      assert.equal(runtime.spies.startQuestionTimeout.calls.length, shownBefore + 1, "the question was not shown");
      assert.equal(state("transitioning"), false, "the keypad must be unlocked once the question is shown");
    };
    const key = (digit) => {
      const found = document.querySelectorAll(".number-key").find((button) => button.dataset.number === String(digit));
      assert.ok(found, `the keypad has no key ${digit}`);
      assert.equal(found.listenerCount("click"), 1, `key ${digit}: one click listener`);
      return found;
    };
    const press = (...digits) => digits.join("").split("").forEach((digit) => key(digit).click());
    const tapNext = () => {
      const button = document.getElementById("wrong-answer-next");
      assert.equal(button.listenerCount("click"), 1, "つぎへ: one click listener");
      button.click();
    };
    const slots = (holderId) => { const holder = document.getElementById(holderId); assert.ok(holder, `${holderId}: no such element on the page`); return holder.querySelectorAll(".multiplication-2x2-slot, .multiplication-answer-slot"); };
    const onStage = (selector) => document.getElementById("play-stage").querySelectorAll(selector);
    return body({ ...runtime, start, press, tapNext, elapse, pendingTimers, settle, setRect, setStyle, slots, onStage, state });
  });
}

// A fixed picture of the play screen for tests that check where a hint or a
// correction is put. The stage is drawn at half size (700 of 1400 wide), so a
// distance on the page is doubled on the stage.
//   stage   left 100, top 50, 700 wide          keypad  200 wide
//   digit and answer boxes: 32 × 36, 36 apart, the first at left 300;
//     top by row: multiplicand 100, multiplier 140, answer row 190,
//     2x2 first row 200, second row 240, total 290
//   the red correction under a box: 2 in from its left, 4 below it, 20 high
//   a hint bubble: 60 high
const rowTops = { "multiplication-multiplicand":100, "multiplication-multiplier":140, "multiplication-answer-row":190,
  "multiplication-2x2-multiplicand":100, "multiplication-2x2-multiplier":140, "multiplication-2x2-partial-1":200, "multiplication-2x2-partial-2":240, "multiplication-2x2-total":290 };
function standardLayout(panel) {
  const has = (name) => (element) => element.classList.contains(name);
  panel.setRect("play-stage", { left:100, top:50, width:700, height:450 });
  panel.setRect("keypad", { left:480, top:80, width:200, height:300 });
  for (const name of ["multiplication-2x2-slot", "multiplication-answer-slot", "multiplication-problem-digit"]) {
    panel.setRect(has(name), (element) => {
      const row = element.parentElement;
      assert.ok(row && row.id in rowTops, `a ${name} outside the known rows`);
      return { left:300 + 36 * row.children.indexOf(element), top:rowTops[row.id], width:32, height:36 };
    });
  }
  panel.setRect(has("incorrect-digit-correction"), (element) => { const slot = element.parentElement.getBoundingClientRect(); return { left:slot.left + 2, top:slot.bottom + 4, width:slot.width - 4, height:20 }; });
  panel.setRect(has("multiplication-addition-hint"), { left:0, top:0, width:160, height:60 });
  panel.setStyle(has("incorrect-digit-correction"), { fontSize:"61px", lineHeight:"67px", fontWeight:"800" });
}

// A question maker of app.js, run with a hand-made Math.random.
// random … a function returning the next number in [0, 1); default: the real one.
function questionMaker(name, { take = [], random = Math.random } = {}) {
  const math = Object.create(Math);
  math.random = random;
  return runApp({ take:[name, ...take], page:false, globals:() => ({ Math:math }) }, (app) => (...args) => {
    assert.deepEqual(app.autoNames, [], `${name} needs more of app.js: name it in take`);
    app.context.__args = JSON.stringify(args);
    return plain(app.get(`${name}(...JSON.parse(__args))`));
  });
}

// Numbers in [0, 1) that visit every part of the range again and again, the
// two ends included; the same every run.
function sweepingRandom(step = 0.6180339887) {
  let value = 0, count = 0;
  return () => { count += 1; if (count % 7 === 0) return 0; if (count % 11 === 0) return 0.999999; value = (value + step) % 1; return value; };
}

module.exports = { loadPlayPanel, playPanelEntries, playPanelSpies, columnQuestion, twoDigitQuestion, questionMaker, sweepingRandom, standardLayout, box };
