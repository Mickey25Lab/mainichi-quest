(function(root){
"use strict";
const master=typeof module==="object"&&module.exports?require("./vehicle-request-master.js"):root.MQVehicleRequestMaster;
const key="maique:vehicle-requests-v1";
const pendingKey="maique:vehicle-request-pending-v1";
function pending(storage){const rows=JSON.parse(storage.getItem(pendingKey)||"[]");if(!Array.isArray(rows))throw Error("Invalid pending store");return rows;}
function markPending(storage,{profileId,date}){if(!profileId)return;const rows=pending(storage).filter(r=>r.profileId!==profileId);storage.setItem(pendingKey,JSON.stringify([...rows,{profileId,date}]));}
function hasPending(storage,profileId,date){return pending(storage).some(r=>r.profileId===profileId&&r.date===date)&&!read(storage).some(r=>r.profileId===profileId&&r.date===date);}
const ids=new Set(master.map(x=>x.id));
const groups=[...new Set(master.map(x=>x.group))];
function read(storage){const raw=storage.getItem(key);if(raw===null)return [];const rows=JSON.parse(raw);if(!Array.isArray(rows))throw Error("Invalid vote store");return rows;}
function record(storage,{profileId,date,selected,skip=false,now=new Date()}){
 if(!profileId||!/^\d{4}-\d{2}-\d{2}$/.test(date)||(!skip&&(selected.length!==5||new Set(selected).size!==5||selected.some(id=>!ids.has(id)))))return false;
 const rows=read(storage);if(rows.some(r=>r.profileId===profileId&&r.date===date))return false;
 storage.setItem(key,JSON.stringify([...rows,{profileId,date,selected:skip?[]:[...selected],skip,at:now.toISOString()}]));return true;
}
function ranking(rows){const counts=new Map();for(const row of rows)for(const id of new Set(row.selected||[]))if(ids.has(id))counts.set(id,(counts.get(id)||0)+1);
 let prev=-1,rank=0;return master.filter(x=>counts.has(x.id)).map(x=>({...x,votes:counts.get(x.id)})).sort((a,b)=>b.votes-a.votes).slice(0,10).map((x,i)=>{if(x.votes!==prev)rank=i+1;prev=x.votes;return {...x,rank};});}
function open({profileId,date,qa,valid}){
 if(document.getElementById("mq-vehicle-request"))return;
 let storage,rows;try{storage=qa?{getItem:()=>null,setItem:()=>{}}:root.localStorage;rows=read(storage);if(rows.some(r=>r.profileId===profileId&&r.date===date))return;}catch(e){console.error(e);return;}
 const selected=new Set();let group=groups[Math.floor(Math.random()*groups.length)];const dialog=document.createElement("dialog");dialog.id="mq-vehicle-request";dialog.setAttribute("aria-label","のりものリクエスト");
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
 const button=(label,fn,cls)=>{const b=el("button",label,cls);b.type="button";b.addEventListener("click",fn);return b;};
 const close=()=>{root.speechSynthesis?.cancel();dialog.close();dialog.remove();};
 dialog.addEventListener("cancel",e=>e.preventDefault());
 function commit(skip){if(!valid()){close();return;}try{if(!record(storage,{profileId,date,selected:[...selected],skip})){close();return;}if(skip){close();return;}rows=qa?[{selected:[...selected]}]:read(storage);showRanking();}catch(e){error.textContent="ほぞんできなかったよ。もういちどためしてね。";}}
 const title=el("h1","のりものリクエスト");title.className="mq-vote-title";const intro=el("p","なかまにしたい のりものを 5つ えらぼう！");
 const body=el("div",null,"mq-vote-body"),nav=el("nav"),list=el("div",null,"mq-vote-list"),footer=el("div",null,"mq-vote-footer"),slots=el("div",null,"mq-vote-slots"),status=el("strong"),error=el("p",null,"mq-vote-error");error.setAttribute("role","alert");
 const submit=button("とうひょうする",()=>commit(false),"mq-vote-primary"),skip=button("スキップ",()=>commit(true));
 function render(){nav.replaceChildren();for(const g of groups){const b=button("",()=>{group=g;render();});const icons=["🚓","🚧","📦","🚌","🧹","🚜","🏎️","🛡️","🚆","✈️","🚢","🚀"];const icon=el("span",icons[groups.indexOf(g)],"mq-group-icon");icon.setAttribute("aria-hidden","true");b.append(icon,el("span",g));b.setAttribute("aria-pressed",String(g===group));nav.append(b);}
 list.replaceChildren();for(const v of master.filter(x=>x.group===group)){const card=el("div",null,"mq-vote-card");const b=button("",()=>{if(selected.has(v.id))selected.delete(v.id);else if(selected.size<5)selected.add(v.id);render();});const ruby=el("ruby",v.name);ruby.append(el("rt",v.reading));b.append(ruby);b.setAttribute("aria-pressed",String(selected.has(v.id)));b.disabled=selected.size===5&&!selected.has(v.id);const speak=button("🔊",()=>{if(!root.speechSynthesis||!root.SpeechSynthesisUtterance)return;root.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(v.reading);u.lang="ja-JP";root.speechSynthesis.speak(u);});speak.className="mq-vote-speak";speak.setAttribute("aria-label",v.name+"をよむ");card.append(b,speak);list.append(card);}
 slots.replaceChildren();for(const id of selected){const v=master.find(x=>x.id===id);slots.append(button(v.name+" ×",()=>{selected.delete(id);render();}));}for(let i=selected.size;i<5;i++)slots.append(el("span","＋"));status.className="mq-vote-count";status.textContent=selected.size+" / 5";submit.disabled=selected.size!==5;status.classList.toggle("mq-vote-ready",selected.size===5);}
 function showRanking(){root.speechSynthesis?.cancel();dialog.classList.add("mq-ranking-mode");dialog.replaceChildren(el("h1","🎉 リクエスト かんりょう！","mq-vote-title"),el("h2","🏆 のりもの にんきランキング TOP10"));const confetti=el("div",null,"mq-vote-confetti");confetti.setAttribute("aria-hidden","true");for(let i=0;i<24;i++){const piece=el("i");piece.style.setProperty("--i",i);confetti.append(piece);}dialog.append(confetti);const ol=el("ol",null,"mq-vote-ranking");for(const v of ranking(rows)){const li=el("li");li.classList.toggle("mq-voted",selected.has(v.id));li.dataset.rank=String(v.rank);const name=el("span",null,"mq-rank-name");const ruby=el("ruby",v.name);ruby.append(el("rt",v.reading));name.append(ruby);if(selected.has(v.id)){const star=el("span","★","mq-rank-star");star.setAttribute("aria-label","きょう とうひょうした のりもの");name.append(star);}li.append(el("strong",((["","🥇","🥈","🥉"][v.rank]||"")+" "+v.rank+"位")),name,el("strong",v.votes+"票"));ol.append(li);}const footer=el("div",null,"mq-vote-rank-footer");footer.append(el("small",qa?"QA：テスト投票":"この端末のプレイヤーの累積票"),button("とじる",close,"mq-vote-primary"));dialog.append(ol,footer);}
 body.append(nav,list);footer.append(status,slots,error,submit,skip);dialog.append(title,intro,body,footer);document.body.append(dialog);render();dialog.showModal();
}
function exportData(storage){return {schemaVersion:1,ballots:read(storage),ranking:ranking(read(storage))};}
const api={master,groups,read,record,ranking,open,markPending,hasPending,exportData};if(typeof module==="object"&&module.exports)module.exports=api;else root.MQVehicleRequest=api;
})(typeof globalThis!=="undefined"?globalThis:this);
