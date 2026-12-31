// MQ-155 (step 5): the device around the page, at work. The real functions from
// dist/app.js run on the stand-in page (see tests/app-runtime-helper.cjs) with
// a stand-in for what the browser window offers them: its size, the screen's
// orientation, timers, animation frames, saved text and the events the
// browser sends (resize, pageshow, blur, …). The clock is a number the test
// moves by hand, so nothing waits and every run is the same.
const assert = require("node:assert/strict");
const { runApp, namesReachedFrom, startupStatementsUsing, statementDeclaring, spy, plain } = require("./app-runtime-helper.cjs");

const START_TIME = Date.UTC(2026, 0, 15, 3);

// What the browser gives the page. Everything here is plain data a test may
// change at any time (device.window.innerWidth = 768, …).
function makeDevice({ now = START_TIME, store = {} } = {}) {
  const clock = { now };
  const timers = new Map(), frames = [];
  const listeners = { window:new Map(), visualViewport:new Map() };
  const storage = new Map(Object.entries(store));
  const media = {};
  let timerId = 0, frameId = 0;
  const listen = (map) => (type, handler, options) => { if (!map.has(type)) map.set(type, []); map.get(type).push({ handler, options }); };
  const reload = spy();
  const window = {
    innerWidth:1024, innerHeight:768, devicePixelRatio:2, scrollX:0, scrollY:0, scrollTo() {},
    screen:{ width:1024, height:768, orientation:{ type:"landscape-primary", angle:90 } },
    visualViewport:{ width:1024, height:768, scale:1, offsetLeft:0, offsetTop:0, addEventListener:listen(listeners.visualViewport) },
    matchMedia:(query) => ({ matches:Boolean(media[query]) }),
    setTimeout:(callback, delay = 0) => { timers.set(++timerId, { callback, at:clock.now + delay, delay }); return timerId; },
    clearTimeout:(id) => { timers.delete(id); },
    setInterval:(callback, delay) => { timers.set(++timerId, { callback, at:clock.now + delay, delay, every:delay }); return timerId; },
    clearInterval:(id) => { timers.delete(id); },
    requestAnimationFrame:(callback) => { frames.push({ id:++frameId, callback }); return frameId; },
    cancelAnimationFrame:(id) => { const at = frames.findIndex((entry) => entry.id === id); if (at >= 0) frames.splice(at, 1); },
    addEventListener:listen(listeners.window),
    removeEventListener:(type, handler) => { listeners.window.set(type, (listeners.window.get(type) || []).filter((entry) => entry.handler !== handler)); },
    location:{ reload }
  };
  class HandDate extends Date {
    constructor(...args) { if (args.length) super(...args); else super(clock.now); }
    static now() { return clock.now; }
  }
  const localStorage = {
    getItem:(key) => storage.has(key) ? storage.get(key) : null,
    setItem:(key, value) => { storage.set(key, String(value)); },
    removeItem:(key) => { storage.delete(key); },
    clear:spy()
  };
  // Moves the clock forward, running the timers that fall due on the way, in order.
  const run = (ms) => {
    const end = clock.now + ms;
    for (;;) {
      const next = [...timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!next) break;
      const [id, timer] = next;
      // A timer that is already late (the test held the page up) runs now, not in the past.
      clock.now = Math.max(clock.now, timer.at);
      if (timer.every) timer.at += timer.every; else timers.delete(id);
      timer.callback();
    }
    clock.now = end;
  };
  // The browser paints one frame: what was asked for with requestAnimationFrame runs.
  const frame = () => { const due = frames.splice(0); due.forEach((entry) => entry.callback(clock.now)); return due.length; };
  // The browser sends an event to the window (or to window.visualViewport).
  const send = (map) => (type, event = {}) => { const found = [...(map.get(type) || [])]; found.forEach(({ handler }) => handler({ type, ...event })); return found.length; };
  return {
    window, clock, timers, frames, listeners, storage, media, reload, localStorage, Date:HandDate, run, frame,
    fire:send(listeners.window), fireViewport:send(listeners.visualViewport),
    // The delays of the timers that are waiting, soonest first.
    waiting:() => [...timers.values()].sort((a, b) => a.at - b.at).map((timer) => timer.at - clock.now),
    saved:(key) => storage.has(key) ? JSON.parse(storage.get(key)) : null
  };
}

// entries … names in app.js where the real code starts; everything they use runs for real too,
//           down to the names in `stop` and `spies`
// spies   … names from app.js replaced by a recorder; spyResult(name) is what it returns
// startup … names; the work app.js does at startup with each of them also runs
//           (e.g. the window listeners that call it)
// globals … function of the device returning more collaborators
// The body receives the running app plus the device (window, run, frame, fire, …),
// the recorders (spies) and root, the page's <html> element. fire(type) sends an
// event to the window, fireDocument(type) one to the document.
function loadPageLifecycle({ entries, stop = [], spies = [], spyResult = () => undefined, startup = [], globals = () => ({}), now = START_TIME, store = {} }, body) {
  spies.forEach(statementDeclaring);
  const startupStatements = [...new Set(startup.flatMap((name) => {
    const found = startupStatementsUsing(name);
    assert.ok(found.length, `app.js does nothing with "${name}" at startup`);
    return found;
  }))];
  const take = namesReachedFrom(entries, [...stop, ...spies]);
  const make = () => {
    const device = makeDevice({ now, store });
    device.window.MQVehicleMaster = require("../dist/scripts/vehicle-master.js"); // MQ-165: plain data app.js reads while it starts.
    device.window.MQStorageKeys = require("../dist/scripts/storage-keys.js"); // MQ-176: the same.
    const recorders = Object.fromEntries(spies.map((name) => [name, spy(spyResult(name))]));
    return { window:device.window, Date:device.Date, localStorage:device.localStorage, navigator:{}, ...recorders, ...globals(device), __test:{ device, recorders } };
  };
  return runApp({ take, startup:startupStatements, globals:make }, (app, supplied) => {
    const { device, recorders } = supplied.__test;
    // The page is in front and has a root element whose size the test sets.
    const root = app.document.createElement("html");
    Object.assign(root, { clientWidth:device.window.innerWidth, clientHeight:device.window.innerHeight });
    app.document.documentElement = root;
    app.document.hidden = false;
    app.document.visibilityState = "visible";
    // The window (and what the page measures of itself) takes a new size.
    const resize = (width, height) => {
      Object.assign(device.window, { innerWidth:width, innerHeight:height });
      Object.assign(device.window.visualViewport, { width, height });
      Object.assign(root, { clientWidth:width, clientHeight:height });
    };
    return body({ ...app, ...device, device, fireDocument:app.fire, spies:recorders, root, resize });
  });
}

module.exports = { loadPageLifecycle, makeDevice, plain };
