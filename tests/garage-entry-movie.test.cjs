const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadRewardFlow, friendVehicle, plain } = require("./reward-flow-helper.cjs");
const createDoorSound = require("../dist/scripts/garage-entry-sound.js");

// MQ-155 (step 6): the door movie on the way into the garage is checked by
// going in. The real code of dist/app.js runs (tests/reward-flow-helper.cjs)
// with a stand-in <video> that behaves as the test says.
const MOVIE_MS = 2000; // the approved movie is two seconds long
const START_MS = 100;  // from play() to the first picture
// What the garage itself looks like belongs to other tests.
const garageParts = ["renderCollectionGrid", "setCollectionCategory", "prepareCollectionCategoryTabs", "sizeCollectionStage", "syncBackgroundMusicForActiveScreen", "stopBackgroundMusic", "refreshIncubatorButton", "endToModeSelect"];

// plays … "well", or what goes wrong: "refused" (play() is rejected), "error" (the file cannot be read),
//         "silent" (nothing ever happens), "undecoded" (frames without a picture)
// artwork … how long the garage's pictures take to load
// audio … the state of the sound output ("running" or "suspended"); null leaves the page without the door sound's file
async function visit({ plays = "well", artwork = 0, saved = {}, audio = null, before = () => {} }, body) {
  const sounds = [];
  const context = { state:audio, mqMaster:"speaker", decodeAudioData:(_, done) => done("doors"), createBufferSource:() => {
    const sound = { startedAt:null, from:null, to:null, stops:0 };
    sounds.push(sound);
    return { connect:(to) => { sound.to = to; }, start:(_, from) => { sound.from = from; }, stop:() => { sound.stops += 1; } };
  } };
  return loadRewardFlow({
    saved:{ 0:friendVehicle(2), ...saved }, startup:["openCollection", "loadGarageEntrySound"], entries:["openCollection", "openIncubatorRoom", "closeIncubatorRoom", "openNormalCollectionAfterPhonicsReward", "openPhonicsRewardSelection"],
    spies:[...garageParts, "preloadCollectionVehicleArtwork", "audioContext"], spyResult:(name) => name === "audioContext" ? () => context : undefined,
    globals:(device) => {
      device.window.MQGarageEntrySound = createDoorSound({ fetch:(url) => audio && url === "./assets/audio/garage-entry.mp3" ? Promise.resolve({ ok:true, arrayBuffer:() => Promise.resolve("file") }) : Promise.reject(new Error(url)) });
      return { preloadCollectionVehicleArtwork:() => new Promise((resolve) => device.window.setTimeout(resolve, artwork)) };
    }
  }, async (flow) => {
    const { document, clock, device } = flow;
    const videos = [], canvases = [];
    const createElement = document.createElement;
    document.createElement = (tagName) => {
      const element = createElement(tagName);
      if (tagName === "canvas") { const drawn = []; element.getContext = () => ({ drawImage:(...args) => drawn.push(args) }); canvases.push({ element, drawn }); }
      if (tagName !== "video") return element;
      const send = (type) => (element.__node.listeners.get(type) || []).forEach((listener) => listener({ type, target:element }));
      const later = (ms, step) => device.window.setTimeout(step, ms);
      const video = { element, startedAt:null, frames:[], pausedAt:[], plays:0 };
      Object.assign(element, { readyState:0, videoWidth:1440, videoHeight:1080,
        requestVideoFrameCallback:(callback) => { video.frames.push(callback); later(40, () => { if (plays === "well" || plays === "needs a tap") element.readyState = 2; callback(); }); return video.frames.length; },
        cancelVideoFrameCallback() {},
        pause:() => { video.pausedAt.push(clock.now); },
        play:() => {
          video.plays += 1;
          if (plays === "needs a tap" && !element.muted) return Promise.reject(new Error("NotAllowedError"));
          if (plays === "refused") return Promise.reject(new Error("NotAllowedError"));
          if (plays === "error") { later(START_MS, () => send("error")); return new Promise(() => {}); }
          if (plays === "silent") return new Promise(() => {});
          later(START_MS, () => { video.startedAt = clock.now; send("playing"); });
          later(START_MS + MOVIE_MS, () => send("ended"));
          return Promise.resolve();
        }
      });
      Object.defineProperty(element.__node.properties, "currentTime", { get:() => video.startedAt === null ? 0 : Math.min(MOVIE_MS, clock.now - video.startedAt) / 1000 });
      videos.push(video);
      return element;
    };
    flow.get("showScreen")("result-screen");
    before(flow);
    const layer = () => document.getElementById("garage-entry-movie");
    // The browser gives the tap to the window first (capture); true when it goes no further.
    const tapIsBlocked = () => { let stopped = false; flow.fire("pointerdown", { preventDefault() {}, stopImmediatePropagation() { stopped = true; } }); return stopped; };
    return body({ ...flow, videos, sounds, context, canvases, layer, tapIsBlocked, open:() => flow.el("collection-button").click(), deadline:() => flow.state.collectionDeadline });
  });
}

test("the garage movie plays when the garage is opened to look around, not to choose a reward", async () => {
  for (const enter of [(garage) => garage.open(), (garage) => { void garage.get("openNormalCollectionAfterPhonicsReward")(); }]) {
    await visit({}, async (garage) => {
      enter(garage);
      await garage.pass(500);
      assert.equal(garage.videos.length, 1);
      assert.equal(garage.videos[0].element.src, "./assets/movies/garage/garage_entry.mp4");
      assert.ok(garage.layer());
      await garage.pass(4000);
      assert.deepEqual([garage.active(), garage.layer() === null], [["collection-screen"], true]);
    });
  }
  for (const quest of [false, true]) {
    await visit({}, async (garage) => {
      void garage.get("openPhonicsRewardSelection")({ quest });
      await garage.pass(500);
      assert.deepEqual([garage.active(), garage.videos.length, garage.layer() === null], [["collection-screen"], 0, true]);
    });
  }
});

test("a movie that fails still leads into the garage, and the minute to look around starts there", async () => {
  // from when the garage is on show, whatever happens to the movie
  for (const [plays, within] of [["refused", 100], ["error", START_MS + 100], ["silent", 3600], ["undecoded", MOVIE_MS + START_MS + 100]]) {
    await visit({ plays }, async (garage) => {
      const start = garage.clock.now;
      garage.open();
      await garage.settle();
      if (plays === "silent") {
        await garage.pass(3480);
        assert.deepEqual([garage.active(), garage.layer() !== null, garage.tapIsBlocked()], [["result-screen"], true, true], "the page waits 3.5 seconds for a movie that never starts");
      }
      await garage.passUntil(() => garage.layer() === null, within, plays);
      assert.deepEqual(garage.active(), ["collection-screen"], plays);
      assert.equal(garage.tapIsBlocked(), false, `${plays}: the garage can be touched`);
      assert.ok(garage.videos[0].pausedAt.length > 0, `${plays}: the movie is stopped`);
      assert.ok(garage.deadline() > start + 60000 - 1 && garage.deadline() <= garage.clock.now + 60000, plays);
      assert.equal(garage.el("collection-seconds").textContent, "60");
      if (plays === "refused") assert.deepEqual([garage.videos[0].plays, garage.videos[0].element.muted], [2, true], "it is tried again without sound first");
    });
  }
  // Not even a garage that cannot be prepared leaves the cover on the page.
  await visit({ plays:"refused" }, async (garage) => {
    const entered = garage.get("playGarageEntryMovie")(() => Promise.reject(new Error("no garage")), 60000);
    const failure = assert.rejects(entered, /no garage/);
    await garage.pass(4000);
    await failure;
    assert.deepEqual([garage.layer() === null, garage.tapIsBlocked(), garage.get("garageEntryPending"), garage.deadline()], [true, false, null, 0]);
  });
});

// MQ-196: Safari refuses a movie with sound a few seconds after the last tap.
test("the doors are heard however long ago the last tap was, and never twice", async () => {
  // Ready: the movie is mute from the start, and the sound starts with its first picture.
  await visit({ audio:"running", plays:"needs a tap", before:(garage) => garage.fire("mique-startup-finished") }, async (garage) => {
    await garage.settle();
    garage.open();
    await garage.pass(400);
    assert.deepEqual([garage.videos[0].plays, garage.videos[0].element.muted, garage.sounds.length, garage.sounds[0].to], [1, true, 1, "speaker"]);
    assert.ok(garage.sounds[0].from >= 0 && garage.sounds[0].from < .1, "together with the picture");
    await garage.pass(1500);
    assert.equal(garage.sounds[0].stops, 0, "it is not cut while the garage appears");
    await garage.pass(3000);
    assert.deepEqual([garage.active(), garage.sounds.length], [["collection-screen"], 1]);
  });
  // The file arrives only now, and the movie with sound is refused: the mute retry still gets the sound.
  await visit({ audio:"running", plays:"needs a tap" }, async (garage) => {
    garage.open();
    await garage.pass(400);
    assert.deepEqual([garage.videos[0].plays, garage.videos[0].element.muted, garage.sounds.length], [2, true, 1]);
  });
  // No Web Audio yet (the first tap): the movie's own sound, and only that.
  await visit({ audio:"suspended" }, async (garage) => {
    garage.open();
    await garage.pass(400);
    assert.deepEqual([garage.videos[0].plays, garage.videos[0].element.muted, garage.sounds.length], [1, false, 0]);
  });
});

test("the door sound is the movie's own sound, taken out of the file", () => {
  const file = fs.statSync(path.join(__dirname, "../dist/assets/audio/garage-entry.mp3"));
  assert.ok(file.size > 20000 && file.size < 60000);
});

test("approved video is deployed byte-for-byte",()=>{
  const a=fs.readFileSync(path.join(__dirname,"../asset-source/movies/garage/garage_entry.mp4"));
  const b=fs.readFileSync(path.join(__dirname,"../dist/assets/movies/garage/garage_entry.mp4"));
  // 映像は承認済みのまま（再圧縮なし）。音だけ21dB下げた版（15dBはMQ-156、さらに6dBはMQ-200。Kimi決定、2027-01-01）。
  assert.equal(a.length,532559);
  assert.deepEqual(a,b);
});

test("the video keeps its 4:3 picture on black in any window", async () => {
  await visit({}, async (garage) => {
    garage.open();
    await garage.pass(400);
    const layer = garage.layer(), video = garage.videos[0].element;
    assert.equal(layer.parentElement.id, "app");
    assert.equal(video.parentElement.id, "garage-entry-movie");
    const { position, inset, overflow, display, placeItems } = layer.style;
    assert.deepEqual({ position, inset, overflow, display, placeItems }, { position:"absolute", inset:"0", overflow:"hidden", display:undefined, placeItems:undefined });
    const shown = video.style;
    assert.deepEqual([shown.position, shown.inset, shown.display, shown.width, shown.height, shown.objectFit, shown.objectPosition], ["absolute", "0", "block", "100%", "100%", "contain", "center"]);
    assert.equal(layer.style.background, "#000");
  });
});

test("garage entry keeps outgoing screen visible until a decoded video frame", async () => {
  await visit({}, async (garage) => {
    garage.open();
    // Until the first picture the layer is see-through, and the old screen is still there (but takes no taps).
    const start = garage.clock.now;
    await garage.passWhile(() => garage.layer().style.opacity === "0", 1000, "the wait for the movie", () =>
      assert.deepEqual([garage.layer().style.background, garage.active(), garage.tapIsBlocked()], ["transparent", ["result-screen"], true]));
    assert.equal(garage.videos[0].element.readyState, 2);
    assert.ok(garage.clock.now - start >= START_MS + 40);
    assert.deepEqual([garage.layer().style.opacity, garage.videos[0].element.style.visibility], ["1", "visible"]);
    // The garage is put behind the movie only once the movie has been painted.
    assert.deepEqual(garage.active(), ["result-screen"]);
    await garage.pass(100);
    assert.deepEqual([garage.active(), garage.layer().style.opacity], [["collection-screen"], "1"]);
  });
  // A frame that has no picture yet does not count.
  await visit({ plays:"undecoded" }, async (garage) => {
    garage.open();
    await garage.pass(1500);
    assert.equal(garage.videos[0].frames.length, 1);
    assert.deepEqual([garage.layer().style.opacity, garage.active()], ["0", ["result-screen"]]);
  });
});

test("MQ-24: garage appears over 900ms from the full light before timing", async () => {
  const fading = (garage) => garage.layer().style.opacity === "0";
  await visit({}, async (garage) => {
    garage.open();
    await garage.passUntil(() => garage.layer().style.opacity === "1", 500, "the first picture");
    await garage.passUntil(() => fading(garage), 3000, "the fade");
    const [video] = garage.videos, begun = garage.clock.now;
    // The doors are lost in the light at 1.7 of the 2 seconds; the garage appears from there.
    assert.ok(video.element.currentTime >= 1.7 && video.element.currentTime <= 1.75, String(video.element.currentTime));
    assert.equal(garage.layer().style.transition, "opacity 900ms ease-out");
    assert.deepEqual([garage.active(), garage.deadline(), garage.state.collectionTimerId], [["collection-screen"], 0, null]);
    await garage.pass(860);
    assert.ok(garage.layer(), "the light fades for 900 ms");
    assert.equal(garage.tapIsBlocked(), true);
    // The movie and its sound run on to the end under the fade.
    assert.deepEqual([video.pausedAt, video.element.currentTime], [[], 2]);
    assert.equal(garage.deadline(), 0, "the minute has not begun yet");
    await garage.passUntil(() => garage.layer() === null, 100, "the end of the fade");
    assert.ok(garage.clock.now - begun >= 900);
    assert.ok(garage.deadline() >= begun + 900 + 60000 && garage.deadline() <= garage.clock.now + 60000, "a full minute from the end of the fade");
    assert.equal(garage.tapIsBlocked(), false);
    await garage.pass(5000);
    assert.equal(garage.el("collection-seconds").textContent, "60");
    await garage.pass(46000);
    assert.equal(garage.el("collection-seconds").textContent, "9", "the clock is running");
  });
  // A garage that is not ready when the movie ends: the movie's own last picture stays until it is.
  await visit({ artwork:4000 }, async (garage) => {
    garage.open();
    await garage.pass(START_MS + MOVIE_MS + 500);
    const [video] = garage.videos;
    assert.deepEqual([garage.layer().style.opacity, garage.active(), garage.deadline()], ["1", ["result-screen"], 0]);
    assert.deepEqual([garage.canvases.length, garage.canvases[0].element.parentElement.id, video.element.style.visibility], [1, "garage-entry-movie", "hidden"]);
    await garage.passUntil(() => garage.layer() === null, 4000, "the garage");
    assert.deepEqual(garage.active(), ["collection-screen"]);
    assert.ok(garage.deadline() > garage.clock.now + 59900);
  });
  // With a new incubator to announce the notice cuts in without a fade: the movie runs to its
  // end, and that very picture (not a colour like it) is kept until garage and notice are both there.
  const eggs = Object.fromEntries([0, 1].map((index) => [index, { ...friendVehicle(5), masterMedal:true, egg:true }]));
  await visit({ saved:eggs, before:(garage) => garage.store.setIncubator({ unlocked:1, announced:0, targets:[] }) }, async (garage) => {
    garage.open();
    await garage.settle();
    assert.deepEqual([garage.layer().style.background, garage.layer().style.opacity, garage.videos[0].element.style.visibility], ["#050c1b", "1", "hidden"], "nothing of the garage may show before the notice");
    await garage.pass(START_MS + 1900);
    assert.deepEqual([garage.layer().style.opacity, garage.videos[0].element.style.visibility, garage.canvases.length], ["1", "visible", 0], "no fade at 1.7 s");
    // Seen at the moment the movie ends.
    let light = null;
    await garage.passUntil(() => { light ||= garage.layer()?.querySelector("canvas") || null; return garage.layer() === null; }, 1000, "the notice");
    const [{ element, drawn }] = garage.canvases;
    assert.ok(light);
    assert.deepEqual([element.width, element.height, drawn.length, drawn[0][0].src, drawn[0].slice(1)], [1440, 1080, 1, garage.videos[0].element.src, [0, 0]]);
    assert.equal(garage.videos[0].element.style.visibility, "hidden");
    assert.equal(garage.document.querySelectorAll(".incubator-unlock").length, 1, "the notice is there when the light goes");
    assert.deepEqual([garage.active(), garage.deadline()], [["collection-screen"], 0], "the minute waits for the notice");
  });
});

test("MQ-56: result collection handoff keeps the outgoing button unchanged and guards repeat calls", async () => {
  await visit({}, async (garage) => {
    const button = garage.el("collection-button");
    const look = () => [button.disabled, button.innerHTML, button.className, plain({ ...button.style })];
    const before = look();
    garage.open();
    assert.equal(garage.state.collectionUsed, true, "taken at once");
    garage.open();
    await garage.pass(100);
    garage.open();
    assert.deepEqual(look(), before);
    assert.deepEqual(garage.active(), ["result-screen"]);
    await garage.pass(5000);
    assert.equal(garage.videos.length, 1, "three taps open the garage once");
    assert.equal(garage.spies.renderCollectionGrid.calls.length, 1);
    garage.open();
    await garage.pass(500);
    assert.equal(garage.videos.length, 1, "the garage of this round is used");
  });
  // Nor does it open while the garage is being closed.
  await visit({}, async (garage) => {
    garage.state.collectionClosing = true;
    garage.open();
    await garage.pass(500);
    assert.deepEqual([garage.videos.length, garage.state.collectionUsed], [0, false]);
  });
});

// MQ-200: the incubator room has the same movie in a colour of its own, at every visit.
test("every visit to the incubator room plays the garage's own movie in another colour, and takes no time to look around", async () => {
  for (const plays of ["well", "refused", "error", "silent"]) {
    const eggs = Object.fromEntries([0, 1].map((index) => [index, { ...friendVehicle(5), masterMedal:true, egg:true }]));
    await visit({ saved:eggs, plays, before:(garage) => garage.store.setIncubator({ unlocked:1, announced:1, targets:[] }) }, async (garage) => {
      garage.open();
      await garage.passUntil(() => garage.deadline() > 0, 9000, "the garage");
      assert.match(garage.videos[0].element.style.filter, /^hue-rotate\(/);
      const stopped = garage.spies.stopBackgroundMusic.calls.length;
      for (const visitNumber of [1, 2]) {
        await garage.pass(5000);
        const left = garage.deadline() - garage.clock.now;
        const room = garage.el("incubator-room");
        const entered = garage.get("openIncubatorRoom")();
        void garage.get("openIncubatorRoom")(); // a second tap
        await garage.settle();
        assert.equal(garage.videos.length, visitNumber + 1);
        const video = garage.videos[visitNumber].element;
        assert.equal(video.src, garage.videos[0].element.src);
        assert.match(video.style.filter, /^hue-rotate\(/);
        assert.notEqual(video.style.filter, garage.videos[0].element.style.filter, "the two doors differ");
        // A refused movie leads straight into the room.
        if (plays !== "refused") assert.deepEqual([room.hidden, garage.tapIsBlocked(), garage.state.collectionTimerId, garage.state.bgmSilent], [true, true, null, true], plays);
        await garage.passUntil(() => garage.layer() === null, 4500, `${plays}: the room`);
        await entered;
        assert.deepEqual([room.hidden, garage.tapIsBlocked(), garage.active()], [false, false, ["collection-screen"]], plays);
        assert.ok(Math.abs(garage.deadline() - garage.clock.now - left) <= 20, `${plays}: the time left is the same`);
        assert.notEqual(garage.state.collectionTimerId, null, "the clock runs again");
        assert.equal(garage.state.bgmSilent, false);
        garage.get("closeIncubatorRoom")();
        assert.equal(garage.videos.length, visitNumber + 1, "no movie on the way back");
      }
      assert.equal(garage.spies.stopBackgroundMusic.calls.length, stopped, "the garage's music does not start over");
    });
  }
});
