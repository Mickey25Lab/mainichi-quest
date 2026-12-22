(function(root){
"use strict";
const master=typeof module==="object"&&module.exports?require("./vehicle-request-master.js"):root.MQVehicleRequestMaster;
const key="maique:vehicle-requests-v1";
const maxSelections=5, durationMs=120000;
const hiragana=s=>s.replace(/[\u30a1-\u30f6]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
const pendingKey="maique:vehicle-request-pending-v1";
function pending(storage){const rows=JSON.parse(storage.getItem(pendingKey)||"[]");if(!Array.isArray(rows))throw Error("Invalid pending store");return rows;}
function markPending(storage,{profileId,date}){if(!profileId)return;const rows=pending(storage).filter(r=>r.profileId!==profileId);storage.setItem(pendingKey,JSON.stringify([...rows,{profileId,date}]));}
function hasPending(storage,profileId,date){return pending(storage).some(r=>r.profileId===profileId&&r.date===date)&&!read(storage).some(r=>r.profileId===profileId&&r.date===date);}
const ids=new Set(master.map(x=>x.id));
const groups=[...new Set(master.map(x=>x.group))];
function read(storage){const raw=storage.getItem(key);if(raw===null)return [];const rows=JSON.parse(raw);if(!Array.isArray(rows))throw Error("Invalid vote store");return rows;}
function record(storage,{profileId,date,selected,skip=false,now=new Date()}){
 if(!profileId||!/^\d{4}-\d{2}-\d{2}$/.test(date)||(!skip&&(!Array.isArray(selected)||selected.length!==maxSelections||new Set(selected).size!==selected.length||selected.some(id=>!ids.has(id)))))return false;
 const rows=read(storage);if(rows.some(r=>r.profileId===profileId&&r.date===date))return false;
 storage.setItem(key,JSON.stringify([...rows,{profileId,date,selected:skip?[]:[...selected],skip,at:now.toISOString()}]));return true;
}
function ranking(rows){const counts=new Map();for(const row of rows)for(const id of new Set(row.selected||[]))if(ids.has(id))counts.set(id,(counts.get(id)||0)+1);
 let prev=-1,rank=0;return master.filter(x=>counts.has(x.id)).map(x=>({...x,votes:counts.get(x.id)})).sort((a,b)=>b.votes-a.votes).slice(0,10).map((x,i)=>{if(x.votes!==prev)rank=i+1;prev=x.votes;return {...x,rank};});}
function open({profileId,playerName="ぷれいやー",date,qa,valid,onClose=()=>{}}){
 if(document.getElementById("mq-vehicle-request"))return;
 let storage,rows;try{storage=qa?{getItem:()=>null,setItem:()=>{}}:root.localStorage;rows=read(storage);if(rows.some(r=>r.profileId===profileId&&r.date===date))return;}catch(e){console.error(e);return;}
 const selected=new Set();let group=null;const dialog=document.createElement("dialog");dialog.id="mq-vehicle-request";dialog.setAttribute("aria-label","のりものリクエスト");
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
 const button=(label,fn,cls)=>{const b=el("button",label,cls);b.type="button";b.addEventListener("click",fn);return b;};
 let timer=null,finished=false;const deadline=Date.now()+durationMs;
 const stopClock=()=>{if(timer!==null){root.clearInterval(timer);timer=null;}};
 const close=()=>{finished=true;stopClock();root.speechSynthesis?.cancel();dialog.close();dialog.remove();onClose();};
 dialog.addEventListener("cancel",e=>e.preventDefault());
 function commit(skip){if(finished)return;if(!valid()){close();return;}try{if(!record(storage,{profileId,date,selected:[...selected],skip})){close();return;}if(skip){close();return;}finished=true;stopClock();rows=qa?[{selected:[...selected]}]:read(storage);showRanking();}catch(e){error.textContent="ほぞんできなかったよ。もういちどためしてね。";}}
 const title=el("h1","のりものリクエスト");title.className="mq-vote-title";const intro=el("p","つぎにつくってほしい のりものを 5つ えらんでね！");
 const body=el("div",null,"mq-vote-body"),nav=el("nav"),list=el("div",null,"mq-vote-list"),footer=el("div",null,"mq-vote-footer"),slots=el("div",null,"mq-vote-slots"),status=el("strong"),error=el("p",null,"mq-vote-error");error.setAttribute("role","alert");
 const submit=button("これをつくって！",()=>commit(false),"mq-vote-primary"),skip=button("やめる",()=>commit(true),"mq-vote-skip");
 const selectionHeader=el("div",null,"mq-selection-heading");selectionHeader.append(el("strong",hiragana(String(playerName))+"がえらんだくるま"));
 const actions=el("div",null,"mq-vote-actions"),clock=el("div",null,"collection-time collection-time-panel mq-vote-clock"),seconds=el("strong","120");clock.append(document.createTextNode("あと"),seconds,document.createTextNode("秒"));clock.setAttribute("aria-label","のこりじかん");
 function tick(){if(finished)return;const remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));seconds.textContent=String(remaining);if(remaining===0)commit(selected.size!==maxSelections);}
 const rubyName=v=>{const ruby=el("ruby",v.name);ruby.append(el("rt",hiragana(v.reading)));return ruby;};
 let renderedGroup=null;function render(){const scroll=renderedGroup===group?list.scrollTop:0;renderedGroup=group;nav.replaceChildren();for(const g of groups){const b=button("",()=>{group=g;render();});const icons=["🚓","🚧","📦","🚌","🧹","🚜","🏎️","🛡️","🚆","✈️","🚢","🚀"];const icon=el("span",icons[groups.indexOf(g)],"mq-group-icon");icon.setAttribute("aria-hidden","true");b.append(icon,el("span",g.replace(/車/g,"くるま")));b.setAttribute("aria-pressed",String(g===group));nav.append(b);}
 list.replaceChildren();for(const v of master.filter(x=>x.group===group)){const card=el("div",null,"mq-vote-card");const b=button("",()=>{if(selected.has(v.id))selected.delete(v.id);else if(selected.size<maxSelections)selected.add(v.id);render();});b.append(rubyName(v));b.setAttribute("aria-pressed",String(selected.has(v.id)));b.disabled=selected.size===maxSelections&&!selected.has(v.id);card.classList.toggle("mq-card-selected",selected.has(v.id));const speak=button("🔊",()=>{if(!root.speechSynthesis||!root.SpeechSynthesisUtterance)return;root.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(v.reading);u.lang="ja-JP";root.speechSynthesis.speak(u);});speak.className="mq-vote-speak";speak.setAttribute("aria-label",v.name+"をよむ");card.append(b,speak);list.append(card);}
 list.scrollTop=scroll;slots.replaceChildren();for(const id of selected){const v=master.find(x=>x.id===id);const slot=el("div",null,"mq-vote-slot");const label=el("span",null,"mq-slot-name");label.append(rubyName(v));label.style.fontSize="clamp(11px,"+Math.min(2.1,23/v.name.length)+"vw,21px)";const remove=button("×",()=>{selected.delete(id);render();},"mq-slot-remove");remove.setAttribute("aria-label",v.name+"をはずす");slot.append(label,remove);slots.append(slot);}for(let i=selected.size;i<maxSelections;i++)slots.append(el("span","＋","mq-slot-empty"));status.className="mq-vote-count";status.textContent="あと"+(maxSelections-selected.size)+"だい";submit.disabled=selected.size!==maxSelections;status.classList.toggle("mq-vote-ready",selected.size===maxSelections);}
 function showRanking(){root.speechSynthesis?.cancel();dialog.classList.add("mq-ranking-mode");const heading=el("h2","🏆 のりもの ");const popular=el("ruby","人気");popular.append(el("rt","にんき"));heading.append(popular,document.createTextNode("ランキング"));dialog.replaceChildren(el("h1","🎉 リクエスト かんりょう！","mq-vote-title"),heading);const confetti=el("div",null,"mq-vote-confetti");confetti.setAttribute("aria-hidden","true");for(let i=0;i<24;i++){const piece=el("i");piece.style.setProperty("--i",i);confetti.append(piece);}dialog.append(confetti);const ol=el("ol",null,"mq-vote-ranking");for(const v of ranking(rows.filter(row=>qa||row.profileId===profileId))){const li=el("li");li.classList.toggle("mq-voted",selected.has(v.id));li.dataset.rank=String(v.rank);const name=el("span",null,"mq-rank-name");name.append(rubyName(v));li.append(el("strong",((["","🥇","🥈","🥉"][v.rank]||"")+" "+v.rank+"位")),name,el("strong",v.votes+"回"));ol.append(li);}const footer=el("div",null,"mq-vote-rank-footer");if(!qa)footer.append(el("small","このたんまつの リクエスト かいすう"));footer.append(el("span","またあしたも リクエストしてね！","mq-rank-tomorrow"),button("とじる",close,"mq-vote-primary"));const rankClock=el("div",null,"collection-time collection-time-panel mq-rank-clock"),rankSeconds=el("strong","20");rankClock.append(document.createTextNode("あと"),rankSeconds,document.createTextNode("秒"));rankClock.setAttribute("aria-label","のこりじかん");footer.append(rankClock);dialog.append(ol,footer);const rankDeadline=Date.now()+20000;timer=root.setInterval(()=>{const remaining=Math.max(0,Math.ceil((rankDeadline-Date.now())/1000));rankSeconds.textContent=String(remaining);if(remaining===0)close();},200); }
 actions.append(status,submit,skip,clock);footer.append(selectionHeader,slots,error,actions);body.append(nav,list,footer);dialog.append(title,intro,body);document.body.append(dialog);render();dialog.showModal();tick();if(!finished)timer=root.setInterval(tick,200);
}
function exportData(storage){return {schemaVersion:1,ballots:read(storage),ranking:ranking(read(storage))};}
const api={master,groups,read,record,ranking,open,markPending,hasPending,exportData,hiragana,maxSelections,durationMs};if(typeof module==="object"&&module.exports)module.exports=api;else root.MQVehicleRequest=api;
})(typeof globalThis!=="undefined"?globalThis:this);
