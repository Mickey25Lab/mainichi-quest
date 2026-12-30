// MQ-163: すうじあつめの案内の声は、録音した音声で、ラウンドの最初の1問だけ鳴る。
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadPlayPanel } = require("./play-panel-helper.cjs");

const question = (range, id) => ({ kind:"numbercards", id, range, layout:"two", quotient:range, remainder:0 });

test("the recorded instruction plays for the first question only", async () => {
  const spoken = [];
  const voice = { speak:(text, options) => spoken.push({ ...options }), stop() {}, prepare() {} };
  await loadPlayPanel({ real:["setupNumberCards"], windowProperties:{ MQEnglishVoice:voice } }, async (panel) => {
    const questions = [question(2, "n1"), question(3, "n2")];
    await panel.start("numbercards", questions, { index:0 });
    assert.equal(spoken.length, 1);
    assert.match(spoken[0].japanese, /じゅんばんに/, "the device voice can still take over");
    const file = path.join(__dirname, "../dist/assets/audio", spoken[0].clip + ".mp3");
    assert.ok(fs.statSync(file).size > 10000, "the recording exists");
    await panel.start("numbercards", questions, { index:1 });
    assert.equal(spoken.length, 1, "the second question is silent");
  });
});
