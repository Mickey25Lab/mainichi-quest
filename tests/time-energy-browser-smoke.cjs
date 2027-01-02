const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../dist");
const browserExecutable = process.platform === "win32" ? "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe" : undefined;
let server, baseUrl;

test.before(async () => {
  server = http.createServer((request, response) => {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const relative = pathname === "/" ? "index.html" : pathname.replace(/^\//, "");
    const filename = path.resolve(root, relative);
    if (!filename.startsWith(root) || !fs.existsSync(filename) || fs.statSync(filename).isDirectory()) {
      response.writeHead(404); response.end("not found"); return;
    }
    const types = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".png":"image/png", ".webp":"image/webp", ".svg":"image/svg+xml", ".mp3":"audio/mpeg", ".wav":"audio/wav" };
    response.setHeader("content-type", types[path.extname(filename)] || "application/octet-stream");
    fs.createReadStream(filename).pipe(response);
  });
  await new Promise((resolve) => server.listen(0,"127.0.0.1",resolve));
  baseUrl = "http://127.0.0.1:" + server.address().port;
});
test.after(() => new Promise(resolve => server.close(resolve)));

async function setupQa(page) {
  await page.goto(baseUrl);
  await page.locator("#profile-setup-overlay").waitFor({state:"visible"});
  await page.locator("#profile-setup-name").fill("タイムQA");
  await page.locator("#profile-setup-form button[type=submit]").click();
  await page.locator("#profile-setup-overlay").waitFor({state:"hidden"});
  await page.locator("#admin-settings-button").click();
  for (const digit of "3710") await page.locator('[data-admin-pin-digit="'+digit+'"]').click();
  await page.locator("#admin-panel-overlay").waitFor({state:"visible"});
  assert.equal(await page.getByRole("button",{name:/QA：タイムボーナス/}).isVisible(),false);
  await page.locator("#admin-qa-toggle").click();
  await page.getByRole("button",{name:/QA：タイムボーナス/}).waitFor();
}
function readTimeEnergy(page) {
  return page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getTimeEnergy());
}

test("QA pink time energy selects one garage vehicle and survives reload", {timeout:90000}, async (t) => {
  const browser = await chromium.launch({headless:true,...(browserExecutable?{executablePath:browserExecutable}:{})});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1400,height:1050}});
  await setupQa(page);
  await page.getByRole("button",{name:/QA：タイムボーナス/}).click();
  await page.locator("#collection-grid .collection-card:not([disabled])").first().waitFor();
  assert.ok((await page.locator("#collection-header-title").innerText()).includes("タイムボーナス +8"));
  assert.equal(await page.locator(".collection-stage > .collection-time-panel:not(.collection-capsule-time)").isVisible(), true);
  const initial = await readTimeEnergy(page);
  assert.equal(initial.balance,8);
  assert.equal(initial.allocation.amount,8);
  const remaining = Number(await page.locator("#collection-seconds").textContent());
  assert.ok(remaining > 0 && remaining <= 30);
  await page.locator("#collection-grid .collection-card:not([disabled])").first().click();
  await page.locator("#phonics-grow-confirm").waitFor({state:"visible"});
  await page.locator("#phonics-grow-accept").click();
  await page.waitForFunction(() => {
    const state = window.MQProfileStorage.createProfileStorage(localStorage).getTimeEnergy();
    return state.balance === 0 && state.allocation === null;
  });
  const done = await readTimeEnergy(page);
  assert.equal(done.completed.filter(e => e.id === initial.allocation.id).length,1);
  await page.reload();
  assert.equal((await readTimeEnergy(page)).balance,0);
  assert.equal((await readTimeEnergy(page)).completed.filter(e => e.id === initial.allocation.id).length,1);
});

test("expired QA deadline scans one persistently locked candidate after reload", {timeout:90000}, async (t) => {
  const browser = await chromium.launch({headless:true,...(browserExecutable?{executablePath:browserExecutable}:{})});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1400,height:1050}});
  await setupQa(page);
  await page.getByRole("button",{name:/QA：タイムボーナス/}).click();
  await page.locator("#collection-grid .collection-card:not([disabled])").first().waitFor();
  const original = await readTimeEnergy(page);
  await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    const qa = store.getActiveQaState();
    qa.timeEnergy.allocation.deadline = Date.now() - 1000;
    store.setActiveQaState(qa);
  });
  await page.reload();
  await page.waitForFunction(() => {
    const saved = window.MQProfileStorage.createProfileStorage(localStorage).getTimeEnergy();
    return saved.balance === 0 && saved.allocation === null;
  },null,{timeout:35000});
  const done = await readTimeEnergy(page);
  assert.equal(done.completed.filter(e => e.id === original.allocation.id).length,1);
  assert.ok(Number.isInteger(done.completed.find(e => e.id === original.allocation.id).vehicleIndex));
});

test("time-energy storage and allocation APIs are available in the loaded browser", {timeout:90000}, async (t) => {
  const browser = await chromium.launch({headless:true,...(browserExecutable?{executablePath:browserExecutable}:{})});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1400,height:1050}});
  await setupQa(page);
  await Promise.all([page.waitForEvent("load"), page.locator('[data-qa-scenario="normal"]').click()]);
  // Interface smoke only. This is not an actual learning-round-to-allocation E2E test.
  const wiring = await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    return {balance:store.getTimeEnergy().balance, hasCredit:typeof store.creditTimeEnergy === "function",
      hasAllocation:typeof store.beginTimeEnergyAllocation === "function"};
  });
  assert.equal(wiring.balance,0);
  assert.equal(wiring.hasCredit,true);
  assert.equal(wiring.hasAllocation,true);
});

test("real ten-answer division round credits earned pink energy only at result screen", {timeout:180000}, async t => {
  const browser=await chromium.launch({headless:true,...(browserExecutable?{executablePath:browserExecutable}:{})});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1400,height:1050}});
  await page.goto(baseUrl);
  await page.locator("#profile-setup-overlay").waitFor({state:"visible"});
  await page.locator("#profile-setup-name").fill("時間獲得実プレイ");
  await page.locator("#profile-setup-form button[type=submit]").click();
  await page.locator("#profile-setup-overlay").waitFor({state:"hidden"});
  // Pre-unlock friendly stage for all vehicles to isolate time eligibility.
  await page.evaluate(()=>{
    const store=window.MQProfileStorage.createProfileStorage(localStorage);
    store.setRewardProgress(Array.from({length:23},()=>({
      discovered:true,friendship:5,friendly:true,stage:2,energy:0,masterMedal:false
    })));
  });
  await page.reload();
  await page.locator("#start-button").click();
  await page.locator("#mode-select-normal").click();
  await page.locator("#play-screen.active").waitFor();
  const balance=()=>page.evaluate(()=>window.MQProfileStorage.createProfileStorage(localStorage).getTimeEnergy().balance);
  assert.equal(await balance(),0);
  const clickDigits=async value=>{
    for(const digit of String(value)) await page.locator('.number-key[data-number="'+digit+'"]').click();
  };
  for(let i=1;i<=10;i++){
    await page.waitForFunction(n=>document.querySelector("#progress-count")?.textContent?.trim()===n+" / 10",i);
    const problem=await page.locator("#problem-card").innerText();
    const match=problem.match(/(\d+)\s*÷\s*(\d+)/);
    assert.ok(match,"division question must be visible: "+problem);
    const dividend=Number(match[1]),divisor=Number(match[2]);
    await page.waitForFunction(() => document.querySelector('#keypad')?.getAttribute('aria-busy') === 'false' && document.querySelector('#assist-button')?.disabled === false,null,{timeout:20000});
    await clickDigits(Math.floor(dividend/divisor));
    assert.equal((await page.locator('#answer-text').textContent()).trim(),String(Math.floor(dividend/divisor)),'quotient entry was ignored');
    if(dividend%divisor===0) await page.locator("#no-remainder-key").click();
    else {
      await page.locator("#remainder-key").click();
      await clickDigits(dividend%divisor);
    }
    if(i<10) {
      try {
        await page.waitForFunction(n=>document.querySelector("#progress-count")?.textContent?.trim()===(n+1)+" / 10",i,{timeout:25000});
      } catch(error) {
        const diagnostic=await page.evaluate(()=>({
          progress:document.querySelector("#progress-count")?.textContent,
          problem:document.querySelector("#problem-card")?.textContent?.slice(0,250),
          answer:document.querySelector("#answer-text")?.textContent,
          active:[...document.querySelectorAll(".active")].map(x=>x.id).filter(Boolean),
          retry:document.querySelector("#retry-count")?.textContent,
          noRemainderDisabled:document.querySelector("#no-remainder-key")?.disabled
        }));
        throw new Error("round transition after question "+i+" failed: "+JSON.stringify(diagnostic)+"; "+error.message);
      }
      assert.equal(await balance(),0,"time energy must remain provisional during the round");
    }
  }
  await page.locator("#result-screen.active").waitFor({timeout:30000});
  const earned=await balance();
  assert.ok(earned>0,"at least one qualifying timed answer should earn pink energy");
  await page.reload();
  assert.equal(await balance(),earned,"completed round credit survives reload");
});

test("landscape egg pickup checkpoints before tap, returns to garage and opens detail", {timeout:90000}, async t => {
  const browser = await chromium.launch({headless:true,...(browserExecutable?{executablePath:browserExecutable}:{})});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1024,height:665}});
  await setupQa(page);
  await page.getByRole("button",{name:/QA：たまご/}).click();
  const patrol = page.locator('#collection-grid .collection-card[data-vehicle="0"]');
  await patrol.click();
  await page.locator("#phonics-grow-accept").click();
  const pickup = page.getByRole("button",{name:"ひろってみる"});
  await pickup.waitFor();
  const saved = await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).getActiveQaState().timeEnergyRewardProgress[0]);
  assert.equal(saved.egg,true);
  assert.equal(saved.energy,0);
  assert.equal((await readTimeEnergy(page)).balance,0);
  const tip = page.locator("#egg-discovery p");
  await tip.evaluate(node => {
    const dialog = node.closest("dialog");
    const marks = {};
    const observer = new MutationObserver(() => {
      if (dialog.classList.contains("picked")) marks.pick ??= performance.now();
      if (!node.hidden) marks.tip ??= performance.now();
      if (!dialog.open) {
        marks.end = performance.now();
        window.eggTimings = marks;
        observer.disconnect();
      }
    });
    observer.observe(dialog,{attributes:true,subtree:true});
  });
  await page.evaluate(()=>{
    window.incubatorHandoffFrames=[];
    const sample=()=>{
      const garage=document.querySelector("#collection-screen.active");
      const movie=document.querySelector("#garage-entry-movie");
      const scrim=document.querySelector(".incubator-unlock-scene-scrim");
      const dialog=scrim?.querySelector(".incubator-unlock");
      const visible=el=>!!el&&getComputedStyle(el).display!=="none"&&getComputedStyle(el).visibility!=="hidden"&&Number(getComputedStyle(el).opacity)>0;
      if(garage&&movie)window.incubatorMovieStarted=true;
      if(window.incubatorMovieStarted&&garage){
        const outgoing=document.querySelector("#phonics-scan-showcase .is-collection-handoff");
        const egg=document.querySelector("#egg-discovery[open]");
        window.incubatorHandoffFrames.push({movie:visible(movie),scrim:visible(scrim),dialog:visible(dialog),outgoing:visible(outgoing)||visible(egg)});
      }
      if(!dialog||movie)requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await pickup.click();
  assert.equal(await tip.isHidden(),true);
  assert.match(await page.locator("#egg-discovery strong").innerText(),/パトカーのたまご ゲット！/);
  await tip.waitFor({state:"visible"});
  assert.equal(await tip.evaluate(el => getComputedStyle(el).color), "rgb(255, 233, 81)");
  await tip.waitFor({state:"hidden"});
  const marks = await page.evaluate(() => window.eggTimings);
  assert.ok(marks.tip - marks.pick >= 1950 && marks.end - marks.tip >= 1450, JSON.stringify(marks));
  await patrol.locator(".card-egg").waitFor();
  assert.match(await patrol.locator(".card-egg").getAttribute("src"),/egg_blue\.webp$/);
  assert.equal(await patrol.locator(".collection-card-energy").getAttribute("aria-label"),"エネルギー 0 / 200");
  // This QA preset already has eggs above the unlock thresholds. The first
  // actual acquisition opens the key/tutorial before the garage clock starts.
  const keyDialog = page.locator(".incubator-unlock-scene-scrim .incubator-key-dialog");
  await keyDialog.waitFor({state:"visible"});
  assert.equal(await keyDialog.locator("h2 ruby rt").textContent(),"かぎ");
  assert.match(await keyDialog.locator("p").textContent(),/はかせ/);
  assert.equal(await page.locator(".incubator-unlock-scene-scrim").count(),1);
  await page.locator("#garage-entry-movie").waitFor({state:"detached"});
  const frames=await page.evaluate(()=>window.incubatorHandoffFrames);
  assert.ok(frames.some(f=>f.movie)&&frames.some(f=>f.scrim&&f.dialog),"movie and notification frames must both be observed");
  assert.ok(frames.every(f=>f.movie||(f.scrim&&f.dialog)||f.outgoing),JSON.stringify(frames.filter(f=>!f.movie&&!(f.scrim&&f.dialog)&&!f.outgoing)));
  await keyDialog.locator("button").click();
  await keyDialog.waitFor({state:"detached"});
  await page.locator("#incubator-room").waitFor({state:"visible"});
  assert.equal(await page.locator("#incubator-room .incubator-room-background").evaluate(img=>img.complete&&img.naturalWidth>0),true);
  assert.equal(await page.locator("#incubator-room .incubator-machine").evaluateAll(imgs=>imgs.every(img=>img.complete&&img.naturalWidth>0)),true);
  const coverage=await page.locator("#incubator-room").evaluate(room=>{
    const background=room.querySelector(".incubator-room-background"),stage=room.closest(".collection-stage");
    const box=el=>{const r=el.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom];};
    return {image:box(background),room:box(room),stage:box(stage),natural:[background.naturalWidth,background.naturalHeight],layout:[background.offsetWidth,background.offsetHeight]};
  });
  assert.deepEqual(coverage.layout,[1400,1050]);
  assert.deepEqual(coverage.natural,[1400,1050]);
  coverage.image.forEach((edge,index)=>{assert.ok(Math.abs(edge-coverage.room[index])<1,JSON.stringify(coverage));assert.ok(Math.abs(edge-coverage.stage[index])<1,JSON.stringify(coverage));});
  await page.locator("#garage-entry-movie").waitFor({state:"detached"});
  const tutorial=page.locator("dialog.incubator-tutorial");
  assert.equal(await tutorial.count(),0,"Tutorial must wait for the first pod tap");
  assert.equal(await page.locator("#collection-screen .collection-screen-nav").isVisible(),false);
  assert.equal(await page.locator("#incubator-room .incubator-rate").count(),3);
  assert.equal(await page.locator("#incubator-room .incubator-choose").count(),0);
  await page.locator("#incubator-room .incubator-chamber").first().click();
  await tutorial.waitFor({state:"visible"});
  const geometry=()=>tutorial.evaluate(el=>{
    const box=node=>{const r=node.getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
    return [box(el),box(el.querySelector(".incubator-unlock-art")),box(el.querySelector("h2")),box(el.querySelector("button"))];
  });
  const firstFrame=await geometry();
  assert.deepEqual(await tutorial.locator("h2 ruby rt").allTextContents(),["そだ","たまご"]);
  assert.match(await tutorial.locator("h2").textContent(),/バディをセットしよう！$/);
  assert.match(await tutorial.locator("p").textContent(),/いつものクエストで/);
  assert.equal(await tutorial.locator("h2").evaluate(el=>getComputedStyle(el).color),"rgb(255, 226, 105)");
  assert.match(await tutorial.locator("p").textContent(),/エネルギーがたまるんだ/);
  await tutorial.getByRole("button",{name:"つぎへ"}).click();
  assert.match(await tutorial.locator("h2").textContent(),/10%のエネルギー/);
  assert.match(await tutorial.locator("p").textContent(),/いつものクエストで/);
  assert.match(await tutorial.locator("p").textContent(),/10エネルギー/);
  const secondFrame=await geometry();
  secondFrame.forEach((rect,i)=>rect.forEach((value,j)=>assert.ok(Math.abs(value-firstFrame[i][j])<1.5,"Tutorial anchors must not shift")));
  await tutorial.getByRole("button",{name:"OK",exact:true}).click();
  await tutorial.waitFor({state:"detached"});
  await page.locator(".incubator-picker").waitFor({state:"visible"});
  const closeSize=await page.locator(".incubator-picker-close").evaluate(el=>[el.offsetWidth,el.offsetHeight]);
  const backSize=await page.locator("#incubator-room-back").evaluate(el=>[el.offsetWidth,el.offsetHeight]);
  assert.deepEqual(closeSize,backSize);
  await page.locator(".incubator-picker-card").first().click();
  await page.locator("#incubator-room .incubator-target-shadow").waitFor({state:"visible"});
  assert.equal(await page.locator("#incubator-room .incubator-mini-vehicle").count(),1);
  assert.equal(await page.locator("#incubator-room .incubator-energy-digital span").count(),2);
  await page.locator("#incubator-room .incubator-chamber").first().click();
  await page.locator(".incubator-picker-card[aria-pressed=true]").click();
  await page.locator("#incubator-room .incubator-target-shadow").waitFor({state:"detached"});
  await page.locator("#incubator-room .incubator-chamber").first().click();
  await page.locator(".incubator-picker-close").click();
  await page.locator("#incubator-room-back").click();
  await patrol.click();
  await page.locator("#collection-detail-screen .detail-egg").waitFor();
  const egg = page.locator(".detail-egg");
  assert.equal(await egg.evaluate(img=>img.naturalWidth),640);
  const bounds = await egg.evaluate(img => {
    const rect = img.getBoundingClientRect();
    const frame = img.parentElement.getBoundingClientRect();
    const stage = img.closest(".collection-detail-stage").getBoundingClientRect();
    return { ratio:rect.height/frame.height, square:Math.abs(rect.width-rect.height), gap:stage.right-rect.right };
  });
  assert.ok(Math.abs(bounds.ratio - .275) < .005 && bounds.square < 1 && bounds.gap > 10, JSON.stringify(bounds));
});

test("a correct answer starts the shared robot flash on the egg after progress refresh", {timeout:90000}, async t => {
  const browser=await chromium.launch({headless:true,...(browserExecutable?{executablePath:browserExecutable}:{})});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1400,height:1050}});
  await page.goto(baseUrl);
  await page.locator("#profile-setup-overlay").waitFor({state:"visible"});
  await page.locator("#profile-setup-name").fill("たまご発光");
  await page.locator("#profile-setup-form button[type=submit]").click();
  await page.locator("#profile-setup-overlay").waitFor({state:"hidden"});
  await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    store.setRewardProgress(Array.from({length:23}, () => ({
      discovered:true, friendship:5, friendly:true, stage:5, energy:5, masterMedal:true, egg:true
    })));
  });
  await page.reload();
  await page.locator("#start-button").click();
  await page.locator("#mode-select-normal").click();
  await page.locator("#play-screen.active").waitFor();
  await page.locator("#play-stage .play-egg").waitFor();
  await page.evaluate(() => {
    document.addEventListener("animationstart", event => {
      if (event.animationName === "play-blue-absorb") window.flashOnEgg = event.target.matches(".play-egg");
    });
  });
  const clickDigits=async value=>{
    for(const digit of String(value)) await page.locator('.number-key[data-number="'+digit+'"]').click();
  };
  const problem=await page.locator("#problem-card").innerText();
  const match=problem.match(/(\d+)\s*÷\s*(\d+)/);
  assert.ok(match,"division question must be visible: "+problem);
  const dividend=Number(match[1]),divisor=Number(match[2]);
  await page.waitForFunction(() => document.querySelector('#keypad')?.getAttribute('aria-busy') === 'false' && document.querySelector('#assist-button')?.disabled === false,null,{timeout:20000});
  await clickDigits(Math.floor(dividend/divisor));
  assert.equal((await page.locator('#answer-text').textContent()).trim(),String(Math.floor(dividend/divisor)),'quotient entry was ignored');
  if(dividend%divisor===0) await page.locator("#no-remainder-key").click();
  else {
    await page.locator("#remainder-key").click();
    await clickDigits(dividend%divisor);
  }
  await page.waitForFunction(() => window.flashOnEgg === true, null, {timeout:10000});
});

test("daily bonus without QA: automatic egg pickup after 5s continues to quest charge and 120s garage", {timeout:90000}, async t => {
  const browser=await chromium.launch({headless:true,...(browserExecutable?{executablePath:browserExecutable}:{})});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1400,height:1050}});
  await page.goto(baseUrl);
  await page.locator("#profile-setup-overlay").waitFor({state:"visible"});
  await page.locator("#profile-setup-name").fill("たまご自動取得");
  await page.locator("#profile-setup-form button[type=submit]").click();
  await page.locator("#profile-setup-overlay").waitFor({state:"hidden"});
  await page.evaluate(() => {
    const store = window.MQProfileStorage.createProfileStorage(localStorage);
    const date = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo"}).format(new Date());
    const modes = [...document.querySelectorAll(".mode-select-choice[data-mode]")];
    store.setDailyMission({date, completedCounts:Object.fromEntries(modes.map(el=>[el.dataset.mode,10])),questRewardLevel:1});
    store.setRewardProgress(Array.from({length:23},(_,i)=>({
      discovered:true, friendship:5, friendly:true, stage:5, energy:i===0?500:10, masterMedal:true
    })));
    store.creditTimeEnergy(8,"egg-automatic-test");
  });
  await page.reload();
  await page.locator("#start-button").click();
  await page.locator("#quest-bonus-continue").click();
  const patrol = page.locator('#collection-grid .collection-card[data-vehicle="0"]');
  await page.locator("#collection-screen.is-time-bonus-select").waitFor();
  await patrol.click();
  await page.locator("#phonics-grow-accept").click();
  await page.getByRole("button",{name:"ひろってみる"}).waitFor();
  const found = Date.now();
  await page.locator("#egg-discovery.picked").waitFor({timeout:9000});
  assert.ok(Date.now() - found >= 4500);
  await page.locator("#egg-discovery").waitFor({state:"detached"});
  await page.locator("#collection-header-title").filter({hasText:"クエスト"}).waitFor();
  assert.equal(await patrol.locator(".card-bonus-remaining").count(),1);
  await patrol.click();
  await page.locator("#phonics-grow-accept").click();
  await page.locator("#collection-screen:not(.is-quest-reward-select) #collection-grid .card-egg").waitFor();
  await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:10000});
  assert.equal(await page.locator("#collection-seconds").innerText(),"120");
  assert.equal(await page.locator("#collection-grid .card-bonus-remaining").count(),0, "bonus badges must not remain in normal browsing");
  const progress = await page.evaluate(()=>window.MQProfileStorage.createProfileStorage(localStorage).getRewardProgress()[0]);
  assert.equal(progress.egg,true);
  assert.equal(progress.energy,10);
});


test("MQ-64 shared charge panel initializes before display and keeps fill and digits synchronized", () => {
  const vm = require("node:vm");
  const app = fs.readFileSync(path.join(root,"app.js"),"utf8");
  const start = app.indexOf("  function energyCapsuleHeight(");
  const end = app.indexOf("  async function showChargeScene(",start);
  assert.ok(start >= 0 && end > start);
  const prepare = vm.runInNewContext(app.slice(start,end) + "\nprepareChargeProgressPanel", {
    requiredEnergyForProgress: p => p.needed,
    activeEnergy: p => p.energy
  });
  const fill = {style:{height:"5%",transition:"height .32s"}}, current={textContent:"99"}, required={textContent:"999"};
  const capsule={style:{setProperty(name,value){this[name]=value;}}};
  const nodes={".energy-fill":fill,".energy-value span":current,".energy-value span:last-child":required,".energy-capsule":capsule};
  const panel={querySelector:s=>nodes[s]};
  for (const needed of [30,50,100,200,300,500]) {
    const gauge=prepare(panel,{friendly:true,needed,energy:12});
    assert.equal(capsule.style["--capsule-height"],({30:194,50:254,100:314,200:374,300:374,500:374})[needed]+"px");
    assert.equal(current.textContent,"12"); assert.equal(required.textContent,String(needed));
    assert.equal(fill.style.transition,"none");
    assert.ok(Math.abs(parseFloat(fill.style.height)-12/needed*100)<1e-8);
    for (const value of [13,18,needed,needed+50]) {
      gauge.paint(value);
      const expected=Math.min(needed,value);
      assert.equal(current.textContent,String(expected));
      assert.ok(Math.abs(parseFloat(fill.style.height)-expected/needed*100)<1e-8);
    }
  }
  const hearts=Array.from({length:5},()=>({filled:false,classList:{toggle(name,value){this.owner.filled=value;}}}));
  hearts.forEach(h=>h.classList.owner=h);
  assert.equal(prepare({querySelectorAll:()=>hearts},{friendly:false,friendship:2}),null);
  assert.deepEqual(hearts.map(h=>h.filled),[false,false,false,true,true]);
});

test("MQ-66 outgoing companion and medal disappear with character at every exit stage", async () => {
  const vm = require("node:vm");
  const app = fs.readFileSync(path.join(root,"app.js"),"utf8");
  const start=app.indexOf("  async function playCurrentCharacterExit(");
  const end=app.indexOf("  async function playPreparedCharacterEntry(",start);
  assert.ok(start>=0 && end>start);
  // MQ-86: a hidden play screen must finish the exit without any animation wait.
  // MQ-130: so must one covered by an acquisition's last picture.
  for (const [onScreen,rewardCurtain] of [[true,null],[false,null],[true,{}]]) for (const stage of [2,3,4,5]) {
    const character={hidden:false,dataset:{answerStage:String(stage)}},bubble={hidden:false},medal={hidden:false};
    let removed=false, animations=0, needsExit=true;
    const nodes={"answer-character":character,"answer-bubble":bubble,"play-master-medal":medal,
      "play-screen":{classList:{contains:()=>onScreen}},
      "play-stage":{querySelector:()=>({remove(){removed=true;}})}};
    const exit=vm.runInNewContext("("+app.slice(start,end).trim()+")",{
      state:{rewardCurtain},$:id=>nodes[id],currentCharacterNeedsExit:()=>needsExit,
      playVehicleDust(){},playRobotDissolveSparkle(){},clearRobotDissolveSparkle(){},
      async waitForCharacterAnimation(){animations++;assert.equal(removed,false);assert.equal(medal.hidden,false);}
    });
    needsExit=false;await exit({});assert.equal(removed,false);assert.equal(character.hidden,false);
    needsExit=true;await exit({});assert.equal(removed,true);assert.equal(character.hidden,true);
    assert.equal(bubble.hidden,true);assert.equal(medal.hidden,true);
    assert.equal(animations,onScreen&&!rewardCurtain&&(stage===2||stage===3)?1:0);
  }
});

test("MQ-86 one tap starts the next quest without waiting and repeated taps start it once", {timeout:90000}, async t => {
  const browser=await chromium.launch({headless:true,...(browserExecutable?{executablePath:browserExecutable}:{})});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1400,height:1050}});
  await page.goto(baseUrl);
  await page.locator("#profile-setup-name").fill("タップQA");
  await page.locator("#profile-setup-form button[type=submit]").click();
  await page.locator("#profile-setup-overlay").waitFor({state:"hidden"});
  await page.evaluate(()=>window.MQProfileStorage.createProfileStorage(localStorage).setRewardProgress(
    Array.from({length:23},()=>({discovered:true,friendship:5,friendly:true,stage:2,energy:0,masterMedal:false}))));
  await page.reload();
  await page.evaluate(()=>{
    window.exits=0;
    new MutationObserver(records=>records.forEach(r=>{
      if(r.target.classList?.contains("is-vehicle-exiting"))window.exits+=1;
    })).observe(document.querySelector("#play-stage"),{subtree:true,attributes:true,attributeFilter:["class"]});
  });
  const quest=page.locator("#mode-select-normal");
  await page.locator("#start-button").click();
  await quest.click();
  await page.locator("#play-screen.active").waitFor();
  // The quit button only responds after the character entry has finished.
  const leave=async()=>{
    await page.locator("#quit-button").click();
    await page.locator("#quit-confirm").waitFor({state:"visible",timeout:1000});
    await page.locator("#quit-confirm-cancel").click();
    await page.locator("#mode-select-screen.active").waitFor();
  };
  await page.waitForFunction(()=>!document.querySelector("#assist-button").disabled);
  await leave();
  assert.equal(await page.locator("#answer-character").evaluate(e=>e.hidden),false,"the old character is left behind");
  await quest.click();
  await page.locator("#play-screen.active").waitFor();
  assert.equal(await page.evaluate(()=>window.exits),0,"no invisible exit animation may delay the start");
  await page.waitForFunction(()=>!document.querySelector("#assist-button").disabled);
  await leave();
  assert.equal(await page.locator(".mode-select-choice.is-starting").count(),0);

  // Slow preparation: the tap is visible at once and a second tap is ignored.
  await page.evaluate(()=>{
    window.starts=0;
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(){if(this.src.includes("warizan-start"))window.starts+=1;return play.call(this);};
    const decode=HTMLImageElement.prototype.decode;
    window.gate=new Promise(resolve=>{window.release=resolve;});
    HTMLImageElement.prototype.decode=function(){return window.gate.then(()=>decode.call(this));};
  });
  await quest.click();
  assert.equal(await quest.evaluate(e=>e.classList.contains("is-starting")),true);
  await quest.click();
  await page.locator("#mode-select-number-cards").click();
  assert.equal(await page.evaluate(()=>window.starts),1);
  assert.equal(await page.locator(".mode-select-choice.is-starting").count(),1);
  await page.evaluate(()=>window.release());
  await page.locator("#play-screen.active").waitFor();
  assert.match(await page.locator("#problem-card").textContent(),/÷/);
  assert.equal(await page.locator(".mode-select-choice.is-starting").count(),0);
});

test("a new round never shows the previous round's elapsed time", {timeout:90000}, async (t) => {
  const browser = await chromium.launch({headless:true,...(browserExecutable?{executablePath:browserExecutable}:{})});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1400,height:1050}});
  await page.goto(baseUrl);
  await page.locator("#profile-setup-name").fill("時間表示QA");
  await page.locator("#profile-setup-form button[type=submit]").click();
  await page.locator("#profile-setup-overlay").waitFor({state:"hidden"});
  // Discovered vehicles play an entrance before the timer starts.
  await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).setRewardProgress(
    Array.from({length:23}, () => ({discovered:true,friendship:5,friendly:true,stage:3,energy:0,masterMedal:false}))));
  await page.reload();
  await page.locator("#startup-loader").waitFor({state:"hidden"});
  await page.locator("#start-button").click();
  await page.locator("#mode-select-normal").click();
  await page.waitForFunction(() => document.querySelector("#play-screen.active") && document.querySelector("#elapsed-time").textContent === "2秒");
  await page.locator("#quit-button").click();
  await page.locator("#quit-confirm-cancel").click();
  await page.locator("#mode-select-screen.active").waitFor();
  await page.evaluate(() => {
    window.timerSeen = [];
    const sample = () => {
      const text = document.querySelector("#elapsed-time").textContent;
      if (document.querySelector("#play-screen.active") && window.timerSeen.at(-1) !== text) window.timerSeen.push(text);
      requestAnimationFrame(sample);
    };
    sample();
  });
  await page.locator("#mode-select-number-cards").click();
  await page.waitForFunction(() => window.timerSeen.includes("0秒") && window.timerSeen.at(-1) === "1秒");
  assert.deepEqual(await page.evaluate(() => window.timerSeen), ["0秒","1秒"]);
});
