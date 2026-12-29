const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const app = fs.readFileSync(path.join(__dirname, "../dist/app.js"), "utf8");

test("all activity screens share a 5-minute input-based timeout", () => {
  assert.match(app, /const questionTimeoutMs = 5 \* 60 \* 1000/);
  assert.match(app, /function isActivityScreen\(id = activeScreenId\(\)\)/);
  assert.match(app, /id !== "start-screen" && id !== "mode-select-screen"/);
  assert.match(app, /Date\.now\(\) - lastModeInputAt < questionTimeoutMs/);
  assert.match(app, /window\.setInterval\(checkAllModeIdleTimeout, 1000\)/);
  for (const event of ["pointerdown", "touchstart", "keydown"]) {
    assert.ok(app.includes('document.addEventListener("' + event + '", recordModeInput'));
  }
});

test("mode timeout cancels lesson playback and routes to TOP with BGM silent", () => {
  const section = app.split("function checkAllModeIdleTimeout() {")[1].split("window.setInterval(checkAllModeIdleTimeout")[0];
  for (const required of [
    "++visualRequestId",
    "window.MQWordLesson?.quit()",
    "window.MQPhonicsWords?.quit()",
    "window.MQEnglishTalk?.quit()",
    "stopAndDestroyPhonicsYoutube()",
    "clearPhonicsIntroTimer()",
    "clearPhonicsCountdown()",
    "cancelDailyMissionAttempt()",
    "discardRoundTransaction()",
    "endToStart()",
    "silenceBackgroundMusicForIdle()"
  ]) assert.ok(section.includes(required), required);
  assert.ok(section.indexOf("endToStart()") < section.indexOf("silenceBackgroundMusicForIdle()"));
});
