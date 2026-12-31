const {chromium}=require("playwright");
const fs=require("node:fs"),path=require("node:path"),http=require("node:http");
const registered=require("./scenarios.cjs");
const ids=[...new Set((process.env.REVIEW_SCENARIOS||"").split(",").map(x=>x.trim()).filter(Boolean))];
if(!ids.length) { console.log("No visual evidence requested."); process.exit(0); }
for(const id of ids) if(!registered.some(s=>s.id===id)) throw Error("Unknown scenario: "+id);
const scenarios=registered.filter(s=>ids.includes(s.id));
const root=path.resolve(process.env.REVIEW_ROOT||"dist");
const out=path.resolve(process.env.REVIEW_OUT||"visual-review");
const sha=process.env.REVIEW_SHA;
if(!/^[0-9a-f]{40}$/.test(sha||"")) throw Error("REVIEW_SHA must be the full source commit");
const sizes=[{width:1024,height:665},{width:1400,height:1050},{width:768,height:1024}];
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".webp":"image/webp",".png":"image/png",".svg":"image/svg+xml",".mp4":"video/mp4",".mp3":"audio/mpeg",".wav":"audio/wav",".woff2":"font/woff2",".json":"application/json"};
fs.mkdirSync(out,{recursive:true});
const manifest={sha,engine:"chromium",entries:[],failures:[]};
const save=()=>fs.writeFileSync(path.join(out,"manifest.json"),JSON.stringify(manifest,null,2));
const server=http.createServer((req,res)=>{
  try {
    const file=path.resolve(root,decodeURIComponent(new URL(req.url,"http://localhost").pathname).replace(/^\/+/, "")||"index.html");
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
    res.setHeader("content-type",types[path.extname(file)]||"application/octet-stream");
    fs.createReadStream(file).pipe(res);
  }catch{res.writeHead(400);res.end();}
});
(async()=>{
  let browser;
  try{
    await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
    const url="http://127.0.0.1:"+server.address().port+"/";
    browser=await chromium.launch();
    for(const viewport of sizes)for(const scenario of scenarios){
      const recording=scenario.video===true;
      const context=await browser.newContext({viewport,locale:"ja-JP",hasTouch:viewport.width===1024,serviceWorkers:"block",...(recording?{recordVideo:{dir:path.join(out,".recording"),size:viewport}}:{})});
      const page=await context.newPage();
      const errors=[];page.on("pageerror",e=>errors.push(e.message));
      const snap=async(name,status="captured")=>{
        if(!/^[a-z0-9-]+$/.test(name))throw Error("invalid screen name");
        const file=scenario.id+"-"+viewport.width+"x"+viewport.height+"-"+name+".png";
        await page.evaluate(()=>document.fonts.ready);
        await page.screenshot({path:path.join(out,file),animations:recording?"allow":"disabled",timeout:15000});
        manifest.entries.push({sha,scenario:scenario.id,screen:name,viewport,file,status});save();
      };
      try{
        await scenario.run({page,url,snap});
        // expectedError：その画面で起きるのが正しいエラー（例：新しい版の保存への書き込みを断った）。ほかのエラーは失敗にする。
        const unexpected=errors.filter(message=>!scenario.expectedError?.test(message));
        if(unexpected.length)throw Error(unexpected.join("; "));
      }catch(e){
        manifest.failures.push({scenario:scenario.id,viewport,error:String(e)});
        await snap("failure","failure").catch(()=>{});save();
      }finally{
        const video=page.video();
        await context.close();
        if(recording){
          try{
            if(!video)throw Error("Recording unavailable");
            const file=scenario.id+"-"+viewport.width+"x"+viewport.height+".webm";
            await video.saveAs(path.join(out,file));
            if(!fs.statSync(path.join(out,file)).size)throw Error("Empty recording");
            await video.delete();
            manifest.entries.push({sha,scenario:scenario.id,screen:"sequence",viewport,file,kind:"video",audio:"not-recorded",status:"captured"});save();
          }catch(e){manifest.failures.push({scenario:scenario.id,viewport,error:"Video: "+String(e)});save();}
        }
      }
    }
  }finally{
    save();if(browser)await browser.close();if(server.listening)await new Promise(r=>server.close(r));
  }
  if(manifest.failures.length){console.error(JSON.stringify(manifest.failures,null,2));process.exitCode=1;}
})().catch(e=>{console.error(e);process.exitCode=1;});
