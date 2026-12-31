const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadPageLifecycle, plain } = require("./page-lifecycle-helper.cjs");

// MQ-155: the real viewport code from app.js runs on the stand-in page, with a
// stand-in window whose size, orientation, timers and events the test controls.
const logKey = "mq-001:viewport-diagnostics-v1";
const stableMeta = "width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";
const withoutCover = "width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no";

// What the device says about how it is held.
const held = {
  landscape:{ screen:{ type:"landscape-primary", angle:90 }, legacy:90 },
  landscapeFlipped:{ screen:{ type:"landscape-secondary", angle:270 }, legacy:-90 },
  legacyOnly:{ screen:null, legacy:90 },
  legacyOnlyFlipped:{ screen:null, legacy:-90 },
  portrait:{ screen:{ type:"portrait-primary", angle:0 }, legacy:0 },
  portraitLegacyOnly:{ screen:null, legacy:0 },
  unknown:{ screen:null, legacy:undefined }
};

function viewport(options, body) {
  return loadPageLifecycle({
    entries:["scheduleViewportOrientationRecovery", "schedulePlayStageSize", "recordViewportDiagnostic", "toggleViewportDiagnostics"],
    stop:["setAdminActionStatus"],
    spies:["sizeStages", "recoverAbnormalPwaZoom", "scheduleCollectionStageSize", ...(options.spies || [])],
    spyResult:(name) => name === "sizeStages" ? 1 : name === "recoverAbnormalPwaZoom" ? false : undefined,
    startup:["scheduleViewportOrientationRecovery", "recordViewportDiagnostic"],
    globals:() => ({ setAdminActionStatus() {} })
  }, (page) => {
    const hold = (how) => {
      if (how.screen) page.window.screen.orientation = { ...how.screen }; else delete page.window.screen.orientation;
      if (how.legacy === undefined) delete page.window.orientation; else page.window.orientation = how.legacy;
    };
    const meta = page.document.querySelector('meta[name="viewport"]');
    assert.equal(meta.getAttribute("content"), stableMeta, "index.html starts with the stable viewport");
    // Everything written to the viewport meta tag, in order.
    const metaWrites = [];
    const setAttribute = meta.setAttribute;
    meta.setAttribute = (name, value) => { metaWrites.push(value); setAttribute(name, value); };
    // The parent switches the on-device log on, as in the admin panel.
    const logOn = () => page.get("toggleViewportDiagnostics")();
    const log = () => page.saved(logKey) || [];
    const logged = () => log().map((entry) => entry.event);
    const pinned = () => page.root.classList.contains("mq-viewport-landscape-pinned");
    // Two frames in which the size holds still: the stage is sized.
    const settle = () => { page.frame(); page.frame(); };
    // Nothing that could lose the child's place or progress was touched.
    const nothingLost = () => {
      assert.deepEqual(page.reload.calls, [], "the page is not reloaded");
      assert.deepEqual(page.localStorage.clear.calls, [], "saved data is not cleared");
      assert.deepEqual(page.calls.filter((call) => /^(profileStore|beginRound|localStorage)/.test(call[0])), [], "progress and rounds are untouched");
      assert.deepEqual([...page.storage.keys()].filter((key) => !key.startsWith("mq-001:")), [], "only the diagnostics keys are written");
    };
    hold(held.landscape);
    return body({ ...page, hold, meta, metaWrites, logOn, log, logged, pinned, settle, nothingLost });
  });
}

// The iPad bug: a portrait-sized viewport while the device is held in landscape.
const falsePortrait = (page) => page.resize(768, 1004);

test("portrait mismatch recovery requires an independent physical landscape signal", () => {
  for (const [name, how] of Object.entries(held)) {
    viewport({}, (page) => {
      page.logOn();
      page.hold(how);
      falsePortrait(page);
      page.fire("resize");
      const landscape = ["landscape", "landscapeFlipped", "legacyOnly", "legacyOnlyFlipped"].includes(name);
      assert.equal(page.logged().includes("orientation-viewport-mismatch"), landscape, name);
      page.run(800);
      assert.deepEqual(page.metaWrites.slice(0, 1), landscape ? [withoutCover] : [], name + ": only a real mismatch re-lays out the page");
      page.run(60);
      assert.equal(page.meta.getAttribute("content"), stableMeta, name);
    });
  }
  // A landscape-sized viewport is never treated as a mismatch.
  viewport({}, (page) => {
    page.logOn();
    page.fire("resize");
    page.run(2000);
    assert.deepEqual(page.metaWrites, []);
    assert.equal(page.logged().includes("orientation-viewport-mismatch"), false);
  });
  // The viewport must hold still until the check: a size that is still changing is left alone.
  viewport({}, (page) => {
    falsePortrait(page);
    page.fire("resize");
    page.run(400);
    page.resize(768, 1010);
    page.run(400);
    assert.deepEqual(page.metaWrites, []);
  });
  // The device was turned to portrait before the check: a real rotation is respected.
  viewport({}, (page) => {
    falsePortrait(page);
    page.fire("resize");
    page.hold(held.portrait);
    page.run(800);
    assert.deepEqual(page.metaWrites, []);
  });
  // A zoomed page is the other iPad bug and is handled elsewhere.
  viewport({}, (page) => {
    falsePortrait(page);
    page.window.visualViewport.scale = 1.4;
    page.fire("resize");
    page.run(800);
    assert.deepEqual(page.metaWrites, []);
  });
});

test("recovery is guarded, rate limited and does not reload or reset progress", () => {
  // While the page is in the background nothing is scheduled.
  viewport({}, (page) => {
    page.logOn();
    falsePortrait(page);
    page.document.hidden = true;
    page.fire("resize");
    assert.deepEqual(page.waiting(), []);
    page.run(2000);
    assert.deepEqual(page.metaWrites, []);
    assert.deepEqual(page.logged().filter((event) => event.startsWith("orientation-")), []);
  });
  // The page went to the background while the check was waiting.
  viewport({}, (page) => {
    falsePortrait(page);
    page.fire("resize");
    page.document.hidden = true;
    page.run(800);
    assert.deepEqual(page.metaWrites, []);
  });
  viewport({ spies:["schedulePlayStageSize"] }, (page) => {
    page.logOn();
    falsePortrait(page);
    page.fire("resize");
    // Events arriving in a burst are answered once, after the last one.
    page.run(300);
    page.fire("resize");
    assert.deepEqual(page.waiting(), [800]);
    page.run(799);
    assert.deepEqual(page.metaWrites, []);
    page.run(1);
    assert.deepEqual(page.metaWrites, [withoutCover]);
    page.run(60);
    assert.deepEqual(page.metaWrites, [withoutCover, stableMeta], "the original viewport comes back");
    assert.equal(page.spies.schedulePlayStageSize.calls.filter(([reason]) => reason === "orientation-recovery").length, 1);
    page.run(250);
    assert.equal(page.spies.schedulePlayStageSize.calls.filter(([reason]) => reason === "orientation-recovery-verify").length, 1, "the stage is sized again after the re-layout");
    const result = page.log().find((entry) => entry.event === "orientation-recovery-result");
    assert.deepEqual({ recovered:result.recovered, reason:result.reason }, { recovered:false, reason:"resize" });
    page.nothingLost();
  });
  // WebKit did not react. The next check that falls within thirty seconds of an attempt does nothing;
  // from thirty seconds on it may try again.
  const attemptsWhenCheckedAgainAfter = (gap) => viewport({}, (page) => {
    page.logOn();
    falsePortrait(page);
    page.fire("resize");
    page.run(800);
    const firstAttempt = page.clock.now;
    page.run(gap - 800);
    page.fire("orientationchange");
    page.run(800);
    assert.equal(page.clock.now, firstAttempt + gap);
    page.run(60);
    assert.equal(page.meta.getAttribute("content"), stableMeta);
    return page.logged().filter((event) => event === "orientation-recovery-start").length;
  });
  assert.equal(attemptsWhenCheckedAgainAfter(29999), 1);
  assert.equal(attemptsWhenCheckedAgainAfter(30000), 2);
  // When the viewport is right again the result says so.
  viewport({}, (page) => {
    page.logOn();
    falsePortrait(page);
    page.fire("pageshow", { persisted:true });
    page.run(860);
    page.resize(1024, 768);
    page.run(250);
    assert.equal(page.log().find((entry) => entry.event === "orientation-recovery-result").recovered, true);
  });
});

test("resize, page restore and viewport events feed recovery guard", () => {
  const sources = { resize:(page) => page.fire("resize"), pageshow:(page) => page.fire("pageshow", { persisted:false }), orientationchange:(page) => page.fire("orientationchange"),
    "visualViewport.resize":(page) => page.fireViewport("resize") };
  for (const [reason, send] of Object.entries(sources)) {
    viewport({}, (page) => {
      page.logOn();
      falsePortrait(page);
      assert.equal(send(page) >= 1, true, reason + " is listened to");
      const mismatch = page.log().filter((entry) => entry.event === "orientation-viewport-mismatch");
      assert.deepEqual(mismatch.map((entry) => entry.reason), [reason]);
      page.run(800);
      assert.deepEqual(page.metaWrites, [withoutCover], reason);
    });
  }
});

test("MQ-001 snapshots include independent physical, CSS and PWA orientation signals", () => {
  viewport({}, (page) => {
    page.logOn();
    page.hold(held.landscapeFlipped);
    Object.assign(page.media, { "(orientation: landscape)":true, "(display-mode: standalone)":true });
    page.context.navigator.standalone = true;
    falsePortrait(page);
    page.fire("orientationchange");
    const snapshot = page.log().find((entry) => entry.event === "orientationchange").snapshot;
    const signals = (from) => Object.fromEntries(["screenOrientationType", "screenOrientationAngle", "legacyWindowOrientation", "mediaQueryLandscape", "displayModeStandalone", "navigatorStandalone",
      "innerWidth", "innerHeight", "clientWidth", "clientHeight", "visualViewportScale"].map((field) => [field, from[field]]));
    assert.deepEqual(signals(snapshot), { screenOrientationType:"landscape-secondary", screenOrientationAngle:270, legacyWindowOrientation:-90, mediaQueryLandscape:true, displayModeStandalone:true,
      navigatorStandalone:true, innerWidth:768, innerHeight:1004, clientWidth:768, clientHeight:1004, visualViewportScale:1 });
    // Each signal is read on its own: one that the browser lacks is recorded as null, the others are kept.
    page.hold(held.unknown);
    delete page.context.navigator.standalone;
    delete page.window.matchMedia;
    page.fire("orientationchange");
    const bare = signals(page.log().at(-1).snapshot);
    assert.deepEqual(bare, { screenOrientationType:null, screenOrientationAngle:null, legacyWindowOrientation:null, mediaQueryLandscape:null, displayModeStandalone:null,
      navigatorStandalone:null, innerWidth:768, innerHeight:1004, clientWidth:768, clientHeight:1004, visualViewportScale:1 });
    page.hold(held.legacyOnly);
    page.fire("orientationchange");
    assert.equal(page.log().at(-1).snapshot.legacyWindowOrientation, 90);
    assert.equal(page.log().at(-1).snapshot.screenOrientationType, null);
  });
});

test("orientation and app lifecycle events record snapshots, without altering recovery policy", () => {
  viewport({}, (page) => {
    // Nothing is kept unless the parent switched the log on.
    page.fire("orientationchange");
    page.fire("focus");
    assert.equal(page.saved(logKey), null);
    page.logOn();
    page.fire("orientationchange");
    page.fire("pageshow", { persisted:true });
    page.fire("pageshow", {});
    page.fire("pagehide", { persisted:true });
    page.fire("pagehide", {});
    page.fire("focus");
    const entries = page.log().filter((entry) => ["orientationchange", "pageshow", "pagehide", "focus"].includes(entry.event));
    assert.deepEqual(entries.map((entry) => [entry.event, entry.persisted]),
      [["orientationchange", undefined], ["pageshow", true], ["pageshow", false], ["pagehide", true], ["pagehide", false], ["focus", undefined]]);
    for (const entry of entries) {
      assert.equal(entry.ts, new Date(page.clock.now).toISOString());
      assert.equal(entry.snapshot.innerWidth, 1024, entry.event + " carries a snapshot");
    }
    // Recording changes nothing: a normal landscape page needs no recovery.
    page.run(2000);
    assert.deepEqual(page.metaWrites, []);
    assert.equal(page.pinned(), false);
    page.nothingLost();
  });
});

test("false portrait snapshots pin the last validated landscape app layout", () => {
  viewport({}, (page) => {
    page.logOn();
    // A good landscape frame is seen and sized.
    page.fire("resize");
    page.settle();
    assert.deepEqual(plain(page.spies.sizeStages.calls), [[{ width:1024, height:768, includePlay:true, includeCollection:true }]]);
    assert.equal(page.pinned(), false);
    // The false portrait arrives: the layout stays at the last good landscape size.
    falsePortrait(page);
    page.fire("resize");
    assert.equal(page.pinned(), true);
    assert.equal(page.root.style.getPropertyValue("--mq-locked-viewport-width"), "1024px");
    assert.equal(page.root.style.getPropertyValue("--mq-locked-viewport-height"), "768px");
    const pin = page.log().filter((entry) => entry.event === "orientation-layout-pinned");
    assert.deepEqual(pin.map((entry) => [entry.width, entry.height]), [[1024, 768]]);
    // The stage is not sized for the false portrait.
    page.settle();
    assert.equal(page.spies.sizeStages.calls.length, 1);
    // More events while pinned do not log the pin again.
    page.fire("resize");
    page.settle();
    assert.equal(page.logged().filter((event) => event === "orientation-layout-pinned").length, 1);
    // The device is really turned to portrait: the pin is lifted and the stage follows.
    page.hold(held.portrait);
    page.fire("orientationchange");
    assert.equal(page.pinned(), false);
    assert.equal(page.root.style.getPropertyValue("--mq-locked-viewport-width"), "");
    assert.equal(page.root.style.getPropertyValue("--mq-locked-viewport-height"), "");
    assert.equal(page.logged().filter((event) => event === "orientation-layout-unpinned").length, 1);
    page.settle();
    assert.deepEqual(plain(page.spies.sizeStages.calls.at(-1)), [{ width:768, height:1004, includePlay:true, includeCollection:true }]);
    page.nothingLost();
  });
  // The pin also lifts when the viewport itself becomes landscape again.
  viewport({}, (page) => {
    page.fire("resize");
    page.settle();
    falsePortrait(page);
    page.fire("resize");
    assert.equal(page.pinned(), true);
    page.resize(1024, 768);
    page.fire("resize");
    assert.equal(page.pinned(), false);
  });
  // Without a validated landscape frame there is nothing to pin to.
  viewport({}, (page) => {
    falsePortrait(page);
    page.fire("resize");
    assert.equal(page.pinned(), false);
  });
  // A landscape size seen while the device does not report landscape is not a validated frame.
  viewport({}, (page) => {
    page.hold(held.portrait);
    page.fire("resize");
    page.settle();
    assert.equal(page.spies.sizeStages.calls.length, 1);
    page.hold(held.landscape);
    falsePortrait(page);
    page.fire("resize");
    assert.equal(page.pinned(), false);
  });
});

test("viewport is pinned before paint and normal viewport can still update", () => {
  viewport({}, (page) => {
    page.fire("resize");
    page.settle();
    falsePortrait(page);
    // Only the stage sizing is asked for (as after a screenshot): the pin is in place before any frame is painted.
    page.get("schedulePlayStageSize")("test");
    assert.equal(page.frames.length, 1, "sizing waits for the next frame");
    assert.equal(page.pinned(), true);
    page.settle();
    assert.equal(page.spies.sizeStages.calls.length, 1);
    // Pinning does not rewrite the viewport, reload or touch saved data.
    assert.deepEqual(page.metaWrites, []);
    page.nothingLost();
    // Back in landscape, an ordinary change of size is followed.
    page.resize(1180, 820);
    page.fire("resize");
    page.settle();
    assert.equal(page.pinned(), false);
    assert.deepEqual(plain(page.spies.sizeStages.calls.at(-1)), [{ width:1180, height:820, includePlay:true, includeCollection:true }]);
    // A size that changes between two frames is not used…
    page.resize(1100, 800);
    page.fire("resize");
    page.frame();
    page.resize(1000, 700);
    page.frame();
    assert.equal(page.spies.sizeStages.calls.length, 2);
    // …and neither is a viewport that disagrees with the page (zoomed or mid-transition).
    page.resize(1024, 768);
    page.root.clientWidth = 900;
    page.fire("resize");
    page.settle();
    assert.equal(page.spies.sizeStages.calls.length, 2);
    page.resize(1024, 768);
    page.window.visualViewport.scale = 1.3;
    page.fire("resize");
    page.settle();
    assert.equal(page.spies.sizeStages.calls.length, 2);
  });
  // Kept as text: CSS. Nothing applies it outside a browser.
  const css = fs.readFileSync(path.join(__dirname, "../dist/styles.css"), "utf8");
  assert.match(css, /:root\.mq-viewport-landscape-pinned \.app\s*\{/);
  assert.match(css, /width: var\(--mq-locked-viewport-width\)/);
  assert.match(css, /height: var\(--mq-locked-viewport-height\)/);
});

test("landscape pin prevents the portrait media-query scroll switch", () => {
  const css = fs.readFileSync(path.join(__dirname, "../dist/styles.css"), "utf8");
  assert.ok(css.includes("html.mq-viewport-landscape-pinned body {"));
  const block = css.split("html.mq-viewport-landscape-pinned body {")[1]?.split("}")[0];
  assert.ok(block?.includes("overflow: hidden;"), "false portrait may not scroll the page");
  assert.ok(css.includes("@media (max-aspect-ratio: 4/5) {"));
  assert.ok(css.includes("body { overflow:auto; }"), "real portrait styling remains available");
});
