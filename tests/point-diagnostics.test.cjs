const test = require("node:test");
const assert = require("node:assert/strict");
const { createProfileStorage } = require("../dist/scripts/profile-storage.js");
const { loadRewardFlow, metVehicle, friendVehicle, medalVehicle } = require("./reward-flow-helper.cjs");
const storage = () => { const items = new Map(); return { getItem: k => items.get(k) ?? null, setItem: (k,v) => items.set(k,String(v)), removeItem: k => items.delete(k) }; };

// MQ-155 (step 7): the developer's tools are opened the way a parent opens them:
// the gear, the PIN, then the button. qa … the QA mode is on, with these vehicles.
const saved = { 0:friendVehicle(3, 10), 1:metVehicle(2), 2:medalVehicle(7) };
function tools({ qa = false } = {}, body) {
  return loadRewardFlow({
    saved, entries:["openAdminPin", "closeAdminPin", "closeAdminPanel", "appendAdminPinDigit", "openPointsDiagnostics", "closePointsDiagnostics"],
    spies:["updateAdminQaToggle"], // the QA switch and its panel are not on the stand-in page
    startup:["openAdminPin", "appendAdminPinDigit", "openPointsDiagnostics", "closePointsDiagnostics"]
  }, (flow) => {
    const { el, document, store } = flow;
    if (qa) store.setActiveQaState({ qaEnabled:true });
    const pin = (digits) => { el("admin-settings-button").click(); for (const digit of digits) document.querySelector(`[data-admin-pin-digit="${digit}"]`).click(); };
    const visible = (id) => { for (let item = el(id); item && item.tagName !== "BODY"; item = item.parentElement) if (item.hidden) return false; return true; };
    return body({ ...flow, pin, visible, rows:() => el("admin-points-rows").children.map((row) => row.children.map((cell) => cell.textContent)) });
  });
}

test("point diagnostics UI remains PIN-gated and read-only", async () => {
  await tools({}, ({ el, pin, visible, rows, events, storedTexts, store, get }) => {
    const [panel, points] = ["admin-panel-title", "admin-points-title"];
    assert.deepEqual([visible(panel), visible(points)], [false, false]);
    assert.ok(el("admin-panel-overlay").querySelector("#admin-points-open"), "the way in lies behind the PIN");
    pin("0000");
    assert.deepEqual([visible(panel), visible("admin-pin-error")], [false, true]);
    get("closeAdminPin")();
    pin(get("adminPin"));
    assert.deepEqual([visible(panel), visible(points)], [true, false]);
    const before = storedTexts();
    events.length = 0;
    el("admin-points-open").click();
    assert.deepEqual([visible(panel), visible(points)], [false, true]);
    assert.equal(rows().length, 23, "the resting vehicles are listed for the parent too");
    assert.deepEqual(rows().flatMap(([name]) => name.endsWith("（お休み中）") ? [name.slice(0, -6)] : []), ["タンクローリー", "散水車", "観光バス"]);
    assert.deepEqual(rows().slice(0, 4).map(([, state]) => state), ["段階3・エネルギー10/50", "ハート2/5", "メダル・エネルギー7/500", "未発見"]);
    assert.deepEqual(rows().map((row) => Number(row[2])), store.getRewardProgress().map((progress) => store.calculateVehiclePointValue(progress)));
    el("admin-points-close").click();
    assert.deepEqual([visible(panel), visible(points)], [true, false]);
    assert.deepEqual([storedTexts(), events], [before, []], "looking changes nothing that is saved");
  });
});
test("current-state reference points do not mutate saved ledger", () => {
  const store = createProfileStorage(storage());
  store.createProfile("diagnostics");
  const p = [{discovered: true, stage:3, friendship:5, friendly:true, energy:10, masterMedal:false}];
  store.initializePointLedger(p);
  const before = store.getPointLedger();
  assert.equal(store.calculateVehiclePointValue(p[0]), 95);
  assert.deepEqual(store.getPointLedger(), before);
});

test("QA points display clearly separates simulated sum from permanent ledger", async () => {
  for (const qa of [false, true]) {
    await tools({ qa }, ({ el, get, store, visible }) => {
      // The ledger holds more than the vehicles of today add up to.
      const grown = store.getRewardProgress();
      grown[0].energy += 5;
      store.commitRewardProgressWithPoints(grown);
      grown[0].energy = 0;
      store.setRewardProgress(grown);
      const { total } = store.getPointLedger();
      const sum = grown.reduce((points, progress) => points + store.calculateVehiclePointValue(progress), 0);
      assert.notEqual(sum, total);
      el("admin-panel-overlay").hidden = false;
      el("admin-points-open").click();
      const shown = el("admin-points-total").textContent, points = (value) => value.toLocaleString("ja-JP") + " pt";
      assert.equal(shown, qa ? `QAテスト参考合計：${points(sum)}（仮データ・未加算）` : `確定済み累計：${points(total)}`);
      assert.equal(visible("admin-points-qa-note"), qa);
      assert.equal(store.getPointLedger().total, total);
    });
  }
});
