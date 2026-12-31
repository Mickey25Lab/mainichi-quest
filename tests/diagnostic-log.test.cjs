const test = require("node:test");
const assert = require("node:assert/strict");
const { runApp, plain } = require("./app-runtime-helper.cjs");
const { loadPageLifecycle } = require("./page-lifecycle-helper.cjs");

function compact(entries) {
  return runApp({ take:["viewportNormalLogLimit", "viewportTotalLogLimit", "viewportSsWindowBeforeMs", "viewportSsWindowAfterMs", "viewportLastSsAt", "isViewportAnomaly", "compactViewportDiagnostics"],
    globals:() => ({ viewportDiagnostics:entries }) }, (app) => { app.get("compactViewportDiagnostics")(); return plain(app.get("viewportDiagnostics")); });
}
function entry(offsetMs, event = "geometry-baseline") {
  return { ts: new Date(Date.UTC(2026, 10, 15) + offsetMs).toISOString(), event,
    snapshot: { innerWidth: 1024, innerHeight: 748, screenOrientationType: "landscape-primary" } };
}

// MQ-155 (step 7): the diagnostics at work on the stand-in page and device
// (tests/page-lifecycle-helper.cjs). earlier … the log saved by an earlier start of the app;
// clipboard … what navigator.clipboard.writeText does with the text.
const logKey = "mq-001:viewport-diagnostics-v1", switchKey = "mq-001:viewport-diagnostics-enabled-v1";
function diagnostics({ on = true, earlier = [], clipboard = () => Promise.resolve() } = {}, body) {
  const copied = [];
  return loadPageLifecycle({
    entries:["setupViewportDiagnostics", "toggleViewportDiagnostics"], store:{ [switchKey]:on ? "1" : "0", [logKey]:JSON.stringify(earlier), "a-child's-record":"kept" },
    globals:() => ({ navigator:{ clipboard:{ writeText:(text) => { copied.push(text); return clipboard(text); } } }, getComputedStyle:() => ({ transform:"none" }) })
  }, (page) => {
    page.document.body = page.document.querySelector("body");
    page.get("setupViewportDiagnostics")();
    copied.length = 0;
    const [log, ss] = page.created.filter((element) => element.tagName === "BUTTON");
    const events = () => page.saved(logKey).map((item) => item.event);
    return body({ ...page, copied, log, ss, events });
  });
}

test("the only diagnostic actions are LOG and SS, and SS records a manual timestamp", () => {
  diagnostics({}, ({ created, log, ss, events, saved, run, clock }) => {
    const buttons = created.filter((element) => element.tagName === "BUTTON");
    assert.deepEqual(buttons.map((button) => [button.textContent, button.parentElement.tagName, button.hidden]), [["LOG", "BODY", false], ["SS", "BODY", false]]);
    const pressed = clock.now;
    ss.click();
    const marker = saved(logKey).at(-1);
    assert.deepEqual([marker.event, marker.source, Date.parse(marker.ts), marker.snapshot.innerWidth], ["screenshot-marker", "manual-ss-button", pressed, 1024]);
    assert.equal(ss.textContent, "OK");
    run(9900);
    assert.equal(ss.textContent, "SS");
    assert.ok(!events().includes("screenshot-window-end"));
    run(100);
    // Ten seconds later the end of the window is written down, too.
    const end = saved(logKey).find((item) => item.event === "screenshot-window-end");
    assert.equal(Date.parse(end.ts), pressed + 10000);
  });
  // A second picture within the ten seconds: only its own window is closed.
  diagnostics({}, ({ ss, saved, run, clock }) => {
    ss.click();
    run(4000);
    const pressed = clock.now;
    ss.click();
    run(20000);
    assert.deepEqual(saved(logKey).filter((item) => item.event === "screenshot-window-end").map((item) => Date.parse(item.ts)), [pressed + 10000]);
  });
  // Switched off, both buttons are gone and nothing more is written.
  diagnostics({ on:false }, ({ log, ss, events, run, get }) => {
    assert.deepEqual([log.hidden, ss.hidden], [true, true]);
    run(60000);
    assert.deepEqual(events(), []);
    get("toggleViewportDiagnostics")();
    assert.deepEqual([log.hidden, ss.hidden], [false, false]);
  });
});

test("LOG copies immediately within the click gesture, without delayed clipboard access", async () => {
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  await diagnostics({ earlier:[entry(0, "window.resize")] }, async ({ log, ss, copied, saved, run }) => {
    ss.click();
    log.click();
    // Read at once, before any promise or timer: iPad allows the clipboard only during the tap.
    assert.equal(copied.length, 1);
    assert.deepEqual(JSON.parse(copied[0]), saved(logKey));
    assert.deepEqual(["window.resize", "screenshot-marker"].map((event) => JSON.parse(copied[0]).some((item) => item.event === event)), [true, true]);
    log.click();
    assert.equal(copied.length, 1, "one tap at a time");
    await settle();
    assert.equal(log.textContent, "COPIED");
    run(1400);
    assert.deepEqual([log.textContent, log.disabled], ["LOG", false]);
  });
  // Where the clipboard is refused the text is shown to be copied by hand.
  await diagnostics({ clipboard:() => Promise.reject(new Error("NotAllowedError")) }, async ({ log, window, saved }) => {
    const shown = [];
    window.prompt = (...args) => shown.push(args);
    log.click();
    await settle();
    assert.deepEqual([shown.length, JSON.parse(shown[0][1]), log.disabled], [1, saved(logKey), false]);
  });
});

test("regular log is capped at sixty and SS windows preserve surrounding events", () => {
  const entries = Array.from({length: 160}, (_, i) => entry(i * 1000));
  entries[60] = entry(60000, "screenshot-marker");
  entries[65] = entry(65000, "window.resize");
  const result = compact(entries);
  assert.ok(result.length <= 150);
  assert.ok(result.some((item) => item.event === "screenshot-marker"));
  assert.ok(result.some((item) => item.event === "window.resize"));
  assert.ok(result.some((item) => item.ts === entry(35000).ts));
  assert.ok(result.some((item) => item.ts === entry(70000).ts));
  assert.ok(result.some((item) => item.ts === entry(159000).ts));
});

test("repeated baseline activity cannot grow the stored log unbounded", () => {
  const entries = Array.from({length: 1000}, (_, i) => entry(i * 1000));
  const result = compact(entries);
  assert.equal(result.length, 60);
  assert.equal(result[0].ts, entry(940000).ts);
  assert.equal(result.at(-1).ts, entry(999000).ts);
});

test("no changes to PWA recovery, viewport meta or profile data in diagnostic section", async () => {
  await diagnostics({}, async ({ document, log, ss, run, storage, reload, resize, localStorage, saved }) => {
    const meta = document.querySelector('meta[name="viewport"]'), before = [meta.getAttribute("content"), document.querySelectorAll(".screen.active").map((screen) => screen.id)];
    ss.click();
    log.click();
    // Even while the page reports a wrong size the diagnostics only watch.
    resize(748, 1024);
    run(6000);
    resize(1024, 748);
    run(600000);
    assert.ok(saved(logKey).length > 4, "it did watch");
    assert.deepEqual([meta.getAttribute("content"), document.querySelectorAll(".screen.active").map((screen) => screen.id)], before);
    assert.deepEqual([reload.calls.length, localStorage.clear.calls.length], [0, 0]);
    assert.deepEqual([...storage.keys()].sort(), ["a-child's-record", logKey, switchKey].sort());
    assert.equal(storage.get("a-child's-record"), "kept");
  });
});
