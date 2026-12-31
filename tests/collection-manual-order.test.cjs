const test = require("node:test");
const assert = require("node:assert/strict");
const { runApp } = require("./app-runtime-helper.cjs");
const { loadGarage, each, friendVehicle, plain } = require("./garage-helper.cjs");
const context = runApp({ take:["mergeManualCollectionOrder", "moveCollectionItem", "wrapCollectionPage"] }).context;
const first = (count) => Array.from({ length:count }, (_, index) => index);
const HOLD_MS = 400; // how long a finger rests on a vehicle before it can be dragged
test("swap moves across pages without shifting other IDs", () => {
  const order = Array.from({length:12},(_,i)=>i);
  assert.deepEqual(plain(context.moveCollectionItem(order,10,1)),[0,10,2,3,4,5,6,7,8,9,1,11]);
  assert.deepEqual(plain(context.moveCollectionItem(order,1,10)),[0,10,2,3,4,5,6,7,8,9,1,11]);
  assert.equal(order[1],1);
  assert.deepEqual(plain(context.moveCollectionItem(order,1,1)),order);
  assert.deepEqual(plain(context.moveCollectionItem(order,1,12)),order);
  assert.deepEqual(plain(context.moveCollectionItem(order,99,1)),order);
  assert.deepEqual(plain(context.moveCollectionItem(order,2,3)),[0,1,3,2,4,5,6,7,8,9,10,11]);
});
test("manual relative order survives new discoveries and subsequent relevant acquisitions", () => {
  const manual = {order:[2,0,1],sequence:7};
  assert.deepEqual(plain(context.mergeManualCollectionOrder([0,1,2],manual,[])),[2,0,1]);
  assert.deepEqual(plain(context.mergeManualCollectionOrder([0,3,1,2],manual,[{id:3,sequence:8}])),[3,2,0,1]);
  assert.deepEqual(plain(context.mergeManualCollectionOrder([0,3,1,2],manual,[{id:3,sequence:8},{id:1,sequence:9}])),[1,3,2,0]);
  assert.deepEqual(plain(context.mergeManualCollectionOrder([0,2],manual,[])),[2,0]);
  assert.deepEqual(plain(context.mergeManualCollectionOrder([0,2],null,[])),[0,2]);
});

test("page navigation wraps in both directions", () => {
  assert.equal(context.wrapCollectionPage(-1,4),3);
  assert.equal(context.wrapCollectionPage(4,4),0);
  assert.equal(context.wrapCollectionPage(2,4),2);
});
test("drag destination requires an occupied slot without a target outline; order changes on drop", async () => {
  await loadGarage({ saved:each(first(6), friendVehicle(2)) }, async (garage) => {
    garage.tab("vehicle");
    const before = garage.order(), [held, target] = [before[0], before[4]];
    const saved = () => garage.store.getCollectionManualOrder().vehicle?.order ?? null;
    const look = () => garage.el("collection-category-items").querySelectorAll(".collection-scene-item").map((item) => [item.dataset.vehicle, item.className, item.style.getPropertyValue("--item-x")]);
    const pick = async () => { garage.touch("pointerdown", { vehicle:held }); await garage.pass(HOLD_MS + 10); };
    const ghosts = () => garage.document.querySelectorAll(".collection-drag-ghost").length;
    // A finger that has not rested long enough moves nothing.
    garage.touch("pointerdown", { vehicle:held });
    await garage.pass(HOLD_MS - 50);
    assert.equal(ghosts(), 0);
    garage.touch("pointerup", { vehicle:target });
    assert.deepEqual([garage.order(), saved()], [before, null]);
    // Over another vehicle nothing moves and nothing is outlined yet…
    await pick();
    assert.equal(ghosts(), 1);
    const resting = look();
    garage.touch("pointermove", { vehicle:target });
    assert.deepEqual([garage.order(), look(), saved()], [before, resting, null]);
    // …and only letting go there swaps the two.
    garage.touch("pointerup", { vehicle:target });
    const swapped = before.map((vehicle) => vehicle === held ? target : vehicle === target ? held : vehicle);
    assert.deepEqual([garage.order(), saved(), ghosts()], [swapped, swapped, 0]);
    // Passing over a vehicle on the way does not count: an empty place, the vehicle's own
    // place and a place outside the picture leave everything as it was.
    for (const place of [{ x:700, y:1040 }, { vehicle:held }, { x:-50, y:500 }]) {
      await pick();
      garage.touch("pointermove", { vehicle:before[2] });
      garage.touch("pointermove", place);
      garage.touch("pointerup", place);
      assert.deepEqual([garage.order(), saved(), ghosts()], [swapped, swapped, 0], JSON.stringify(place));
    }
  });
});

test("drag page cooldown applies to repeated paging and switching edges", async () => {
  // 550 ms at the edge turn the page. Then the slide (300 ms) and a full second pass
  // before the wait at an edge counts again, at the same edge or at the other one.
  const right = { x:1390, y:500 }, left = { x:10, y:500 }, centre = { x:700, y:500 };
  const drag = (body) => loadGarage({ saved:each(first(12), friendVehicle(4)) }, async (garage) => {
    garage.tab("super-robot");
    garage.touch("pointerdown", { vehicle:garage.order()[0] });
    await garage.pass(HOLD_MS + 10);
    // The page that is turned to, and how long after the previous turn (or, the first time or
    // with fresh, after the finger came to the edge).
    let turnedAt = null;
    const turn = async (to = null, { fresh = turnedAt === null } = {}) => {
      const page = garage.pages().current, since = fresh ? garage.clock.now : turnedAt;
      if (to) garage.touch("pointermove", to);
      await garage.passUntil(() => garage.pages().current !== page, 4000, "the next page");
      turnedAt = garage.flights.at(-1).at; // when the slide was asked for
      await garage.slid();
      return [garage.pages().current, turnedAt - since];
    };
    assert.deepEqual(garage.pages(), { count:3, current:0 });
    return body(garage, turn);
  });
  // The page turns in a band of 160 at either edge, wider than the arrow itself (MQ-185).
  for (const [inside, outside, page] of [[1245, 1235, 1], [155, 165, 2]]) await drag(async (garage, turn) => {
    garage.touch("pointermove", { x:outside, y:20 });
    await garage.pass(3000);
    assert.equal(garage.pages().current, 0, `x=${outside}`);
    assert.deepEqual(await turn({ x:inside, y:20 }), [page, 550], `x=${inside}`);
  });
  await drag(async (garage, turn) => {
    assert.deepEqual(await turn(right), [1, 550]);
    assert.deepEqual(await turn(), [2, 1850], "staying at the edge");
    assert.deepEqual(await turn(left), [1, 1850], "changing to the other edge at once");
    await garage.pass(1000);
    assert.deepEqual(await turn(right), [2, 1850], "the second that has passed counts");
    garage.touch("pointermove", centre);
    await garage.pass(5000);
    assert.equal(garage.pages().current, 2, "away from the edges no page turns");
    assert.deepEqual(await turn(left, { fresh:true }), [1, 550]);
  });
  // The vehicle can be put down on the page it was taken to.
  await drag(async (garage, turn) => {
    const [held] = garage.order();
    await turn(right);
    const target = garage.order()[1];
    garage.touch("pointermove", { vehicle:target });
    garage.touch("pointerup", { vehicle:target });
    assert.deepEqual([garage.pages().current, garage.order()[1]], [1, held]);
    await garage.swipe(500, 900);
    assert.deepEqual([garage.pages().current, garage.order()[0]], [0, target]);
  });
});
