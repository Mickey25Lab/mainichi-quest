const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const read=p=>fs.readFileSync(require.resolve("../"+p),"utf8");
const app=read("dist/app.js"),html=read("dist/index.html"),css=read("dist/styles.css"),fusion=read("dist/scripts/beast-fusion.js"),hatch=read("dist/scripts/buddy-hatch.js");
test("MQ-15: stage 4 only; reset before undiscovered early return",()=>{
  const expression=app.match(/\$\("detail-equipment-unknown"\)\.hidden = ([^;]+);/)[1];
  const hidden=Function("threeUp","progress","return "+expression);
  for(const stage of [1,2,3,4,5]) for(const discovered of [false,true]) assert.equal(hidden(discovered&&stage>=4,{stage}),!(discovered&&stage===4));
  const section=app.slice(app.indexOf("async function renderVehicleDetail()"));
  assert.ok(section.indexOf('$("detail-equipment-unknown").hidden')<section.indexOf("if (!discovered) return"));
  assert.match(html,/id="detail-equipment-unknown"[^>]* hidden>？？？/);
});
test("MQ-67: one live count used for visual, accessible and dialog display",()=>{
  const body=app.match(/function updateCapsuleHeader\(\) \{([\s\S]*?)\n  \}/)[1];
  for(const count of [0,1,9,10,99]){
    const els=new Map();const $=id=>{if(!els.has(id))els.set(id,{setAttribute(k,v){this[k]=v}});return els.get(id)};
    Function("$","refreshIncubatorButton","availableEnergyCapsuleCount","capsuleEligibleIndexes",body)($,()=>{},()=>count,()=>[0]);
    assert.equal($("collection-item-count").textContent,String(count));
    assert.equal($("collection-item-button")["aria-label"],"アイテム（"+count+"個）");
    assert.equal($("collection-item-owned").textContent,"× "+count);
    assert.equal($("collection-item-use").disabled,count===0);
  }
});
test("MQ-79/MQ-67: reference-stage icon positions leave positive clearance",()=>{
  const last=css.match(/\.collection-header \.collection-item-button\{[^}]*right:(\d+)px;width:(\d+)px;min-width:\d+px;height:65px[^}]*\}/);
  assert.ok(last);const right=Number(last[1]),width=Number(last[2]);
  const incubator=Number([...css.matchAll(/#incubator-room-button\{right:(\d+)px\}/g)].at(-1)[1]);
  assert.equal(incubator-right-width,12);
  assert.ok(right-5>28+56);
  assert.match(css,/#collection-item-count \{[\s\S]*?pointer-events:none/);
});
test("MQ-69: matching canvas, uniform scale, no manual dismissal, original ending",()=>{
  assert.match(hatch,/canvas.width=1400;\s*canvas.height=1050;/);
  assert.match(fusion,/canvas.width=1400; canvas.height=1050;/);
  assert.match(fusion,/c.scale\(1400\/1280,1400\/1280\)/);
  assert.match(fusion,/object-fit:contain/);
  assert.doesNotMatch(fusion,/close\.onclick|close\.textContent|dialog\.append\(canvas,message,close\)/);
  assert.match(fusion,/dialog.oncancel=e=>e.preventDefault\(\)/);
  assert.match(fusion,/if\(t>=14\) return dialog.close\(\)/);
  assert.match(fusion,/document.hidden\) pause\(\); else resume\(\)/);
});
