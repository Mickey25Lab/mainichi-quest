// MQ-155 (step 6): a whole round of play, from the first question to what is
// saved. The real code of dist/app.js picks the vehicle, asks the questions,
// grades the answers, gives the rewards, shows them and saves them on the
// stand-in page and device (tests/page-lifecycle-helper.cjs), with the REAL
// profile store (dist/scripts/profile-storage.js) and the real rules of the
// incubator, the levels and the fusion lab. What is saved is text in the stand-in device's storage, so a test
// can "reopen the app" with it. Only pictures, sound and the acquisition movie
// are stand-ins; the clock is a number the test moves by hand.
const assert = require("node:assert/strict");
const { loadPageLifecycle, plain } = require("./page-lifecycle-helper.cjs");
const { makeDummy } = require("./app-runtime-helper.cjs");
const { createProfileStorage, rewardProgressFromCollectionStages } = require("../dist/scripts/profile-storage.js");
const incubator = require("../dist/scripts/incubator.js");
const levelSystem = require("../dist/scripts/level-system.js");
const fusionLab = require("../dist/scripts/fusion-lab.js");
const energyCapsule = require("../dist/scripts/energy-capsule.js");
const homeQuest = require("../dist/scripts/home-quest.js");

// Loading pictures and fonts always succeeds at once; sound and logs are left out.
const instant = ["preloadImage", "preloadDecodedImage", "decodeImageElement", "preloadFanfareSounds", "preloadRewardVisuals", "ensureGameplayFontsReady", "loadModeSelectFonts"];
const silent = ["preloadVehicleVisuals", "preloadRemainingVehicleArtwork", "playSimpleCorrectSound", "playWrongSound", "playFinishSound", "playFanfareSound", "startBackgroundMusic", "setDesiredBgmGroup",
  "setBackgroundMusicDucked", "checkIdleBgmTimeout", "recordBgmDiagnostic", "recordVisualDiagnostic", "recordVisualError", "closeCharacterInfo", "closeFusionLabVisit", "cancelCollectionDrag", "resumeVehicleRequest", "openVehicleRequest"];

// Everything in the profile store that writes to the child's record during play.
const storeWrites = ["commitRewardProgressWithPoints", "setRewardProgress", "setCollectionStages", "setRecentVehicles", "appendAcquisitionHistory", "creditTimeEnergy", "setIncubator", "setDailyMission", "setBestTime"];

const newVehicle = () => ({ discovered:false, friendship:0, friendly:false, stage:1, energy:0, masterMedal:false });
const metVehicle = (friendship = 0) => ({ discovered:true, friendship, friendly:false, stage:2, energy:0, masterMedal:false });
const friendVehicle = (stage, energy = 0) => ({ discovered:true, friendship:5, friendly:true, stage, energy, masterMedal:false });
const medalVehicle = (energy = 0) => ({ ...friendVehicle(5, energy), masterMedal:true });

// saved    … { [vehicle index]: progress } the child has when the app opens
// storage  … instead of saved: the texts of an earlier run (flow.storedTexts())
// entries, spies, spyResult, globals … as in loadPageLifecycle
// The body receives the page (see loadPageLifecycle) plus:
//   store          … the profile store the app itself uses
//   events         … every write to the store and every movie, in order: [name, ...arguments]
//   fail(name)     … from now on that write throws, before anything is written; heal() ends it
//   onDisk()       … what a fresh start of the app would read: { progress, collection, history, timeEnergy, points }
//   round(options) … starts a round on a vehicle and waits for its first question
//   answer(right)  … gives the right (or a wrong) answer to the question on screen
//   pass(ms)       … lets time go by: timers, animation frames and promises run as they fall due
//   passUntil, passWhile … the same, until something is so or as long as it is
//   movies         … the acquisition movies asked for; movies[n].end() plays one to its end
//   flights        … the animations started with element.animate: { element, frames, options, at }
//   place(target, rect) … where an element is (an id, or a test for elements made later)
function loadRewardFlow({ saved = {}, storage = null, entries = [], spies = [], spyResult = () => undefined, globals = () => ({}), startup = [] } = {}, body) {
  const allSpies = [...new Set([...instant, ...silent, ...spies])].filter((name) => !entries.includes(name));
  return loadPageLifecycle({
    entries:["beginRound", "judge", "completeNumberCardQuestion", "finishRound", "advance", "endToModeSelect", "loadRewardProgress", "loadRecentVehicles", "showScreen", ...entries],
    // Built from their own scripts, which have their own tests.
    stop:["saveFailureNotice", "collectionPlayer", "levelSystem"],
    spies:allSpies,
    spyResult:(name) => spyResult(name) ?? (instant.includes(name) ? () => Promise.resolve([]) : undefined),
    startup,
    store:storage || {},
    globals:(device) => {
      const window = device.window;
      const events = [], movies = [], failing = new Set(), errors = [];
      let ids = 0;
      const options = { now:() => new Date(device.clock.now), randomUUID:() => `id-${++ids}` };
      if (!storage) {
        const first = createProfileStorage(device.localStorage, options);
        first.createProfile("テスト");
        const list = Array.from({ length:20 }, (_, index) => saved[index] || newVehicle());
        first.setRewardProgress(list);
        first.initializePointLedger(list);
      }
      let made = null;
      const performance = { now:() => device.clock.now - startedAt };
      const startedAt = device.clock.now - 1000;
      // What the app's other scripts put on the window (MQVehicleRequest, BuddyHatch, …) is a dummy
      // unless it is listed here, so one more of them does not concern these tests.
      Object.setPrototypeOf(device.window, new Proxy({}, { get:(_, key) => typeof key === "string" && /^[A-Z]/.test(key) ? makeDummy(`window.${key}`, []) : undefined }));
      Object.assign(device.window, {
        localStorage:device.localStorage, performance,
        MQIncubator:incubator,
        MQFusionLab:fusionLab,
        MQHomeQuest:homeQuest,
        MQEnergyCapsule:energyCapsule,
        MQProfileStorage:{ rewardProgressFromCollectionStages, createProfileStorage:(texts) => {
          made = createProfileStorage(texts, options);
          for (const name of storeWrites) {
            const write = made[name];
            assert.equal(typeof write, "function", `the profile store has no ${name}`);
            made[name] = (...args) => { if (failing.has(name)) throw new Error(`${name}: storage unavailable`); events.push([name, ...plain(args)]); return write(...args); };
          }
          return made;
        } },
        AcquisitionMovie:{ play:(asked) => new Promise((resolve) => {
          const canvas = device.window.document.createElement("canvas");
          events.push(["movie", asked.k, asked.index]);
          movies.push({ ...asked, canvas, at:device.clock.now, end() { if (asked.current()) asked.retainFrame(canvas); resolve(); } });
        }) }
      });
      // The same numbers every run.
      let seed = 0;
      const getComputedStyle = () => ({ fontSize:"40px", width:"260px", borderLeftWidth:"20px", boxSizing:"border-box", left:"760px" });
      window.getComputedStyle = getComputedStyle;
      const math = Object.create(Math);
      math.random = () => { seed = (seed + 0.6180339887) % 1; return seed; };
      function Image() { return window.document.createElement("img"); }
      return {
        performance, Math:math, Image, crypto:{ randomUUID:options.randomUUID },
        saveFailureNotice:{ request() {}, hide() {} }, collectionPlayer:{ close() {}, refresh() {}, setHeader() {} }, levelSystem,
        getComputedStyle,
        requestAnimationFrame:(callback) => window.requestAnimationFrame(callback), cancelAnimationFrame:(id) => window.cancelAnimationFrame(id),
        setTimeout:(callback, delay) => window.setTimeout(callback, delay), clearTimeout:(id) => window.clearTimeout(id),
        // A name the pieces lack must not be swallowed by the app's own try/catch; any other reported error is kept.
        console:{ log() {}, info() {}, debug() {}, warn() {}, error:(...args) => { const unknown = args.find((arg) => arg && arg.name === "ReferenceError"); if (unknown) throw unknown; errors.push(args.map(String).join(" ")); } },
        ...globals(device),
        __reward:{ events, movies, failing, errors, store:() => made, options }
      };
    }
  }, async (page) => {
    const { events, movies, failing, errors, options, store:madeStore } = page.context.__reward;
    const { document, device, clock } = page;
    const app = (name) => page.get(name);
    document.body = document.querySelector("body");
    device.window.document = document;
    // --- where things are, and what element.animate is asked for -----------
    const rules = [], flights = [];
    const rectOf = (element) => {
      const { left = 0, top = 0, width = 0, height = 0 } = rules.find((rule) => rule.test(element))?.rect || {};
      return { left, top, width, height, right:left + width, bottom:top + height };
    };
    const place = (target, rect) => rules.unshift({ test:typeof target === "function" ? target : (element) => element.id === target, rect });
    const equip = (element) => {
      element.getBoundingClientRect = () => rectOf(element);
      element.decode = () => Promise.resolve();
      element.getContext = () => null;
      element.animate = (frames, asked) => {
        let settle;
        const flight = { element, frames:plain(frames), options:plain(asked), at:clock.now, finished:new Promise((resolve) => { settle = resolve; }) };
        flight.finish = settle;
        flights.push(flight);
        return flight;
      };
      return element;
    };
    const createElement = document.createElement;
    document.createElement = (tagName) => equip(createElement(tagName));
    document.querySelectorAll("[id]").forEach(equip);
    // The lesson screens are added to the page by the lesson scripts.
    for (const id of plain(app("screens"))) {
      if (document.getElementById(id)) continue;
      const element = document.createElement("section");
      element.id = id; element.className = "screen";
      document.getElementById("app").append(element);
    }
    // --- time -------------------------------------------------------------
    const settle = async () => { for (let turn = 0; turn < 4; turn += 1) await new Promise((resolve) => setImmediate(resolve)); };
    // The browser paints every 20 ms while something waits for a frame.
    const pass = async (ms) => {
      const end = clock.now + ms;
      let painted = clock.now;
      await settle();
      while (clock.now < end) {
        if (!page.frames.length) painted = clock.now;
        const next = Math.min(end - clock.now, page.waiting()[0] ?? Infinity, page.frames.length ? painted + 20 - clock.now : Infinity);
        page.run(Math.max(0, next));
        if (page.frames.length && clock.now >= painted + 20) { painted = clock.now; page.frame(); }
        await settle();
      }
    };
    const passUntil = async (reached, limit, what) => {
      for (let waited = 0; !reached(); waited += 20) { assert.ok(waited <= limit, `${what}: not within ${limit} ms`); await pass(20); }
    };
    // Goes on as long as `still()` is true, and calls check() at every step on the way.
    const passWhile = async (still, limit, what, check) => {
      for (let waited = 0; still(); waited += 20) { assert.ok(waited <= limit, `${what}: still so after ${limit} ms`); check(); await pass(20); }
    };
    // --- the round --------------------------------------------------------
    app("loadRewardProgress")(); app("loadRecentVehicles")();
    events.length = 0;
    const state = app("state");
    const ready = () => !state.transitioning && state.current !== null && document.getElementById("play-screen").classList.contains("active");
    // The round is on this vehicle; a round of the app has ten questions, `questions` keeps only the first ones.
    const round = async ({ mode = "normal", vehicle = 0, questions = null } = {}) => {
      state.preparedInitialVehicleIndex = vehicle;
      app("beginRound")(mode);
      if (questions !== null) state.questions = state.questions.slice(0, questions);
      await passUntil(ready, 5000, "the first question");
    };
    const answer = (right = true) => {
      assert.ok(ready(), "no question is waiting for an answer");
      const { quotient, remainder } = state.current;
      if (state.numberCards) { assert.ok(right); app("completeNumberCardQuestion")(); return; }
      app("judge")({ quotient:right ? quotient : quotient + 1, remainder, usedRemainder:remainder !== 0 });
    };
    const storedTexts = () => Object.fromEntries(page.storage);
    // Read by a second store that knows nothing but the saved texts.
    const onDisk = () => {
      const texts = storedTexts();
      const fresh = createProfileStorage({ getItem:(key) => texts[key] ?? null, setItem() {}, removeItem() {} }, options);
      return { progress:fresh.getRewardProgress(), collection:fresh.getCollectionStages(), history:fresh.getAcquisitionHistory(), timeEnergy:fresh.getTimeEnergy().balance, points:fresh.getPointLedger()?.total ?? null };
    };
    const active = () => plain(app("screens")).filter((id) => document.getElementById(id).classList.contains("active"));
    const result = await body({ ...page, el:(id) => { const found = document.getElementById(id); assert.ok(found, `${id} is missing from the page`); return found; }, state, events, movies, flights, errors, place, settle, pass, passUntil, passWhile, ready, round, answer, storedTexts, onDisk, active,
      store:madeStore(), names:() => events.map((event) => event[0]), fail:(name) => { assert.ok(storeWrites.includes(name), `${name} is not a write`); failing.add(name); }, heal:() => failing.clear() });
    // Nothing may fail quietly: a test that expects a reported error takes it out of errors.
    assert.deepEqual([...errors], [], "the app reported an error");
    return result;
  });
}

module.exports = { loadRewardFlow, newVehicle, metVehicle, friendVehicle, medalVehicle, plain };
