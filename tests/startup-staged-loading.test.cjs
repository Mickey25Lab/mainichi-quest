// MQ-1: what the startup loader waits for, and what is left until it has finished.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "dist/index.html"), "utf8");
const app = fs.readFileSync(path.join(root, "dist/app.js"), "utf8");

function loaderScript() {
  const start = html.indexOf('const loader = document.getElementById("startup-loader");');
  const end = html.indexOf("</script>", start);
  assert.ok(start > 0 && end > start, "startup loader script not found");
  return html.slice(html.lastIndexOf("<script>", start) + "<script>".length, end);
}

// Runs the real loader script with a fake page and a controllable clock.
function runLoader({ failingImages = new Set(), stalledImages = new Set() } = {}) {
  const timers = [];
  let now = 0;
  const requested = [];
  const events = [];
  const deferred = [
    { dataset: { deferredSrc: "./a.webp" }, removed: false, removeAttribute() { this.removed = true; } },
    { dataset: { deferredSrc: "./b.webp" }, removed: false, removeAttribute() { this.removed = true; } }
  ];
  const loader = { hidden: false };
  const car = { style: {}, animate: null };
  class FakeImage {
    set src(value) {
      requested.push(value);
      if (stalledImages.has(value)) return;
      timers.push({ at: now + 10, run: () => (failingImages.has(value) ? this.onerror() : this.onload()) });
    }
    get complete() { return false; }
    get naturalWidth() { return 1; }
  }
  const context = {
    document: {
      getElementById: (id) => (id === "startup-loader" ? loader : car),
      querySelectorAll: (selector) => (selector === "img[data-deferred-src]" ? deferred.filter((image) => !image.removed) : [])
    },
    window: {
      innerWidth: 1024,
      matchMedia: () => ({ matches: true }),
      dispatchEvent: (event) => events.push({ type: event.type, at: now, deferredLoaded: deferred.every((image) => image.removed) }),
      __startupStylesReady: Promise.resolve()
    },
    performance: { now: () => now },
    setTimeout: (run, delay = 0) => { timers.push({ at: now + delay, run }); },
    Image: FakeImage, Event: class { constructor(type) { this.type = type; } },
    console, Math, Promise
  };
  vm.runInNewContext(loaderScript(), context);
  async function advance(ms) {
    const target = now + ms;
    for (;;) {
      await new Promise((resolve) => setImmediate(resolve));
      timers.sort((a, b) => a.at - b.at);
      if (!timers.length || timers[0].at > target) break;
      const timer = timers.shift();
      now = timer.at;
      timer.run();
    }
    now = target;
    await new Promise((resolve) => setImmediate(resolve));
  }
  return { loader, deferred, requested, events, advance };
}

test("the loader waits only for the top screen pictures", async () => {
  const run = runLoader();
  const waited = run.requested.filter((src) => src.includes("/ui/top/"));
  assert.deepEqual(waited.sort(), [
    "./assets/ui/top/top_button_collection.webp",
    "./assets/ui/top/top_button_no_collection.webp",
    "./assets/ui/top/top_button_start.webp",
    "./assets/ui/top/top_key_visual.webp"
  ]);
  await run.advance(3000);
  assert.equal(run.loader.hidden, false, "the loading animation is kept: the loader must not end early");
  await run.advance(2000);
  assert.equal(run.loader.hidden, true);
});

test("pictures of later screens start loading when the loader ends, before the app is told", async () => {
  const run = runLoader();
  await run.advance(3000);
  assert.ok(run.deferred.every((image) => !image.src), "nothing is requested during the animation");
  await run.advance(2000);
  assert.deepEqual(run.deferred.map((image) => image.src), ["./a.webp", "./b.webp"]);
  assert.deepEqual(run.events.map((event) => [event.type, event.deferredLoaded]), [["mique-startup-finished", true]]);
});

test("a stalled or missing top picture cannot keep the loader up", async () => {
  const failing = runLoader({ failingImages: new Set(["./assets/ui/top/top_key_visual.webp"]) });
  await failing.advance(5000);
  assert.equal(failing.loader.hidden, true);
  const stalled = runLoader({ stalledImages: new Set(["./assets/ui/top/top_key_visual.webp"]) });
  await stalled.advance(7900);
  assert.equal(stalled.loader.hidden, false);
  await stalled.advance(200);
  assert.equal(stalled.loader.hidden, true, "gives up after 8 seconds");
});

test("only the start screen has pictures that load with the page", () => {
  const eager = [...html.matchAll(/<img\b[^>]*\ssrc="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(eager, [
    "./assets/ui/top/top_key_visual.webp",
    "./assets/ui/top/top_button_start.webp",
    "./assets/ui/top/top_button_collection.webp"
  ]);
  const preloaded = [...html.matchAll(/<link rel="preload" as="(\w+)" href="([^"]+)"/g)].map((match) => `${match[1]} ${match[2]}`);
  assert.deepEqual(preloaded, [
    "image ./assets/ui/top/top_key_visual.webp",
    "image ./assets/ui/top/top_button_start.webp",
    "image ./assets/ui/top/top_button_collection.webp",
    "style ./styles.css"
  ]);
});

// Runs the real queue code from app.js with fake pictures.
function stagedQueue({ loaderHidden, vehicles, recent = [] }) {
  const start = app.indexOf("const stagedImageQueue = [];");
  const end = app.indexOf("function preloadRemainingVehicleArtwork()");
  assert.ok(start > 0 && end > start, "staged image queue not found");
  const loads = [];
  const listeners = [];
  const loaded = new Set();
  const context = {
    $: () => ({ hidden: loaderHidden }),
    window: { addEventListener: (type, callback) => listeners.push(callback) },
    state: { recentVehicleHistory: recent },
    vehicles,
    playBackgroundPath: (index) => `bg-${index}`,
    hasPreloadedImage: (path) => loaded.has(path),
    preloadDecodedImage: (path, priority) => {
      let finish;
      const promise = new Promise((resolve) => { finish = () => { loaded.add(path); resolve(); }; });
      loads.push({ path, priority, finish });
      return promise;
    }
  };
  vm.runInNewContext(`${app.slice(start, end)}\nthis.api = { queueStagedImages, stagedPlayBackgroundPaths };`, context);
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  return { ...context.api, loads, loaded, settle, finishLoader: () => listeners.splice(0).forEach((callback) => callback()) };
}

test("staged pictures wait for the loader and then load one at a time", async () => {
  const queue = stagedQueue({ loaderHidden: false, vehicles: [] });
  queue.queueStagedImages(["a", "b", "c"]);
  assert.equal(queue.loads.length, 0, "nothing loads during the animation");
  queue.finishLoader();
  assert.deepEqual(queue.loads.map((load) => [load.path, load.priority]), [["a", "low"]]);
  queue.loaded.add("b"); // a screen needed it sooner and loaded it itself
  queue.loads[0].finish();
  await queue.settle();
  assert.deepEqual(queue.loads.map((load) => load.path), ["a", "c"]);
});

test("the head start on question backgrounds does not grow with the number of vehicles", () => {
  const vehicles = Array.from({ length: 200 }, (_, index) => ({ index, rarity: index % 10 === 9 ? "rare" : "normal" }));
  const queue = stagedQueue({ loaderHidden: true, vehicles, recent: [0, 1, 2] });
  const paths = queue.stagedPlayBackgroundPaths();
  assert.equal(paths.length, 20);
  assert.equal(paths[0], "bg-3", "vehicles that just appeared cannot be drawn next, so they are skipped");
  assert.ok(!paths.includes("bg-9"), "only normal vehicles");
});
