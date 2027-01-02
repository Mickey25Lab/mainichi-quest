const test=require("node:test"),assert=require("node:assert/strict"),api=require("../dist/scripts/vehicle-request.js");
function store(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}}
const selected=api.master.slice(0,5).map(x=>x.id);
test("65 unique candidates in 11 categories, approved order and image mapping",()=>{assert.equal(api.master.length,65);assert.equal(new Set(api.master.map(x=>x.id)).size,65);assert.equal(api.groups.length,11);assert.deepEqual(api.groups.map(g=>api.master.filter(x=>x.group===g).length),[5,8,6,5,7,3,8,3,6,10,4]);assert.equal(api.groups.at(-1),"うちゅうののりもの");assert.ok(api.master.every(x=>x.reading&&x.feature&&x.id==="request:"+x.name&&/^\d{3}_[a-z_0-9]+\.webp$/.test(x.image)));const fs=require("node:fs"),images=require("node:path").join(__dirname,"../dist/assets/vehicle-request");assert.deepEqual(api.master.map(x=>x.image).sort(),fs.readdirSync(images).sort());/* MQ-62: のりものになった車は候補から外し、お休みの車を入れる */const names=new Set(api.master.map(x=>x.name)),cars=require("../dist/scripts/vehicle-master.js").vehicles;for(const car of cars)assert.equal(names.has(car.nameJa),Boolean(car.resting),car.nameJa);assert.equal(names.has("パワーショベル"),false);});
test("one to five distinct eligible selections, separate profiles, daily skip",()=>{const s=store(),a={profileId:"a",date:"2026-12-21",selected};for(const bad of [[],[selected[0],selected[0]],api.master.slice(0,6).map(x=>x.id),Array(5).fill(selected[0]),[...selected.slice(0,4),"request:新幹線"]])assert.equal(api.record(s,{...a,selected:bad}),false);assert.equal(api.record(s,a),true);assert.equal(api.record(s,a),false);assert.equal(api.record(s,{...a,profileId:"b"}),true);assert.equal(api.record(s,{...a,date:"2026-12-22",skip:true}),true);assert.equal(api.record(s,{...a,date:"2026-12-22"}),false);assert.equal(api.ranking(api.read(s))[0].votes,2);const personal=api.ranking(api.read(s).filter(x=>x.profileId==="a"));assert.equal(personal[0].votes,1);assert.ok(personal.every(x=>x.rank===1));});
test("legacy ballots retained unchanged, excluded candidates omitted from ranking",()=>{const s=store(),legacy=[{profileId:"a",date:"2026-12-20",selected:[selected[0],"request:新幹線"],skip:false,at:"2026-12-20T00:00:00.000Z"}];s.setItem("maique:vehicle-requests-v1",JSON.stringify(legacy));assert.equal(api.record(s,{profileId:"a",date:"2026-12-21",selected}),true);assert.deepEqual(api.exportData(s).ballots[0],legacy[0]);assert.ok(!api.ranking(api.read(s)).some(x=>x.id==="request:新幹線"));assert.equal(api.ranking(api.read(s))[0].votes,2);});
test("pending opportunity scoped to profile/date and consumed",()=>{const s=store();api.markPending(s,{profileId:"a",date:"2026-12-21"});assert.equal(api.hasPending(s,"a","2026-12-21"),true);assert.equal(api.hasPending(s,"b","2026-12-21"),false);assert.equal(api.hasPending(s,"a","2026-12-22"),false);api.record(s,{profileId:"a",date:"2026-12-21",selected});assert.equal(api.hasPending(s,"a","2026-12-21"),false);assert.equal(api.exportData(s).ballots.length,1);});
test("hiragana and 60-second voting limit",()=>{assert.equal(api.hiragana("コンテナせん"),"こんてなせん");assert.equal(api.maxSelections,5);assert.equal(api.durationMs,60000);});

test("top ten includes long names, handles ties at cutoff and excludes zero votes",()=>{
 const ordered=[...api.master].sort((a,b)=>b.name.length-a.name.length);
 const rows=[{selected:ordered.slice(0,11).map(x=>x.id)},{selected:ordered.slice(0,9).map(x=>x.id)},{selected:[ordered[0].id]}];
 const top=api.ranking(rows);
 assert.equal(top.length,10);
 assert.equal(top[0].name,ordered[0].name);
 assert.deepEqual(top.map(x=>x.rank),[1,2,2,2,2,2,2,2,2,10]);
 assert.equal(top[9].votes,1);
});

test("manual confirmation saves exactly the chosen one to five vehicles",()=>{
 for(let count=1;count<=5;count++){
  const s=store(), choice=selected.slice(0,count);
  assert.equal(api.record(s,{profileId:"a",date:"2026-12-21",selected:choice}),true);
  assert.deepEqual(api.read(s)[0].selected,choice);
  assert.equal(api.ranking(api.read(s)).length,count);
 }
});

test("vote clock rounds up in tens and counts every final second",()=>{
 assert.deepEqual([60,59,51,50,49,40,39,30,29,20,19,11,10,9,8,7,6,5,4,3,2,1,0].map(api.displaySeconds),
                  [60,60,60,50,50,40,40,30,30,20,20,20,10,9,8,7,6,5,4,3,2,1,0]);
});


test("MQ-93 independent request/result durations and exact warning seconds",()=>{
 assert.equal(api.durationMs,60000);assert.equal(api.rankingDurationMs,30000);
 assert.equal(api.warningText(21),"");assert.equal(api.warningText(0),"");
 for(let n=20;n>=1;n--)assert.equal(api.warningText(n),`あと${n}びょう！ いそいでね！`);
 assert.equal(api.displaySeconds(19),20);assert.equal(api.displaySeconds(9),9);
});
test("MQ-93 timeout records zero to five selections without double counting or affecting other profiles",()=>{
 for(let n=0;n<=5;n++){
  const s=store(),date="2026-12-25",profileId="a",choice=selected.slice(0,n);
  const previous={profileId,date:"2026-12-24",selected:[selected[0]]};
  assert.equal(api.record(s,previous),true);
  api.markPending(s,{profileId,date});
  assert.equal(api.record(s,{profileId,date,selected:choice,skip:n===0}),true);
  assert.equal(api.hasPending(s,profileId,date),false);
  assert.equal(api.record(s,{profileId,date,selected:choice,skip:n===0}),false);
  assert.deepEqual(api.read(s)[1].selected,choice);
  assert.equal(api.ranking(api.read(s))[0].votes,n===0?1:2);
  assert.equal(api.record(s,{profileId:"b",date,selected:[selected[0]]}),true);
  assert.equal(api.ranking(api.read(s).filter(r=>r.profileId==="a"))[0].votes,n===0?1:2);
  assert.equal(api.record(s,{profileId,date:"2026-12-26",selected:[selected[0]]}),true);
 }
});
