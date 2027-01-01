const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
test("online review uses all 52 adopted segments",async()=>{
 const {buildAnalysis}=await import("../scripts/phonics-segments/build-online-review.mjs");
 const config=JSON.parse(fs.readFileSync("config/phonics-segments/az-frame.json","utf8"));
 const a=buildAnalysis(config), segments=a.letters.flatMap(x=>x.segments);
 assert.equal(segments.length,52); assert.equal(segments[0].start,0);assert.equal(segments[0].end,4.84);
 assert.equal(segments[1].start,4.59);assert.equal(segments[1].end,9.64);
 assert.equal(segments[51].id,"Z-2");assert.equal(segments[51].end,262.14);
 assert.equal(a.analysis.mechanicalGrid.jumpStartOffsetSeconds,.39);
 assert.throws(()=>buildAnalysis({...config,mechanicalGrid:{...config.mechanicalGrid,videoDurationSeconds:10}}),/Invalid segment/);
});
