// MQ-147: the mode-select buttons are generated from parentModeDefinitions in
// dist/app.js instead of being hand-written in dist/index.html. Tests use this
// helper to run the real table and generator and look at the result.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const app = fs.readFileSync(path.resolve(__dirname, "../dist/app.js"), "utf8");

function sourceBetween(startMarker, endMarker) {
  const start = app.indexOf(startMarker);
  assert.ok(start >= 0, `${startMarker} is missing from app.js`);
  const end = app.indexOf(endMarker, start);
  assert.ok(end > start, `${endMarker} is missing after ${startMarker}`);
  return app.slice(start, end);
}

function loadModeSelect() {
  const table = sourceBetween("const parentModeDefinitions = Object.freeze([", "\n  ]);") + "\n  ]);";
  const generator = sourceBetween("function modeSelectButtonsMarkup(definitions) {", "\n  }\n") + "\n  }\n";
  const launchers = sourceBetween("const modeLaunchers = Object.freeze({", "\n  });") + "\n  });";
  const context = vm.createContext({});
  vm.runInContext(`${table}\n${generator}\n${launchers}\nthis.result = { definitions:parentModeDefinitions, markup:modeSelectButtonsMarkup(parentModeDefinitions), launcherKeys:Object.keys(modeLaunchers) };`, context);
  const { definitions, markup, launcherKeys } = context.result;
  const buttons = [...markup.matchAll(/<button ([^>]*)>/g)].map((match) => {
    const attributes = Object.fromEntries([...match[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]));
    return { tag:match[0], id:attributes.id, classes:attributes.class.split(" "), mode:attributes["data-mode"], attributes };
  });
  return { definitions:JSON.parse(JSON.stringify(definitions)), markup, buttons, launcherKeys, launchersSource:launchers };
}

function startOf(modeId) {
  const mode = loadModeSelect().definitions.find((definition) => definition.id === modeId);
  assert.ok(mode, `${modeId} is not in parentModeDefinitions`);
  return mode.start;
}

module.exports = { loadModeSelect, startOf };
