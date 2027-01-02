const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadGarage, each, newVehicle, metVehicle, friendVehicle, medalVehicle, buddyVehicle, beastVehicle } = require("./garage-helper.cjs");

// MQ-155 (step 7): the category pages of the garage are checked by opening the
// garage and looking at what is on them (tests/garage-helper.cjs).
const root = path.resolve(__dirname, "..");
// Kept as text: CSS. Nothing applies it outside a browser.
const css = fs.readFileSync(path.join(root, "dist/styles.css"), "utf8");
const active = require("../dist/scripts/vehicle-master.js").displayOrder; // without the resting ones
const first = (count) => Array.from({ length:count }, (_, index) => index);
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < .01, `${message}: ${actual} is not ${expected}`);
const opened = (category, saved, body, options = {}) => loadGarage({ saved, ...options }, async (garage) => { garage.tab(category); return body(garage); });

test("super robots fill front-left, front-right, rear-left, rear-right with finalized geometry", async () => {
  await opened("super-robot", each(first(4), friendVehicle(4)), (garage) => {
    // [centre, feet, size, turned round]
    const slots = [[250, 690, 595, false], [870, 690, 595, true], [545, 545, 351, false], [1180, 545, 351, true]];
    const shown = garage.shown();
    assert.deepEqual(shown.map(({ x, size, flipped }) => [x, size, flipped]), slots.map(([x, , size, flipped]) => [x, size, flipped]));
    // The feet of the artwork are at 93.38% of its square canvas; the shadow lies just above that line.
    shown.forEach((item, position) => { near(item.top + item.size * .9338, slots[position][1], `feet of place ${position}`); near(item.shadowY, slots[position][1] - 7, `shadow of place ${position}`); });
    assert.ok(shown.every((item) => item.shadow && /\/03_super_robot\/\d\d_\w+_super_robot\.webp$/.test(item.src)));
  });
  assert.match(css, /\.collection-scene-art\.is-flipped\s*\{[^}]*transform:scaleX\(-1\)/s);
});

test("equipment fills lower row before upper row and uses standalone equipment artwork", async () => {
  await opened("equipment", each(first(4), friendVehicle(5)), (garage) => {
    const shown = garage.shown(), places = [[385, 700], [1015, 700], [385, 330], [1015, 330]];
    assert.deepEqual(shown.map(({ x, size }) => [x, size]), places.map(([x]) => [x, 430]));
    shown.forEach((item, position) => {
      near(item.top + item.size / 2, places[position][1], `middle of place ${position}`);
      assert.equal(item.shadowY, places[position][1], "the shadow lies exactly under the equipment");
      assert.equal(item.src, `./assets/collection/05_equipment/${garage.vehicles[item.vehicle].stem}_equipment.webp`);
      assert.ok(fs.existsSync(path.join(root, "dist", item.src)), item.src);
    });
    // The robot that wears it is on the super robot page.
    garage.tab("super-robot");
    assert.ok(garage.shown().every((item) => item.src.includes("/04_super_robot_equipped/")));
  });
});

test("master medals fill each row left-to-right from the bottom row upward", async () => {
  await opened("medal", each(active, medalVehicle()), (garage) => {
    const shown = garage.shown();
    assert.deepEqual(shown.map(({ x, top, size }) => [x, top + size / 2, size]), [805, 615, 420, 230].flatMap((y) => [230, 465, 700, 935, 1170].map((x) => [x, y, 140])));
    assert.equal(new Set(shown.map((item) => item.vehicle)).size, 20);
    assert.ok(shown.every((item) => !item.shadow && item.src.includes("/06_medal/")));
    assert.equal(garage.pages().count, 0, "all twenty are on one page");
  });
});

test("new collection categories use their acquisition events and stage prerequisites", async () => {
  // The vehicles stand at every step on the way; each page holds only those that have come that far.
  const steps = [newVehicle(), metVehicle(3), friendVehicle(2), friendVehicle(3), friendVehicle(4), friendVehicle(5), medalVehicle(), buddyVehicle(), beastVehicle()];
  const from = { vehicle:1, robot:3, "super-robot":4, equipment:5, medal:6, buddy:7, beast:8 };
  await loadGarage({ saved:Object.fromEntries(steps.entries()) }, async (garage) => {
    for (const [category, index] of Object.entries(from)) {
      garage.tab(category);
      const seen = garage.order();
      if (garage.pages().count > 1) { await garage.swipe(900, 500); seen.push(...garage.order()); }
      assert.deepEqual(seen.sort(), first(steps.length).slice(index), category);
    }
  });
  // The one won last comes first, and only the event of the page itself counts.
  // Getting its equipment brings a super robot to the front again.
  const all = first(3), saved = each(all, medalVehicle());
  const won = { robot:[2, 0, 1], super_robot:[1, 0, 2], super_robot_equipped:[2, 1, 0], master_medal:[0, 2, 1] };
  const events = Object.entries(won).flatMap(([type, order]) => order.map((vehicle) => [vehicle, type]));
  await loadGarage({ saved, events }, (garage) => {
    const newestFirst = (type) => [...won[type]].reverse();
    for (const [category, type] of [["robot", "robot"], ["super-robot", "super_robot_equipped"], ["equipment", "super_robot_equipped"], ["medal", "master_medal"]]) {
      garage.tab(category);
      assert.deepEqual(garage.order(), newestFirst(type), category);
    }
  });
  await opened("super-robot", each(all, friendVehicle(4)), (garage) => assert.deepEqual(garage.order(), [...won.super_robot].reverse()), { events:won.super_robot.map((vehicle) => [vehicle, "super_robot"]) });
});

test("four-up categories paginate after four acquisitions and share swipe navigation", async () => {
  const progressOf = { "super-robot":friendVehicle(4), equipment:friendVehicle(5), beast:beastVehicle(), robot:friendVehicle(3), buddy:buddyVehicle() };
  for (const [category, size] of [["super-robot", 4], ["equipment", 4], ["beast", 4], ["robot", 10], ["buddy", 10]]) {
    await opened(category, each(first(size), progressOf[category]), async (garage) => {
      assert.deepEqual([garage.order().length, garage.pages().count], [size, 0], `${category}: one full page has no dots`);
      assert.deepEqual([garage.el("collection-series-prev").hidden, garage.el("collection-series-next").hidden], [true, true]);
      await garage.swipe(900, 500);
      assert.equal(garage.order().length, size);
    });
    await opened(category, each(first(size + 1), progressOf[category]), async (garage) => {
      const front = garage.order();
      assert.deepEqual([front.length, garage.pages()], [size, { count:2, current:0 }], category);
      // A small movement is not a swipe. To the left leads on, to the right back, round the ends.
      await garage.swipe(700, 640);
      assert.equal(garage.pages().current, 0);
      await garage.swipe(900, 500);
      const back = garage.order();
      assert.deepEqual([back.length, garage.pages().current], [1, 1], category);
      assert.deepEqual([...front, ...back].sort((a, b) => a - b), first(size + 1), "every vehicle is on one page");
      await garage.swipe(500, 900);
      assert.deepEqual([garage.order(), garage.pages().current], [front, 0]);
    });
  }
  // The direction of the swipe matters where there are three pages; dots and arrows lead there, too.
  await opened("super-robot", each(first(9), friendVehicle(4)), async (garage) => {
    const visited = [];
    for (const go of [() => garage.swipe(900, 500), () => garage.swipe(500, 900), () => garage.swipe(500, 900), () => garage.el("collection-series-next").click(), () => garage.el("collection-series-prev").click(),
      () => garage.el("collection-page-indicator").querySelectorAll("button")[1].click()]) { await go(); await garage.slid(); visited.push(garage.pages().current); }
    assert.deepEqual(visited, [1, 0, 2, 0, 2, 1]);
  });
});

test("collection tabs unlock from progress and new tabs use the timer red until collection closes", async () => {
  const saved = { 0:friendVehicle(4), 1:friendVehicle(2) };
  await loadGarage({ saved:{} }, (garage) => assert.deepEqual(garage.tabs(), ["summary"], "nothing found yet"));
  const seenBefore = (garage) => garage.store.setCollectionCategorySeen(["vehicle"]);
  for (const leave of ["time", "exit"]) {
    await loadGarage({ saved, before:seenBefore }, async (garage) => {
      assert.deepEqual([garage.tabs(), garage.newTabs()], [["summary", "vehicle", "robot", "super-robot"], ["robot", "super-robot"]]);
      // Looking at a page does not take the mark away: it stays until the garage closes.
      garage.tab("robot");
      assert.deepEqual(garage.newTabs(), ["robot", "super-robot"]);
      assert.deepEqual(garage.store.getCollectionCategorySeen(), ["vehicle"]);
      if (leave === "exit") {
        garage.el("collection-exit").click();
        assert.deepEqual([garage.el("collection-exit-confirm").hidden, garage.newTabs().length], [false, 2]);
        garage.el("collection-exit-yes").click();
      } else {
        await garage.pass(59000);
        assert.deepEqual([garage.el("time-up").hidden, garage.newTabs().length], [true, 2]);
        await garage.pass(1200);
        assert.equal(garage.el("time-up").hidden, false);
      }
      assert.deepEqual(garage.newTabs(), [], leave);
      assert.deepEqual([...garage.store.getCollectionCategorySeen()].sort(), ["robot", "super-robot", "vehicle"], "it is remembered for the next visit");
    });
  }
  assert.match(css, /\.category-button\.is-new-category,[\s\S]*border-color:#ff9b37;[\s\S]*background:linear-gradient\(#ee421e,#a01512\)/);
});

test("buddy and beast pages use one shared slot layout and a delivered background per page", async () => {
  const names = { buddy:["11_buddy_01_meadow", "11_buddy_02_forest"], beast:["12_beast_01_canyon", "12_beast_02_jungle", "12_beast_03_ocean", "12_beast_04_snow", "12_beast_05_sky"] };
  const folder = "category_backgrounds";
  // Seen one step before the buddy hatched, or before the beast was born, the page is not there.
  await loadGarage({ saved:{ 0:{ ...medalVehicle(199), egg:true } } }, (garage) => assert.ok(!garage.tabs().includes("buddy") && garage.tabs().includes("medal")));
  await loadGarage({ saved:{ 0:buddyVehicle(299) } }, (garage) => assert.ok(!garage.tabs().includes("beast") && garage.tabs().includes("buddy")));
  for (const category of ["buddy", "beast"]) {
    await opened(category, each(active, beastVehicle()), async (garage) => {
      const backgrounds = [], layouts = [];
      for (let page = 0; page < names[category].length; page += 1) {
        assert.deepEqual(garage.pages(), { count:names[category].length, current:page });
        backgrounds.push(garage.background());
        // A few beasts are drawn larger or fly; all stand in the same columns.
        layouts.push(garage.shown().map((item) => item.shadowX));
        // Only the kangaroo's picture (21) moves off the middle, so that its feet stand there instead of its tail.
        for (const item of garage.shown()) assert.equal(Math.round((item.x - item.shadowX) / item.size * 100), category === "beast" && item.vehicle === 21 ? 16 : 0);
        for (const item of garage.shown()) assert.ok(item.src.includes(category === "buddy" ? "/11_beast_pet/" : "/12_beast_mode/") && fs.existsSync(path.join(root, "dist", item.src)), item.src);
        await garage.swipe(900, 500);
      }
      assert.deepEqual(backgrounds, names[category].map((name) => `${name}_collection_background.webp`));
      layouts.forEach((layout) => assert.deepEqual(layout, layouts[0]));
      for (const file of backgrounds) assert.deepEqual(fs.readFileSync(path.join(root, "dist/assets/collection", folder, file)), fs.readFileSync(path.join(root, "asset-source/collection", folder, "webp", file)));
      // The same tab is under the garage and under the page of one vehicle.
      assert.deepEqual(["collection-screen", "collection-detail-screen"].map((id) => garage.el(id).querySelectorAll(`.category-button[data-category="${category}"]`).length), [1, 1]);
    });
  }
});
