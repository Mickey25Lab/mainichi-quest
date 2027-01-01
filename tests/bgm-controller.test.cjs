const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadBgm } = require("./bgm-helper.cjs");
const { plain } = require("./page-lifecycle-helper.cjs");

const root = path.resolve(__dirname, "..");
const css = fs.readFileSync(path.join(root, "dist/styles.css"), "utf8");

// MQ-155: the real music code from app.js runs with a stand-in sound output
// (tests/bgm-helper.cjs). The tests change screens, tap and send the browser's
// events, and watch which file loops and what happens to its volume.
const preferenceKey = "warizan-robot:bgm-enabled-v1";
// A question is on the play screen (the game music only plays during one).
const inQuestion = (page) => Object.assign(page.get("state"), { phase:"initial", current:{} });

test("screen groups select the intended BGM through one controller", async () => {
  const expected = { "start-screen":"heroic_loop.mp3", "mode-select-screen":"heroic_loop.mp3", "result-screen":"heroic_loop.mp3", "play-screen":"bgm_pynchon.mp3",
    "collection-screen":"collection_sci_fi_loop.mp3", "collection-detail-screen":"collection_sci_fi_loop.mp3" };
  await loadBgm({}, async (page) => {
    inQuestion(page);
    for (const [screenId, file] of Object.entries(expected)) {
      await page.show(screenId);
      page.run(500);
      await page.settle();
      assert.deepEqual(page.playing(), [file], screenId);
    }
    // Everything went through the one sound output: no <audio> element was made or played.
    assert.equal(page.sound.contexts.length, 1);
    assert.deepEqual(page.sound.audioElements, []);
  });
});

test("same-group transitions keep the active source and track changes crossfade it", async () => {
  await loadBgm({}, async (page) => {
    // MQ-187: the top music starts at half its level, and its quiet first 3 seconds are lifted before it settles at its normal level.
    const first = page.sources()[0];
    assert.equal(first.loop, true);
    assert.deepEqual(page.gain().gain.changes.filter((change) => change[0] !== "cancel").slice(-5), [["set", 0.0001, page.in(0)], ["ramp", page.volume("heroic") * 0.5, page.in(0.005)],
      ["ramp", page.volume("heroic") * 1.4, page.in(0.5)], ["ramp", page.volume("heroic") * 1.4, page.in(3)], ["ramp", page.volume("heroic"), page.in(4)]]);
    // Screens of the same group: the same source goes on, untouched.
    const fades = page.fades().length;
    await page.show("mode-select-screen");
    await page.show("result-screen");
    await page.show("start-screen");
    page.run(2000);
    await page.settle();
    assert.deepEqual(page.sources(), [first]);
    assert.equal(first.stopped, false);
    assert.equal(page.fades().length, fades, "no fade within one group");
    assert.deepEqual(page.waiting(), []);
    // Another group: the old track fades out over half a second and only then gives way to the new one.
    await page.show("collection-screen");
    assert.deepEqual(page.lastFade(), ["ramp", 0.0001, page.in(0.5)]);
    assert.equal(first.stopped, false, "not stopped at once");
    assert.deepEqual(page.waiting(), [500]);
    page.run(500);
    await page.settle();
    assert.equal(first.stopped, true);
    assert.deepEqual(page.playing(), [page.file("collection")]);
    assert.equal(page.sources()[1].loop, true);
    // The other tracks fade in from silence over half a second.
    assert.deepEqual(page.gain().gain.changes.slice(-2), [["set", 0.0001, page.in(0)], ["ramp", page.volume("collection"), page.in(0.5)]]);
    assert.deepEqual(page.lastFade(), ["ramp", page.volume("collection"), page.in(0.5)]);
  });
});

test("one saved preference drives the collection speaker button", async () => {
  await loadBgm({}, async (page) => {
    const buttons = page.document.querySelectorAll("[data-bgm-toggle]");
    assert.equal(buttons.length, 1);
    const [button] = buttons;
    assert.equal(page.storage.has(preferenceKey), false);
    button.click();
    assert.equal(page.storage.get(preferenceKey), "false");
    assert.deepEqual([button.textContent, button.getAttribute("aria-pressed"), button.getAttribute("aria-label")], ["🔇", "false", "BGMをオンにする"]);
    assert.deepEqual(page.playing(), []);
    // Off stays off: screens and gestures do not bring the music back.
    await page.show("collection-screen");
    page.fire("pointerdown");
    page.run(1000);
    await page.settle();
    assert.deepEqual(page.playing(), []);
    button.click();
    await page.settle();
    assert.equal(page.storage.get(preferenceKey), "true");
    assert.deepEqual([button.textContent, button.getAttribute("aria-pressed"), button.getAttribute("aria-label")], ["🔊", "true", "BGMをオフにする"]);
    assert.deepEqual(page.playing(), [page.file("collection")]);
  });
  // The saved choice is read when the app starts.
  await loadBgm({ store:{ [preferenceKey]:"false" } }, async (page) => {
    assert.equal(page.get("state").bgmEnabled, false);
    assert.deepEqual(page.playing(), []);
    assert.deepEqual(page.sound.fetched, [], "the music file is not even fetched");
  });
  await loadBgm({ store:{ [preferenceKey]:"true" } }, async (page) => {
    assert.deepEqual(page.playing(), [page.file("heroic")]);
  });
});

test("startup audio unlock retries on user gestures instead of reusing a blocked resume", async () => {
  await loadBgm({ resume:"blocked", initialState:"suspended" }, async (page) => {
    // Making the sound output does not itself ask the browser to resume: only a gesture does.
    assert.equal(page.output().resumeCalls, 0);
    // The browser has not answered yet; every further touch asks again (the listeners are not one-shot).
    for (const [index, type] of ["pointerdown", "touchstart", "pointerdown", "touchstart"].entries()) {
      page.fire(type);
      assert.equal(page.output().resumeCalls, index + 1, type);
    }
    // They see the touch before anything on the page can swallow it, and never delay scrolling.
    for (const type of ["pointerdown", "touchstart"]) {
      const unlocking = page.listeners.window.get(type);
      assert.equal(unlocking.length, 1, type);
      assert.deepEqual({ capture:unlocking[0].options.capture, passive:unlocking[0].options.passive, once:Boolean(unlocking[0].options.once) }, { capture:true, passive:true, once:false }, type);
    }
  });
});

test("background handoff cancels pending screen BGM transitions before fading", async () => {
  await loadBgm({ loads:"manual" }, async (page) => {
    await page.deliver();
    await page.show("collection-screen");
    assert.deepEqual(page.waiting(), [500], "the old track is fading out for the screen change");
    page.fire("blur");
    // The screen-change timer is gone; the music volume is held at that moment and the common exit fades (MQ-92).
    assert.deepEqual(page.waiting(), [40]);
    // (Whatever was scheduled for the volume is cancelled first.)
    const held = page.gain().gain.value;
    assert.deepEqual(page.gain().gain.changes.slice(-2), [["cancel", page.in(0)], ["set", held, page.in(0)]]);
    assert.deepEqual(page.lastExitFade(), ["ramp", 0, page.in(0.024)]);
    page.run(1000);
    await page.deliver();
    // Neither a late stop of the old track nor a late start of the new one happened in the background.
    assert.deepEqual(page.playing(), [page.file("heroic")]);
    assert.equal(page.sources().length, 1);
  });
});

test("screen transition timer cannot stop or restart BGM during background handoff", async () => {
  // The handoff began just before the screen change: its fade-out timer fires during the handoff and does nothing.
  await loadBgm({}, async (page) => {
    page.fire("blur");
    await page.show("collection-screen");
    page.run(20);
    assert.equal(page.output().suspendCalls, 0, "the output is still running when the timer is armed");
    page.run(480);
    await page.settle();
    assert.deepEqual(page.playing(), [page.file("heroic")]);
    assert.equal(page.sources().length, 1);
  });
  // The page was hidden without any handoff event: the timer does nothing either.
  await loadBgm({}, async (page) => {
    await page.show("collection-screen");
    page.document.hidden = true;
    page.run(500);
    await page.settle();
    assert.deepEqual(page.playing(), [page.file("heroic")]);
    assert.equal(page.sources().length, 1);
  });
});

test("foreground resume re-syncs BGM for the active screen", async () => {
  await loadBgm({}, async (page) => {
    page.hide();
    page.run(100);
    // While away, the screen on display became the collection.
    page.document.getElementById("start-screen").classList.remove("active");
    page.document.getElementById("collection-screen").classList.add("active");
    await page.unhide();
    page.run(500);
    await page.settle();
    assert.deepEqual(page.playing(), [page.file("collection")]);
  });
});

test("pagehide fades and suspends audio instead of abruptly stopping the BGM source", async () => {
  await loadBgm({}, async (page) => {
    assert.equal(page.fire("pagehide", { persisted:false }), 1, "pagehide is listened to");
    assert.deepEqual(page.lastExitFade(), ["ramp", 0, page.in(0.024)]);
    assert.deepEqual(page.waiting(), [40]);
    page.run(40);
    assert.equal(page.output().suspendCalls, 1);
    const [source] = page.sound.sources;
    assert.deepEqual({ stopped:source.stopped, disconnected:Boolean(source.disconnected) }, { stopped:false, disconnected:false });
  });
});

test("top screen has no BGM toggle and developer credit remains removed", async () => {
  // MQ-155: app.js wires its BGM switch at startup. The one on the play screen works; nothing
  // that can be tapped on the top screen does the same.
  await loadBgm({}, async (page) => {
    const on = () => page.get("state").bgmEnabled, top = page.document.getElementById("start-screen");
    page.document.getElementById("bgm-toggle-button").click();
    assert.equal(on(), false);
    page.document.getElementById("bgm-toggle-button").click();
    assert.equal(on(), true);
    const buttons = top.querySelectorAll("button");
    assert.ok(buttons.length > 3);
    for (const button of buttons) { button.click(); assert.equal(on(), true, button.id); }
    assert.equal(/開発者|Chuppy|Minato/.test(top.textContent), false, "no credit line");
  });
  // Kept as text: a CSS rule for every button would restyle the whole app.
  assert.doesNotMatch(css, /(^|\n)button\s*\{/);
});

test("audio balance preserves quieter BGM and reward fanfare", async () => {
  await loadBgm({}, async (page) => {
    inQuestion(page);
    const level = async (screenId) => { await page.show(screenId); page.run(500); await page.settle(); return page.lastFade()[1]; };
    assert.equal(await level("play-screen"), 0.15);
    assert.equal(await level("start-screen"), 0.063);
    assert.equal(await level("collection-screen"), 0.045);
    // Before the recorded fanfares have loaded, two short tones stand in for them.
    const voices = () => page.sound.oscillators.map((oscillator) => [oscillator.frequency.value, oscillator.connectedTo[0].gain.changes[0][1]]);
    page.get("playFanfareSound")();
    assert.deepEqual(voices(), [[660, 0.18], [880, 0.18]]);
    await page.settle();
    // Once loaded, one recording plays at a fifth of full level.
    const sourcesBefore = page.sound.sources.length;
    page.get("playFanfareSound")();
    assert.equal(voices().length, 2, "no stand-in tones any more");
    const fanfare = page.sound.sources.at(-1);
    assert.equal(page.sound.sources.length, sourcesBefore + 1);
    assert.equal(fanfare.started, true);
    assert.equal(fanfare.connectedTo[0].gain.value, 0.20);
  });
});

test("all configured BGM assets exist", () => {
  ["bgm_pynchon.mp3", "heroic_loop.mp3", "collection_sci_fi_loop.mp3"].forEach((name) => {
    const file = path.join(root, "dist/assets/audio", name);
    assert.equal(fs.existsSync(file), true, `${name} is missing`);
    assert.ok(fs.statSync(file).size > 0, `${name} is empty`);
  });
});

// Model WebKit activation: touchstart/pointerdown can be too early; release
// must retry synchronously even when a previous resume is still pending.
test("MQ-127: trusted touch release and click retry audio unlock; synthetic events do not", async () => {
  await loadBgm({ resume:"blocked", initialState:"suspended" }, async (page) => {
    const attempts = () => page.output().resumeCalls;
    for (const type of ["pointerup", "touchend", "click"]) {
      const [listener] = page.listeners.window.get(type) || [];
      assert.ok(listener, type);
      assert.equal(listener.options.capture, true);
      assert.equal(listener.options.passive, true);
      const before = attempts();
      page.fire(type, { isTrusted:false, pointerType:"touch" });
      assert.equal(attempts(), before, type + ": a synthetic event is ignored");
      page.fire(type, { isTrusted:true, pointerType:"touch" });
      assert.equal(attempts(), before + 1, type);
    }
    const before = attempts();
    page.fire("pointerup", { isTrusted:true, pointerType:"mouse" });
    assert.equal(attempts(), before);
  });
});

test("MQ-91: the page is declared as media playback so silent mode does not mute Web Audio", async () => {
  await loadBgm({ started:false }, async (page) => {
    const declare = page.get("allowAudioInSilentMode");
    const session = { type:"auto" };
    page.context.navigator.audioSession = session;
    declare();
    assert.equal(session.type, "playback");
    delete page.context.navigator.audioSession;
    assert.doesNotThrow(declare);
    page.context.navigator.audioSession = { get type() { return "auto"; }, set type(_) { throw new Error("unsupported"); } };
    assert.doesNotThrow(declare);
  });
});

test("MQ-128: the top BGM stays small and its original recording is kept", () => {
  assert.ok(fs.statSync(path.join(root, "dist/assets/audio/heroic_loop.mp3")).size < 2 * 1024 * 1024);
  assert.ok(fs.existsSync(path.join(root, "asset-source/audio/heroic_loop.wav")));
  assert.equal(fs.existsSync(path.join(root, "dist/assets/audio/heroic_loop.wav")), false);
});

test("MQ-128: known loop points are used, with detection as the fallback", async () => {
  const loopOf = (seconds, screenId) => loadBgm({ seconds }, async (page) => {
    inQuestion(page);
    await page.show(screenId);
    page.run(500);
    await page.settle();
    const source = page.sources().at(-1);
    const known = page.get("bgmConfig").tracks[screenId === "start-screen" ? "heroic" : "game"].loop;
    return { start:source.loopStart, end:source.loopEnd, startedAt:source.offset, known:known ? { start:known.startSeconds, end:known.startSeconds + known.durationSeconds } : null };
  });
  // The top music has known loop points; a file long enough to hold them loops exactly there.
  const top = await loopOf(120, "start-screen");
  assert.ok(top.known && top.known.start > 0 && top.known.end < 120);
  assert.deepEqual({ start:top.start, end:top.end, startedAt:top.startedAt }, { ...top.known, startedAt:top.known.start });
  // A file too short for them, and a track without known points, loop over the sound that is detected.
  assert.deepEqual(await loopOf(50, "start-screen"), { start:0, end:50, startedAt:0, known:top.known });
  assert.deepEqual(await loopOf(120, "play-screen"), { start:0, end:120, startedAt:0, known:null });
});

test("MQ-128: a failed BGM load is retried, while a pending or loaded one is shared", async () => {
  await loadBgm({ loads:"fail" }, async (page) => {
    // Offline at startup: one request was made and it failed.
    assert.deepEqual(page.sound.fetched.length, 1);
    assert.deepEqual(page.playing(), []);
    // While a request is pending, more taps share it.
    page.sound.loads = "manual";
    page.fire("pointerdown");
    page.fire("pointerdown");
    assert.equal(page.sound.fetched.length, 2, "the failed request is forgotten; the pending one is shared");
    await page.deliver();
    assert.deepEqual(page.playing(), [page.file("heroic")]);
    // The loaded file is kept: coming back to this music later fetches nothing.
    await page.show("collection-screen");
    page.run(500);
    await page.deliver();
    await page.show("start-screen");
    page.run(500);
    await page.settle();
    assert.deepEqual(page.playing(), [page.file("heroic")]);
    assert.deepEqual(page.sound.fetched.map((url) => path.basename(url)), [page.file("heroic"), page.file("heroic"), page.file("collection")]);
  });
});

// MQ-205: nobody has touched the screen for a while. The music fades for three seconds, and only then stops.
const idleEntries = { entries:["silenceBackgroundMusicForIdle", "recordIdleBgmInteraction"] };
const idleFade = (page) => page.gain().gain.changes.filter((change) => change[0] === "ramp" && change[1] === 0);

test("MQ-205: idle music fades out over three seconds before it stops", async () => {
  await loadBgm(idleEntries, async (page) => {
    page.get("silenceBackgroundMusicForIdle")();
    assert.deepEqual(plain(idleFade(page)), [["ramp", 0, page.in(3)]]);
    // The ramp starts from the level of this moment. Without that mark it would start at the last change, minutes ago, and cut the music at once.
    const changes = plain(page.gain().gain.changes);
    assert.deepEqual(changes.at(-2), ["set", page.volume("heroic"), page.in(0)]);
    page.run(2999);
    assert.deepEqual(page.playing(), [page.file("heroic")]);
    page.run(1);
    assert.deepEqual(page.playing(), []);
    // The next touch starts the music again.
    page.get("recordIdleBgmInteraction")();
    await page.settle();
    assert.deepEqual(page.playing(), [page.file("heroic")]);
  });
});

test("MQ-205: a touch during the idle fade brings the same music back", async () => {
  await loadBgm(idleEntries, async (page) => {
    page.get("silenceBackgroundMusicForIdle")();
    page.run(1500);
    page.get("recordIdleBgmInteraction")();
    await page.settle();
    assert.equal(page.lastFade()[1], page.volume("heroic"));
    page.run(10000);
    assert.deepEqual(page.playing(), [page.file("heroic")]);
    assert.equal(page.sources().length, 1, "it never restarted");
  });
});

// A question is on screen with its own music, and the last input was five minutes ago.
const abandonedQuestion = (body) => loadBgm({ entries:[...idleEntries.entries, "checkAllModeIdleTimeout", "recordModeInput"] }, async (page) => {
  Object.assign(page.get("state"), { phase:"initial", current:{} });
  await page.show("play-screen");
  page.run(500);
  await page.settle();
  assert.deepEqual(page.playing(), [page.file("game")]);
  const closed = [];
  Object.assign(page.context, { endToStart:() => { closed.push(page.playing()); page.get("showScreen")("start-screen"); } });
  page.get("checkAllModeIdleTimeout")();
  page.get("lastModeInputAt = Date.now() - 5 * 60 * 1000");
  page.get("checkAllModeIdleTimeout")();
  await body(page, closed);
});

test("MQ-205: an abandoned question fades its own music, and opens TOP in silence", async () => {
  await abandonedQuestion(async (page, closed) => {
    page.run(2999);
    page.get("checkAllModeIdleTimeout")(); // The once-a-second check goes on meanwhile.
    assert.deepEqual(closed, []);
    assert.deepEqual(page.playing(), [page.file("game")]);
    assert.equal(idleFade(page).length, 1);
    page.run(1);
    await page.settle();
    assert.deepEqual(plain(closed), [[]], "TOP opens once, after the music has stopped");
    page.run(5000);
    await page.settle();
    assert.equal(page.sources().length, 2, "the music of TOP does not start");
    page.get("recordIdleBgmInteraction")();
    await page.settle();
    assert.deepEqual(page.playing(), [page.file("heroic")]);
  });
});

test("MQ-205: a touch during the fade keeps the child at the question, with its music", async () => {
  await abandonedQuestion(async (page, closed) => {
    page.run(2000);
    page.get("recordIdleBgmInteraction")(); page.get("recordModeInput")();
    page.run(10000);
    page.get("checkAllModeIdleTimeout")();
    await page.settle();
    assert.deepEqual(closed, []);
    assert.deepEqual(page.playing(), [page.file("game")]);
    assert.equal(page.lastFade()[1], page.volume("game"));
  });
});

test("MQ-205: nothing lifts the idle fade by itself", async () => {
  await loadBgm(idleEntries, async (page) => {
    page.get("silenceBackgroundMusicForIdle")();
    page.get("setBackgroundMusicDucked")(false);
    await page.show("collection-screen");
    assert.equal(page.gain().gain.changes.at(-1)[1], 0);
    page.run(3000);
    await page.settle();
    assert.deepEqual(page.playing(), []);
  });
});

test("MQ-205: leaving the app during the idle fade does not bring the music back on return", async () => {
  await loadBgm(idleEntries, async (page) => {
    page.get("silenceBackgroundMusicForIdle")();
    page.run(1000);
    page.hide();
    page.run(5000);
    await page.unhide();
    page.run(5000);
    assert.deepEqual(page.playing(), []);
    page.get("recordIdleBgmInteraction")();
    await page.settle();
    assert.deepEqual(page.playing(), [page.file("heroic")]);
  });
});
