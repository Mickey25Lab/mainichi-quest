const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const app = fs.readFileSync(path.resolve(__dirname, "../dist/app.js"), "utf8");

test("all six acquisition types are declared by the shared commit flow", () => {
  const expected = [
    ["vehicle_discovered", 1],
    ["friendship_complete", 1],
    ["robot", 2],
    ["super_robot", 3],
    ["super_robot_equipped", 4],
    ["master_medal", 5]
  ];
  expected.forEach(([type, stage]) => {
    assert.match(app, new RegExp(`${type}: Object\\.freeze\\(\\{ rewardStage: ${stage},`));
  });
});

test("history persistence is owned by commitAcquisition, not session rendering", () => {
  const sessionFunction = app.slice(app.indexOf("function addCompletedRewardToSession"), app.indexOf("function recordCommittedAcquisition"));
  const commitFunction = app.slice(app.indexOf("function commitAcquisition"), app.indexOf("function saveCollectionProgress"));
  assert.doesNotMatch(sessionFunction, /AcquisitionHistory|recordCommittedAcquisition/);
  assert.match(commitFunction, /recordCommittedAcquisition\(/);
  assert.match(commitFunction, /addCompletedRewardToSession\(reward\)/);
  assert.match(commitFunction, /saveCollectionProgress\(\)/);
});

test("normal and time-bonus evolution both converge on completeEnergyStage", () => {
  const completionFunction = app.slice(app.indexOf("function completeEnergyStage"), app.indexOf("function applyEnergyGain"));
  const deferredFunction = app.slice(app.indexOf("function finishDeferredTimeBonusProgress"), app.indexOf("function playTimeBonusSequence"));
  assert.match(completionFunction, /commitAcquisition\(\{ vehicleIndex, acquisitionType, stage, source \}\)/);
  assert.match(deferredFunction, /completeEnergyStage\(progress, deferred\.vehicleIndex, "time_bonus"\)/);
});

test("play evolution reward retains the old full gauge and hides the newly acquired medal until next visual commit", () => {
  const reward = app.slice(app.indexOf("function showReward({"),app.indexOf("function showIncorrectNextVehicleNotice"));
  assert.match(reward,/state\.energyDisplayOverride = \{ vehicleIndex, energy: required, required, freezeEvolution:true \}/);
  assert.match(reward,/requiredEnergyForStage\(stage\)/);
  const ui = app.slice(app.indexOf("function renderVehicleProgressUi"),app.indexOf("function showProgressSpeechBubbleForCurrentQuestion"));
  assert.match(ui,/playMedal\.hidden = frozen \|\| !progress\.masterMedal/);
  assert.match(ui,/visualEnergy\?\.required/);
  assert.match(ui,/visualEnergy\?\.energy/);
  assert.match(app,/state\.energyDisplayOverride = null;\s*commitQuestionVisuals\(prepared\)/);
});
test("stage five caption is hidden even with shared flex styling", () => {
  const css = fs.readFileSync(path.resolve(__dirname, "../dist/styles.css"),"utf8");
  assert.match(css,/#reward-stage\[data-stage="5"\] #reward-vehicle-meta \{ display:none !important; \}/);
});
test("MQ-123 five hearts and the full gauge stay until the next question", () => {
  const progress = app.slice(app.indexOf("function progressCollectionForCorrect"),app.indexOf("function isFinalInitialQuestion"));
  assert.match(progress,/if \(reward\) state\.energyDisplayOverride = \{ vehicleIndex, friendshipComplete: true \}/);
  const cards = app.slice(app.indexOf("function completeNumberCardQuestion"),app.indexOf("function makeMultiplicationDigits"));
  assert.match(cards,/state\.energyDisplayOverride = progression\.energyVisual;\s*renderVehicleProgressUi\(\)/);
});
test("MQ-122 only the medal movie keeps drawing through its final still", () => {
  const movie = fs.readFileSync(path.resolve(__dirname, "../dist/scripts/acquisition-movie.js"),"utf8");
  assert.match(movie,/if\(k===5\|\|t<durations\[k\]-1\.5\)frame=requestAnimationFrame\(tick\)/);
  assert.match(movie,/if\(live>=6\)for/);
});
test("MQ-130 a full gauge sparkles 1.5s, then the last picture leads straight to the next vehicle", () => {
  assert.match(app,/fullGaugeFlashDurationMs = 1500;/);
  const judge = app.slice(app.indexOf("function judge(answer)"),app.indexOf("function showEggDiscovery("));
  const cards = app.slice(app.indexOf("function completeNumberCardQuestion"),app.indexOf("function makeMultiplicationDigits"));
  for (const flow of [judge,cards]) {
    assert.match(flow,/fullGaugeWaitMs\(progression, reward\)/);
    assert.match(flow,/if \(reward\) flashFullGauge\("friendship"\)/);
    assert.match(flow,/if \(reward\) flashFullGauge\(\)/);
    assert.match(flow,/afterFullGaugeFlash\(/);
  }
  const show = app.slice(app.indexOf("function showScreen(id)"),app.indexOf("function holdRewardCurtain"));
  assert.match(show,/clearRewardCurtain\(\)/);
  assert.match(app,/!state\.rewardCurtain && !background\.hidden/);
});
