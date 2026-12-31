const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const dist = path.join(__dirname, "../dist");
// Kept as text: CSS. Nothing applies it outside a browser.
const css = fs.readFileSync(path.join(dist, "styles.css"), "utf8");
const { loadBgm } = require("./bgm-helper.cjs");
const { startupStatementsUsing, createPage } = require("./app-runtime-helper.cjs");
const { loadRewardFlow } = require("./reward-flow-helper.cjs");

// MQ-155: the real BGM-loss log from app.js runs with the real music code and a stand-in
// sound output (tests/bgm-helper.cjs). The parent's switch is tapped, the browser's events
// are sent, and the test reads what was kept on the device.
const preferenceKey = "mq:bgm-loss-diagnostics-enabled-v1";
const logKey = "mq:bgm-loss-diagnostics-log-v1";
const diagnosed = (options, body) => loadBgm({ diagnostics:true, ...options }, async (page) => {
  const clipboard = [];
  page.context.navigator.clipboard = { writeText:async (text) => { clipboard.push(text); } };
  // app.js sets the log up once while it starts.
  assert.equal(startupStatementsUsing("setupBgmDiagnostics").length, 1);
  page.get("setupBgmDiagnostics")();
  const logButton = page.created.find((element) => element.tagName === "BUTTON" && element.textContent === "BGM LOG");
  assert.ok(logButton, "the BGM LOG button is made");
  const events = () => (page.saved(logKey) || []).map((entry) => entry.event);
  return body({ ...page, clipboard, logButton, events, adminSwitch:page.document.getElementById("admin-bgm-diagnostics-toggle") });
});

test("BGM diagnostic is opt-in, bounded, and survives reload", async () => {
  await diagnosed({}, async (page) => {
    // Off unless the parent switches it on: nothing is kept.
    page.fire("blur");
    page.fire("focus");
    await page.settle();
    page.run(10000);
    assert.equal(page.storage.has(logKey), false);
    assert.equal(page.logButton.hidden, true);
    assert.equal(page.adminSwitch.getAttribute("aria-checked"), "false");
    // The switch in the admin panel turns it on and the choice is saved.
    page.adminSwitch.click();
    assert.equal(page.storage.get(preferenceKey), "1");
    assert.deepEqual([page.adminSwitch.getAttribute("aria-checked"), page.adminSwitch.querySelector("span").textContent, page.logButton.hidden], ["true", "ON", false]);
    assert.deepEqual(page.events(), ["diagnostics-enabled"]);
    // Going away, coming back and a change of the sound output are each recorded with what the music was doing.
    page.fire("blur");
    assert.deepEqual(page.saved(logKey).at(-1).reason, "blur");
    page.run(40);
    page.fire("focus");
    await page.settle();
    const kinds = page.events();
    for (const event of ["background-suspend", "foreground-resume", "audio-context-statechange"]) assert.ok(kinds.includes(event), event);
    const resume = page.saved(logKey).find((entry) => entry.event === "foreground-resume");
    assert.deepEqual({ reason:resume.reason, screen:resume.screen, contextState:resume.contextState, bgmGroup:resume.bgmGroup, mutedForBackground:resume.mutedForBackground, at:resume.at },
      { reason:"focus", screen:"start-screen", contextState:"suspended", bgmGroup:"heroic", mutedForBackground:true, at:new Date(page.clock.now).toISOString() });
    // The sound stops although music should be heard: the two-second check notes it once, not on every check.
    const silences = () => page.events().filter((event) => event === "possible-silence").length;
    page.run(2000);
    assert.equal(silences(), 0, "music is playing: nothing to note");
    page.output().become("suspended");
    page.run(2000);
    assert.equal(silences(), 1);
    page.run(6000);
    assert.equal(silences(), 1);
    // The log never grows past 120 entries; the newest are kept.
    for (let count = 0; count < 130; count += 1) page.fire("blur");
    const log = page.saved(logKey);
    assert.equal(log.length, 120);
    assert.equal(log.every((entry) => entry.event === "background-suspend"), true);
    // LOG copies everything to the clipboard at once.
    page.logButton.click();
    await page.settle();
    assert.equal(page.clipboard.length, 1);
    const report = JSON.parse(page.clipboard[0]);
    assert.equal(report.length, 120);
    assert.equal(report.at(-1).event, "manual-log");
    assert.equal(page.logButton.textContent, "LOG COPIED");
    page.run(1400);
    assert.equal(page.logButton.textContent, "BGM LOG");
    // Switched off again, recording stops.
    page.adminSwitch.click();
    assert.equal(page.storage.get(preferenceKey), "0");
    const kept = page.storage.get(logKey);
    page.fire("blur");
    page.run(10000);
    assert.equal(page.storage.get(logKey), kept);
    assert.equal(page.logButton.hidden, true);
  });
  // After a reload the switch is still on and the earlier entries are still there (the newest 120 of them).
  const earlier = Array.from({ length:125 }, (_, index) => ({ at:"2026-01-14T00:00:00.000Z", event:"earlier-" + index }));
  await diagnosed({ store:{ [preferenceKey]:"1", [logKey]:JSON.stringify(earlier) } }, async (page) => {
    assert.deepEqual([page.adminSwitch.getAttribute("aria-checked"), page.logButton.hidden], ["true", false]);
    const events = page.events();
    assert.equal(events.length, 120);
    assert.deepEqual([events[0], events.at(-2), events.at(-1)], ["earlier-6", "earlier-124", "startup"]);
  });
  // A browser that refuses the clipboard shows the log instead.
  await diagnosed({ store:{ [preferenceKey]:"1" } }, async (page) => {
    const shown = [];
    page.context.navigator.clipboard = { writeText:async () => { throw new Error("denied"); } };
    page.window.prompt = (title, text) => { shown.push(JSON.parse(text).at(-1).event); };
    page.logButton.click();
    await page.settle();
    assert.deepEqual(shown, ["manual-log"]);
  });
});

test("admin UI switches and daily actions have legible labels", () => {
  // The words beside each switch, as the parent reads them.
  const { document } = createPage();
  const labelOf = (id) => document.getElementById(id).parentElement.querySelector("span").textContent;
  assert.deepEqual([labelOf("admin-viewport-diagnostics-toggle"), labelOf("admin-bgm-diagnostics-toggle")], ["画面拡大診断", "BGM消失診断"]);
  assert.equal(document.getElementById("admin-panel-overlay").textContent.includes("MQ-"), false, "no ticket number is shown");
  assert.match(css, /\.profile-card \.admin-action-button \{[^}]*text-align:center/);
});

test("today's collection and opening movie can be given back, each from its own panel", async () => {
  // MQ-155: the buttons are tapped and the real profile store is read.
  // The collection control moved from admin tools to parent settings (2026-12-16).
  await loadRewardFlow({ entries:["reenableTopCollectionForActiveProfile", "reenableOpeningMovieForActiveProfile"], startup:["reenableTopCollectionForActiveProfile", "reenableOpeningMovieForActiveProfile"] }, async (page) => {
    const { store, el } = page, today = "2026-01-15", id = store.getActiveProfileId();
    const collection = el("parent-reenable-collection"), movie = el("admin-reenable-opening-movie");
    assert.deepEqual([collection.closest("#parent-settings-overlay") !== null, collection.closest("#admin-panel-overlay"), movie.closest("#admin-panel-overlay") !== null], [true, null, true]);
    const used = () => { const { topCollectionLastUsedJst, openingMovieLastPlayedJst } = saved(); return [topCollectionLastUsedJst ?? null, openingMovieLastPlayedJst ?? null]; };
    const saved = () => ({ topCollectionLastUsedJst:store.getTopCollectionLastUsedJst(), openingMovieLastPlayedJst:store.getOpeningMovieLastPlayedJst() });
    store.setTopCollectionLastUsedJst(today, id);
    store.setOpeningMovieLastPlayedJst(today);
    page.state.collectionUsed = true;
    page.get(`parentSettingsProfileId = ${JSON.stringify(id)}`);
    collection.click();
    assert.deepEqual(used(), [null, today]);
    assert.equal(page.state.collectionUsed, false);
    assert.equal(el("parent-collection-reset-status").textContent, "このプレイヤーは、今日もう一度コレクションを見られます。");
    movie.click();
    assert.deepEqual(used(), [null, null]);
  });
});
