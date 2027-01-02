const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const lab = require("../dist/scripts/fusion-lab.js");
const vm = require("node:vm");
const { createProfileStorage } = require("../dist/scripts/profile-storage.js");
const { createPage } = require("./app-runtime-helper.cjs");
const { makeDevice } = require("./page-lifecycle-helper.cjs");
const { loadGarage } = require("./garage-helper.cjs");

class MemoryStorage {
  constructor() { this.data = new Map(); }
  getItem(key) { return this.data.get(key) ?? null; }
  setItem(key, value) { this.data.set(key, String(value)); }
  removeItem(key) { this.data.delete(key); }
}
const progress = Array.from({ length: 20 }, () => ({ discovered: true, friendship: 5, friendly: true, stage: 2, energy: 0 }));

test("only an uninvited child at level 10 or above gets the invitation", () => {
  assert.equal(lab.canInvite(null, 9), false);
  assert.equal(lab.canInvite(null, 10), true);
  assert.equal(lab.canInvite(undefined, 15), true);
  assert.equal(lab.canInvite(lab.invite(), 15), false);
});

test("five days in a row fill the crystal, across a year end", () => {
  let state = lab.invite();
  const days = ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"], shown = [0, 1, 2, 3, 4, 7];
  days.forEach((day, i) => {
    const change = lab.light(state, day);
    assert.deepEqual([change.from, change.to], [shown[i], shown[i + 1]]);
    assert.equal(lab.light(change.state, day), null, "one light a day");
    state = change.state;
  });
  assert.equal(lab.light(state, "2027-01-03"), null, "a finished crystal takes no more light");
  assert.deepEqual(lab.view(state, "2027-03-01"), { invited: true, lights: 7, lost: false }, "a finished crystal never fades");
});

test("one missed day starts again from the first light", () => {
  const state = { invited: true, lights: 4, lastLightDate: "2027-02-27" };
  assert.deepEqual(lab.view(state, "2027-02-28"), { invited: true, lights: 4, lost: false }, "today is not over yet");
  assert.deepEqual(lab.view(state, "2027-03-01"), { invited: true, lights: 0, lost: true });
  const change = lab.light(state, "2027-03-01");
  assert.deepEqual([change.from, change.to, change.state.lights], [0, 1, 1]);
  assert.deepEqual(lab.acknowledgeLoss(state, "2027-03-01"), lab.invite());
  assert.deepEqual(lab.acknowledgeLoss(state, "2027-02-28"), state, "nothing changes while the streak is alive");
});

test("lights saved under the seven-day rule are never fewer under the five-day rule", () => {
  for (const [saved, shown] of [[1, 1], [2, 2], [3, 3], [4, 4], [5, 7], [6, 7], [7, 7]]) {
    assert.equal(lab.view({ invited: true, lights: saved, lastLightDate: "2026-12-31" }, "2027-01-01").lights, shown);
  }
});

test("no invitation means no light, and broken values or a clock set back do no harm", () => {
  assert.equal(lab.light(null, "2027-01-01"), null);
  assert.equal(lab.light({ invited: true, lights: 3, lastLightDate: "2027-01-05" }, "2027-01-02"), null);
  assert.equal(lab.view({ invited: true, lights: 3, lastLightDate: "2027-01-05" }, "2027-01-02").lights, 3);
  assert.deepEqual(lab.normalize({ invited: true, lights: 99, lastLightDate: "x" }), lab.invite());
  assert.deepEqual(lab.normalize({ lights: 5, lastLightDate: "2027-01-01" }), { invited: false, lights: 0, lastLightDate: null });
});

test("one finished crystal makes one fusion, and the record stays through everything that follows", () => {
  const full = { invited: true, lights: 7, lastLightDate: "2027-01-05", later: { kept: 1 } };
  assert.equal(lab.fuse({ ...full, lights: 4 }, { main: "10", sub: "02" }, "2027-01-05"), null, "an unfinished crystal makes nothing");
  assert.equal(lab.fuse(null, { main: "10", sub: "02" }, "2027-01-05"), null);
  for (const [main, sub, day] of [["10", "10", "2027-01-05"], [10, "02", "2027-01-05"], ["10", undefined, "2027-01-05"], ["10", "02", "today"]]) assert.equal(lab.fuse(full, { main, sub }, day), null);
  let state = lab.fuse(full, { main: "10", sub: "02" }, "2027-01-05");
  assert.deepEqual(state, { invited: true, lights: 0, lastLightDate: null, later: { kept: 1 }, fusions: [{ main: "10", sub: "02", date: "2027-01-05" }] });
  assert.equal(lab.fuse(state, { main: "10", sub: "06" }, "2027-01-05"), null, "the crystal is used up");
  assert.deepEqual(lab.fusions(full), []);
  // Another five days, with one missed day on the way.
  state = lab.light(state, "2027-01-06").state;
  assert.deepEqual(lab.fusions(lab.acknowledgeLoss(state, "2027-01-08")), lab.fusions(state), "a lost light never takes a robot");
  for (const day of ["2027-01-08", "2027-01-09", "2027-01-10", "2027-01-11", "2027-01-12"]) state = lab.light(state, day).state;
  state = lab.fuse(state, { main: "10", sub: "20" }, "2027-01-12");
  assert.deepEqual(lab.fusions(state).map(({ sub, date }) => [sub, date]), [["02", "2027-01-05"], ["20", "2027-01-12"]]);
  assert.deepEqual(state.later, { kept: 1 });
  assert.deepEqual(lab.fusions({ ...state, fusions: [null, { main: "10" }, ...state.fusions] }).length, 2, "a broken entry is skipped, not deleted");
  assert.deepEqual(lab.fusions({ invited: true, fusions: "x" }), []);
});

test("the light is saved with the claim, per child, and old saves stay as they are", () => {
  const storage = new MemoryStorage(), store = createProfileStorage(storage), a = store.createProfile("A");
  store.commitRewardProgressWithPoints(progress);
  const points = store.getPointLedger().total;
  const key = "warizan-robot:profiles-v1", old = JSON.parse(storage.getItem(key));
  for (const profile of old.profiles) delete profile.progress.fusionLab;
  storage.setItem(key, JSON.stringify(old));
  const reloaded = createProfileStorage(storage);
  assert.equal(reloaded.getFusionLab(), null);
  assert.equal(reloaded.getPointLedger().total, points);
  assert.deepEqual(reloaded.getRewardProgress(), progress);

  reloaded.setFusionLab(lab.invite());
  const change = lab.light(reloaded.getFusionLab(), "2027-01-01");
  reloaded.commitRewardProgressWithPoints(progress, { questBonusClaimDate: "2027-01-01", fusionLab: change.state });
  assert.throws(() => reloaded.commitRewardProgressWithPoints(progress, { questBonusClaimDate: "2027-01-01", fusionLab: { ...change.state, lights: 5 } }));
  assert.equal(createProfileStorage(storage).getFusionLab().lights, 1, "a refused claim saves no light");
  reloaded.commitRewardProgressWithPoints(progress);
  assert.equal(reloaded.getFusionLab().lights, 1, "other saves keep the crystal");
  reloaded.setActiveQaState({ qaEnabled: true, fusionLab: { ...change.state, lights: 6 } });
  assert.equal(reloaded.getFusionLab().lights, 1, "QA never touches the real crystal");
  reloaded.createProfile("B");
  assert.equal(reloaded.getFusionLab(), null);
  reloaded.switchProfile?.(a.profileId);
});

// MQ-155: the real scene (fusion-lab-scene.js) on the stand-in page. Drawing, sound and fonts
// are left out, and the test moves the clock.
//   scene … window.MQFusionLabScene; asked … every file it loaded; view … its shadow root, once mounted
function loadScene() {
  const { clock, window, run } = makeDevice(), { document } = createPage({ html:"" }), asked = [], page = {};
  const createElement = document.createElement;
  document.createElement = (tag) => {
    const element = createElement(tag);
    element.attachShadow = () => { const inside = createElement("div"); page.view = inside; inside.getElementById = (id) => inside.querySelector("#" + id); return inside; };
    return element;
  };
  Object.assign(document, { baseURI:"https://example.test/", fonts:{ check:() => true, add() {} } });
  const keep = (file) => { asked.push(file); return file; };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../dist/scripts/fusion-lab-scene.js"), "utf8"), Object.assign(page, {
    document, console, URL, performance:{ now:() => clock.now }, getComputedStyle:() => ({ paddingLeft:"0", paddingRight:"0" }),
    Image:function Image() { const image = createElement("img"); let shown = ""; Object.defineProperty(image.__node.properties, "src", { get:() => shown, set(file) { shown = keep(file); } }); image.decode = () => Promise.resolve(); return image; },
    FontFace:class { constructor(name, source) { keep(/^url\((.*)\)$/.exec(source)[1]); } load() { return Promise.resolve({}); } },
    fetch:async (file) => { keep(file); return { ok:true, text:async () => fs.readFileSync(path.join(__dirname, "../dist", file), "utf8") }; },
    ResizeObserver:class { observe() {} disconnect() {} },
    ...Object.fromEntries(["matchMedia", "setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame"].map((name) => [name, window[name]]))
  }));
  const pass = async (ms) => { for (let gone = 0; gone < ms; gone += 50) { run(50); await new Promise((resolve) => setImmediate(resolve)); } };
  const mount = (options) => { const made = page.MQFusionLabScene.mount(createElement("div"), { audio:() => null, ...options }); void made.begin(); return made; };
  return { page, asked, pass, mount, el:(id) => page.view.getElementById(id) };
}
// Every number of days as the scene writes it, and how it is read.
const days = [null, "いちにち", "ふつか", "みっか", "よっか", "いつか"].map((reading, count) => reading && `<ruby>${count}日<rt>${reading}</rt></ruby>`);

test("every light count has its own words, and every number of days has its reading", async () => {
  const words = { 0:"はじめるのじゃ！", 1:"いい スタートじゃ！", 2:"ひかりが ふえてきたのう！", 3:"はんぶんを こえたぞ！", 4:"のこりの ひかりが ぜんぶ ともるぞ！" };
  // A visit: the child taps the card until it warps, and the professor speaks.
  const visit = async (options, scene = loadScene()) => {
    scene.mount({ kind:"visit", ...options });
    const card = scene.el("c"), press = card.__node.listeners.get("pointerdown")[0];
    for (let taps = 0; !card.classList.contains("open"); taps += 1) { assert.ok(taps < 60, "the card opens"); press({ preventDefault() {} }); await scene.pass(50); }
    await scene.pass(4000);
    assert.equal(scene.el("say").hidden, false, "the professor speaks");
    return scene.el("say").innerHTML;
  };
  for (const [key, word] of Object.entries(words)) {
    const lights = Number(key), speech = await visit({ lights });
    for (const other of Object.values(words)) assert.equal(speech.includes(other), other === word, `${lights}: ${other}`);
    for (const [left, day] of days.entries()) if (day) assert.equal(speech.includes(day), left === 5 - lights, `${lights}: ${day}`);
  }
  assert.ok((await visit({ lights:0, doneToday:true })).includes(days[5] + "</b>！ あしたの クエストから"), "today's light is already in: start tomorrow");
  assert.ok((await visit({ lights:4 })).includes("きょうの クエストで"));
  assert.ok((await visit({ lights:4, doneToday:true })).includes("あしたは"), "the last lights come tomorrow");
  // After a missed day: first the comfort, then the rule, and only then the button to leave.
  const lost = loadScene();
  assert.ok((await visit({ lights:0, lost:true }, lost)).includes("だいじょうぶ！ また あつめるのじゃ！"));
  assert.equal(lost.el("ok").hidden, true);
  lost.el("say").onclick();
  await lost.pass(1000);
  assert.ok(lost.el("say").innerHTML.includes(days[5] + " つづけて</b> クエストを たっせいすると"));
  assert.equal(lost.el("ok").hidden, false);
});

test("the professor calls the child by name, and a name is never read as markup", async () => {
  const scene = loadScene();
  scene.mount({ kind:"invite", lights:0, playerName:"<b>み&" });
  const envelope = scene.el("env"), card = scene.el("c"), said = [];
  envelope.onclick();
  await scene.pass(3000);
  for (let taps = 0; !card.classList.contains("open"); taps += 1) { assert.ok(taps < 200, "the card opens"); card.__node.listeners.get("pointerdown")[0]({ preventDefault() {} }); await scene.pass(50); }
  await scene.pass(9000);
  scene.el("say").onclick();
  assert.ok(scene.el("say").innerHTML.includes("&#60;b&#62;み&#38;の <b>お"), scene.el("say").innerHTML);
});

test("a new light says how many days are left, and the fifth day completes the crystal", async () => {
  for (let lights = 0; lights < 5; lights += 1) {
    const scene = loadScene();
    scene.mount({ kind:"charge", lights });
    await scene.pass(5000);
    assert.equal(scene.el("st1").innerHTML, lights === 4 ? "<ruby>7色<rt>なないろ</rt></ruby> そろった！" : `あと ${days[4 - lights]}！`);
    assert.equal(scene.el("go").hidden, false, "the child can go on");
  }
});

test("every file the scene loads or shows is shipped", async () => {
  const scene = loadScene();
  assert.equal(await scene.page.MQFusionLabScene.preload(), true);
  const loaded = [...scene.asked];
  scene.mount({ kind:"visit", lights:0 });
  const shown = [...scene.page.view.querySelectorAll("img").map((picture) => picture.src), ...scene.page.view.querySelectorAll("image").map((picture) => picture.getAttribute("href"))];
  assert.ok(shown.length > 10);
  assert.deepEqual(shown.filter((file) => !loaded.includes(file)), [], "every picture is loaded before the scene opens");
  for (const file of loaded) assert.ok(fs.existsSync(path.join(__dirname, "../dist", file)), file);
});

// The fusion itself: fusion-play.js with its pictures and sounds, without mounting it.
function loadPlay() {
  const page = { MQVehicleMaster:require("../dist/scripts/vehicle-master.js") };
  vm.createContext(page);
  for (const file of ["fusion-play-art.js", "fusion-play-sound.js", "fusion-play.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "../dist/scripts", file), "utf8"), page);
  return page;
}

test("all six fusions have their pictures, voice, name and moves", () => {
  const { MQFusionPlay:play, MQFusionArt:art } = loadPlay(), dist = (file) => path.join(__dirname, "../dist/assets/fusion_lab", file);
  assert.equal(play.MAIN, "10");
  assert.deepEqual([...play.SUBS], ["02", "06", "08", "16", "19", "20"]);
  const files = Object.values(play.basicPictures(play.rows()));
  for (const sub of play.SUBS) {
    files.push(...Object.values(play.pairPictures(sub)));
    assert.ok(fs.existsSync(dist(`robots/voice_${sub}.mp3`)), "voice " + sub);
    assert.ok(art.TECH.some((move) => move.id === sub && move.name), "move " + sub);
    // Every part of the robot is in place before its face, and the face before the robot stands up.
    const parts = art.plan(sub), { face, eye, out, end } = art.FU(sub);
    assert.ok(parts.length >= 13 && parts.every(([, at]) => at < face) && face < eye && eye < out && out < end, "parts " + sub);
  }
  for (const file of files) assert.ok(fs.existsSync(dist(file + ".webp")), file);
});

test("the list has the vehicles of this round only: no resting ones, no new ones", () => {
  const rows = [...loadPlay().MQFusionPlay.rows()];
  assert.equal(rows.length, 17);
  assert.deepEqual(rows.slice(0, 7), ["10", "02", "06", "08", "16", "19", "20"]);
  assert.deepEqual(rows.slice(7, 10), ["01", "03", "04"], "the others follow in the order of the garage");
  for (const number of ["12", "13", "15", "21", "22", "23"]) assert.equal(rows.includes(number), false, number);
});

test("the garage clock waits for the fusion, and the robot is saved once the child has seen it", async () => {
  await loadGarage({ entries:["openFusionLab", "closeFusionLabVisit", "fusionOptions", "activeBgmGroup"], before(garage) {
    garage.store.setFusionLab({ invited:true, lights:7, lastLightDate:"2026-12-31" });
  } }, async (garage) => {
    const { window, state, store, clock } = garage;
    let options, leave;
    const scene = { ready:async () => true, readyPlay:async () => true, mount:(parent, given) => { options = given; return { begin:() => new Promise((resolve) => (leave = resolve)), fadeOut:async () => {}, remove() {} }; } };
    window.MQFusionLabScene = scene;
    const visit = garage.get("openFusionLab")();
    await garage.settle();
    const left = state.collectionDeadline - clock.now;
    options.fusion.onStart();
    assert.equal(state.collectionTimerId, null, "the clock stops");
    assert.equal(store.getFusionLab().lights, 7, "nothing is used before the end");
    await garage.pass(120000);
    options.fusion.onMusic(true);
    assert.equal(garage.get("activeBgmGroup")(), "fusionLab");
    options.fusion.onMusic(false);
    assert.equal(garage.get("activeBgmGroup")(), null);
    options.fusion.onFused({ main:"10", sub:"06" });
    options.fusion.onFused({ main:"10", sub:"06" });
    const saved = store.getFusionLab();
    assert.equal(saved.lights, 0);
    assert.deepEqual(saved.fusions.map(({ main, sub }) => [main, sub]), [["10", "06"]]);
    options.fusion.onMusic(null);
    assert.equal(garage.get("activeBgmGroup")(), "collection");
    leave();
    await visit;
    assert.notEqual(state.collectionTimerId, null, "the clock goes on");
    assert.ok(Math.abs(state.collectionDeadline - clock.now - left) < 1000, "with the time it had");
  });
});

test("a called robot is shown to the end, and the garage closes right after it", async () => {
  await loadGarage({ entries:["openFusionLab", "closeFusionLabVisit", "fusionOptions", "activeBgmGroup"], before(garage) {
    garage.store.setFusionLab({ invited:true, lights:2, lastLightDate:"2026-12-31", fusions:[{ main:"10", sub:"06", date:"2026-12-31" }] });
  } }, async (garage) => {
    const { window, state, clock } = garage;
    let options, leave, playing = true;
    window.MQFusionLabScene = { ready:async () => true, readyPlay:async () => { throw new Error("the fusion is not needed to open the lab"); },
      mount:(parent, given) => { options = given; return { moviePlaying:() => playing, begin:() => new Promise((resolve) => (leave = resolve)), fadeOut:async () => {}, remove() {} }; } };
    const visit = garage.get("openFusionLab")();
    await garage.settle();
    assert.equal(options.fusion, null);
    assert.deepEqual(options.tablet.records().map(({ sub }) => sub), ["06"]);
    assert.notEqual(state.collectionTimerId, null, "the clock goes on during the visit");
    options.onMusic(true);
    assert.equal(garage.get("activeBgmGroup")(), "fusionLab");
    assert.equal(options.tablet.timeIsUp(), false);
    await garage.pass(state.collectionDeadline - clock.now + 5000);
    assert.equal(options.tablet.timeIsUp(), true);
    assert.equal(state.collectionClosing, false, "the movie is not cut off");
    playing = false;
    await garage.pass(400);
    assert.equal(state.collectionClosing, true);
    leave();
    await visit;
  });
});

test("a child without a finished fusion has no tablet", async () => {
  await loadGarage({ entries:["openFusionLab"], before(garage) {
    garage.store.setFusionLab({ invited:true, lights:2, lastLightDate:"2026-12-31" });
  } }, async (garage) => {
    let options;
    garage.window.MQFusionLabScene = { ready:async () => true, mount:(parent, given) => { options = given; return { begin:async () => {}, fadeOut:async () => {}, remove() {} }; } };
    await garage.get("openFusionLab")();
    assert.equal(options.tablet, null);
  });
});
