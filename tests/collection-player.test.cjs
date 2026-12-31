const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const {createPage}=require("./app-runtime-helper.cjs");
require("../dist/scripts/collection-player.js");
const {fitWidth,centerGroup}=globalThis.MQCollectionPlayer;

test("称号は、枠より長い時だけ横に縮め、隠れている間は決めない",()=>{
  const fit=(slot,label)=>{const style={transform:"前のまま"};fitWidth({clientWidth:slot},{offsetWidth:label,style});return style.transform;};
  assert.equal(fit(255,100),"scaleX(1)");
  assert.equal(fit(255,510),"scaleX(0.5)");
  assert.equal(fit(0,510),"前のまま");
  assert.equal(fit(255,0),"前のまま");
});

test("アバターと見出しの組は、いつも画面の中央に置く",()=>{
  for(const [occupiedLeft,occupiedRight] of [[321,247],[321,324]])for(const title of [100,508,1400]){
    const place=centerGroup({stage:1400,occupiedLeft,occupiedRight,avatar:83,title});
    const right=place.titleLeft+title*place.scale;
    assert.ok(Math.abs((place.avatarLeft+right)/2-700)<.01);
    assert.ok(Math.abs(place.titleLeft-place.avatarLeft-83-14)<.01);
    assert.ok(place.avatarLeft>=occupiedLeft+15.9&&right<=1400-occupiedRight-15.9);
    assert.equal(place.scale===1,title<600);
  }
});

test("プレイヤー詳細の絵は、アプリに入っている",()=>{
  const {document}=createPage();
  for(const place of ["#collection-player-plate img","#player-detail .player-detail-frame"]){
    const src=document.querySelector(place).getAttribute("src");
    assert.match(fs.readFileSync("dist/"+src).subarray(0,12).toString("latin1"),/^RIFF[^]{4}WEBP$/);
  }
});
