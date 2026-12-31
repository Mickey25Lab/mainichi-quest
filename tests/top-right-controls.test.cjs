const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const read=p=>fs.readFileSync(require.resolve("../"+p),"utf8");
const {runApp}=require("./app-runtime-helper.cjs");
// Kept as text: CSS. Nothing applies it outside a browser.
const css=read("dist/styles.css");
test("MQ-67: one live count used for visual, accessible and dialog display",()=>{
  for(const [count,friends] of [[0,[0]],[1,[0]],[9,[0]],[10,[0]],[99,[0]],[3,[]]]){
    const globals=()=>({window:{MQEnergyCapsule:require("../dist/scripts/energy-capsule.js")},refreshIncubatorButton(){},currentPlayerLevel:()=>1,availableEnergyCapsuleCount:()=>count,capsuleEligibleIndexes:()=>friends,collectionPlayer:{refresh(){}}});
    runApp({take:["$","updateCapsuleHeader"],globals},({document,get})=>{
      get("updateCapsuleHeader")();
      const $=id=>document.getElementById(id);
      assert.equal($("collection-item-count").textContent,String(count));
      assert.equal($("collection-item-count").getAttribute("data-empty"),String(count===0));
      assert.equal($("collection-item-button").getAttribute("aria-label"),"アイテム（"+count+"個）");
      assert.equal($("collection-item-owned").textContent,String(count),"「×」はレベルの計算とまぎれるため使わない（MQ-170）");
      assert.equal($("collection-item-use").disabled,count===0||friends.length===0);
    });
  }
});
test("MQ-79/MQ-67/MQ-118: top-right controls share one size with 12px clearance",()=>{
  const block=css.slice(css.indexOf("/* MQ-118:"));
  const geometry=block.match(/#collection-stage :is\(#collection-item-button,#incubator-room-button,#fusion-lab-button\) \{([^}]*)\}/)[1];
  for(const side of ["width","height"])for(const limit of ["","min-","max-"])assert.match(geometry,new RegExp("[\\s;]"+limit+side+":65px;"));
  const right=selector=>Number(block.match(new RegExp(selector+" \\{[^}]*?right:(\\d+)px;"))[1]);
  const exit=right("\\.mq-info-exit\\)\\.collection-close-icon"),back=right("\\.incubator-picker-close\\)\\.collection-back-icon");
  const items=right("#collection-stage #collection-item-button"),incubator=right("#collection-stage #incubator-room-button");
  assert.equal(items-exit-65,12);
  assert.equal(incubator-items-65,12);
  assert.equal(right("#collection-stage #fusion-lab-button")-incubator-65,12);
  assert.equal(right("#collection-stage #incubator-room-button\\[hidden\\] \\+ #fusion-lab-button"),incubator,"no gap while the incubator is locked");
  assert.equal(back,items,"the return arrow and the item icon share one slot");
  assert.ok(items-5>exit+65,"the count badge must not touch the exit button");
  assert.match(css,/#collection-item-count \{[\s\S]*?pointer-events:none/);
});
// MQ-155 (step 7): the two movies of a buddy (hatching and fusion) play from
// their real scripts on a stand-in dialog. The canvas writes down where on it
// things are drawn; the clock is moved by hand.
const near=(a,b)=>Math.abs(a-b)<1e-6;
const settle=async()=>{for(let turn=0;turn<6;turn+=1)await new Promise(resolve=>setImmediate(resolve));};
// sizes … [width, height] of a picture, by its path
function movie(script,{sizes=()=>[100,100]}={}){
  let now=1000,frames=[];
  const dialogs=[],listeners=new Map(),drawn=[];
  function makeCanvas(){
    const canvas={width:0,height:0,style:{},listeners:[],addEventListener(type){this.listeners.push(type);}};
    const stack=[];let place={x:0,y:0,scale:[1,1],turned:false};
    // A stretch of the drawing, in pixels of this canvas.
    const box=(x,y,w,h)=>[place.x+x*place.scale[0],place.y+y*place.scale[1],w*place.scale[0],h*place.scale[1]];
    const note=(kind,rect,image=null)=>{if(canvas.shown&&!place.turned)drawn.push({kind,image,box:box(...rect),uniform:place.scale[0]===place.scale[1]});};
    const own={
      save:()=>stack.push({...place}),restore:()=>{place=stack.pop();},
      scale:(x,y)=>{place={...place,scale:[place.scale[0]*x,place.scale[1]*y]};},
      translate:(x,y)=>{place={...place,x:place.x+x*place.scale[0],y:place.y+y*place.scale[1]};},
      rotate:()=>{place={...place,turned:true};},
      fillRect:(...rect)=>note("fill",rect),
      drawImage:(image,...rect)=>{if(rect.length===2)canvas.picture=image.src??image.picture;if(rect.length===4)note("image",rect,image.src??image.picture);},
      getImageData:(x,y,w,h)=>({data:new Uint8Array(w*h*4).fill(255)}),
      measureText:text=>({width:text.length*10}),createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}})
    };
    const context=new Proxy(own,{get:(target,key)=>key in target?target[key]:()=>{},set:(target,key,value)=>{target[key]=value;return true;}});
    canvas.getContext=()=>context;
    return canvas;
  }
  function makeElement(tag){
    if(tag==="canvas")return makeCanvas();
    const element={tag,style:{},children:[],open:false,hidden:false,listeners:[],setAttribute(){},addEventListener(type){this.listeners.push(type);},
      append(...items){this.children.push(...items);items.forEach(item=>{item.shown=true;});},replaceChildren(...items){this.children=items;},
      showModal(){this.open=true;},close(){this.open=false;this.closedAt=now;Promise.resolve().then(()=>this.onclose?.());},remove(){this.removed=true;}};
    if(tag==="dialog")dialogs.push(element);
    return element;
  }
  const document={hidden:false,body:{append(){}},createElement:makeElement,addEventListener:(type,handler)=>listeners.set(type,handler),removeEventListener:type=>listeners.delete(type)};
  class Image{decode(){[this.naturalWidth,this.naturalHeight]=sizes(this.src);[this.width,this.height]=sizes(this.src);return Promise.resolve();}}
  const window={MQVehicleMaster:require("../dist/scripts/vehicle-master.js")};
  const names=["window","document","Image","performance","requestAnimationFrame","cancelAnimationFrame","fetch","setTimeout","clearTimeout","console"];
  Function(...names,read(script))(window,document,Image,{now:()=>now},callback=>{frames.push(callback);return callback;},id=>{frames=frames.filter(entry=>entry!==id);},()=>Promise.reject(new Error("no sound here")),()=>0,()=>{},{warn(...text){throw text[1]??new Error(text.join(" "));}});
  return {window,document,dialogs,drawn,
    // The browser paints the picture of `ms` later.
    paint:async ms=>{now+=ms;drawn.length=0;const due=frames;frames=[];due.forEach(callback=>callback());await settle();return due.length;},
    visibility:async hidden=>{document.hidden=hidden;listeners.get("visibilitychange")?.();await settle();}};
}
const silent=()=>{throw new Error("no sound here");};
async function fusionMovie(options){
  const stage=movie("dist/scripts/beast-fusion.js",options),kept=[];
  let over=false;
  stage.window.BeastFusion.play({name:"パトカー",urls:["robot","pet","beast","logo"],audioContext:silent,decodeAudio:silent,retainFrame:canvas=>kept.push({canvas,open:stage.dialogs[0].open})}).then(()=>{over=true;});
  await settle();
  const [dialog]=stage.dialogs;
  return {...stage,dialog,canvas:dialog.children[0],kept,over:()=>over};
}
const coversCanvas=({drawn,canvas})=>{const [first]=drawn;return first.kind==="fill"&&first.uniform&&near(first.box[0],0)&&near(first.box[1],0)&&near(first.box[2],canvas.width)&&near(first.box[3],canvas.height);};
test("MQ-69: matching canvas, uniform scale, no manual dismissal, original ending",async()=>{
  const hatch=movie("dist/scripts/buddy-hatch.js");
  hatch.window.BuddyHatch.play(0,"パトカー","egg",silent,silent,null,()=>{});
  await settle();
  const hatchCanvas=hatch.dialogs[0].children[0];
  await hatch.paint(100);
  const fusion=await fusionMovie();
  // Both movies fill the same 4:3 picture, without stretching.
  assert.deepEqual([hatchCanvas,fusion.canvas].map(({width,height})=>[width,height]),[[1400,1050],[1400,1050]]);
  assert.ok(coversCanvas({drawn:hatch.drawn,canvas:hatchCanvas}),"hatching: the background covers the canvas");
  await fusion.paint(100);
  assert.ok(coversCanvas(fusion),"fusion: the background covers the canvas");
  assert.match(fusion.canvas.style.cssText,/object-fit:contain/);
  // There is nothing to close it with: no button, no tap, not the Escape key.
  const {dialog}=fusion;
  assert.deepEqual([dialog.children.length,dialog.children[1].hidden,dialog.listeners,fusion.canvas.listeners,dialog.onclick,fusion.canvas.onclick],[2,true,[],[],undefined,undefined]);
  let prevented=false;dialog.oncancel({preventDefault(){prevented=true;}});
  assert.equal(prevented,true);
  // Out of sight it stops, and goes on from the same picture.
  await fusion.paint(4900); // 5.0 s
  await fusion.visibility(true);
  assert.equal(await fusion.paint(60000),0,"nothing is drawn while the app is hidden");
  await fusion.visibility(false);
  assert.equal(dialog.open,true);
  // The last picture stays until 14 s and is handed over before the dialog goes.
  await fusion.paint(8900); // 13.9 s
  assert.deepEqual([dialog.open,fusion.kept.length,fusion.over()],[true,0,false]);
  await fusion.paint(150);
  assert.deepEqual([dialog.open,dialog.removed,fusion.over()],[false,true,true]);
  assert.deepEqual([fusion.kept.length,fusion.kept[0].canvas===fusion.canvas,fusion.kept[0].open],[1,true,true]);
  assert.match(css,/#collection-item-count\[data-empty="true"\]\s*\{\s*background:#6b7280;color:#fff/);
});

test("MQ-69: completion logo is exactly twice previous dimensions and avoids artwork/caption collision",async()=>{
  for(const aspect of [.5,1,1.5,2,3])for(const logoAspect of [.7,1,2,4,8]){
    const fusion=await fusionMovie({sizes:path=>path==="beast"?[100*aspect,100]:path==="logo"?[100*logoAspect,100]:[100,100]});
    await fusion.paint(12000);
    const drawing=name=>{const found=fusion.drawn.filter(item=>item.image===name);assert.ok(found.length,name+" is on the last picture");return found.at(-1).box.map(value=>value*1280/1400);};
    const [logoLeft,logoTop,logoWidth,logoHeight]=drawing("logo"),[beastLeft,beastTop,beastWidth,beastHeight]=drawing("beast");
    const height=Math.min(720,1100/aspect),old=Math.min(280,Math.max(120,640-height*aspect/2-48),100*logoAspect);
    assert.ok(near(logoWidth,2*old)&&near(logoHeight,2*old/logoAspect),`${aspect}/${logoAspect}: ${logoWidth}x${logoHeight}`);
    assert.ok(near(logoLeft,30)&&near(logoTop,28));
    assert.ok(near(beastWidth/beastHeight,aspect));
    assert.ok(logoLeft+logoWidth+16<=beastLeft+1e-6||logoTop+logoHeight+16<=beastTop+1e-6);
    assert.ok(beastTop+beastHeight<=830+1e-6);
  }
});
