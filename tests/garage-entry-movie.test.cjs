const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const app = fs.readFileSync(path.join(__dirname,"../dist/app.js"),"utf8");
const section = (a,b) => app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)+a.length));
// The transition resolves only after its fade; the wrapper then starts the browsing timer.
const assertTimerStartsAfterTransition=()=>{
  const wrapper=section("function playGarageEntryMovie(","async function playGarageEntryTransition(");
  const transition=wrapper.indexOf("await playGarageEntryTransition(");
  const deadline=wrapper.search(/state\.collectionDeadline\s*=\s*Date\.now\(\)\s*\+\s*durationMs/);
  assert.ok(transition>=0 && deadline>transition);
};
test("garage movie only wraps browse entry paths",()=>{
  assert.match(section("function openCollection(","function updateCollectionClock"),/playGarageEntryMovie/);
  assert.match(section("function openNormalCollectionAfterPhonicsReward(","function finishDailyQuestBonusToCollection"),/playGarageEntryMovie/);
  assert.doesNotMatch(section("function openPhonicsRewardSelection(","let capsuleSelecting"),/playGarageEntryMovie/);
  assert.equal((app.match(/playGarageEntryMovie\(/g)||[]).length,3);
});
test("movie failure releases overlay and browsing timer starts after fade",()=>{
  const body=section("function playGarageEntryMovie(","function openNormalCollectionAfterPhonicsReward(");
  assert.match(body,/video\.addEventListener\("error", \(\) => finish\(\)/);
  assert.match(body,/setTimeout\(finish, 3500\)/);
  assert.match(body,/layer\.style\.opacity = "0"/);
  assertTimerStartsAfterTransition();
  assert.match(body,/finally\s*\{[\s\S]*layer\.remove\(\)/);
});
test("approved video is deployed byte-for-byte",()=>{
  const a=fs.readFileSync(path.join(__dirname,"../asset-source/movies/garage/garage_entry.mp4"));
  const b=fs.readFileSync(path.join(__dirname,"../dist/assets/movies/garage/garage_entry.mp4"));
  // 映像は承認済みのまま（再圧縮なし）。音だけ15dB下げた版（Kimi決定、2026-12-30、MQ-156）。
  assert.equal(a.length,532272);
  assert.deepEqual(a,b);
});

test("video fills the app viewport without intrinsic grid sizing",()=>{
  const body=section("function playGarageEntryMovie(","function openNormalCollectionAfterPhonicsReward(");
  assert.match(body,/\$\("app"\)\.append\(layer\)/);
  assert.match(body,/position:"absolute",inset:"0",display:"block",width:"100%",height:"100%"/);
  assert.match(body,/objectFit:"cover",objectPosition:"center"/);
  assert.match(body,/overflow:"hidden"/);
  assert.doesNotMatch(body,/display:"grid"|placeItems:"center"/);
});

test("garage entry keeps outgoing screen visible until a decoded video frame",()=>{
  const body=section("function playGarageEntryMovie(","function openNormalCollectionAfterPhonicsReward(");
  assert.match(body,/background:"transparent",opacity:"0"/);
  assert.match(body,/video\.requestVideoFrameCallback\(reveal\)/);
  assert.match(body,/video\.readyState < 2/);
  assert.match(body,/revealed = true;\s*video\.style\.visibility\s*=\s*"visible";\s*layer\.style\.opacity = "1";[^}]*void prepareOnce\(\)/);
});
test("MQ-24: garage appears over 900ms from the full light before timing",()=>{
  const body=section("function playGarageEntryMovie(","function openNormalCollectionAfterPhonicsReward(");
  assert.match(app,/const garageEntryRevealAtSeconds = 1\.7;\s*const garageEntryFadeMs = 900;/);
  assert.match(body,/video\.currentTime >= garageEntryRevealAtSeconds\) finish\(true\)/);
  assert.match(body,/if \(!protectUnlock\) watchLight\(\)/);
  // The sound keeps playing under the fade; only a failed movie is paused early.
  assert.match(body,/if \(!\(success && revealed\)\) video\.pause\(\)/);
  assert.match(body,/ctx\.drawImage\(video, 0, 0\)/);
  assert.match(body,/layer\.append\(light\)/);
  assert.match(body,/layer\.style\.transition = `opacity \$\{garageEntryFadeMs\}ms ease-out`/);
  assert.match(body,/layer\.style\.opacity = "0";\s*await new Promise\(resolve => window\.setTimeout\(resolve, garageEntryFadeMs\)\)/);
  assertTimerStartsAfterTransition();
});

test("MQ-56: result collection handoff keeps the outgoing button unchanged and guards repeat calls",()=>{
 const body=section("function openCollection(","function updateCollectionClock");
 assert.ok(body.indexOf("if (state.collectionUsed || state.collectionClosing) return;") < body.indexOf("state.collectionUsed = true;"));
 assert.ok(body.indexOf("state.collectionUsed = true;") < body.indexOf("playGarageEntryMovie("));
 assert.doesNotMatch(body,/collection-button.*(?:disabled|innerHTML)/);
});
