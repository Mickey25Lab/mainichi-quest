(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.MQIncubator=api;})(typeof globalThis!=="undefined"?globalThis:this,function(){
"use strict";
const slots=Object.freeze([{eggs:2,rate:10,color:"blue"},{eggs:5,rate:20,color:"purple"},{eggs:10,rate:30,color:"gold"}]);
// 乗り物は一覧の末尾に追加され、一覧での位置がそのまま保存上の番号になる（MQ-145）。
// 台数は app.js が決めるため、ここでは台数を固定せず、番号の形と上限だけを確かめる。
// 上限は profile-storage.js の MAX_VEHICLE_SLOTS と同じ。壊れたデータを受け付けないための値で、台数の決まりではない。
const MAX_VEHICLE_SLOTS=1000;
function validIndex(t){return Number.isInteger(t)&&t>=0&&t<MAX_VEHICLE_SLOTS;}
// 育成状況の一覧より先の番号は、新しい版で保存された、この版が知らない乗り物。読まず、変えず、そのまま残す。
function unknownVehicle(t,progress){return t>=progress.length;}
// Optional per-vehicle display history; legacy saves have no baseline.
function history(value){const out={};for(const [k,v] of Object.entries(value||{})){if(!/^(?:0|[1-9][0-9]{0,2})$/.test(k)||!v||typeof v.hatched!=="boolean"||!Number.isInteger(v.energy)||v.energy<0||v.energy>(v.hatched?300:200))continue;out[k]={hatched:v.hatched,energy:v.energy};}return out;}
function snapshot(p){return {hatched:!!p.hatched,energy:Math.max(0,Math.min(p.hatched?300:200,Math.floor(Number(p.hatched?p.fusionEnergy:p.energy)||0)))};}
function previousEnergy(model,target,p){const now=snapshot(p),before=model.seen?.[target];if(!before)return null;const energy=before.hatched===now.hatched?before.energy:0;return energy<now.energy?energy:null;}
function remember(value,progress){const n=normalize(value);for(const t of n.targets){if(t!==null&&progress[t]?.egg)n.seen[t]=snapshot(progress[t]);}return n;}
function normalize(value){const v=value||{};const unlocked=Math.max(0,Math.min(slots.length,Math.floor(Number(v.unlocked)||0)));const used=new Set();return {unlocked,seen:history(v.seen),announced:Math.max(0,Math.min(unlocked,Math.floor(Number(v.announced)||0))),...(v.tutorialPending===true?{tutorialPending:true}:{}),targets:slots.map((_,i)=>{const t=v.targets?.[i];if(i>=unlocked||!validIndex(t)||used.has(t))return null;used.add(t);return t;})};}
function eligible(p){return Boolean(p?.egg&&(!p.hatched||(Number(p.fusionEnergy)||0)<300));}
function unlock(value,progress,trigger){const n=normalize(value);if(trigger){const count=progress.filter(p=>p?.egg).length;n.unlocked=Math.max(n.unlocked,slots.filter(s=>count>=s.eggs).length);}return n;}
function select(value,index,target,progress){const n=normalize(value);if(!Number.isInteger(index)||index<0||index>=n.unlocked) return n;if(target===null){n.targets[index]=null;return n;}if(!eligible(progress[target])||n.targets.some((t,i)=>i!==index&&t===target))return n;n.targets[index]=target;n.seen[target]=snapshot(progress[target]);return n;}
function reconcile(value,previous,progress){
  const n=normalize(value);
  n.targets=n.targets.map(t=>{
    if(t===null)return null;
    if(unknownVehicle(t,progress))return t;
    if(!eligible(progress[t]))return null;
    const now=snapshot(progress[t]),start=snapshot(previous[t]||{});
    // Carry forward only unseen incubator gains in the same growth stage.
    const unseen=start.hatched===now.hatched && n.seen[t]
      ? start.energy-(previousEnergy(n,t,previous[t])??start.energy) : 0;
    n.seen[t]={...now,energy:Math.max(0,now.energy-unseen)};
    return t;
  });
  return n;
}
function distribute(value,progress,earned){const n=normalize(value);const next=progress.map(p=>({...p}));const rewards=[];const total=Math.max(0,Math.floor(Number(earned)||0));n.targets.forEach((target,index)=>{if(target===null||unknownVehicle(target,next))return;const p=next[target];if(!eligible(p)){n.targets[index]=null;return;}const amount=Math.floor(total*slots[index].rate/100);if(!amount)return;const key=p.hatched?"fusionEnergy":"energy",max=p.hatched?300:200;p[key]=Math.min(max,(Number(p[key])||0)+amount);if(p[key]>=max){const kind=p.hatched?"fusion":"buddy";if(kind==="buddy"){p.hatched=true;}else{p.beastEnergy=0;n.targets[index]=null;}rewards.push({vehicleIndex:target,kind,stage:kind==="buddy"?7:8,isNew:true,endsChallenge:true,incubatorSlot:index});}});return {state:n,progress:next,rewards};}
function qaScenario(key){
  const spec={
    "incubator-key":{eggs:1,unlocked:0,charge:8},
    "incubator-blue":{eggs:2,unlocked:1},
    "incubator-purple":{eggs:4,unlocked:1,charge:8},
    "incubator-gold":{eggs:9,unlocked:2,charge:8},
    "incubator-all":{eggs:10,unlocked:3},
    "incubator-growth":{eggs:10,unlocked:3,growth:true}
  }[key];
  if(!spec)throw new Error("unknown incubator QA scenario");
  const progress=Array.from({length:20},(_,i)=>({discovered:true,friendship:5,friendly:true,stage:5,masterMedal:true,egg:i>0&&i<=spec.eggs,hatched:i>0&&i<=spec.eggs&&i%2===0,energy:i===0&&spec.charge?499:i>0&&i<=spec.eggs?50:0,fusionEnergy:0}));
  progress.forEach(p=>{if(p.hatched)p.energy=200;});
  let state=normalize({unlocked:spec.unlocked,announced:spec.unlocked});
  if(spec.growth){
    progress[1].energy=199;progress[2].fusionEnergy=299;progress[3].energy=199;
    state=select(select(select(state,0,1,progress),1,2,progress),2,3,progress);
  }
  return {progress,state,charge:spec.charge||0};
}
return {slots,normalize,eligible,unlock,select,reconcile,distribute,qaScenario,previousEnergy,remember};
});
