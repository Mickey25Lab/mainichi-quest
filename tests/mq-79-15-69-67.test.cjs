const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const read=p=>fs.readFileSync(require.resolve("../"+p),"utf8");
const app=read("dist/app.js"),css=read("dist/styles.css"),fusion=read("dist/scripts/beast-fusion.js"),hatch=read("dist/scripts/buddy-hatch.js");
test("MQ-67: one live count used for visual, accessible and dialog display",()=>{
  const body=app.match(/function updateCapsuleHeader\(\) \{([\s\S]*?)\n  \}/)[1];
  for(const count of [0,1,9,10,99]){
    const els=new Map();const $=id=>{if(!els.has(id))els.set(id,{setAttribute(k,v){this[k]=v}});return els.get(id)};
    Function("$","refreshIncubatorButton","availableEnergyCapsuleCount","capsuleEligibleIndexes","collectionPlayer",body)($,()=>{},()=>count,()=>[0],{refresh(){}});
    assert.equal($("collection-item-count").textContent,String(count));
    assert.equal($("collection-item-count")["data-empty"],String(count===0));
    assert.equal($("collection-item-button")["aria-label"],"アイテム（"+count+"個）");
    assert.equal($("collection-item-owned").textContent,"× "+count);
    assert.equal($("collection-item-use").disabled,count===0);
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
test("MQ-69: matching canvas, uniform scale, no manual dismissal, original ending",()=>{
  assert.match(hatch,/canvas.width=1400;\s*canvas.height=1050;/);
  assert.match(fusion,/canvas.width=1400; canvas.height=1050;/);
  assert.match(fusion,/c.scale\(1400\/1280,1400\/1280\)/);
  assert.match(fusion,/c.fillRect\(0,0,1280,960\)/);
  assert.doesNotMatch(fusion,/c\.rect\(0,0,1280,720\)|1050-720\*1400\/1280/);
  assert.match(css,/#collection-item-count\[data-empty="true"\]\s*\{\s*background:#6b7280;color:#fff/);
  assert.match(fusion,/object-fit:contain/);
  assert.doesNotMatch(fusion,/close\.onclick|close\.textContent|dialog\.append\(canvas,message,close\)/);
  assert.match(fusion,/dialog.oncancel=e=>e.preventDefault\(\)/);
  assert.match(fusion,/if\(t>=14\) \{[\s\S]*?retainFrame\?\.\(canvas\);\s*return dialog\.close\(\)/);
  assert.match(fusion,/document.hidden\) pause\(\); else resume\(\)/);
});

test("MQ-69: completion logo is exactly twice previous dimensions and avoids artwork/caption collision",()=>{
  const layout=Function("min","max",fusion.slice(fusion.indexOf("  function completionLayout"),fusion.indexOf("  function scene"))+";return completionLayout;")(Math.min,Math.max);
  for(const aspect of [.5,1,1.5,2,3])for(const logoAspect of [.7,1,2,4,8]){
    const height=Math.min(720,1100/aspect),beast={width:aspect,height:1},logo={width:logoAspect,height:1};
    const old=Math.min(280,Math.max(120,640-height*aspect/2-48),100*logoAspect);
    const x=layout(beast,logo,height);
    assert.equal(x.logoWidth,2*old);assert.equal(x.logoHeight,2*old/logoAspect);
    const artLeft=640-x.beastHeight*aspect/2,artTop=x.centerY-x.beastHeight/2;
    assert.ok(30+x.logoWidth+16<=artLeft+1e-6||28+x.logoHeight+16<=artTop+1e-6);
    assert.ok(x.centerY+x.beastHeight/2<=830+1e-6);
  }
  assert.match(fusion,/c.drawImage\(logo,30,28,completion.logoWidth,completion.logoHeight\)/);
});
