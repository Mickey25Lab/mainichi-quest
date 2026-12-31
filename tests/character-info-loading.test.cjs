"use strict";
// MQ-1: the character information texts live in dist/scripts/character-info.js and are
// loaded after startup. These tests run the real data file and the real loader from app.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { runApp, namesReachedFrom, createPage } = require("./app-runtime-helper.cjs");
const { loadPageLifecycle } = require("./page-lifecycle-helper.cjs");

const dist = path.join(__dirname, "..", "dist");
const appSource = fs.readFileSync(path.join(dist, "app.js"), "utf8");
const dataSource = fs.readFileSync(path.join(dist, "scripts", "character-info.js"), "utf8");

function loadData() {
  const window = {};
  vm.runInNewContext(dataSource, { window });
  return window.MQCharacterInfo;
}

// Runs the loader of app.js against a fake document. `outcomes` decides, per injected
// script, whether it loads ("load"), fails ("error"), or never answers ("hang").
function createLoader(outcomes) {
  const scripts = [];
  const timers = [];
  const window = {};
  const document = {
    createElement(tag) {
      assert.equal(tag, "script");
      const script = { removed: false, remove() { this.removed = true; } };
      scripts.push(script);
      return script;
    },
    head: {
      appendChild(script) {
        const outcome = outcomes[scripts.length - 1] ?? "load";
        if (outcome === "hang") return;
        queueMicrotask(() => {
          if (outcome === "load") { vm.runInNewContext(dataSource, { window }); script.onload?.(); }
          else script.onerror?.();
        });
      }
    }
  };
  const app = runApp({
    take: namesReachedFrom(["loadCharacterInfoEntries", "characterInfoHasEntry", "characterInfoOrder"]), page: false,
    globals: () => ({ window, document, setTimeout: (callback, ms) => timers.push({ callback, ms }), clearTimeout: () => {} })
  });
  assert.deepEqual(app.autoNames, [], "the loader needs nothing else of app.js");
  return { load: app.get("loadCharacterInfoEntries"), hasEntry: app.get("characterInfoHasEntry"), order: app.get("characterInfoOrder"), scripts, timers, window };
}

test("the data file has one text per category for each of the 20 vehicles", () => {
  const entries = loadData();
  const order = createLoader([]).order;
  assert.deepEqual([...order], ["vehicle", "robot", "super-robot", "equipment", "medal", "egg", "buddy", "beast"]);
  // 20 vehicles × 8 categories = 160 texts, as when the texts were inside app.js.
  const vehicleCount = 20;
  assert.equal(Object.keys(entries).length, vehicleCount * order.length);
  for (let index = 0; index < vehicleCount; index += 1) {
    for (const category of order) {
      const entry = entries[`${index}:${category}`];
      assert.ok(entry, `${index}:${category} is missing`);
      for (const field of ["title", "titleHtml", "text"]) {
        assert.equal(typeof entry[field], "string", `${index}:${category}.${field}`);
        assert.ok(entry[field].length > 0, `${index}:${category}.${field} is empty`);
      }
    }
  }
  assert.ok(Object.isFrozen(entries));
});

test("app.js no longer carries the texts and index.html does not load them at startup", () => {
  const entries = loadData();
  // Kept as text: this is about what the first download carries, not about anything app.js does.
  assert.ok(!appSource.includes(entries["0:vehicle"].text));
  assert.ok(!appSource.includes(entries["19:beast"].text));
  // Nothing the page brings in by itself (scripts, preloads) is the text file.
  const page = createPage().document;
  const brought = [...page.querySelectorAll("script[src]"), ...page.querySelectorAll("link[href]")].map((element) => element.getAttribute("src") || element.getAttribute("href"));
  assert.ok(brought.includes("./app.js"));
  assert.deepEqual(brought.filter((file) => file.includes("character-info")), []);
  // With the texts inside, app.js was 661,485 bytes; without them it had grown to 599,081 by 2026-12-31.
  assert.ok(fs.statSync(path.join(dist, "app.js")).size < 620000, "app.js grew back to its size with the texts inside");
});

test("the texts are loaded once and the result is reused", async () => {
  const loader = createLoader(["load"]);
  const first = loader.load();
  const second = loader.load();
  assert.equal(first, second, "a second call during loading must not start a second download");
  const entries = await first;
  assert.equal(loader.scripts.length, 1);
  assert.equal(loader.scripts[0].src, "./scripts/character-info.js");
  assert.ok(fs.existsSync(path.join(dist, loader.scripts[0].src)));
  assert.equal(entries["0:vehicle"].title, "パトカー");
  assert.equal(await loader.load(), entries);
  assert.equal(loader.scripts.length, 1);
});

test("a failed download is forgotten, so the next tap tries again", async () => {
  const loader = createLoader(["error", "load"]);
  await assert.rejects(loader.load(), /could not be loaded/);
  assert.equal(loader.scripts.length, 1);
  assert.equal(loader.scripts[0].removed, true);
  const entries = await loader.load();
  assert.equal(loader.scripts.length, 2);
  assert.equal(Object.keys(entries).length, 160);
});

test("a download that never answers times out and can be retried", async () => {
  const loader = createLoader(["hang", "load"]);
  const pending = loader.load();
  assert.equal(loader.timers.length, 1);
  assert.equal(loader.timers[0].ms, 8000);
  loader.timers[0].callback();
  await assert.rejects(pending, /timed out/);
  assert.equal(Object.keys(await loader.load()).length, 160);
  assert.equal(loader.scripts.length, 2);
});

test("before the texts arrive every known category counts as having a text", async () => {
  const loader = createLoader(["load"]);
  assert.equal(loader.hasEntry(0, "vehicle"), true);
  assert.equal(loader.hasEntry(0, "unknown"), false);
  await loader.load();
  assert.equal(loader.hasEntry(19, "beast"), true);
  assert.equal(loader.hasEntry(20, "vehicle"), false);
  assert.equal(loader.hasEntry(0, "unknown"), false);
});

test("the texts are fetched after startup, behind everything the first quest needs", async () => {
  // MQ-155: app.js's own startup work runs. Each thing it loads answers a little later, so
  // whatever does not wait for its turn shows up out of order.
  const loaders = ["preloadImage", "loadModeSelectFonts", "syncBackgroundMusicForActiveScreen", "preloadStartSound", "loadDeferredScreenImages", "readAheadQuestionBackgrounds", "loadCharacterInfoEntries"];
  let order = [];
  const load = (name) => () => { order.push(name); return new Promise((resolve) => setImmediate(() => { order.push(name + " done"); resolve(); })); };
  await loadPageLifecycle({ entries: ["preloadAfterStartup", "whenStartupFinished"], startup: ["preloadAfterStartup"], spies: loaders, spyResult: load }, async (page) => {
    const settle = async () => { for (let round = 0; round < 60; round += 1) await new Promise((resolve) => setImmediate(resolve)); };
    order = [];
    // While the startup screen is up nothing of this is asked for.
    assert.equal(page.document.getElementById("startup-loader").hidden, false);
    await settle();
    assert.deepEqual(order, []);
    page.fire("mique-startup-finished");
    await settle();
    for (const name of loaders) assert.ok(order.includes(name), name);
    assert.equal(order.filter((name) => name === "loadCharacterInfoEntries").length, 1);
    assert.deepEqual(order.slice(-2), ["loadCharacterInfoEntries", "loadCharacterInfoEntries done"], "the texts come last, after everything else has arrived");
  });
});
