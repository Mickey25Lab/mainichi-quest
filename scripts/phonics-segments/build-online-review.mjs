import { readFile, writeFile, copyFile, mkdir } from "node:fs/promises";
export function buildAnalysis(config) {
  const grid=config.mechanicalGrid, overrides=config.segmentOverrides||{}, duration=grid.videoDurationSeconds;
  const round=x=>Math.round(x*100)/100;
  let index=0;
  const letters=Array.from(grid.letters,letter=>{
    const segments=Array.from({length:grid.setsPerLetter},(_,i)=>{
      const id=letter+"-"+(i+1), override=overrides[id]||{};
      const start=round(override.startSeconds??(index===0?0:grid.firstFrameSeconds+(index-1)*grid.followingFrameSeconds));
      const end=round(override.endSeconds??(grid.firstFrameSeconds+index*grid.followingFrameSeconds));
      if(start<0||end>duration||end<=start)throw Error("Invalid segment "+id);
      index++;
      return {id,letter,label:id,start,end,fixed:false,confidence:1,autoSuggested:true,manuallyAdjusted:false};
    });
    return {letter,scope:{start:segments[0].start,end:segments.at(-1).end},segments};
  });
  return {schemaVersion:1,lessonId:config.lessonId,sourceId:config.sourceId,proposalRevision:config.proposalRevision,duration,repeatVolume:config.repeatVolume,analysis:{mechanicalGrid:grid,segmentOverrides:overrides,methods:["Mechanical grid; waveform computed locally from selected MP4"]},waveform:{times:[],peaks:[]},letters};
}
export async function buildPhonicsReviewPreview() {
  const config=JSON.parse(await readFile("config/phonics-segments/az-frame.json","utf8"));
  const dir="dist/phonics-review";
  await mkdir(dir,{recursive:true});
  await copyFile("scripts/phonics-segments/online-review.html",dir+"/index.html");
  await writeFile(dir+"/analysis.json",JSON.stringify(buildAnalysis(config),null,2));
}
