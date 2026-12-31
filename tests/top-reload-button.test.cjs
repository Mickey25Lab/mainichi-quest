const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadPageLifecycle } = require("./page-lifecycle-helper.cjs");

// Kept as text: CSS. Nothing applies it outside a browser.
const css = fs.readFileSync(path.resolve(__dirname, "../dist/styles.css"), "utf8");

// MQ-155: the real reload code from app.js runs on the stand-in page; the
// button is tapped and the test watches the update check and the reload.
// serviceWorker … what navigator.serviceWorker is in this browser (undefined: none)
const reloadPage = (serviceWorker, body) => loadPageLifecycle({ entries:["reloadApplication"], startup:["reloadApplication"] }, async (page) => {
  if (serviceWorker) page.context.navigator.serviceWorker = serviceWorker;
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  return body({ ...page, settle, button:page.document.getElementById("top-reload-button") });
});

test("top reload button sits beside admin settings and reloads the PWA", async () => {
  await reloadPage(null, async (page) => {
    // On the page the reload button comes just before the settings button.
    const corner = page.document.querySelectorAll("#top-reload-button, #admin-settings-button").map((element) => element.id);
    assert.deepEqual(corner, ["top-reload-button", "admin-settings-button"]);
    assert.equal(page.button.getAttribute("aria-label"), "アプリを再読み込み");
    assert.equal(page.button.listenerCount("click"), 1);
  });
  assert.match(css, /\.top-reload-button\s*\{[^}]*right:48px/s);

  // A tap first asks the installed app to look for a new version, and reloads only after that.
  const order = [];
  let finishUpdate;
  const registration = { update:() => { order.push("update"); return new Promise((resolve) => { finishUpdate = resolve; }); } };
  await reloadPage({ getRegistration:async () => { order.push("registration"); return registration; } }, async (page) => {
    page.button.click();
    assert.deepEqual([page.button.disabled, page.button.getAttribute("aria-label")], [true, "再読み込み中"]);
    await page.settle();
    assert.deepEqual(order, ["registration", "update"]);
    assert.deepEqual(page.reload.calls, [], "the update check is awaited");
    // More taps while it is busy do nothing.
    page.button.click();
    page.get("reloadApplication")();
    finishUpdate();
    await page.settle();
    assert.equal(page.reload.calls.length, 1);
    assert.deepEqual(order, ["registration", "update"]);
  });

  // Whatever goes wrong with the update check, the page is still reloaded.
  const browsers = {
    "the update check fails":{ getRegistration:async () => ({ update:async () => { throw new Error("offline"); } }) },
    "the registration cannot be read":{ getRegistration:async () => { throw new Error("blocked"); } },
    "the app is not installed":{ getRegistration:async () => undefined },
    "an old browser":{},
    "no service worker support":null
  };
  for (const [name, serviceWorker] of Object.entries(browsers)) {
    await reloadPage(serviceWorker, async (page) => {
      page.button.click();
      await page.settle();
      assert.equal(page.reload.calls.length, 1, name);
    });
  }
});
