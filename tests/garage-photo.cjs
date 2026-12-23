// Run against a local dist server with Playwright.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const origin=process.argv[2] || "http://localhost:8080";
(async()=>{
 const browser=await chromium.launch(process.env.CHROME ? {channel:"chrome"} : {});
 try {
  await Promise.all([665,748,768].map(async height=>{
   const page=await browser.newPage({viewport:{width:1024,height}});
   const errors=[];
   page.on("pageerror",e=>errors.push(e.message));
   page.setDefaultTimeout(16000);
   await page.goto(origin);
   const name="テスト"+height;
   await page.fill("#profile-setup-name",name);
   await page.press("#profile-setup-name","Enter");
   async function admin(){
     await page.waitForSelector("#startup-loader",{state:"hidden"});
     await page.click("#admin-settings-button");
     const pin=await page.evaluate(async()=> (await (await fetch("./app.js")).text()).match(/const adminPin = "(\d+)"/)[1]);
     for(const d of pin) await page.click('[data-admin-pin-digit="'+d+'"]');
   }
   await admin();
   const snapshot=()=>page.evaluate(()=>window.MQProfileStorage.createProfileStorage(localStorage).getProgressSnapshot());
   const before=await snapshot();
   await page.click("#admin-qa-toggle");
   await page.click('[data-qa-scenario="garage-photo"]');
   await page.waitForSelector("#collection-grid:not(.is-art-loading) .collection-card");
   await page.waitForSelector("#startup-loader",{state:"hidden"});
   assert.ok((await page.innerText("#collection-header-title")).startsWith(name));
   const cards=page.locator(".collection-card");
   assert.deepEqual(await cards.evaluateAll(nodes=>nodes.map(n=>n.classList.contains("locked")?"-":n.querySelector(".is-pre-friendship")?"H":n.querySelector(".is-vehicle-form")?"V":n.querySelector(".is-robot-form")?"R":"S")),[..."RSVVHVR-HRV-RV--H---"]);
   for(const [cls,slots] of [["is-new",[5,9]],["is-up",[1,13]]]) assert.deepEqual(await cards.evaluateAll((ns,c)=>ns.flatMap((n,i)=>n.classList.contains(c)?[i+1]:[]),cls),slots);
   assert.equal(await cards.nth(3).locator(".collection-card-energy").getAttribute("aria-label"),"エネルギー 7 / 30");
   assert.match(await cards.nth(7).innerText(),/\?\?\?/);
   for (const i of [11,17]) assert.match(await cards.nth(i).innerText(),/\?\?\?/);
   assert.match(await cards.nth(12).innerText(),/クレーン車/);
   assert.equal(await cards.nth(12).locator(".collection-card-energy").getAttribute("aria-label"),"エネルギー 28 / 50");
   assert.match(await cards.nth(16).innerText(),/レーシングバイク/);
   assert.equal(await cards.nth(16).locator(".is-earned").count(),2);
   assert.equal(await cards.nth(4).locator(".is-earned").count(),4);
   assert.equal(await page.innerText("#collection-item-count"),"3");
   assert.equal(await page.locator(".category-button:visible").count(),4);
   assert.equal(await page.locator(".is-new-category:visible,#collection-medal-count-block:visible").count(),0);
   assert.equal(await page.innerText("#collection-seconds"),"60");
   await page.waitForFunction(()=>document.querySelector("#collection-seconds").textContent==="50",null,{timeout:23000});
   assert.deepEqual(await snapshot(),before);
   await page.reload();
   await admin();
   await page.click("#admin-qa-toggle");
   await page.waitForSelector("#startup-loader",{state:"hidden"});
   assert.deepEqual(await snapshot(),before);
   assert.deepEqual(errors,[]);
   console.log("OK",height);
  }));
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
