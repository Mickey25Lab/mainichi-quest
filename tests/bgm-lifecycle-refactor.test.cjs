const test = require("node:test");
const assert = require("node:assert/strict");
const { loadBgm } = require("./bgm-helper.cjs");

// MQ-155: the real music code from app.js runs with a stand-in sound output.
// The tests send the events the browser sends (blur, pagehide, focus, …) and
// watch what happens to the music.

test("background suspension owns a single cancellable timer", async () => {
  // Several "going away" events in a row keep the first suspension: starting over delays the silence (MQ-92).
  await loadBgm({}, async (page) => {
    assert.deepEqual(page.waiting(), []);
    page.fire("blur");
    assert.deepEqual(page.waiting(), [40]);
    page.hide();
    page.fire("pagehide", { persisted:false });
    assert.equal(page.exitFades().length, 1, "one fade");
    assert.deepEqual(page.waiting(), [40]);
    page.run(39);
    assert.equal(page.output().suspendCalls, 0);
    page.run(1);
    assert.equal(page.output().suspendCalls, 1);
    assert.deepEqual(page.waiting(), []);
    // An output that is already suspended is not suspended again.
    page.fire("blur");
    page.run(40);
    assert.equal(page.output().suspendCalls, 1);
  });
  // Coming back before the delay is over cancels the suspension.
  await loadBgm({}, async (page) => {
    page.hide();
    page.run(30);
    await page.unhide();
    assert.deepEqual(page.waiting(), []);
    page.run(1000);
    assert.equal(page.output().suspendCalls, 0);
    assert.deepEqual(page.playing(), [page.file("heroic")]);
  });
  await loadBgm({}, async (page) => {
    page.fire("blur");
    page.fire("focus");
    await page.settle();
    assert.deepEqual(page.waiting(), []);
    page.run(1000);
    assert.equal(page.output().suspendCalls, 0);
  });
  // blur suspends although the page still counts as visible.
  await loadBgm({}, async (page) => {
    page.fire("blur");
    assert.equal(page.document.hidden, false);
    page.run(40);
    assert.equal(page.output().suspendCalls, 1);
  });
});

test("iOS handoff preserves existing fade timings and transition cancellation", async () => {
  const handoffs = {
    hidden:{ send:(page) => page.hide(), fade:0.024, delay:40 },
    pagehide:{ send:(page) => page.fire("pagehide", { persisted:true }), fade:0.024, delay:40 },
    blur:{ send:(page) => page.fire("blur"), fade:0.024, delay:40 }
  };
  for (const [name, handoff] of Object.entries(handoffs)) {
    await loadBgm({}, async (page) => {
      handoff.send(page);
      assert.deepEqual(page.lastExitFade(), ["ramp", 0, page.in(handoff.fade)], name + ": every sound fades out");
      assert.deepEqual(page.waiting(), [handoff.delay], name + ": then the output is suspended");
      page.run(handoff.delay);
      assert.equal(page.output().state, "suspended", name);
      // The source is faded, never stopped: an abrupt stop clicks on iOS.
      assert.deepEqual(page.playing(), [page.file("heroic")], name);
    });
  }
  // A screen change was fading the old music out. Going to the background cancels it:
  // nothing is stopped or started while iOS suspends the sound.
  await loadBgm({ loads:"manual" }, async (page) => {
    await page.deliver();
    assert.deepEqual(page.playing(), [page.file("heroic")]);
    await page.show("collection-screen");
    assert.deepEqual(page.waiting(), [500]);
    page.fire("blur");
    assert.deepEqual(page.waiting(), [40], "the screen-change timer is gone");
    page.run(2000);
    await page.deliver();
    assert.deepEqual(page.playing(), [page.file("heroic")], "the old source was not stopped and the new one did not start in the background");
    assert.equal(page.sources().length, 1);
  });
  // A second handoff event neither fades again nor re-arms the timer.
  await loadBgm({}, async (page) => {
    page.fire("blur");
    page.run(10);
    page.fire("pagehide", {});
    assert.equal(page.exitFades().length, 1);
    assert.deepEqual(page.waiting(), [30]);
  });
});

test("foreground restoration is shared by resume and AudioContext running events", async () => {
  // Coming back: the output is resumed, the volume returns and the music follows the screen.
  for (const back of ["focus", "pageshow", "visible"]) {
    await loadBgm({}, async (page) => {
      const comeBack = async () => { if (back === "visible") await page.unhide(); else { page.document.hidden = false; page.fire(back, {}); await page.settle(); } };
      page.hide();
      page.run(100);
      assert.equal(page.output().state, "suspended");
      await comeBack();
      assert.equal(page.output().state, "running", back);
      assert.deepEqual(page.lastFade(), ["ramp", page.volume("heroic"), page.in(0.06)], back + ": the volume comes back");
      // The same source keeps playing: resuming never stops or replaces it.
      assert.deepEqual(page.playing(), [page.file("heroic")], back);
      assert.equal(page.sources().length, 1, back);
      assert.equal(page.sound.sources[0].stopped, false, back);
    });
  }
  // iOS may answer the resume while the sound is still suspended. Nothing is restored yet;
  // when the output reports that it is running, the same restoration happens.
  await loadBgm({}, async (page) => {
    page.fire("blur");
    page.run(40);
    page.sound.resume = "ignored";
    const fadesWhileAway = page.fades().length;
    page.fire("focus");
    await page.settle();
    assert.equal(page.fades().length, fadesWhileAway, "no volume change while the output is suspended");
    page.output().become("running");
    assert.deepEqual(page.lastFade(), ["ramp", page.volume("heroic"), page.in(0.06)]);
    assert.equal(page.fades().length, fadesWhileAway + 1);
  });
  // While the page is hidden a running output restores nothing.
  await loadBgm({}, async (page) => {
    page.hide();
    page.run(100);
    const fadesWhileAway = page.fades().length;
    page.output().become("running");
    assert.equal(page.fades().length, fadesWhileAway);
  });
  // The screen changed while the app was away: on return the music is the one of the screen on display.
  await loadBgm({}, async (page) => {
    page.fire("blur");
    page.run(40);
    page.document.getElementById("start-screen").classList.remove("active");
    page.document.getElementById("collection-screen").classList.add("active");
    page.fire("focus");
    await page.settle();
    page.run(500);
    await page.settle();
    assert.deepEqual(page.playing(), [page.file("collection")]);
  });
});

test("user gestures remain able to retry suspended AudioContext resume", async () => {
  await loadBgm({ resume:"blocked", initialState:"suspended" }, async (page) => {
    // The browser has not answered the first resume. Every further gesture asks again.
    assert.equal(page.output().resumeCalls, 0, "nothing asks for sound before a gesture");
    page.fire("pointerdown");
    assert.equal(page.output().resumeCalls, 1);
    page.fire("touchstart");
    assert.equal(page.output().resumeCalls, 2);
    page.fire("pointerdown");
    assert.equal(page.output().resumeCalls, 3);
    // Once the browser allows it, the music is heard.
    page.sound.resume = "ok";
    page.fire("touchstart");
    await page.settle();
    assert.equal(page.output().state, "running");
    assert.deepEqual(page.playing(), [page.file("heroic")]);
  });
});

test("screen transitions share invalidation without changing fade time", async () => {
  await loadBgm({}, async (page) => {
    // Another track: the old one fades out for half a second, then the new one fades in.
    await page.show("collection-screen");
    assert.deepEqual(page.lastFade(), ["ramp", 0.0001, page.in(0.5)]);
    assert.deepEqual(page.waiting(), [500]);
    page.run(499);
    assert.deepEqual(page.playing(), [page.file("heroic")]);
    page.run(1);
    await page.settle();
    assert.deepEqual(page.playing(), [page.file("collection")]);
    assert.deepEqual(page.lastFade(), ["ramp", page.volume("collection"), page.in(0.5)]);
    // Going back before the fade-out is over keeps the playing source and brings its volume back.
    await page.show("start-screen");
    assert.deepEqual(page.waiting(), [500]);
    await page.show("collection-screen");
    assert.deepEqual(page.waiting(), [], "the pending fade-out is cancelled");
    assert.deepEqual(page.lastFade(), ["ramp", page.volume("collection"), page.in(0.5)]);
    page.run(2000);
    await page.settle();
    assert.deepEqual(page.playing(), [page.file("collection")]);
    assert.equal(page.sources().length, 2, "no source was restarted");
    // Two changes in a row: only the last one takes effect, half a second after it.
    await page.show("start-screen");
    page.run(300);
    await page.show("play-screen");
    assert.deepEqual(page.waiting(), [500]);
    page.run(500);
    await page.settle();
    assert.deepEqual(page.playing(), [], "play-screen without a question has no music; the old track was stopped once");
  });
  // The fade-out timer does nothing if the page was hidden in the meantime…
  await loadBgm({}, async (page) => {
    await page.show("collection-screen");
    page.document.hidden = true;
    page.run(500);
    await page.settle();
    assert.deepEqual(page.playing(), [page.file("heroic")]);
  });
  // …or if the music is faded for the background when it fires.
  await loadBgm({}, async (page) => {
    page.fire("blur");
    await page.show("collection-screen");
    page.run(20);
    assert.equal(page.output().suspendCalls, 0);
    page.run(480);
    await page.settle();
    assert.deepEqual(page.playing(), [page.file("heroic")], "nothing is stopped during the handoff");
  });
});

test("pending BGM starts use the same state validity contract", async () => {
  // The file of a screen that was left arrives late: it is not started.
  await loadBgm({ loads:"manual" }, async (page) => {
    assert.deepEqual(page.sound.fetched.length, 1);
    await page.show("collection-screen");
    await page.deliver();
    assert.deepEqual(page.playing(), [page.file("collection")]);
    assert.equal(page.sources().length, 1, "the music of the screen that was left never started");
  });
  // The music was switched off and on again while the file was loading: the first request is void,
  // the second one starts the music exactly once.
  await loadBgm({ loads:"manual" }, async (page) => {
    const toggle = page.document.getElementById("bgm-toggle-button");
    toggle.click();
    await page.deliver();
    assert.deepEqual(page.playing(), [], "switched off: the late file does not start");
    toggle.click();
    await page.deliver();
    assert.deepEqual(page.playing(), [page.file("heroic")]);
    assert.equal(page.sources().length, 1);
  });
  // The file arrives while the app is being handed to the background: it does not start then,
  // and the music is heard after the return.
  await loadBgm({ loads:"manual" }, async (page) => {
    page.fire("blur");
    await page.deliver();
    assert.deepEqual(page.playing(), []);
    page.fire("focus");
    await page.settle();
    assert.deepEqual(page.playing(), [page.file("heroic")]);
  });
  // The file arrives for the screen that is still on display: it starts.
  await loadBgm({ loads:"manual" }, async (page) => {
    assert.deepEqual(page.playing(), []);
    await page.deliver();
    assert.deepEqual(page.playing(), [page.file("heroic")]);
  });
});

test("MQ-92: leaving suspends the output on its own clock, even if the page's timers never fire", async () => {
  for (const send of [(page) => page.hide(), (page) => page.fire("blur"), (page) => page.fire("pagehide", {})]) {
    await loadBgm({}, async (page) => {
      send(page);
      assert.equal(page.output().suspendCalls, 0, "the fade comes first");
      page.finishExitFade();
      assert.equal(page.output().state, "suspended");
      assert.deepEqual(page.waiting(), [], "the fallback timer is gone");
    });
  }
  // Back before the fade ended: the late signal does nothing.
  await loadBgm({}, async (page) => {
    page.fire("blur");
    page.fire("focus");
    await page.settle();
    page.finishExitFade();
    assert.equal(page.output().suspendCalls, 0);
    assert.deepEqual(page.lastExitFade().slice(0, 2), ["ramp", 1]);
  });
});

test("MQ-92: a late resume or touch release after leaving stays silent; a new touch brings the sound back", async () => {
  await loadBgm({}, async (page) => {
    page.hide();
    page.finishExitFade();
    page.output().become("running");
    assert.equal(page.output().state, "suspended", "a resume that completes in the background is undone");
    assert.equal(page.exitFades().length, 1);
  });
  await loadBgm({}, async (page) => {
    page.fire("blur");
    page.finishExitFade();
    page.fire("touchend", { isTrusted:true });
    await page.settle();
    assert.equal(page.output().state, "suspended", "the release can trail the swipe that left the app");
    page.fire("touchstart");
    await page.settle();
    assert.equal(page.output().state, "running");
    assert.deepEqual(page.lastExitFade(), ["ramp", 1, page.in(0.06)]);
  });
});
