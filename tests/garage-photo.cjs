// Run with Playwright and a local dist server: node tests/garage-photo.cjs http://localhost:8080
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
      await page.route("**/*",async route=>{
        const url=new URL(route.request().url());
        if(!url.hostname.endsWith(".pages.dev")) return route.abort();
        const response=await route.fetch({url:origin+url.pathname});
        return route.fulfill({response});
      });
      const preview="https://mq-89-garage-photo.mainichi-quest-63c.pages.dev/";
      await page.goto(preview+"?garagePhoto=1");
      for(let pass=0;pass<2;pass++){
        if(pass) await page.reload();
        await page.waitForSelector("#startup-loader",{state:"hidden"});
        await page.waitForSelector("#collection-grid:not(.is-art-loading) .collection-card");
        const cards=page.locator(".collection-card");
        assert.equal(await cards.count(),20);
        assert.deepEqual(await cards.evaluateAll(nodes=>nodes.map(n=>n.classList.contains("locked")?"-":n.querySelector(".is-pre-friendship")?"H":n.querySelector(".is-vehicle-form")?"V":n.querySelector(".is-robot-form")?"R":"S")),[..."RSVHVVRVHRVR-V------"]);
        assert.equal(await page.locator(".collection-card.is-new").count(),2);
        assert.equal(await page.locator(".collection-card.is-up").count(),2);
        assert.equal(await page.locator("#collection-item-count").innerText(),"3");
        assert.equal(await page.locator(".category-button:visible").count(),4);
        assert.equal(await page.locator(".is-new-category:visible,#collection-medal-count-block:visible,#profile-setup-overlay:visible").count(),0);
        assert.equal(await page.locator(".category-button:visible").evaluateAll(ns=>ns.every(n=>n.getBoundingClientRect().bottom<=innerHeight+1)),true);
        assert.equal(await page.locator(".collection-card img").evaluateAll(ns=>ns.every(n=>n.naturalWidth>0)),true);
        assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[]);
      }
      for(const url of [preview,"https://mainichi-quest-63c.pages.dev/?garagePhoto=1"]){
        await page.goto(url);
        await page.waitForSelector("#profile-setup-overlay");
      }
      assert.deepEqual(errors,[]);
      console.log("OK",height);
    }));
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
