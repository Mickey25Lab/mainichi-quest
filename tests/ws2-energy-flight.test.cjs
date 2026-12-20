const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const app = fs.readFileSync("dist/app.js","utf8");
const css = fs.readFileSync("dist/styles.css","utf8");
const flight = app.slice(app.indexOf("function playProgressGainAnimation("), app.indexOf("function characterAbsorptionY("));
const wrapper = app.slice(app.indexOf("function playEnergyOrbFlight("), app.indexOf("function showTimeBonusFastLabel("));
const judge = app.slice(app.indexOf("function judge(answer)"), app.indexOf("function showReward("));

test("WS2 reward qualification credits pink once, before visual arrival", () => {
  assert.match(app, /if \(timeBonus && roundTransaction\) \{ roundTransaction\.timeEnergyAmount \+= timeBonus\.amount; pinkGain = timeBonus\.amount; \}/);
  assert.match(judge, /if \(progression\.pinkGain\) \{[\s\S]*?window\.setTimeout\(/);
  assert.match(judge, /playEnergyOrbFlight\("pink", \(\) => updateTimeEnergyHourglass\(0, true\)\)/);
  assert.doesNotMatch(flight + wrapper, /creditTimeEnergy|commitTimeEnergy|applyEnergyGain|saveCollectionProgress/);
});

test("WS2 reward sparkles share heart flight, with separate destinations and colors", () => {
  assert.match(flight, /kind === "friendship" \? \$\("friendship-progress"\)/);
  assert.match(flight, /kind === "time-bonus" \? ensureTimeEnergyHourglass\(\) : \$\("answer-character"\)/);
  assert.match(wrapper, /playProgressGainAnimation\(/);
  assert.match(wrapper, /sparkleOnly: true/);
  assert.match(flight, /index < 60/);
  assert.match(judge, /playEnergyOrbFlight\("blue"/);
  assert.match(css, /\.progress-gain-fly\.reward-sparkle-only\.pink \.progress-gain-sparkle-trail i/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});

test("WS2 visual flight guards stale callbacks and next question has bounded timing", () => {
  assert.ok(flight.length > 0 && wrapper.length > 0);
  assert.doesNotMatch(flight + wrapper, /await |finishInitialQuestion\(|advance\(/);
  assert.match(flight, /visualRun !== state\.runId/);
  assert.match(flight, /visualQuestion !== state\.current/);
  assert.match(flight, /fallbackTimer = window\.setTimeout\(arrive, flightDurationMs \+ 120\)/);
  assert.match(judge, /window\.setTimeout\(next, correct \? Math\.max\(/);
  assert.match(judge, /Math\.max\(rewardSparkleDelayMs \+ progressGainTotalDurationMs, pinkFlightDelayMs \+ pinkFlightDurationMs\)/);
});

test("WS2 time bonus launch uses one sound per orb and fades at distributed impact", () => {
  const discharge = app.slice(app.indexOf("function animateTimeEnergyDischarge("), app.indexOf("function endTimeEnergyAllocationUi("));
  assert.match(discharge, /for \(let i=0;i<amount;i\+\+\)/);
  assert.match(discharge, /playTimeEnergyPulseSound\(i\)/);
  assert.match(discharge, /impactX=dx\+impactOffsets\[i\]\.x, impactY=dy\+impactOffsets\[i\]\.y/);
  assert.match(discharge, /scale\(1\.3\)`,opacity:0/);
});

test("MQ-42 pink flight overlaps blue and uses independent faster timing", () => {
  const n = name => Number(app.match(new RegExp("const " + name + " = (\\d+);"))[1]);
  assert.ok(n("pinkFlightDelayMs") < n("rewardSparkleDelayMs") + n("progressGainAnimationDurationMs"));
  assert.equal(n("pinkFlightDelayMs"), 800);
  assert.equal(n("pinkFlightDurationMs"), 850);
  assert.ok(n("pinkFlightDurationMs") < n("progressGainAnimationDurationMs"));
  assert.match(wrapper, /flightDurationMs: kind === "pink" \? pinkFlightDurationMs : progressGainAnimationDurationMs/);
  assert.match(flight, /duration: flightDurationMs/);
});
