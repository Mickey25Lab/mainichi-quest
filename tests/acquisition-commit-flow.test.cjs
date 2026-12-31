const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { loadRewardFlow, newVehicle, metVehicle, friendVehicle, medalVehicle, plain } = require("./reward-flow-helper.cjs");

// MQ-155 (step 6): what a child wins is checked by playing for it. A real round
// runs (tests/reward-flow-helper.cjs) and the test reads what is really stored.

// Every vehicle but the one in play is a friend with an empty gauge, so an answer on another vehicle wins nothing new.
const garage = (first) => Object.fromEntries(Array.from({ length:20 }, (_, index) => [index, index === 0 ? first : friendVehicle(3)]));
const saves = (flow) => flow.names().filter((name) => name !== "movie" && name !== "setDailyMission" && name !== "setBestTime");
const count = (flow, name) => flow.names().filter((entry) => entry === name).length;
const wins = (flow) => flow.onDisk().history.map((entry) => [entry.vehicleId, entry.acquisitionType, entry.source]);
const stem = (flow, index = 0) => flow.get("vehicles")[index].stem;
// From the answer to the acquisition movie, and from its end to whatever the app shows next.
const untilMovie = (flow, nth = 1) => flow.passUntil(() => flow.movies.length === nth, 6000, "the acquisition movie");
const endMovie = async (flow) => { flow.movies.at(-1).end(); await flow.settle(); };
const nextQuestion = (flow) => flow.passUntil(flow.ready, 8000, "the next question");
const roundOver = (flow) => flow.passUntil(() => flow.state.phase === "result", 8000, "the end of the round");

// type, the vehicle one right answer before it, the vehicle after it, the movie, its place in the collection, and whether another vehicle comes next
const acquisitions = [
  { type:"vehicle_discovered", form:"vehicle", before:newVehicle(), after:metVehicle(0), stage:2, movie:0, collection:1, next:"same" },
  { type:"friendship_complete", form:"vehicle", before:metVehicle(4), after:friendVehicle(2), stage:2, movie:1, collection:1, next:"other" },
  { type:"robot", form:"robot", before:friendVehicle(2, 27), after:friendVehicle(3), stage:3, movie:2, collection:2, next:"other" },
  { type:"super_robot", form:"super_robot", before:friendVehicle(3, 47), after:friendVehicle(4), stage:4, movie:3, collection:3, next:"other" },
  { type:"super_robot_equipped", form:"super_robot_equipped", before:friendVehicle(4, 97), after:friendVehicle(5), stage:5, movie:4, collection:4, next:"other" },
  { type:"master_medal", form:"master_medal", before:friendVehicle(5, 197), after:medalVehicle(), stage:5, movie:5, collection:5, next:"other" }
];

test("each of the six acquisitions is won by one answer, and saved exactly once when the round is over", async () => {
  for (const { type, form, before, after, stage, movie, collection, next } of acquisitions) {
    await loadRewardFlow({ saved:garage(before) }, async (flow) => {
      const atStart = flow.onDisk();
      await flow.round({ questions:2 });
      flow.answer();
      assert.deepEqual(plain(flow.state.rewardProgress[0]), after, `${type}: won in the round`);
      await untilMovie(flow);
      assert.deepEqual([flow.movies[0].k, flow.movies[0].index], [movie, 0], `${type}: its own movie`);
      await endMovie(flow);
      await nextQuestion(flow);
      assert.equal(flow.state.current.vehicleIndex === 0 ? "same" : "other", next, `${type}: the vehicle of the next question`);
      // Until the round is over nothing of it is stored.
      assert.deepEqual(saves(flow), [], type);
      assert.deepEqual(flow.onDisk(), atStart, type);
      flow.answer();
      await roundOver(flow);
      const saved = flow.onDisk();
      const last = next === "same" ? { ...after, friendship:1 } : after;
      assert.deepEqual(saved.progress[0], last, `${type}: stored progress`);
      assert.equal(saved.collection[0], collection, `${type}: stored collection`);
      assert.equal(saved.history.length, 1, `${type}: one entry in the history`);
      const { vehicleId, acquisitionType, displayForm, displayStage, mode, source } = saved.history[0];
      assert.deepEqual({ vehicleId, acquisitionType, displayForm, displayStage, mode, source }, { vehicleId:stem(flow), acquisitionType:type, displayForm:form, displayStage:stage, mode:"normal", source:"normal" });
      assert.deepEqual([count(flow, "commitRewardProgressWithPoints"), count(flow, "setCollectionStages"), count(flow, "appendAcquisitionHistory")], [1, 1, 1], type);
      assert.equal(count(flow, "movie"), 1, `${type}: shown once`);
      assert.ok(saved.points > atStart.points, `${type}: the points grow with it`);
      // Other vehicles keep what they had (the one of the second question gains its 3 energy).
      saved.progress.forEach((entry, index) => { if (index !== 0) assert.deepEqual({ ...entry, energy:0 }, friendVehicle(3), `${type}: vehicle ${index}`); });
      assert.equal(saved.progress.slice(1).reduce((sum, entry) => sum + entry.energy, 0), next === "same" ? 0 : 3);
    });
  }
});

test("an acquisition is refused unless the vehicle has earned it, and cannot be won twice", async () => {
  const types = acquisitions.map((entry) => entry.type);
  const rewardStage = { vehicle_discovered:1, friendship_complete:1, robot:2, super_robot:3, super_robot_equipped:4, master_medal:5 };
  await loadRewardFlow({ saved:garage(newVehicle()) }, async (flow) => {
    const commit = (acquisitionType, stage = rewardStage[acquisitionType]) => plain(flow.get("commitAcquisition")({ vehicleIndex:0, acquisitionType, stage }));
    // Before each acquisition: what the child has, and the only one that may follow.
    const ladder = [[newVehicle(), "vehicle_discovered"], [metVehicle(5), "friendship_complete"], [friendVehicle(2, 30), "robot"], [friendVehicle(3, 50), "super_robot"], [friendVehicle(4, 100), "super_robot_equipped"], [friendVehicle(5, 200), "master_medal"]];
    for (const [before, allowed] of [...ladder, [metVehicle(4), null], [medalVehicle(), null]]) {
      for (const type of types) {
        flow.state.rewardProgress[0] = { ...before };
        flow.events.length = 0;
        // The stage has to be the one of the acquisition.
        assert.equal(commit(type, rewardStage[type] + 1), null, type);
        assert.deepEqual([plain(flow.state.rewardProgress[0]), flow.names()], [before, []]);
        const won = commit(type);
        if (type !== allowed) {
          assert.equal(won, null, `${type} with ${JSON.stringify(before)}`);
          assert.deepEqual([plain(flow.state.rewardProgress[0]), flow.names()], [before, []], "a refused acquisition changes and saves nothing");
          continue;
        }
        assert.deepEqual([won.stage, won.vehicleIndex, won.isNew], [rewardStage[type], 0, true]);
        assert.deepEqual(flow.names(), ["appendAcquisitionHistory", "commitRewardProgressWithPoints", "setCollectionStages"], "outside a round it is saved at once");
        const after = flow.onDisk();
        assert.equal(commit(type), null, `${type}: only once`);
        assert.deepEqual(flow.onDisk(), after);
      }
    }
    assert.deepEqual(wins(flow).map((entry) => entry[1]), types, "each type once in the history");
    assert.equal(commit("no_such_type", 1), null);
  });
});

test("showing a reward, or showing it again, never writes to the child's record", async () => {
  await loadRewardFlow({ saved:garage(friendVehicle(2, 27)) }, async (flow) => {
    const atStart = flow.onDisk();
    const reward = { stage:2, vehicleIndex:0, isNew:true, kind:"evolution" };
    // The list of the result screen holds each reward once.
    flow.get("addCompletedRewardToSession")(reward);
    flow.get("addCompletedRewardToSession")(reward);
    flow.get("addCompletedRewardToSession")({ ...reward, vehicleIndex:3, isNew:false });
    assert.deepEqual(plain(flow.state.sessionResultGets), [reward]);
    // The movie of a stored reward is played again from the collection.
    let closed = 0;
    void flow.get("showReward")({ ...reward, isNew:false, replay:true }, false, () => { closed += 1; });
    await untilMovie(flow);
    await endMovie(flow);
    await flow.pass(100);
    assert.equal(closed, 1);
    assert.deepEqual(saves(flow), []);
    assert.deepEqual(flow.onDisk(), atStart);
  });
});

test("a round that is left, reloaded or taken over by another child stores none of its rewards", async () => {
  const saved = garage(friendVehicle(2, 27));
  // The app is closed after the movie: opened again, the vehicle is where the last finished round left it.
  const texts = await loadRewardFlow({ saved }, async (flow) => {
    await flow.round({ questions:2 });
    flow.answer(); await untilMovie(flow); await endMovie(flow); await nextQuestion(flow);
    assert.equal(flow.state.rewardProgress[0].stage, 3);
    return flow.storedTexts();
  });
  await loadRewardFlow({ storage:texts }, async (flow) => {
    assert.deepEqual(plain(flow.state.rewardProgress[0]), saved[0]);
    assert.deepEqual(flow.onDisk().history, []);
    // Won again and finished this time: stored once.
    await flow.round({ questions:1 });
    flow.answer(); await untilMovie(flow); await endMovie(flow); await roundOver(flow);
    assert.deepEqual(wins(flow), [[stem(flow), "robot", "normal"]]);
    assert.deepEqual(flow.onDisk().progress[0], friendVehicle(3));
  });
  // Back to the quest list in the middle of the round.
  await loadRewardFlow({ saved }, async (flow) => {
    const atStart = flow.onDisk();
    await flow.round({ questions:2 });
    flow.answer(); await untilMovie(flow);
    flow.get("endToModeSelect")();
    await endMovie(flow); await flow.pass(6000);
    assert.deepEqual(plain(flow.state.rewardProgress[0]), saved[0], "the reward is taken back");
    assert.deepEqual(flow.onDisk(), atStart);
  });
  // The active child changes before the round is over: neither child gets the reward.
  await loadRewardFlow({ saved }, async (flow) => {
    const first = flow.store.getActiveProfileId(), atStart = flow.onDisk();
    await flow.round({ questions:1 });
    flow.answer(); await untilMovie(flow);
    const second = flow.store.createProfile("べつのこ").profileId;
    await endMovie(flow); await flow.pass(1000);
    assert.match(flow.errors.splice(0).join(), /Active profile changed during a round/);
    assert.notEqual(second, first);
    assert.deepEqual([flow.onDisk().progress, flow.onDisk().history], [null, []]);
    flow.store.setActiveProfile(first);
    assert.deepEqual(flow.onDisk(), atStart);
  });
});

test("when saving fails the finished round is kept, and a retry stores each reward once", async () => {
  const saved = garage(friendVehicle(2, 27));
  const finish = async (flow, failing) => {
    await flow.round({ questions:1 });
    flow.answer(); await untilMovie(flow);
    if (failing) flow.fail(failing);
    await endMovie(flow); await flow.pass(1000);
  };
  const complete = await loadRewardFlow({ saved }, async (flow) => { await finish(flow, null); await roundOver(flow); return flow.onDisk(); });
  assert.deepEqual([complete.progress[0], complete.collection[0], complete.history.length, complete.timeEnergy], [friendVehicle(3), 2, 1, 1]);
  const untimed = ({ history, ...rest }) => ({ ...rest, history:history.map(({ timestamp, ...entry }) => entry) });
  // The progress cannot be written: nothing else is written either.
  await loadRewardFlow({ saved }, async (flow) => {
    const atStart = flow.onDisk();
    await finish(flow, "commitRewardProgressWithPoints");
    assert.match(flow.errors.splice(0).join(), /storage unavailable/);
    assert.deepEqual(flow.onDisk(), atStart, "no history or time energy without the progress it belongs to");
    assert.equal(flow.state.phase, "result", "MQ-174: the child still gets the result");
    flow.heal();
    flow.get("endToModeSelect")();
    assert.deepEqual(untimed(flow.onDisk()), untimed(complete));
  });
  // The last write fails after the progress and the history are stored: the retry doubles nothing.
  await loadRewardFlow({ saved }, async (flow) => {
    await finish(flow, "creditTimeEnergy");
    assert.match(flow.errors.splice(0).join(), /storage unavailable/);
    assert.deepEqual([flow.onDisk().progress[0], flow.onDisk().history.length, flow.onDisk().timeEnergy], [friendVehicle(3), 1, 0]);
    flow.heal();
    flow.get("endToModeSelect")();
    assert.deepEqual(untimed(flow.onDisk()), untimed(complete));
    flow.get("commitRoundTransaction")();
    flow.get("endToModeSelect")();
    assert.deepEqual(untimed(flow.onDisk()), untimed(complete), "a committed round is not committed again");
  });
  // Only the history cannot be written: the reward itself is still stored.
  await loadRewardFlow({ saved }, async (flow) => {
    await finish(flow, "appendAcquisitionHistory");
    assert.match(flow.errors.splice(0).join(), /Acquisition history save failed/);
    assert.deepEqual(flow.onDisk(), { ...complete, history:[] });
  });
  // The progress and the collection are stored before the history that tells of them.
  await loadRewardFlow({ saved }, async (flow) => {
    await finish(flow, null);
    assert.deepEqual(saves(flow), ["commitRewardProgressWithPoints", "setCollectionStages", "setRecentVehicles", "appendAcquisitionHistory", "creditTimeEnergy"]);
  });
});

test("energy from an answer and energy from a time bonus lead to the same evolution", async () => {
  for (const { type, before, after } of acquisitions.slice(2)) {
    await loadRewardFlow({ saved:garage({ ...before, energy:before.energy + 2 }), entries:["finishDeferredTimeBonusProgress"] }, async (flow) => {
      const finish = flow.get("finishDeferredTimeBonusProgress");
      const { reward, energyVisual } = plain(finish({ vehicleIndex:0, timeBonus:{ amount:1 } }));
      assert.deepEqual([reward.vehicleIndex, reward.kind, reward.isNew], [0, "evolution", true], type);
      assert.deepEqual([energyVisual.energy, energyVisual.required, energyVisual.freezeEvolution], [before.energy + 3, before.energy + 3, true], "the gauge is shown full");
      assert.deepEqual(flow.onDisk().progress[0], after);
      assert.deepEqual(wins(flow), [[stem(flow), type, "time_bonus"]]);
      assert.equal(finish({ vehicleIndex:3, timeBonus:{ amount:1 } }).reward, null, "a gauge that is not full wins nothing");
      assert.deepEqual([flow.onDisk().progress[3].energy, flow.onDisk().history.length], [1, 1]);
    });
  }
});

// What the child sees of the vehicle's gauge on the play screen.
const gauge = (flow) => ({ energy:flow.el("energy-progress").hidden ? null : `${flow.el("energy-current").textContent}/${flow.el("energy-required").textContent}`,
  hearts:flow.el("friendship-progress").hidden ? null : flow.el("friendship-hearts").querySelectorAll(".is-filled").length, medal:!flow.el("play-master-medal").hidden });
const sparkling = (flow, id) => flow.el(id).classList.contains("is-gauge-full");

test("after an evolution the old full gauge stays, without the new medal, until the next question", async () => {
  for (const [before, full] of [[friendVehicle(2, 27), "30/30"], [friendVehicle(5, 197), "200/200"]]) {
    await loadRewardFlow({ saved:garage(before) }, async (flow) => {
      await flow.round({ questions:2 });
      assert.deepEqual(gauge(flow), { energy:full.replace(/^\d+/, String(before.energy)), hearts:null, medal:false });
      flow.answer();
      const kept = { energy:full, hearts:null, medal:false };
      await untilMovie(flow);
      assert.deepEqual(gauge(flow), kept, "when the movie begins");
      await endMovie(flow);
      assert.deepEqual(gauge(flow), kept, "when the movie is over");
      await flow.passWhile(() => flow.state.current.vehicleIndex === 0, 8000, "the finished vehicle", () => assert.deepEqual(gauge(flow), kept));
      await nextQuestion(flow);
      assert.deepEqual(gauge(flow), { energy:"0/50", hearts:null, medal:false }, "the next vehicle's own gauge");
      // The vehicle itself now shows what it has become.
      flow.get("renderVehicleProgressUi")(0, { immediate:true });
      assert.deepEqual(gauge(flow), before.stage === 5 ? { energy:"0/500", hearts:null, medal:true } : { energy:"0/50", hearts:null, medal:false });
    });
  }
});

test("stage five caption is hidden even with shared flex styling", () => {
  const css = fs.readFileSync(path.resolve(__dirname, "../dist/styles.css"),"utf8");
  assert.match(css,/#reward-stage\[data-stage="5"\] #reward-vehicle-meta \{ display:none !important; \}/);
});

test("MQ-123 five hearts and the full gauge stay until the next question", async () => {
  for (const mode of ["normal", "numbercards"]) {
    for (const [before, seen] of [[metVehicle(4), { energy:null, hearts:5, medal:false }], [friendVehicle(2, 27), { energy:"30/30", hearts:null, medal:false }]]) {
      await loadRewardFlow({ saved:garage(before) }, async (flow) => {
        await flow.round({ mode, questions:2 });
        flow.answer();
        const filled = () => JSON.stringify(gauge(flow)) === JSON.stringify(seen);
        await flow.passUntil(filled, 2500, `${mode}: the filled gauge`);
        const stays = () => assert.deepEqual(gauge(flow), seen, mode);
        await flow.passWhile(() => flow.movies.length === 0, 6000, "the sparkling gauge", stays);
        await endMovie(flow);
        await flow.passWhile(() => flow.state.current.vehicleIndex === 0, 8000, "the finished vehicle", stays);
        await nextQuestion(flow);
        assert.deepEqual(gauge(flow), { energy:"0/50", hearts:null, medal:false });
      });
    }
  }
});

test("MQ-130 a full gauge sparkles 1.5s, then the last picture leads straight to the next vehicle", async () => {
  for (const mode of ["normal", "numbercards"]) {
    for (const [before, id] of [[metVehicle(4), "friendship-progress"], [friendVehicle(2, 27), "energy-progress"]]) {
      // held … how long the page stands still just before the sparkle (a slow device)
      for (const held of [0, 900]) {
        await loadRewardFlow({ saved:garage(before) }, async (flow) => {
          const label = `${mode} ${id} held ${held}`;
          await flow.round({ mode, questions:2 });
          flow.answer();
          if (held) { await flow.pass(1200); assert.equal(sparkling(flow, id), false, label); flow.clock.now += held; }
          await flow.passUntil(() => sparkling(flow, id), 3000, `${label}: the sparkle`);
          const since = flow.clock.now;
          if (id === "energy-progress") assert.equal(gauge(flow).energy, "30/30", "it sparkles once its last units are painted");
          await untilMovie(flow);
          const seen = flow.movies[0].at - since;
          assert.ok(seen >= 1480 && seen <= 1560, `${label}: the movie begins ${seen} ms after the sparkle`);
          // The last picture of the movie covers the play screen until the next question replaces it.
          await endMovie(flow);
          const curtain = flow.el("reward-curtain");
          assert.deepEqual([curtain.children.length, curtain.firstElementChild.tagName], [1, "CANVAS"]);
          let peeled = false;
          await flow.passWhile(() => flow.state.rewardCurtain, 8000, `${label}: the last picture`, () => {
            assert.ok(flow.document.getElementById("reward-curtain"), label);
            peeled ||= flow.document.querySelectorAll(".is-page-peeling-in").length > 0;
          });
          assert.equal(peeled, false, "no page turn behind the picture");
          assert.deepEqual([flow.document.getElementById("reward-curtain") === null, flow.active()], [true, ["play-screen"]]);
          assert.notEqual(flow.state.current.vehicleIndex, 0);
          await nextQuestion(flow);
          assert.equal(sparkling(flow, id), false, "the next vehicle's gauge does not sparkle");
        });
      }
    }
  }
});

// The movie script itself, on a stand-in canvas that lists what is drawn.
async function playMovie(k) {
  const drawn = [];
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, { get:(target, key) => key in target ? target[key] : (...args) => {
    drawn.push([key, ...args.filter((arg) => typeof arg === "number")]);
    return /Gradient$/.test(String(key)) ? gradient : undefined;
  }, set:(target, key, value) => { target[key] = value; return true; } });
  let now = 0, painter = null, kept = 0, ended = false;
  const timers = [];
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, "../dist/scripts/acquisition-movie.js"), "utf8"), {
    window, console, performance:{ now:() => now }, fetch:() => new Promise(() => {}),
    document:{ createElement:() => ({ style:{}, setAttribute() {}, remove() {}, getContext:() => context }), body:{ append() {} } },
    Image:class { async decode() {} },
    setTimeout:(callback, ms) => { timers.push({ callback, ms }); return timers.length; }, clearTimeout() {},
    requestAnimationFrame:(callback) => { painter = callback; return 1; }, cancelAnimationFrame() { painter = null; }
  });
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const done = window.AcquisitionMovie.play({ k, paths:Array(12).fill("picture"), name:"パトカー", rarity:null, index:0, context:() => ({ state:"suspended" }), decode() {}, current:() => true, retainFrame() { kept += 1; } }).then(() => { ended = true; });
  await settle();
  // The movie waits a moment for its sound; it does not arrive here.
  timers.find((timer) => timer.ms === 1200).callback();
  await settle();
  const length = timers.at(-1).ms;
  // Draws one frame at that time; null when the movie no longer asks for one.
  const frame = (ms) => { now = ms; if (!painter) return null; drawn.length = 0; const paint = painter; painter = null; paint(); return JSON.stringify(drawn); };
  // The falling pieces of paper in the frame just drawn: 10 wide, and as high as each happens to be turned.
  const confetti = () => JSON.stringify(drawn.filter(([name, x, y, width]) => name === "fillRect" && x === -5 && y === -8 && width === 10));
  return { length, frame, confetti, finish:async () => { timers.at(-1).callback(); await done; return { ended, kept }; } };
}
test("MQ-122 only the medal movie keeps drawing through its final still", async () => {
  for (let k = 0; k <= 5; k += 1) {
    const movie = await playMovie(k);
    assert.ok(movie.frame(500) !== movie.frame(1000), `movie ${k} moves`);
    // The last 1.5 seconds are a still picture.
    const paper = [];
    const [first, second, third] = [1400, 700, 50].map((left) => { const picture = movie.frame(movie.length - left); paper.push(movie.confetti()); return picture; });
    if (k === 5) {
      assert.ok(first && second && third, "the medal movie is drawn to its end");
      assert.ok(paper.every((pieces) => JSON.parse(pieces).length > 50));
      assert.equal(new Set(paper).size, 3, "its confetti keeps falling");
    } else assert.deepEqual([first !== null, second, third], [true, null, null], `movie ${k} rests`);
    assert.deepEqual(await movie.finish(), { ended:true, kept:1 });
  }
});
