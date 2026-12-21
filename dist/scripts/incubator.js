(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.MQIncubator=api;})(typeof globalThis!=="undefined"?globalThis:this,function(){
"use strict";
const slots=Object.freeze([{eggs:2,rate:10,color:"blue"},{eggs:5,rate:20,color:"purple"},{eggs:10,rate:30,color:"gold"}]);
function normalize(value){const v=value||{};const unlocked=Math.max(0,Math.min(slots.length,Math.floor(Number(v.unlocked)||0)));const used=new Set();return {unlocked,announced:Math.max(0,Math.min(unlocked,Math.floor(Number(v.announced)||0))),...(v.tutorialPending===true?{tutorialPending:true}:{}),targets:slots.map((_,i)=>{const t=v.targets?.[i];if(i>=unlocked||!Number.isInteger(t)||t<0||t>=20||used.has(t))return null;used.add(t);return t;})};}
function eligible(p){return Boolean(p?.egg&&(!p.hatched||(Number(p.fusionEnergy)||0)<300));}
function unlock(value,progress,trigger){const n=normalize(value);if(trigger){const count=progress.filter(p=>p?.egg).length;n.unlocked=Math.max(n.unlocked,slots.filter(s=>count>=s.eggs).length);}return n;}
function select(value,index,target,progress){const n=normalize(value);if(!Number.isInteger(index)||index<0||index>=n.unlocked) return n;if(target===null){n.targets[index]=null;return n;}if(!eligible(progress[target])||n.targets.some((t,i)=>i!==index&&t===target))return n;n.targets[index]=target;return n;}
function reconcile(value,previous,progress){const n=normalize(value);n.targets=n.targets.map(t=>t===null||!eligible(progress[t])||(previous[t]?.hatched!==progress[t]?.hatched)?null:t);return n;}
function distribute(value,progress,earned){const n=normalize(value);const next=progress.map(p=>({...p}));const rewards=[];const total=Math.max(0,Math.floor(Number(earned)||0));n.targets.forEach((target,index)=>{if(target===null)return;const p=next[target];if(!eligible(p)){n.targets[index]=null;return;}const amount=Math.floor(total*slots[index].rate/100);if(!amount)return;const key=p.hatched?"fusionEnergy":"energy",max=p.hatched?300:200;p[key]=Math.min(max,(Number(p[key])||0)+amount);if(p[key]>=max){const kind=p.hatched?"fusion":"buddy";if(kind==="buddy")p.hatched=true;n.targets[index]=null;rewards.push({vehicleIndex:target,kind,stage:kind==="buddy"?7:8,isNew:true,endsChallenge:true,incubatorSlot:index});}});return {state:n,progress:next,rewards};}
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
return {slots,normalize,eligible,unlock,select,reconcile,distribute,qaScenario};
});
