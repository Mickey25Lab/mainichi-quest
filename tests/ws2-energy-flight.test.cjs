const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const app = fs.readFileSync("dist/app.js","utf8");
const css = fs.readFileSync("dist/styles.css","utf8");
const flight = app.slice(app.indexOf("function playProgressGainAnimation("), app.indexOf("function characterAbsorptionY("));
const wrapper = app.slice(app.indexOf("function playEnergyOrbFlight("), app.indexOf("function showTimeBonusFastLabel("));
const judge = app.slice(app.indexOf("function judge(answer)"), app.indexOf("function showReward("));

test("WS2 reward qualification credits pink once, before visual arrival", () => {
  assert.match(app, /if \(timeBonus && roundTransaction\) \{ roundTransaction\.timeEnergyAmount \+= timeBonus\.amount; pinkGain = timeBonus\.amount; \}/);
  assert.match(judge, /if \(progression\.pinkGain\) \{[\s\S]*?window\.setTimeout\(/);
  assert.match(judge, /playEnergyOrbFlight\("pink", \(\) => updateTimeEnergyHourglass\(0, true\)\)/);
  assert.doesNotMatch(flight + wrapper, /creditTimeEnergy|commitTimeEnergy|applyEnergyGain|saveCollectionProgress/);
});

test("WS2 reward sparkles share heart flight, with separate destinations and colors", () => {
  assert.match(flight, /kind === "friendship" \? \$\("friendship-progress"\)/);
  assert.match(flight, /kind === "time-bonus" \? ensureTimeEnergyHourglass\(\) : \$\("answer-character"\)/);
  assert.match(wrapper, /playProgressGainAnimation\(/);
  assert.match(wrapper, /sparkleOnly: true/);
  assert.match(flight, /index < 60/);
  assert.match(judge, /playEnergyOrbFlight\("blue"/);
  assert.match(css, /\.progress-gain-fly\.reward-sparkle-only\.pink \.progress-gain-sparkle-trail i/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});

test("WS2 visual flight guards stale callbacks and next question has bounded timing", () => {
  assert.ok(flight.length > 0 && wrapper.length > 0);
  assert.doesNotMatch(flight + wrapper, /await |finishInitialQuestion\(|advance\(/);
  assert.match(flight, /visualRun !== state\.runId/);
  assert.match(flight, /visualQuestion !== state\.current/);
  assert.match(flight, /fallbackTimer = window\.setTimeout\(arrive, flightDurationMs \+ 120\)/);
  assert.match(judge, /window\.setTimeout\(next, correct \? Math\.max\(/);
  assert.match(judge, /Math\.max\(rewardSparkleDelayMs \+ progressGainTotalDurationMs, pinkFlightDelayMs \+ pinkFlightDurationMs\)/);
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
  const scene=app.slice(app.indexOf("async function showChargeScene("),app.indexOf("async function animateSelectedVehicleCharge("));
  assert.match(scene,/const large = egg \? null : isFused\(progress\)/);
  assert.match(scene,/form === 5 \? \{ size:\.74 \* equippedSuperRobotEyeScale/);
  assert.match(scene,/medalPath: progress\.masterMedal && !egg && !isFused\(progress\)/);
});

test("MQ-42 pink flight overlaps blue and uses independent faster timing", () => {
  const n = name => Number(app.match(new RegExp("const " + name + " = (\\d+);"))[1]);
  assert.ok(n("pinkFlightDelayMs") < n("rewardSparkleDelayMs") + n("progressGainAnimationDurationMs"));
  assert.equal(n("pinkFlightDelayMs"), 800);
  assert.equal(n("pinkFlightDurationMs"), 850);
  assert.ok(n("pinkFlightDurationMs") < n("progressGainAnimationDurationMs"));
  assert.match(wrapper, /flightDurationMs: kind === "pink" \? pinkFlightDurationMs : progressGainAnimationDurationMs/);
  assert.match(flight, /duration: flightDurationMs/);
});
