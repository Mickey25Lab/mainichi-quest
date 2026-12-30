"use strict";
// MQ-1: the character information texts live in dist/scripts/character-info.js and are
// loaded after startup. These tests run the real data file and the real loader from app.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const dist = path.join(__dirname, "..", "dist");
const appSource = fs.readFileSync(path.join(dist, "app.js"), "utf8");
const dataSource = fs.readFileSync(path.join(dist, "scripts", "character-info.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(dist, "index.html"), "utf8");

function between(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, `app.js must contain ${startMarker} … ${endMarker}`);
  return source.slice(start, end);
}

function loadData() {
  const window = {};
  vm.runInNewContext(dataSource, { window });
  return window.MQCharacterInfo;
}

// Runs the loader of app.js against a fake document. `outcomes` decides, per injected
// script, whether it loads ("load"), fails ("error"), or never answers ("hang").
function createLoader(outcomes) {
  const loaderSource = between(appSource, "  const characterInfoOrder = ", "  const characterInfoPanelPath=");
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
  const context = {
    window, document,
    setTimeout: (callback, ms) => timers.push({ callback, ms }),
    clearTimeout: () => {}
  };
  const api = vm.runInNewContext(
    `(() => {\n${loaderSource}\n return { load: loadCharacterInfoEntries, hasEntry: characterInfoHasEntry, order: characterInfoOrder, path: characterInfoScriptPath }; })()`,
    context
  );
  return { ...api, scripts, timers, window };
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
  assert.ok(!appSource.includes(entries["0:vehicle"].text));
  assert.ok(!appSource.includes(entries["19:beast"].text));
  assert.ok(!/character-info\.js/.test(indexHtml));
  assert.ok(fs.statSync(path.join(dist, "app.js")).size < 600000, "app.js grew back to its size with the texts inside");
});

test("the texts are loaded once and the result is reused", async () => {
  const loader = createLoader(["load"]);
  const first = loader.load();
  const second = loader.load();
  assert.equal(first, second, "a second call during loading must not start a second download");
  const entries = await first;
  assert.equal(loader.scripts.length, 1);
  assert.equal(loader.scripts[0].src, "./scripts/character-info.js");
  assert.ok(fs.existsSync(path.join(dist, loader.path)));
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

test("the texts are fetched after startup, behind everything the first quest needs", () => {
  const preload = between(appSource, "  async function preloadAfterStartup() {", "\n  }\n");
  const lines = preload.trim().split("\n");
  assert.match(lines.at(-1), /loadCharacterInfoEntries\(\)/, "the texts must be the last thing loaded after startup");
  assert.match(appSource, /whenStartupFinished\(\(\) => \{ void preloadAfterStartup\(\); \}\);/);
  assert.equal(appSource.split("loadCharacterInfoEntries()").length - 1, 3, "definition, after-startup load, and the tap");
});
