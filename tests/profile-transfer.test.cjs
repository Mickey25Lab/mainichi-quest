const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const script = fs.readFileSync(path.join(__dirname, "../dist/scripts/profile-transfer.js"), "utf8");
const ORIGINS = ["https://mickey25lab.github.io", "https://mainichi-quest-63c.pages.dev"];
const KEY = "warizan-robot:profiles-v1";
const ACTIVE = "warizan-robot:active-profile-id-v1";
const profile = {
  profileId:"minato-original-id",displayName:"ミナト",progress:{rewardProgressPhase1:[{energy:76}],recentVehicles:[1]},
  collection:{stages:[4]},bestRecords:{bestTimeMs:12345},pointLedger:{total:432,observedProgress:[]},
  energyCapsuleCount:8,enabledModes:{phonics:true}
};
const original = {
  [KEY]:JSON.stringify({schemaVersion:1,profiles:[profile]}),
  [ACTIVE]:profile.profileId,
  "warizan-robot:profile-migration-v1":JSON.stringify({migrationCompleted:true})
};
let browser;
test.before(async()=>{browser=await chromium.launch({headless:true});});
test.after(async()=>{await browser.close();});
async function pageAt(origin, initial={}) {
  const context=await browser.newContext({acceptDownloads:true});
  await context.route("**/*",route=>route.fulfill({status:200,contentType:"text/html",body:
    '<html><body><div id="admin-panel-overlay"><section class="profile-card"></section></div>'+
    '<div id="profile-setup-overlay"><form></form></div></body></html>'}));
  const page=await context.newPage();
  await page.goto(origin+"/");
  await page.evaluate(entries=>{for(const [key,value] of Object.entries(entries))localStorage.setItem(key,value);},initial);
  await page.addScriptTag({content:script});
  return {page,context};
}
async function exportData(page) {
  await page.locator("#mq-transfer-open").click();
  const downloadPromise=page.waitForEvent("download");
  await page.getByRole("button",{name:"① データを書き出す"}).click();
  const download=await downloadPromise;
  const payload=JSON.parse(fs.readFileSync(await download.path(),"utf8"));
  return {payload,download};
}
async function importData(page,payload,approve=true) {
  await page.evaluate(approve=>{
    window.confirm=()=>approve;
    window.prompt=()=>approve?"移行":"キャンセル";
  },approve);
  const fileInput=page.locator('input[type="file"]');
  await page.locator('#mq-transfer-dialog [role="status"]').evaluate(el=>el.textContent="");
  await fileInput.setInputFiles({name:"transfer.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(payload))});
  await page.waitForFunction(()=>/保存完了|読み込み中止|キャンセルしました/.test(document.querySelector('#mq-transfer-dialog [role="status"]').textContent));
  return await page.locator('#mq-transfer-dialog [role="status"]').textContent();
}
test("round-trip: all saved keys, profile IDs and progress retained; source unchanged",async t=>{
  const src=await pageAt(ORIGINS[0],original);t.after(()=>src.context.close());
  const {payload,download}=await exportData(src.page);
  assert.match(download.suggestedFilename(),/^maique-transfer-/);
  assert.deepEqual(payload.entries,original);
  const srcAfter=await src.page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(key=>[key,localStorage.getItem(key)])));
  assert.deepEqual(srcAfter,original);
  const dest=await pageAt(ORIGINS[1]);t.after(()=>dest.context.close());
  await dest.page.locator("#profile-setup-overlay button").click();
  const status=await importData(dest.page,payload);
  assert.match(status,/保存完了/);
  const target=await dest.page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(key=>[key,localStorage.getItem(key)])));
  assert.deepEqual(target,original);
  await dest.page.reload();
  assert.equal(await dest.page.evaluate(key=>localStorage.getItem(key),KEY),original[KEY]);
});
test("developer-mode note stays on the device: it is not exported (MQ-161)",async t=>{
  const note={"mq-developer:access-v1":JSON.stringify({schemaVersion:1,developer:true,accountId:"acc_"+"1".repeat(32),pinHash:"a".repeat(64)})};
  const src=await pageAt(ORIGINS[1],{...original,...note});t.after(()=>src.context.close());
  const {payload}=await exportData(src.page);
  assert.deepEqual(payload.entries,original);
  assert.equal(JSON.stringify(payload).includes("developer"),false);
  assert.equal(await src.page.evaluate(()=>localStorage.getItem("mq-developer:access-v1")),note["mq-developer:access-v1"]);
});
test("existing destination profile cannot be overwritten",async t=>{
  const src=await pageAt(ORIGINS[0],original);t.after(()=>src.context.close());
  const {payload}=await exportData(src.page);
  const prior={[KEY]:JSON.stringify({schemaVersion:1,profiles:[{...profile,profileId:"sumire",displayName:"スミレ"}]}),[ACTIVE]:"sumire"};
  const dst=await pageAt(ORIGINS[1],prior);t.after(()=>dst.context.close());
  await dst.page.locator("#mq-transfer-open").click();
  assert.match(await importData(dst.page,payload),/上書き禁止/);
  assert.deepEqual(await dst.page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(key=>[key,localStorage.getItem(key)]))),prior);
});
test("invalid payload, same origin, unknown key and rejected confirmation make no changes",async t=>{
  const dst=await pageAt(ORIGINS[1]);t.after(()=>dst.context.close());
  await dst.page.locator("#mq-transfer-open").click();
  const base={format:"maique-profile-transfer-v1",sourceOrigin:ORIGINS[0],entries:original};
  for(const invalid of [{...base,sourceOrigin:ORIGINS[1]},{...base,entries:{...original,other:"bad"}},{...base,entries:{...original,[ACTIVE]:"other"}},{...base,entries:{...original,[KEY]:"not-json"}}]) {
    assert.match(await importData(dst.page,invalid),/中止/);
    assert.equal(await dst.page.evaluate(()=>localStorage.length),0);
  }
  assert.match(await importData(dst.page,base,false),/キャンセル/);
  assert.equal(await dst.page.evaluate(()=>localStorage.length),0);
});
test("write failure rolls back only values created by import",async t=>{
  const dst=await pageAt(ORIGINS[1]);t.after(()=>dst.context.close());
  await dst.page.locator("#mq-transfer-open").click();
  await dst.page.evaluate(()=>{
    const originalSet=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key==="warizan-robot:profile-migration-v1")throw new Error("simulated quota");
      return originalSet.call(this,key,value);
    };
    window.confirm=()=>true;window.prompt=()=>"移行";
  });
  const payload={format:"maique-profile-transfer-v1",sourceOrigin:ORIGINS[0],entries:original};
  assert.match(await importData(dst.page,payload),/書き込み分を取り消しました/);
  assert.equal(await dst.page.evaluate(()=>localStorage.length),0);
});
// MQ-154：保存の失敗は記録するが、取り消しと照合の邪魔をしないよう、保存領域には何も書かない。
test("write failure is recorded in memory only; rollback and messages are unchanged; the record is never exported",async t=>{
  const storageScript=fs.readFileSync(path.join(__dirname,"../dist/scripts/profile-storage.js"),"utf8");
  const dst=await pageAt(ORIGINS[1]);t.after(()=>dst.context.close());
  await dst.page.addScriptTag({content:storageScript});
  await dst.page.locator("#mq-transfer-open").click();
  await dst.page.evaluate(()=>{
    const originalSet=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key==="warizan-robot:profile-migration-v1")throw new DOMException("Setting the value of '"+key+"' exceeded the quota.","QuotaExceededError");
      return originalSet.call(this,key,value);
    };
    window.restoreSetItem=()=>{Storage.prototype.setItem=originalSet;};
    window.confirm=()=>true;window.prompt=()=>"移行";
  });
  const payload={format:"maique-profile-transfer-v1",sourceOrigin:ORIGINS[0],entries:original};
  assert.match(await importData(dst.page,payload),/書き込み分を取り消しました.*exceeded the quota/);
  assert.equal(await dst.page.evaluate(()=>localStorage.length),0,"記録のために、移行先へ何も書かない");
  const records=await dst.page.evaluate(()=>window.MQProfileStorage.getSaveFailureDiagnostics());
  assert.equal(records.length,1);
  assert.deepEqual([records[0].operation,records[0].target,records[0].errorName],["importProfiles","transfer","QuotaExceededError"]);
  assert.ok(records[0].bytes>0);
  for(const word of ["warizan-robot:","ミナト",profile.profileId])assert.ok(!JSON.stringify(records).includes(word),"記録に "+word+" を書かない");
  // 失敗の後でも、同じ移行先へ読み込み直せる。
  await dst.page.evaluate(()=>window.restoreSetItem());
  assert.match(await importData(dst.page,payload),/保存完了/);
  // 控えのキーが端末にあっても、書き出しには入らない。
  const diagnosticsKey=await dst.page.evaluate(()=>{
    const key=window.MQProfileStorage.saveFailureStorageKey;
    localStorage.setItem(key,JSON.stringify(window.MQProfileStorage.getSaveFailureDiagnostics()));
    return key;
  });
  const downloadPromise=dst.page.waitForEvent("download");
  await dst.page.getByRole("button",{name:"① データを書き出す"}).click();
  const exported=JSON.parse(fs.readFileSync(await (await downloadPromise).path(),"utf8"));
  assert.deepEqual(exported.entries,original);
  assert.ok(!JSON.stringify(exported).includes(diagnosticsKey));
});


test("last profile deletion works on either origin with backup and leaves destination importable",async t=>{
  for(const origin of ORIGINS){
    const prior={...original,"warizan-robot:bgm-enabled-v1":"false"};
    const dst=await pageAt(origin,prior);t.after(()=>dst.context.close());
    await dst.page.locator("#mq-transfer-open").click();
    await dst.page.evaluate(()=>{window.confirm=()=>true;window.prompt=()=>"ミナト";});
    const downloaded=dst.page.waitForEvent("download");
    await dst.page.getByRole("button",{name:"選択したプロフィールを削除"}).click();
    const file=await downloaded;
    assert.match(file.suggestedFilename(),/^maique-before-profile-delete-/);
    assert.deepEqual(JSON.parse(fs.readFileSync(await file.path(),"utf8")).entries,prior);
    assert.equal(await dst.page.evaluate(()=>localStorage.length),0);
    assert.match(await dst.page.locator('#mq-transfer-dialog [role="status"]').textContent(),/削除が完了/);
  }
});
test("deleting one profile preserves other profiles, active ID and unrelated data",async t=>{
  const papa={...profile,profileId:"papa-id",displayName:"Papa"};
  const minato={...profile,profileId:"minato-id",displayName:"Minato"};
  const prior={[KEY]:JSON.stringify({schemaVersion:1,profiles:[papa,minato]}),[ACTIVE]:"papa-id",
    "warizan-robot:profile-qa-state-v1":JSON.stringify({"papa-id":{qaEnabled:true},"minato-id":{qaEnabled:false}}),
    "warizan-robot:bgm-enabled-v1":"false"};
  const dst=await pageAt(ORIGINS[1],prior);t.after(()=>dst.context.close());
  await dst.page.locator("#mq-transfer-open").click();
  await dst.page.evaluate(()=>{window.confirm=()=>true;window.prompt=()=>"Papa";});
  const downloaded=dst.page.waitForEvent("download");
  await dst.page.getByRole("button",{name:"選択したプロフィールを削除"}).click();
  await downloaded;
  const saved=await dst.page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(key=>[key,localStorage.getItem(key)])));
  assert.deepEqual(JSON.parse(saved[KEY]).profiles,[minato]);
  assert.equal(saved[ACTIVE],"minato-id");
  assert.deepEqual(JSON.parse(saved["warizan-robot:profile-qa-state-v1"]),{"minato-id":{qaEnabled:false}});
  assert.equal(saved["warizan-robot:bgm-enabled-v1"],"false");
});
test("profile deletion refusal and cancellation leave existing data unchanged",async t=>{
  const dst=await pageAt(ORIGINS[1],original);t.after(()=>dst.context.close());
  await dst.page.locator("#mq-transfer-open").click();
  await dst.page.evaluate(()=>{window.confirm=()=>true;window.prompt=()=>"wrong-name";});
  const downloaded=dst.page.waitForEvent("download");
  await dst.page.getByRole("button",{name:"選択したプロフィールを削除"}).click();
  await downloaded;
  assert.deepEqual(await dst.page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(key=>[key,localStorage.getItem(key)]))),original);
  await dst.page.evaluate(()=>{window.confirm=()=>false;});
  await dst.page.getByRole("button",{name:"選択したプロフィールを削除"}).click();
  assert.deepEqual(await dst.page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(key=>[key,localStorage.getItem(key)]))),original);
});
