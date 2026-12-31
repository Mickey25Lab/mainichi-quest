(function(root){
"use strict";
const master=typeof module==="object"&&module.exports?require("./vehicle-request-master.js"):root.MQVehicleRequestMaster;
const {vehicleRequests:key,vehicleRequestPending:pendingKey}=(typeof module==="object"&&module.exports?require("./storage-keys.js"):root.MQStorageKeys).key;
const maxSelections=5, durationMs=60000, rankingDurationMs=30000;
function warningText(remaining){return remaining>0&&remaining<=20?`あと${remaining}びょう！ いそいでね！`:'';}
function displaySeconds(seconds){return seconds<=10?seconds:Math.ceil(seconds/10)*10;}
const hiragana=s=>s.replace(/[\u30a1-\u30f6]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
// MQ-154：保存に失敗したら記録し、同じ失敗をそのまま呼び出し元に伝える。記録の部品がなくても動く。
function save(storage,operation,storageKey,value){try{storage.setItem(storageKey,value);}catch(error){try{root.MQProfileStorage?.recordSaveFailure?.({operation,target:"vehicleRequest",key:storageKey,value,error,storage});}catch(_){}throw error;}}
function pending(storage){const rows=JSON.parse(storage.getItem(pendingKey)||"[]");if(!Array.isArray(rows))throw Error("Invalid pending store");return rows;}
function markPending(storage,{profileId,date}){if(!profileId)return;const rows=pending(storage).filter(r=>r.profileId!==profileId);save(storage,"markPending",pendingKey,JSON.stringify([...rows,{profileId,date}]));}
function hasPending(storage,profileId,date){return pending(storage).some(r=>r.profileId===profileId&&r.date===date)&&!read(storage).some(r=>r.profileId===profileId&&r.date===date);}
const ids=new Set(master.map(x=>x.id));
const groups=[...new Set(master.map(x=>x.group))];
function read(storage){const raw=storage.getItem(key);if(raw===null)return [];const rows=JSON.parse(raw);if(!Array.isArray(rows))throw Error("Invalid vote store");return rows;}
function record(storage,{profileId,date,selected,skip=false,now=new Date()}){
 if(!profileId||!/^\d{4}-\d{2}-\d{2}$/.test(date)||(!skip&&(!Array.isArray(selected)||selected.length<1||selected.length>maxSelections||new Set(selected).size!==selected.length||selected.some(id=>!ids.has(id)))))return false;
 const rows=read(storage);if(rows.some(r=>r.profileId===profileId&&r.date===date))return false;
 save(storage,"record",key,JSON.stringify([...rows,{profileId,date,selected:skip?[]:[...selected],skip,at:now.toISOString()}]));return true;
}
function ranking(rows){const counts=new Map();for(const row of rows)for(const id of new Set(row.selected||[]))if(ids.has(id))counts.set(id,(counts.get(id)||0)+1);
 let prev=-1,rank=0;return master.filter(x=>counts.has(x.id)).map(x=>({...x,votes:counts.get(x.id)})).sort((a,b)=>b.votes-a.votes).slice(0,10).map((x,i)=>{if(x.votes!==prev)rank=i+1;prev=x.votes;return {...x,rank};});}
function open({profileId,playerName="ぷれいやー",date,qa,valid,onClose=()=>{}}){
 if(document.getElementById("mq-vehicle-request"))return;
 let storage,rows;try{storage=qa?{getItem:()=>null,setItem:()=>{}}:root.localStorage;rows=read(storage);if(rows.some(r=>r.profileId===profileId&&r.date===date))return;}catch(e){console.error(e);return;}
 const selected=new Set();let group=null;const dialog=document.createElement("dialog");dialog.id="mq-vehicle-request";dialog.setAttribute("aria-label","5だいえらんでね");
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
 const button=(label,fn,cls)=>{const b=el("button",label,cls);b.type="button";b.addEventListener("click",fn);return b;};
 let timer=null,finished=false;let deadline=null;
 const stopClock=()=>{if(timer!==null){root.clearInterval(timer);timer=null;}};
 let quitConfirm=null;
 const closeQuitConfirm=()=>{if(!quitConfirm)return;quitConfirm.close();quitConfirm.remove();quitConfirm=null;};
 // The 60-second clock keeps running underneath; expiry closes this and shows the result.
 function openQuitConfirm(){
   if(finished||quitConfirm)return;
   quitConfirm=el("dialog",null,"answer-confirm quit-confirm mq-request-quit-confirm");
   quitConfirm.setAttribute("aria-labelledby","mq-request-quit-title");
   const card=el("div",null,"answer-confirm-card quit-confirm-card"),heading=el("h2","えらぶのをやめる？"),message=el("p"),detail=el("span"),actions=el("div",null,"answer-confirm-actions quit-confirm-actions");
   heading.id="mq-request-quit-title";
   detail.append(document.createTextNode("やめると、きょうは もう"),el("br"),document.createTextNode("えらべないよ。"));
   message.append(detail,el("strong","やめていい？"));
   const keep=button("つづける",closeQuitConfirm,"quit-confirm-continue");
   actions.append(button("やめる",()=>{closeQuitConfirm();commit(true);},"quit-confirm-cancel"),keep);
   card.append(heading,message,actions);quitConfirm.append(card);
   quitConfirm.addEventListener("cancel",e=>{e.preventDefault();closeQuitConfirm();});
   document.body.append(quitConfirm);quitConfirm.showModal();keep.focus();
 }
 const close=()=>{finished=true;stopClock();closeQuitConfirm();dialog.close();dialog.remove();onClose();};
 dialog.addEventListener("cancel",e=>e.preventDefault());
 function commit(skip,expired=false){if(finished)return;if(!valid()){close();return;}try{if(!record(storage,{profileId,date,selected:[...selected],skip:skip||(expired&&selected.size===0)})){close();return;}if(skip){close();return;}finished=true;stopClock();rows=qa?[{selected:[...selected]}]:read(storage);showRanking();}catch(e){error.textContent="ほぞんできなかったよ。もういちどためしてね。";}}
 const title=el("h1","5だいえらんでね");title.className="mq-vote-title";const titleWrap=el("div",null,"mq-request-title-wrap"),warning=el("div",null,"mq-request-warning");warning.hidden=true;titleWrap.append(title,warning);const intro=el("p","こんど つくってほしい のりものを");
 const body=el("div",null,"mq-vote-body"),nav=el("nav"),list=el("div",null,"mq-vote-list"),footer=el("div",null,"mq-vote-footer"),slots=el("div",null,"mq-vote-slots"),status=el("strong"),error=el("p",null,"mq-vote-error");error.setAttribute("role","alert");
 const submit=button("これをつくって！",()=>commit(false),"mq-vote-primary"),skip=button("やめる",openQuitConfirm,"mq-vote-skip");
 const selectionHeader=el("div",null,"mq-selection-heading");selectionHeader.append(el("strong",hiragana(String(playerName))+"がえらんだのりもの"));
 const actions=el("div",null,"mq-vote-actions"),clock=el("div",null,"collection-time collection-time-panel mq-vote-clock"),seconds=el("strong",String(durationMs/1000));clock.append(document.createTextNode("あと"),seconds,document.createTextNode("秒"));clock.setAttribute("aria-label","のこりじかん");
 function tick(){if(finished)return;const remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));const shown=String(displaySeconds(remaining));if(seconds.textContent!==shown)seconds.textContent=shown;const message=warningText(remaining);warning.hidden=!message;if(warning.textContent!==message)warning.textContent=message;if(remaining===0){closeQuitConfirm();commit(false,true);}}
 const rubyName=(v,card=false)=>{const ruby=el("ruby");ruby.append(card?el("span",v.name,"mq-card-name"):v.name);if(v.name.length>=12)ruby.className="mq-long-name";ruby.append(el("rt",hiragana(v.reading)));return ruby;};

 const colors=["#d9f2ff","#fff0bd","#d9f3d7","#ffe1ed","#d7e9ff","#e5f5c8","#ffe1bb","#eadcff","#cff5fa","#cee7ff","#e9e0ff"];
 const image=v=>{const img=el("img",null,"mq-request-image");img.src="./assets/vehicle-request/"+v.image;img.alt="";img.loading="lazy";img.width=350;img.height=350;return img;};
 const cards=new Map();
 function updateCount(){
   status.textContent="あと"+(maxSelections-selected.size)+"だい";
   submit.disabled=selected.size===0;
   status.classList.toggle("mq-vote-ready",selected.size===maxSelections);
 }
 function emptySlot(){return el("span","＋","mq-slot-empty");}
 function toggle(v){
   const wasFull=selected.size===maxSelections;
   const {card,b}=cards.get(v.id);
   if(selected.has(v.id)){
     const index=[...selected].indexOf(v.id);
     selected.delete(v.id);
     slots.children[index].remove();
     slots.append(emptySlot());
   }else{
     if(wasFull)return;
     const slot=button("",()=>toggle(v),"mq-vote-slot");
     slot.setAttribute("aria-label",v.name+"をはずす");
     const label=el("span",null,"mq-slot-name");
     label.append(rubyName(v));
     slot.append(image(v),label,el("span","×","mq-slot-remove"));
     slots.children[selected.size].replaceWith(slot);
     selected.add(v.id);
   }
   b.setAttribute("aria-pressed",String(selected.has(v.id)));
   card.classList.toggle("mq-card-selected",selected.has(v.id));
   const full=selected.size===maxSelections;
   if(full!==wasFull){
     for(const [id,entry] of cards)entry.b.disabled=full&&!selected.has(id);
   }
   updateCount();
 }
 function buildGallery(){
   for(const [i,g] of groups.entries()){
     const section=el("section",null,"mq-vote-category");
     section.style.setProperty("--category-color",colors[i]);
     section.append(el("h2",g.replace(/車/g,"くるま")));
     const grid=el("div",null,"mq-vote-grid");
     for(const v of master.filter(x=>x.group===g)){
       const card=el("div",null,"mq-vote-card");
       const b=button("",()=>toggle(v));
       b.append(image(v),rubyName(v,true));
       b.setAttribute("aria-pressed","false");
       card.append(b);
       grid.append(card);
       cards.set(v.id,{card,b});
     }
     section.append(grid);
     list.append(section);
   }
   for(let i=0;i<maxSelections;i++)slots.append(emptySlot());
   status.className="mq-vote-count";
   updateCount();
 }
 function showRanking(){dialog.classList.add("mq-ranking-mode");const heading=el("h2","🏆 のりもの ");const popular=el("ruby","人気");popular.append(el("rt","にんき"));heading.append(popular,document.createTextNode("ランキング"));dialog.replaceChildren(el("h1","🎉 リクエスト できたよ！","mq-vote-title"),heading);const confetti=el("div",null,"mq-vote-confetti");confetti.setAttribute("aria-hidden","true");for(let i=0;i<24;i++){const piece=el("i");piece.style.setProperty("--i",i);confetti.append(piece);}dialog.append(confetti);const ol=el("ol",null,"mq-vote-ranking");const top=ranking(rows.filter(row=>qa||row.profileId===profileId));for(const v of top){const li=el("li");li.classList.toggle("mq-voted",selected.has(v.id));li.dataset.rank=String(v.rank);const name=el("span",null,"mq-rank-name");name.append(rubyName(v));li.append(image(v),el("strong",((["","🥇","🥈","🥉"][v.rank]||"")+" "+v.rank+"位")),name,el("strong",v.votes+"回"));if(selected.has(v.id))li.append(el("span","えらんだよ！","mq-rank-selected-label"));ol.append(li);}if(!top.length)ol.append(el("p","まだ リクエストがないよ","mq-rank-empty"));const footer=el("div",null,"mq-vote-rank-footer");if(!qa)footer.append(el("small","じぶんの リクエスト かいすう"));footer.append(el("span","またあしたも リクエストしてね！","mq-rank-tomorrow"),button("とじる",close,"mq-vote-primary"));const rankClock=el("div",null,"collection-time collection-time-panel mq-rank-clock"),rankSeconds=el("strong",String(rankingDurationMs/1000));rankClock.append(document.createTextNode("あと"),rankSeconds,document.createTextNode("秒"));rankClock.setAttribute("aria-label","のこりじかん");footer.append(rankClock);dialog.append(ol,footer);const rankDeadline=Date.now()+rankingDurationMs;timer=root.setInterval(()=>{const remaining=Math.max(0,Math.ceil((rankDeadline-Date.now())/1000));rankSeconds.textContent=String(remaining);if(remaining===0)close();},200); }
 actions.append(status,submit,skip,clock);footer.append(selectionHeader,slots,error,actions);body.append(list,footer);
 const startPanel=el("div",null,"mq-request-start");
 intro.append(el("br"),el("strong","5だい"),document.createTextNode(" えらんでね！"),el("br"),el("span","がんばって つくるよ！"));
 const start=button("OK",()=>{
   if(finished||deadline!==null)return;
   if(!valid()){close();return;}
   dialog.replaceChildren(titleWrap,body);
   buildGallery();
   deadline=Date.now()+durationMs;
   tick();
   if(!finished)timer=root.setInterval(tick,200);
 },"mq-vote-primary");
 startPanel.append(intro,start);
 dialog.append(startPanel);
 document.body.append(dialog);
 dialog.showModal();
}
function exportData(storage){return {schemaVersion:1,ballots:read(storage),ranking:ranking(read(storage))};}
const api={master,groups,read,record,ranking,open,markPending,hasPending,exportData,hiragana,maxSelections,durationMs,rankingDurationMs,warningText,displaySeconds};if(typeof module==="object"&&module.exports)module.exports=api;else root.MQVehicleRequest=api;
})(typeof globalThis!=="undefined"?globalThis:this);
