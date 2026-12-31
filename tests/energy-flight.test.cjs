const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadRewardFlow, metVehicle, friendVehicle, medalVehicle, plain } = require("./reward-flow-helper.cjs");
// Kept as text: CSS. Nothing applies it outside a browser.
const css = fs.readFileSync(path.join(__dirname, "../dist/styles.css"), "utf8");

// MQ-155 (step 6): the sparkles that fly from a right answer to the vehicle,
// the hearts and the hourglass are checked by answering a real question
// (tests/reward-flow-helper.cjs). The stand-in browser keeps every animation
// it is asked for (flow.flights) and never ends one by itself, so the app's own
// time limit has to bring each flight to its end.
const has = (name) => (element) => element.classList.contains(name);
const colour = (flight) => ["pink", "blue"].find((name) => has(name)(flight.element)) || (has("is-heart")(flight.element) ? "heart" : flight.element.className);
const flown = (flow) => flow.flights.filter((flight) => has("progress-gain-fly")(flight.element));
// The count beside the hourglass; "" while there is none.
const hourglass = (flow) => flow.el("play-time-hourglass").querySelector(".time-energy-count").textContent;
const absorbed = (flow, id) => flow.el(id).classList.contains("play-energy-absorbed");
const saves = (flow) => flow.names().filter((name) => /Reward|Energy|Acquisition|Collection/.test(name));
// A fixed picture of the play screen at full size, so that distances on the page and on the stage are the same.
const layout = (flow) => {
  flow.place("play-stage", { width:flow.get("stageCanvasWidth"), height:1050 });
  flow.place((element) => has("question-answer-card")(element) || has("answer-mark")(element), { left:900, top:100, width:300, height:200 });
  flow.place("answer-character", { left:200, top:300, width:400, height:500 });
  flow.place("friendship-progress", { left:20, top:140, width:100, height:300 });
  flow.place("play-time-hourglass", { left:30, top:10, width:80, height:60 });
  flow.place(has("play-egg"), { left:600, top:700, width:100, height:120 });
};
// Where a flight ends: where it was put plus its last movement.
const landing = ({ element, frames }) => {
  const [, x, y] = /translate\(([-\d.e]+)px,\s*([-\d.e]+)px\)/.exec(frames.at(-1).transform);
  return [Math.round(parseFloat(element.style.left) + Number(x)), Math.round(parseFloat(element.style.top) + Number(y))];
};

test("WS2 reward qualification credits pink once, before visual arrival", async () => {
  await loadRewardFlow({ saved:{ 0:friendVehicle(2) } }, async (flow) => {
    const pending = () => flow.get("roundTransaction")?.timeEnergyAmount;
    const nextIs = (index) => flow.passUntil(() => flow.state.initialIndex === index && flow.ready(), 6000, `question ${index + 1}`);
    await flow.round({ questions:3 });
    flow.answer();
    // Won with the answer; the hourglass shows it when the pink sparkles get there.
    assert.deepEqual([pending(), hourglass(flow)], [1, ""]);
    await flow.pass(1600);
    assert.deepEqual([pending(), hourglass(flow), absorbed(flow, "play-time-hourglass")], [1, "", false]);
    await flow.pass(200);
    assert.deepEqual([pending(), hourglass(flow), absorbed(flow, "play-time-hourglass")], [1, "1", true]);
    await nextIs(1);
    flow.answer();
    assert.deepEqual([pending(), hourglass(flow)], [2, "1"]);
    await nextIs(2);
    assert.deepEqual([pending(), hourglass(flow)], [2, "2"]);
    // A slow answer earns blue energy only.
    await flow.pass(21000);
    const before = flown(flow).length;
    flow.answer();
    assert.equal(pending(), 2);
    assert.deepEqual([saves(flow), flow.onDisk().timeEnergy], [[], 0], "no flight writes anything");
    await flow.passUntil(() => flow.state.phase === "result", 6000, "the end of the round");
    assert.deepEqual(flown(flow).slice(before).map(colour), ["blue"]);
    assert.deepEqual([flow.onDisk().timeEnergy, flow.onDisk().progress[0].energy], [2, 9]);
    assert.equal(flow.names().filter((name) => name === "creditTimeEnergy").length, 1);
  });
});

test("WS2 reward sparkles share heart flight, with separate destinations and colors", async () => {
  // What flies where after one quick right answer.
  const flights = (vehicle) => loadRewardFlow({ saved:{ 0:vehicle } }, async (flow) => {
    layout(flow);
    await flow.round({ questions:2 });
    flow.answer();
    await flow.pass(1000);
    return flown(flow).map((flight) => ({ colour:colour(flight), to:landing(flight), sparkles:flight.element.querySelectorAll(".progress-gain-sparkle-trail i").length, on:flight.element.parentElement.id,
      only:has("reward-sparkle-only")(flight.element), path:flight.frames.length, ends:[flight.frames[0].opacity, flight.frames.at(-1).opacity], hidden:flight.element.getAttribute("aria-hidden") }));
  });
  const same = { sparkles:60, on:"play-stage", path:33, ends:[1, 0], hidden:"true" };
  // A vehicle takes the energy in its middle, a robot higher up, an egg in its own middle; the hourglass takes the pink.
  const pink = { ...same, colour:"pink", only:true, to:[70, 40] };
  assert.deepEqual(await flights(friendVehicle(2)), [{ ...same, colour:"blue", only:true, to:[400, 550] }, pink]);
  assert.deepEqual(await flights(friendVehicle(3)), [{ ...same, colour:"blue", only:true, to:[400, 480] }, pink]);
  assert.deepEqual(await flights({ ...medalVehicle(), egg:true }), [{ ...same, colour:"blue", only:true, to:[650, 760] }, pink]);
  // The heart flies the same way, to the hearts; it shows its ♥ and brings no pink.
  assert.deepEqual(await flights(metVehicle(1)), [{ ...same, colour:"heart", only:false, to:[70, 290] }]);
  assert.match(css, /\.progress-gain-fly\.reward-sparkle-only\.pink \.progress-gain-sparkle-trail i/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});

test("WS2 visual flight guards stale callbacks and next question has bounded timing", async () => {
  // How long after a right answer the next question takes over.
  const waits = (vehicle, thinking) => loadRewardFlow({ saved:{ 0:vehicle } }, async (flow) => {
    await flow.round({ questions:2 });
    await flow.pass(thinking);
    const since = flow.clock.now, question = flow.state.current;
    flow.answer();
    let seen = null;
    await flow.passUntil(() => { if (flow.state.current !== question) return true; seen = [flow.el("energy-current").textContent, hourglass(flow)]; return false; }, 3000, "the next question");
    assert.deepEqual(seen, ["3", thinking ? "" : "1"], "every flight has landed before the next question");
    return flow.clock.now - since;
  });
  // No animation ever reports its end here, and still the round goes on in time.
  const near = (actual, expected) => assert.ok(actual >= expected && actual <= expected + 60, `${actual} ms instead of ${expected}`);
  near(await waits(friendVehicle(2), 0), 1890);
  near(await waits(friendVehicle(2), 21000), 1440);

  // The child leaves, or the question changes, while sparkles are under way: they vanish and touch nothing.
  const leaveAfter = (ms, leave) => loadRewardFlow({ saved:{ 0:friendVehicle(2) } }, async (flow) => {
    await flow.round({ questions:2 });
    flow.answer();
    await flow.pass(ms);
    const energy = flow.el("energy-current").textContent;
    leave(flow);
    const begun = flown(flow).length;
    flown(flow).forEach((flight) => flight.finish());
    await flow.pass(400);
    assert.deepEqual([absorbed(flow, "answer-character"), absorbed(flow, "play-time-hourglass"), flow.el("energy-current").textContent, flow.document.querySelectorAll(".reward-sparkle-only").length], [false, false, energy, 0]);
    await flow.pass(1500);
    assert.equal(flown(flow).length, begun, "nothing sets off afterwards");
    return flown(flow).map(colour);
  });
  const leaving = [(flow) => flow.get("endToModeSelect")(), (flow) => { flow.state.current = { ...flow.state.questions[1] }; }, (flow) => { flow.el("play-screen").classList.remove("active"); }];
  for (const leave of leaving) {
    assert.deepEqual(await leaveAfter(60, leave), [], "before the blue sparkles set off");
    assert.deepEqual(await leaveAfter(500, leave), ["blue"]);
    assert.deepEqual(await leaveAfter(1000, leave), ["blue", "pink"]);
  }
  // A flight that ends, and then runs into the time limit as well, arrives once; so does one that ends after the limit.
  await loadRewardFlow({ saved:{ 0:friendVehicle(2) } }, async (flow) => {
    await flow.round({ questions:2 });
    flow.answer();
    await flow.pass(500);
    flown(flow)[0].finish();
    await flow.settle();
    assert.equal(absorbed(flow, "answer-character"), true);
    await flow.pass(420);
    assert.equal(absorbed(flow, "answer-character"), false);
    await flow.pass(700);
    assert.equal(absorbed(flow, "answer-character"), false);
  });
  await loadRewardFlow({ saved:{ 0:friendVehicle(2) } }, async (flow) => {
    await flow.round({ questions:2 });
    const question = flow.state.current;
    flow.answer();
    await flow.pass(1440);
    assert.equal(absorbed(flow, "answer-character"), true);
    await flow.pass(390);
    assert.equal(absorbed(flow, "answer-character"), false);
    flown(flow)[0].finish();
    await flow.settle();
    assert.ok(flow.state.current === question, "still the same question");
    assert.equal(absorbed(flow, "answer-character"), false);
  });
});

test("MQ-2: the time charge schedules one sound and one gain per impact at all five rates", async () => {
  const source = fs.readFileSync("dist/scripts/charge.js", "utf8");
  const noop = () => {};
  const ctx = new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},
    {get:(obj,key)=>obj[key] ?? noop});
  function gradient() { return {addColorStop:noop}; }
  const element = () => ({
    clientWidth:1024, clientHeight:665, style:{}, dataset:{}, isConnected:true,
    append:noop, remove:noop, getContext:()=>ctx,
    get firstElementChild(){return element();}, get lastElementChild(){return element();}
  });
  const window = {addEventListener:noop,removeEventListener:noop};
  let frame;
  require("node:vm").runInNewContext(source,{
    window, document:{createElement:element, getElementById:element},
    Image:class { async decode(){} }, performance:{now:()=>0},
    setTimeout, clearTimeout, matchMedia:()=>({matches:false}),
    requestAnimationFrame:fn=>{frame=fn;}
  });
  for (const amount of [3,22,100]) {
    const sounds=[], gains=[], count={};
    const param={setValueAtTime:noop,linearRampToValueAtTime:noop,exponentialRampToValueAtTime:noop};
    const audio={
      currentTime:0,
      createGain:()=>({connect:noop,disconnect:noop,gain:param}),
      createOscillator:()=>({frequency:param,connect:v=>v,start:t=>sounds.push(t),stop:noop})
    };
    frame=null;
    const done=window.MQCharge({kind:"time",amount,label:String(amount),artHeight:.435,
      holder:element(),clock:{querySelector:()=>count},paint:n=>gains.push(n),
      getAudio:()=>audio,stageScaleFor:()=>.63});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(gains[0],0);
    assert.equal(sounds.length,amount+3); // Three additional completion tones.
    let impact=.56;
    for(let n=1;n<=amount;n++){
      if(n>1) impact+=1/(n<=5?5:n<=20?10:n<=40?18:n<=70?30:50);
      assert.ok(Math.abs(sounds[n-1]-impact)<1e-6);
      frame(impact*1000-1);
      assert.equal(gains.at(-1),n-1);
      frame(impact*1000);
      assert.equal(gains.at(-1),n);
      assert.equal(Number(count.textContent),amount-n);
    }
    frame((impact+.64+1.499)*1000);
    assert.equal(gains.at(-1),amount);
    frame((impact+.64+1.501)*1000);
    await done;
  }
});

test("MQ-140: only the large forms move, and a broken medal never stops the charge", async () => {
  const source = fs.readFileSync("dist/scripts/charge.js", "utf8");
  async function lastFrame(options) {
    const noop = () => {}, drawn = [];
    const ctx = new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,drawImage:(...a)=>drawn.push(a.slice(1))},
      {get:(obj,key)=>obj[key] ?? noop});
    function gradient() { return {addColorStop:noop}; }
    const element = () => ({
      clientWidth:1024, clientHeight:665, style:{}, dataset:{}, isConnected:true,
      append:noop, remove:noop, getContext:()=>ctx,
      get firstElementChild(){return element();}, get lastElementChild(){return element();}
    });
    const window = {addEventListener:noop,removeEventListener:noop};
    let frame;
    require("node:vm").runInNewContext(source,{
      window, document:{createElement:element, getElementById:element},
      Image:class { async decode(){ if(this.src==="broken") throw Error("missing"); } }, performance:{now:()=>0},
      setTimeout, clearTimeout, matchMedia:()=>({matches:true}),
      requestAnimationFrame:fn=>{frame=fn;}
    });
    const done=window.MQCharge({kind:"quest",amount:10,label:"10",art:"art",holder:element(),
      clock:{querySelector:()=>({})},paint:noop,stageScaleFor:()=>1,...options});
    await new Promise(resolve=>setImmediate(resolve));
    drawn.length=0;
    frame(0); frame(1600);
    await done;
    return drawn;
  }
  const near = (actual, expected) => actual.forEach((n,i)=>assert.ok(Math.abs(n-expected[i])<1e-6,actual+" / "+expected));
  const small=(await lastFrame({artHeight:.43}))[0];
  near(small,[582-285.95/2,348-285.95/2,285.95,285.95]);
  const large={size:.74,foot:.932}, side=665*.74;
  near((await lastFrame({large}))[0],[582-side/2,618-side*.932,side,side]);
  const withMedal=await lastFrame({large,medalPath:"medal"});
  assert.ok(withMedal[0][2]>side,"the medal is drawn first, wider than the robot");
  near(withMedal[1],[582-side/2,618-side*.932,side,side]);
  near((await lastFrame({large,medalPath:"broken"}))[0],[582-side/2,618-side*.932,side,side]);
  // What app.js asks the charge scene to draw for each form of the vehicle.
  await loadRewardFlow({ entries:["showChargeScene"] }, async (flow) => {
    const asked = async (progress, { egg = false } = {}) => {
      let options = null;
      flow.window.MQCharge = async (given) => { options = given; };
      flow.state.rewardProgress[0] = progress;
      const card = flow.document.createElement("button");
      card.innerHTML = '<img class="card-vehicle" src="vehicle">' + (egg ? '<img class="card-egg" src="egg">' : "");
      await flow.get("showChargeScene")(card, 0, { friendship:1, energy:5 }, "quest");
      return { artHeight:options.artHeight, large:plain(options.large), medal:options.medalPath === flow.get("masterMedalArtworkPath")(0) ? true : options.medalPath };
    };
    const eye = flow.get("equippedSuperRobotEyeScale");
    assert.deepEqual(await asked(friendVehicle(2)), { artHeight:.435, large:null, medal:null });
    assert.deepEqual(await asked(friendVehicle(3)), { artHeight:.41, large:null, medal:null });
    const { large:plainRobot, medal } = await asked(friendVehicle(4));
    assert.deepEqual([plainRobot, medal], [{ size:.74, foot:.932 }, null]);
    // The equipped picture is drawn larger by exactly what its robot is smaller in it.
    // (artHeight counts only for the small forms.)
    const largeForm = async (progress) => { const { large, medal } = await asked(progress); return { large, medal }; };
    assert.deepEqual(await largeForm(friendVehicle(5)), { large:{ size:.74 * eye, foot:.927 }, medal:null });
    assert.deepEqual(await largeForm(medalVehicle()), { large:{ size:.74 * eye, foot:.927 }, medal:true });
    const egg = { ...medalVehicle(20), egg:true };
    assert.deepEqual(await asked(egg, { egg:true }), { artHeight:.43, large:null, medal:null });
    const fused = { ...medalVehicle(200), egg:true, hatched:true, fusionEnergy:300, beastEnergy:0 };
    assert.deepEqual(await largeForm(fused), { large:{ size:.76, foot:.937 }, medal:null });
  });
});

test("MQ-42 pink flight overlaps blue and uses independent faster timing", async () => {
  await loadRewardFlow({ saved:{ 0:friendVehicle(2) } }, async (flow) => {
    await flow.round({ questions:2 });
    const since = flow.clock.now;
    flow.answer();
    await flow.pass(1700);
    const [blue, pink, ...more] = flown(flow);
    assert.deepEqual([colour(blue), colour(pink), more.length], ["blue", "pink", 0]);
    const near = (actual, expected) => assert.ok(actual >= expected && actual <= expected + 40, `${actual} ms instead of ${expected}`);
    near(blue.at - since, 100);
    near(pink.at - since, 800);
    assert.deepEqual([blue.options.duration, pink.options.duration], [1180, 850]);
    assert.ok(pink.at < blue.at + blue.options.duration, "the pink sets off while the blue is still flying");
  });
});
