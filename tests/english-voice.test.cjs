const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { loadWordPage, pageScripts } = require("./word-page-helper.cjs");
const { loadBgm } = require("./bgm-helper.cjs");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const source = read("dist/scripts/english-voice.js");
const flush = () => new Promise(resolve => setImmediate(resolve));

function harness({ ok = true, state = "running", resumes = true, hangs = false, samples = null } = {}) {
  const played = [], spoken = [], fetched = [], timers = new Map();
  let timerId = 0;
  const ctx = {
    state, destination: {},
    resume() { if (resumes) { ctx.state = "running"; return Promise.resolve(); } return new Promise(() => {}); },
    decodeAudioData(data, resolve) { resolve({ duration: 1, name: data, sampleRate: 24000, numberOfChannels: samples ? 1 : 0, getChannelData: () => samples }); },
    createBufferSource() {
      return { connect() {}, start() { played.push(this); }, stop() { this.stopped = true; } };
    }
  };
  const window = {
    speechSynthesis: { speak: u => spoken.push(u), cancel() {}, getVoices: () => [] },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    setTimeout(fn, ms) { timers.set(++timerId, { fn, ms }); return timerId; },
    clearTimeout(id) { timers.delete(id); }
  };
  const net = { ok };
  const fetch = (url) => {
    fetched.push(url);
    return hangs ? new Promise(() => {}) : Promise.resolve({ ok: net.ok, status: 404, arrayBuffer: () => Promise.resolve(url) });
  };
  vm.runInNewContext(source, { window, fetch, console: { warn() {} } });
  window.MQEnglishVoice.connect(() => ctx);
  const fire = (ms) => {
    const [id, timer] = [...timers].find(([, t]) => t.ms === ms) || [];
    assert.ok(timer, ms + "ms timer exists");
    timers.delete(id); timer.fn();
  };
  return { voice: window.MQEnglishVoice, played, spoken, fetched, ctx, net, fire };
}

// 声Aのファイル名は「言葉」、ほかの声は「言葉-声」。scripts/english-voice/recordings.py と同じ決まり。
const recordings = () => JSON.parse(read("config/english-voice/list.json"))
  .flatMap(({ id, voices = ["a"] }) => voices.map(voice => voice === "a" ? id : id + "-" + voice));

// The words the real lesson scripts hand out: the three parts of えいごのことば.
// The sounds of フォニックスでよんでみよう are checked in tests/phonics-lesson.test.cjs.
const partWords = () => { const page = loadWordPage(); return new Set(["part1", "part2", "part3"].flatMap(part => page.vocabulary(part)).map(entry => entry.word.toLowerCase())); };

test("every lesson word has a recorded MP3, and the list matches the lessons", () => {
  const words = partWords();
  const list = JSON.parse(read("config/english-voice/list.json")).map(item => item.id);
  assert.equal(new Set(list).size, list.length, "ids are unique");
  for (const word of words) assert.ok(list.includes(word), word + " is in the recording list");
  const recorded = fs.readdirSync(path.join(root, "dist/assets/audio/english")).map(f => f.replace(/\.mp3$/, ""));
  assert.deepEqual(recorded.sort(), recordings().sort(), "no recording is missing or unused");
  for (const id of recorded) {
    const file = fs.readFileSync(path.join(root, "dist/assets/audio/english", id + ".mp3"));
    assert.ok(file.length > 3000 && file.length < 200000, id + " has a plausible size");
  }
});

test("every recording ending in a stop is marked for a clear final sound", () => {
  for (const { text, clearEnd } of JSON.parse(read("config/english-voice/list.json"))) {
    assert.equal(Boolean(clearEnd), /(?<!n)g[.!?]$|[ptkbd][.!?]$/.test(text), text);
  }
});

test("lesson words use voice A, every other voice is known, and every voice has its reference", () => {
  const { voices } = JSON.parse(read("config/english-voice/voice.json"));
  for (const { reference } of Object.values(voices)) assert.ok(fs.existsSync(path.join(root, reference)), reference);
  for (const { text, voices: used = ["a"] } of JSON.parse(read("config/english-voice/list.json"))) {
    for (const voice of used) assert.ok(voices[voice], text + " uses a known voice");
    if (!text.includes(" ") && text.endsWith(".")) assert.deepEqual(used, ["a"], text);
  }
});

test("only yes-or-no questions are recorded with a rising ending", () => {
  for (const { text, rise } of JSON.parse(read("config/english-voice/list.json"))) {
    assert.equal(Boolean(rise), /^(Are|Do|Can) .*\?$/.test(text), text);
  }
});

test("a prepared word plays its recording at once and never uses device speech", async () => {
  const h = harness(), events = [];
  h.voice.prepare(["CAT"]);
  await flush();
  assert.deepEqual(h.fetched, ["./assets/audio/english/cat.mp3"]);
  h.voice.speak("CAT", { onstart: (ms) => events.push("start", ms), onend: () => events.push("end") });
  assert.equal(h.played.length, 1, "starts synchronously");
  h.played[0].onended();
  assert.deepEqual(events, ["start", 1000, "end"], "the length of the recording is told, so the mouth can close just before the end");
  assert.equal(h.spoken.length, 0);
  h.voice.speak("CAT");
  assert.equal(h.fetched.length, 1, "the recording is reused");
});

test("recordings play much louder than they were recorded, without clipping, in both languages", async () => {
  for (const japanese of [undefined, "猫"]) {
    const wave = (i) => Math.sin(i / 10) * (i < 12000 ? .1 : .6); // 静かな所と、大きくすると割れる所
    const samples = Float32Array.from({ length: 24000 }, (_, i) => wave(i)), h = harness({ samples });
    h.voice.speak("CAT", { japanese });
    await flush();
    const peak = (from, to) => samples.slice(from, to).reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    assert.equal(h.played[0].buffer.getChannelData(0), samples);
    assert.ok(Math.abs(peak(0, 10000) - .28) < .01, "the quiet part is about 9dB louder");
    assert.ok(peak(12000, 24000) > .9 && peak(12000, 24000) <= .951, "the loud part stays below clipping");
    h.voice.speak("CAT", { japanese });
    assert.ok(Math.abs(peak(0, 10000) - .28) < .01, "a replay is not boosted twice");
  }
});

test("a letter sound without its recording reports the failure instead of letting the device read the letter's name", async () => {
  const h = harness();
  let failed = 0;
  h.net.ok = false;
  h.voice.speak("", { clip:"phonics/p", recordedOnly:true, onerror:() => failed++ });
  await flush();
  assert.deepEqual([failed, h.spoken.length, h.played.length], [1, 0, 0]);
  assert.deepEqual(h.fetched, ["./assets/audio/phonics/p.mp3"]);
});

test("the Japanese meaning has its own recording and a Japanese device voice as fallback", async () => {
  const h = harness();
  h.voice.speak("CAT", { japanese: "猫" });
  await flush();
  assert.deepEqual(h.fetched, ["./assets/audio/japanese/cat.mp3"]);
  assert.equal(h.played.length, 1);
  h.net.ok = false;
  h.voice.speak("DOG", { japanese: "犬" });
  await flush();
  assert.deepEqual([h.spoken[0].text, h.spoken[0].lang], ["犬", "ja-JP"]);
});

test("every part word has a Japanese recording, and none is unused", () => {
  const list = Object.keys(JSON.parse(read("config/japanese-voice/list.json")));
  assert.deepEqual([...partWords()].sort(), [...list].sort());
  const recorded = fs.readdirSync(path.join(root, "dist/assets/audio/japanese")).map(f => f.replace(/\.mp3$/, ""));
  assert.deepEqual(recorded.sort(), [...list].sort());
});

test("a near-silent sound keeps the output open only while a lesson asks for it", () => {
  const h = harness();
  h.ctx.sampleRate = 100;
  h.ctx.createBuffer = (_, length) => ({ getChannelData: () => new Float32Array(length) });
  h.voice.keepOpen(true);
  h.voice.keepOpen(true);
  assert.deepEqual([h.played.length, h.played[0].loop], [1, true]);
  h.voice.stop();
  assert.ok(!h.played[0].stopped, "stopping a word leaves the output open");
  h.voice.keepOpen(false);
  assert.equal(h.played[0].stopped, true);
});

test("a word that is still loading plays as soon as it arrives", async () => {
  const h = harness({ state: "suspended" });
  h.voice.speak("DOG");
  assert.equal(h.played.length, 0);
  await flush();
  assert.equal(h.played.length, 1);
  assert.equal(h.spoken.length, 0);
});

test("a missing recording falls back to device speech, and is retried next time", async () => {
  const h = harness({ ok: false });
  let ended = 0;
  h.voice.speak("SUN", { onend: () => ended++ });
  await flush();
  assert.equal(h.spoken[0].text, "sun");
  assert.equal(h.spoken[0].rate, .85);
  h.spoken[0].onend();
  assert.equal(ended, 1);
  h.net.ok = true;
  h.voice.speak("SUN");
  await flush();
  assert.equal(h.played.length, 1);
});

test("a stalled download or a blocked audio context falls back instead of waiting", async () => {
  for (const options of [{ hangs: true }, { state: "suspended", resumes: false }]) {
    const h = harness(options);
    let failed = 0;
    h.voice.speak("BOX", { onerror: () => failed++ });
    await flush();
    h.fire(2500);
    assert.equal(h.spoken.length, 1);
    h.fire(8000);
    assert.equal(failed, 1, "a silent device reports an error so the buttons come back");
  }
});

test("stop cancels playback and every later notification", async () => {
  const h = harness();
  let calls = 0;
  const count = { onstart: () => calls++, onend: () => calls++, onerror: () => calls++ };
  h.voice.speak("PIG", count);
  h.voice.stop();
  await flush();
  assert.equal(h.played.length, 0, "a stopped word does not start after loading");
  h.voice.speak("PIG", count);
  const node = h.played[0], ended = node.onended;
  h.voice.stop();
  assert.equal(node.stopped, true);
  ended();
  assert.equal(calls, 1, "only onstart was reported");
});

test("a lost end notification cannot leave the lesson stuck", async () => {
  const h = harness();
  let ended = 0;
  h.voice.prepare(["BUS"]);
  await flush();
  h.voice.speak("BUS", { onend: () => ended++ });
  h.fire(4000);
  h.played[0].onended?.();
  assert.equal(ended, 1);
});

test("the app shares its audio context, and the player loads before the lessons", async () => {
  // The page brings the player in before every lesson that speaks.
  const scripts = pageScripts(), at = (file) => { const found = scripts.indexOf("scripts/" + file); assert.ok(found >= 0, file + " is on the page"); return found; };
  for (const lesson of ["phonics-words.js", "dolch-test.js", "word-lesson.js", "english-talk.js"]) assert.ok(at("english-voice.js") < at(lesson), lesson);
  // MQ-155: the real player and the real sound code of app.js run together. iPad allows only a few
  // sound outputs, so the word must come out of the one the music already uses.
  await loadBgm({ voice:true }, async (page) => {
    page.window.MQEnglishVoice.speak("CAT");
    await page.settle();
    const word = page.sources().find((node) => node.buffer.file === "cat.mp3");
    assert.ok(word, "the recording plays");
    assert.equal(page.sound.contexts.length, 1);
    assert.deepEqual(word.connectedTo, [page.output().mqMaster]);
    assert.deepEqual(page.output().mqMaster.connectedTo, [page.output().destination]);
  });
});

test("the start sound file itself is quiet, because iPad ignores the volume of an audio element", () => {
  const file = fs.readFileSync(path.join(root, "dist/assets/audio/warizan-start-powerup.wav"));
  const start = file.indexOf("data") + 8;
  let peak = 0;
  for (let i = start; i + 1 < file.length; i += 2) peak = Math.max(peak, Math.abs(file.readInt16LE(i)) / 32768);
  assert.ok(peak > .02 && peak < .05, "peak is " + peak);
});

test("only the voice plays at full level; every other sound goes through the shared quieter output", () => {
  // Kept as text: a rule for every script file, also for sounds no test plays. What the app's own sounds do is checked below.
  const files = ["app.js", ...fs.readdirSync(path.join(root, "dist/scripts")).filter(f => f.endsWith(".js")).map(f => "scripts/" + f)];
  const direct = files.filter(f => /\.connect\((ctx|ac|context)\.destination\)/.test(read("dist/" + f)));
  // 端末につなぐのは app.js だけ。共通の出口 mqMaster と、停止の合図に使う無音の2か所（MQ-92）。
  assert.deepEqual(direct, ["app.js"]);
  assert.deepEqual(read("dist/app.js").match(/\S+\.connect\(ctx\.destination\)/g), ["marker.connect(silence).connect(ctx.destination)", "ctx.mqMaster.connect(ctx.destination)"]);
  // 声と、ファイルそのものを下げてあるガレージの扉の音（MQ-196）だけが、音量を下げる mqOutput を通らずに出口へ向かう。
  const loud = files.filter(f => /\.connect\((ctx|ac|context)\.mqMaster/.test(read("dist/" + f)));
  assert.deepEqual(loud.sort(), ["app.js", "scripts/english-voice.js", "scripts/garage-entry-sound.js"]);
  assert.match(read("dist/app.js"), /ctx\.mqOutput\.connect\(ctx\.mqMaster\)/);
  // 音声出力を別に作ると、アプリを離れても止まらない。
  const makers = files.filter(f => /webkitAudioContext/.test(read("dist/" + f)));
  assert.deepEqual(makers, ["app.js"]);
});

test("the music and every sound effect of the app come out at 0.32 of their level, the voice at full level", async () => {
  const effects = ["playSimpleCorrectSound", "playWrongSound", "playNumberCardCorrectSound", "playFinishSound", "playCollectionEndSound", "playIncubatorAchievementSound", "playTimeEnergyPulseSound", "playFanfareSound"];
  await loadBgm({ voice:true, entries:effects }, async (page) => {
    // Every way a sound takes from where it starts to the speakers: the nodes it passes.
    const speakers = page.output().destination;
    const ways = (node) => node === speakers ? [[]] : node.connectedTo.flatMap((next) => ways(next).map((way) => [node, ...way]));
    // Every sound leaves through the one exit that is faded on leaving the app (MQ-92).
    // The last volume control before that exit is the shared one.
    const exit = page.output().mqMaster;
    const levels = (node) => { const found = ways(node); assert.ok(found.length, "the sound reaches the speakers"); return found.map((way) => { assert.equal(way.at(-1), exit); return way.at(-2) === node ? "direct" : way.at(-2).gain.value; }); };
    const started = () => [...page.sources(), ...page.sound.oscillators];
    assert.deepEqual(levels(page.sources()[0]), [0.32], "the music");
    for (const name of [...effects, "playFanfareSound"]) {
      const before = new Set(started());
      page.get(name)(0);
      await page.settle(); // the first fanfare loads its recordings, the second plays one
      const made = started().filter((node) => !before.has(node));
      assert.ok(made.length, name + " makes a sound");
      made.forEach((node) => assert.deepEqual(levels(node), [0.32], name));
    }
    page.window.MQEnglishVoice.speak("CAT");
    await page.settle();
    assert.deepEqual(levels(page.sources().find((node) => node.buffer.file === "cat.mp3")), ["direct"], "the voice");
  });
});
