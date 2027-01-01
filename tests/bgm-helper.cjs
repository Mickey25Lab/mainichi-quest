// MQ-155 (step 5): the background music at work. The real music code from
// dist/app.js runs on the stand-in page and device (tests/page-lifecycle-helper.cjs)
// with a stand-in for the browser's sound output: it plays nothing, and keeps
// what the app asked of it (which file loops, how the volume is faded, when
// the output is suspended or resumed). Music files are "fetched" from memory.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadPageLifecycle, plain } = require("./page-lifecycle-helper.cjs");

// The browser's sound output.
//   resume … what ctx.resume() does: "ok" (sound runs), "blocked" (the browser never answers,
//            as before a user gesture) or "ignored" (it answers, but sound stays suspended)
//   loads  … "auto" (a music file arrives at once), "manual" (when the test calls deliver())
//            or "fail" (the network refuses)
//   seconds … how long every sound file is
function makeSound({ resume = "ok", loads = "auto", initialState = "running", seconds = 120 } = {}) {
  const sound = { resume, loads, seconds, contexts:[], sources:[], gains:[], oscillators:[], fetched:[], waitingLoads:[], audioElements:[] };
  class Level {
    constructor(value) { this.value = value; this.changes = []; }
    setValueAtTime(value, time) { this.changes.push(["set", value, time]); this.value = value; }
    // The stand-in's clock stands still, so a fade is taken as finished at once: the level reads as its target.
    linearRampToValueAtTime(value, time) { this.changes.push(["ramp", value, time]); this.value = value; }
    exponentialRampToValueAtTime(value, time) { this.changes.push(["exponential", value, time]); }
    setTargetAtTime(value, time, constant) { this.changes.push(["target", value, time, constant]); }
    cancelScheduledValues(time) { this.changes.push(["cancel", time]); }
  }
  const node = (extra) => ({ connectedTo:[], connect(target) { this.connectedTo.push(target); return target; }, disconnect() { this.disconnected = true; }, ...extra });
  class AudioContext {
    constructor() {
      Object.assign(this, { state:initialState, currentTime:2, destination:node({ name:"speakers" }), listeners:[], resumeCalls:0, suspendCalls:0 });
      sound.contexts.push(this);
    }
    addEventListener(type, handler) { if (type === "statechange") this.listeners.push(handler); }
    // The browser changes the state of the output and tells the page.
    become(state) { this.state = state; this.listeners.forEach((handler) => handler({ type:"statechange" })); }
    resume() {
      this.resumeCalls += 1;
      if (sound.resume === "blocked") return new Promise(() => {});
      if (sound.resume === "ok") this.become("running");
      return Promise.resolve();
    }
    suspend() { this.suspendCalls += 1; this.become("suspended"); return Promise.resolve(); }
    createGain() { const gain = node({ gain:new Level(1) }); sound.gains.push(gain); return gain; }
    createDynamicsCompressor() { return node({ threshold:new Level(0), ratio:new Level(1) }); }
    createOscillator() {
      const oscillator = node({ type:"sine", frequency:new Level(440), start(time) { this.startedAt = time; }, stop(time) { this.stoppedAt = time; } });
      sound.oscillators.push(oscillator);
      return oscillator;
    }
    createBufferSource() {
      const source = node({ buffer:null, loop:false, started:false, stopped:false, start(when, offset) { this.started = true; this.offset = offset; }, stop() { this.stopped = true; } });
      sound.sources.push(source);
      return source;
    }
    decodeAudioData(file, resolve) {
      // A file that is loud from its first sample to its last.
      const samples = new Float32Array(sound.seconds * 10).fill(0.5);
      resolve({ file:file.file, duration:sound.seconds, sampleRate:10, length:samples.length, numberOfChannels:1, getChannelData:() => samples });
    }
  }
  const fetch = (url) => {
    sound.fetched.push(url);
    if (sound.loads === "fail") return Promise.reject(new Error("offline"));
    const response = { ok:true, arrayBuffer:async () => ({ file:path.basename(url) }) };
    return sound.loads === "auto" ? Promise.resolve(response) : new Promise((resolve) => sound.waitingLoads.push(() => resolve(response)));
  };
  // The app must never fall back to a plain <audio> element for the music.
  class Audio { constructor(...args) { sound.audioElements.push(args); } }
  return { ...sound, sound, AudioContext, fetch, Audio };
}

// What showScreen does besides choosing the music belongs to other tests.
const besideTheMusic = ["endQuestStart", "closeCharacterInfo", "stopResultTimer", "closeFusionLabVisit", "setRewardScreenInputLock", "cancelCollectionDrag", "clearRewardCurtain",
  "prepareLevelCelebration", "openPendingLevelCelebration", "recordVisualDiagnostic", "saveFailureNotice", "saveFailureCalmScreens", "retryUnsavedRound", "windowStaysOpen", "checkIdleBgmTimeout", "gameInitialized",
  "endToStart", "closeLessonQuitConfirmation", "stopAndDestroyPhonicsYoutube", "phonicsYoutube", "clearPhonicsIntroTimer", "clearPhonicsCountdown", "recordMathQuit", "cancelDailyMissionAttempt", "discardRoundTransaction",
  "recordBgmDiagnostic", "setAdminActionStatus", "preloadImage", "loadModeSelectFonts", "preloadStartSound", "loadDeferredScreenImages", "readAheadQuestionBackgrounds", "loadCharacterInfoEntries", "recordVisualError", "collectionPlayer"];

// options: resume, loads, initialState, seconds (see makeSound), store (saved text), entries (more names whose real code runs),
//          started: false to leave the app before the point where startup lets the music load,
//          diagnostics: true to run the real BGM-loss log as well (otherwise it is left out),
//          voice: true to load the real read-aloud voice (english-voice.js) and connect it as app.js does at startup.
// The body receives the page (see loadPageLifecycle) plus what is needed to follow the music.
function loadBgm({ resume, loads, initialState, seconds, store = {}, entries = [], started = true, diagnostics = false, voice = false } = {}, body) {
  const resolved = () => Promise.resolve();
  return loadPageLifecycle({
    entries:["showScreen", "preloadAfterStartup", "suspendAudioForBackground", "resumeAudioAfterVisible", "primeBackgroundMusicFromGesture", "toggleBackgroundMusic", "stopBackgroundMusic",
      "setBackgroundMusicDucked", "loadBgmEnabledPreference", "allowAudioInSilentMode", "playFanfareSound", ...(diagnostics ? ["setupBgmDiagnostics", "toggleBgmDiagnostics"] : []), ...entries],
    stop:besideTheMusic.filter((name) => !(diagnostics && name === "recordBgmDiagnostic")),
    startup:["suspendAudioForBackground", "resumeAudioAfterVisible", "primeBackgroundMusicFromGesture", "toggleBackgroundMusic", "loadBgmEnabledPreference", ...(diagnostics ? ["toggleBgmDiagnostics"] : []), ...(voice ? ["audioContext"] : [])],
    store,
    globals:(device) => {
      const made = makeSound({ resume, loads, initialState, seconds });
      Object.assign(device.window, { AudioContext:made.AudioContext });
      if (voice) Function("window", "fetch", "console", fs.readFileSync(path.join(__dirname, "../dist/scripts/english-voice.js"), "utf8"))(device.window, made.fetch, { warn() {} });
      return { fetch:made.fetch, Audio:made.Audio, gameInitialized:false, preloadImage:resolved, loadModeSelectFonts:resolved, loadDeferredScreenImages:resolved,
        readAheadQuestionBackgrounds:resolved, loadCharacterInfoEntries:resolved, preloadStartSound() {}, withTimeout:(promise) => promise, __sound:made.sound,
        collectionPlayer:{ close() {}, refresh() {}, setHeader() {} } };
    }
  }, async (page) => {
    const sound = page.context.__sound;
    // The lesson screens are not in index.html: the lesson scripts add them to the page when they load.
    for (const id of plain(page.get("screens"))) {
      if (page.document.getElementById(id)) continue;
      const element = page.document.createElement("section");
      element.id = id; element.className = "screen";
      page.document.getElementById("app").append(element);
    }
    // Lets everything that was waiting on a promise go on.
    const settle = async () => { for (let round = 0; round < 6; round += 1) await new Promise((resolve) => setImmediate(resolve)); };
    // The one sound output the app made.
    const output = () => { assert.equal(sound.contexts.length, 1, "the app uses one sound output"); return sound.contexts[0]; };
    // The music's own volume control (made once, the first time music starts).
    const musicGain = () => page.get("state").bgmGain;
    const music = {
      sound, settle, output, gain:musicGain,
      // The files that are sounding now.
      playing:() => sound.sources.filter((source) => source.started && !source.stopped).map((source) => source.buffer.file),
      sources:() => sound.sources.filter((source) => source.started),
      // A point in time on the sound output's own clock, `seconds` from now.
      in:(seconds) => output().currentTime + seconds,
      // The last fade asked of the music volume: ["ramp", level, time].
      lastFade:() => musicGain().gain.changes.filter((change) => change[0] === "ramp").at(-1),
      // The last fade asked of the one exit every sound leaves through (MQ-92).
      lastExitFade:() => output().mqMaster.gain.changes.filter((change) => change[0] === "ramp").at(-1),
      exitFades:() => output().mqMaster.gain.changes.filter((change) => change[0] === "ramp"),
      // The sound output's own clock reaches the end of the leaving fade. No page timer is involved.
      // The clock the page reads can lag behind that signal, so it is left where it was.
      finishExitFade() { sound.oscillators.at(-1).onended(); },
      fades:() => musicGain().gain.changes.filter((change) => change[0] === "ramp"),
      // The volume a track is played at, from the app's own table.
      volume:(group) => page.get("bgmConfig").tracks[group].normalVolume,
      file:(group) => path.basename(page.get("bgmConfig").tracks[group].filePath),
      // The waiting music files arrive.
      async deliver() { sound.waitingLoads.splice(0).forEach((arrive) => arrive()); await settle(); },
      // The app shows a screen, as its own navigation does.
      async show(screenId) { page.get("showScreen")(screenId); await settle(); },
      // The page goes to the background / comes back, as the browser reports it.
      hide() { page.document.hidden = true; page.fireDocument("visibilitychange"); },
      async unhide() { page.document.hidden = false; page.fireDocument("visibilitychange"); await settle(); }
    };
    if (started) {
      page.get("showScreen")("start-screen");
      await page.get("preloadAfterStartup")();
      await settle();
    }
    return body({ ...page, ...music, music });
  });
}

module.exports = { loadBgm, makeSound };
