const {chromium}=require("playwright");
const fs=require("node:fs"),path=require("node:path"),http=require("node:http"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,"../dist"),out=path.resolve("ui-review");
fs.mkdirSync(out,{recursive:true});
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".webp":"image/webp",".png":"image/png",".svg":"image/svg+xml",".mp4":"video/mp4",".mp3":"audio/mpeg",".wav":"audio/wav",".woff2":"font/woff2"};
const server=http.createServer((req,res)=>{const p=path.resolve(root,"."+decodeURIComponent(new URL(req.url,"http://localhost").pathname));const f=p===root?path.join(root,"index.html"):p;if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end();}res.setHeader("content-type",types[path.extname(f)]||"application/octet-stream");fs.createReadStream(f).pipe(res);});
(async()=>{await new Promise(r=>server.listen(0,"127.0.0.1",r));const browser=await chromium.launch();try{for(const viewport of [{width:1024,height:665},{width:1400,height:1050}]){const label=viewport.width+"x"+viewport.height;const context=await browser.newContext({viewport,recordVideo:{dir:out,size:viewport},locale:"ja-JP",hasTouch:viewport.width===1024});const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));try{await page.goto("http://127.0.0.1:"+server.address().port);await page.locator("#profile-setup-name").fill("みなと");await page.locator("#profile-setup-form button[type=submit]").click();await page.locator("#admin-settings-button").click();for(const digit of "3710")await page.locator('[data-admin-pin-digit="'+digit+'"]').click();await page.locator("#admin-qa-toggle").click();await page.locator('[data-qa-scenario="vehicle-request"]').click();const d=page.locator("#mq-vehicle-request");await d.waitFor({timeout:45000});await page.evaluate(()=>document.fonts.ready);const snap=async name=>{await page.screenshot({path:path.join(out,label+"-"+name+".png")});};assert.equal(await d.locator(".mq-request-start p").innerText(),"こんど つくってほしい のりものを\n5だい えらんでね！\nがんばって つくるよ！");
assert.equal(await d.locator(".mq-request-start strong").textContent(),"5だい");
assert.equal(await d.locator(".mq-vote-body,.mq-vote-list,.mq-vote-clock").count(),0);
await snap("00-start");
await d.locator(".mq-request-start button").click();
assert.equal(await d.locator(".mq-vote-clock strong").textContent(),"60");
assert.equal(await d.locator(".mq-vote-card button").count(),65);
assert.equal(await d.locator(".mq-vote-speak,[aria-label$='をよむ']").count(),0);
assert.equal(await d.locator(".mq-vote-primary").isDisabled(),true);
assert.equal(await d.locator(".mq-vote-category").count(),11);
assert.equal(await d.locator(".mq-vote-card").count(),65);
assert.equal(await d.locator(".mq-vote-actions .mq-vote-count").innerText(),"あと5だい");
assert.equal(await d.locator(".mq-selection-heading").innerText(),"みなとがえらんだのりもの");
const cards=d.locator(".mq-vote-card>button:first-child");
assert.equal(await cards.locator("ruby").evaluateAll(names=>names.every(name=>{
 const r=name.getBoundingClientRect(),card=name.closest(".mq-vote-card").getBoundingClientRect();
 return r.left>=card.left-1&&r.right<=card.right+1&&r.bottom<=card.bottom+1;
})),true);
const geometry=()=>d.evaluate(e=>{const f=e.querySelector(".mq-vote-footer").getBoundingClientRect(),b=e.querySelector(".mq-vote-actions .mq-vote-primary").getBoundingClientRect();return [f.x,f.y,f.width,f.height,b.x,b.y,b.width,b.height].map(n=>Math.round(n*10)/10)});
assert.equal(await d.locator("h1").textContent(),"5だいえらんでね");
const images=await d.evaluateHandle(e=>[...e.querySelectorAll(".mq-vote-list img")]);
const checkCardText=async (card,color)=>{
 const colors=await card.evaluate(b=>[".mq-card-name","rt"].flatMap(selector=>{
  const style=getComputedStyle(b.querySelector(selector));
  return [style.color,style.webkitTextFillColor];
 }));
 assert.deepEqual(colors,Array(4).fill(color));
};
const before=await geometry();await snap("01-initial");
await cards.first().click();
assert.equal(await d.locator(".mq-vote-primary").isEnabled(),true);
assert.equal(await d.locator(".mq-card-selected").count(),1);
assert.equal(await d.evaluate(e=>getComputedStyle(e.querySelector(".mq-card-selected button")).backgroundImage===getComputedStyle(e.querySelector(".mq-vote-slot")).backgroundImage),true);
assert.deepEqual(await d.evaluate(e=>{
 const selected=e.querySelector(".mq-card-selected button");
 const cross=getComputedStyle(e.querySelector(".mq-slot-remove"));
 return [getComputedStyle(selected.querySelector("ruby")).color,getComputedStyle(selected.querySelector("rt")).color,
   getComputedStyle(selected,"::after").color,cross.color,cross.backgroundColor,cross.borderTopWidth];
}),[...Array(4).fill("rgb(255, 255, 255)"),"rgba(0, 0, 0, 0)","0px"]);
await checkCardText(cards.first(),"rgb(255, 255, 255)");
await snap("01-one-selected");
await cards.first().click();
assert.equal(await d.locator(".mq-vote-primary").isDisabled(),true);
await checkCardText(cards.first(),"rgb(16, 39, 70)");
for(let i=0;i<5;i++){await cards.nth(i).click();assert.deepEqual(await geometry(),before);assert.equal(await d.locator(".mq-vote-primary").isEnabled(),true);}
assert.equal(await cards.nth(5).isDisabled(),true);
assert.equal(await d.locator(".mq-vote-slot").count(),5);
await d.locator(".mq-vote-slot").first().click();assert.equal(await d.locator(".mq-vote-primary").isEnabled(),true);
await cards.nth(5).click();assert.equal(await d.locator(".mq-vote-primary").isEnabled(),true);
assert.equal(await d.evaluate((e,original)=>[...e.querySelectorAll(".mq-vote-list img")].every((img,i)=>img===original[i])&&original.every(img=>img.isConnected),images),true);
await images.dispose();
await d.locator(".mq-vote-list").evaluate(e=>e.scrollTop=e.scrollHeight);assert.deepEqual(await geometry(),before);
const metrics=await d.evaluate(e=>({dialog:{client:e.clientHeight,scroll:e.scrollHeight},list:{client:e.querySelector(".mq-vote-list").clientHeight,scroll:e.querySelector(".mq-vote-list").scrollHeight},footer:e.querySelector(".mq-vote-footer").getBoundingClientRect().toJSON(),viewport:{width:innerWidth,height:innerHeight}}));
assert.ok(metrics.footer.bottom<=viewport.height-8);assert.ok(metrics.dialog.scroll<=metrics.dialog.client+1);assert.ok(metrics.list.scroll>metrics.list.client);
await snap("02-five-selected");await d.locator(".mq-vote-primary").click();await d.locator(".mq-vote-ranking").waitFor();
assert.equal(await d.locator("h1").textContent(),"🎉 リクエスト できたよ！");
assert.equal(await d.locator(".mq-vote-ranking li").count(),5);assert.equal(await d.locator(".mq-vote-ranking li[data-rank='1']").count(),5);
assert.equal(await d.locator(".mq-rank-name ruby").count(),5);
assert.equal(await d.locator(".mq-rank-tomorrow").innerText(),"またあしたも リクエストしてね！");
await snap("03-ranking");await d.locator(".mq-vote-rank-footer .mq-vote-primary").click();await d.waitFor({state:"hidden"});await page.locator("#mode-select-screen.active").waitFor({timeout:30000});
assert.equal(await page.evaluate(()=>localStorage.getItem("maique:vehicle-requests-v1")),null);
await page.evaluate(()=>window.MQVehicleRequest.open({profileId:"qa-cancel",playerName:"みなと",date:"2026-12-21",qa:true,valid:()=>true,onClose:()=>{window.__qaCancelClosed=true;}}));
await d.locator(".mq-request-start button").click();await d.getByRole("button",{name:"やめる",exact:true}).click();await d.waitFor({state:"hidden"});assert.equal(await page.evaluate(()=>window.__qaCancelClosed),true);assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,label+"-metrics.json"),JSON.stringify(metrics,null,2));console.log(label,JSON.stringify(metrics));}catch(e){await page.screenshot({path:path.join(out,label+"-failure.png")}).catch(()=>{});throw e;}finally{await context.close();}}}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
