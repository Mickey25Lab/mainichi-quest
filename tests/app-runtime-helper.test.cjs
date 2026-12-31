const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { appStatements, statementDeclaring, startupStatementsUsing, runApp, createPage, spy, plain } = require("./app-runtime-helper.cjs");

// MQ-155: the helper that lets tests run pieces of dist/app.js must itself be
// trustworthy. These tests check how it cuts app.js apart and its stand-in page.

test("app.js is cut into whole statements with nothing lost", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../dist/app.js"), "utf8");
  const statements = appStatements();
  assert.ok(statements.length > 500, "app.js has many top-level statements");
  // Each piece is complete JavaScript on its own…
  for (const statement of statements) {
    assert.doesNotThrow(() => new vm.Script(`(function () { "use strict";\n${statement.text}\n})`), `statement ${statement.index} must be complete: ${statement.text.trim().slice(0, 80)}`);
  }
  // …and together the pieces are exactly the body of app.js, in order.
  const body = source.slice(source.indexOf("{") + 1, source.lastIndexOf("}"));
  assert.equal(statements.map((statement) => statement.text).join("").trim(), body.trim());
  // A name is declared once, so asking for it is never ambiguous.
  const names = statements.flatMap((statement) => statement.names);
  assert.deepEqual(names.filter((name, index) => names.indexOf(name) !== index), []);
});

test("declarations and startup work are found by the names they use", () => {
  assert.equal(statementDeclaring("parentModeDefinitions").kind, "const");
  assert.equal(statementDeclaring("startGameFromGesture").kind, "function");
  assert.equal(statementDeclaring("activeMissionAttempt").kind, "let");
  assert.throws(() => statementDeclaring("noSuchNameInAppJs"), /exactly once/);
  const wiring = startupStatementsUsing("modeLaunchers");
  assert.equal(wiring.length, 1);
  assert.equal(wiring[0].kind, "statement");
  assert.deepEqual(startupStatementsUsing("noSuchNameInAppJs"), []);
});

test("real code runs with supplied collaborators; unknown names become harmless dummies", () => {
  // Collaborators are made inside globals(): the body may run again from a
  // clean start each time an unknown name is found.
  const result = runApp({ take:["modeLaunchers"], globals:() => ({ startGameFromGesture:spy() }) }, (app, supplied) => {
    app.get("modeLaunchers").game({ id:"normal" });
    app.get("modeLaunchers")["phonics-words"]({ id:"phonics-words" });
    return { started:plain(supplied.startGameFromGesture.calls), dummyCalls:app.callsTo("startPhonicsWordMode").length, auto:[...app.autoNames] };
  });
  assert.deepEqual(result.started, [["normal"]]);
  assert.equal(result.dummyCalls, 1);
  assert.deepEqual(result.auto, ["startPhonicsWordMode"]);
  // An error in the code under test is not hidden.
  assert.throws(() => runApp({ take:["modeLaunchers"], globals:() => ({ startGameFromGesture:() => { throw new TypeError("boom"); } }) }, (app) => app.get("modeLaunchers").game({ id:"normal" })), /boom/);
});

test("the stand-in page is made from the shipped index.html and behaves like a page", () => {
  const { document, lookups } = createPage();
  const list = document.getElementById("mode-select-list");
  assert.ok(list, "ids come from the real page");
  assert.equal(document.getElementById("no-such-id-in-the-page"), null);
  assert.deepEqual(lookups, [["getElementById", "mode-select-list"], ["getElementById", "no-such-id-in-the-page"]]);
  list.innerHTML = '<button class="choice one" id="first" type="button" data-mode="a"><span class="name"></span></button><button class="choice" id="second" data-mode="b" hidden></button>';
  assert.deepEqual(list.children.map((child) => child.id), ["first", "second"]);
  assert.deepEqual(document.querySelectorAll(".choice[data-mode]").map((child) => child.dataset.mode), ["a", "b"]);
  assert.equal(document.querySelector('.choice[data-mode="b"]').id, "second");
  assert.equal(document.querySelector("#mode-select-list .choice.one .name").parentElement.id, "first");
  assert.equal(document.querySelector(".choice.missing"), null);
  const first = document.getElementById("first"), second = document.getElementById("second");
  assert.equal(second.hidden, true);
  second.hidden = false;
  assert.equal(second.hasAttribute("hidden"), false);
  first.classList.toggle("is-complete", true);
  assert.equal(first.className, "choice one is-complete");
  const title = document.createElement("b");
  title.textContent = "なまえ";
  first.querySelector(".name").replaceChildren(title);
  assert.equal(first.textContent, "なまえ");
  assert.equal(first.querySelector(".name").innerHTML, "<b>なまえ</b>");
  // A tap calls the click listeners with an event, like a real tap.
  const received = [];
  first.addEventListener("click", (event) => received.push(event.type));
  assert.equal(first.listenerCount("click"), 1);
  first.click();
  assert.deepEqual(received, ["click"]);
  assert.throws(() => document.querySelector("a > b"), /not supported/);
  // Going up, copying and putting one element before another.
  assert.equal(title.closest(".choice").id, "first");
  assert.equal(title.closest(".missing"), null);
  const copy = first.cloneNode(true);
  assert.deepEqual([copy.innerHTML, copy.className, copy.listenerCount("click"), copy.isConnected, first.isConnected], [first.innerHTML, first.className, 0, false, true]);
  assert.equal(first.cloneNode().innerHTML, "");
  copy.id = "copy";
  list.insertBefore(copy, second);
  assert.deepEqual(list.children.map((child) => child.id), ["first", "copy", "second"]);
  list.innerHTML = '<i style="--x:12px; top:4px"></i>';
  assert.deepEqual([list.children[0].style.getPropertyValue("--x"), list.children[0].style.top, first.isConnected], ["12px", "4px", false]);
});
