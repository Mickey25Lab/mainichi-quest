// 使い方：node scripts/word-pictures/build.mjs → dist/assets/ui/phonics-words/ に全部の絵を書き出す
import fs from "node:fs";
import {fileURLToPath} from "node:url";
import style from "./style.mjs";
import words from "./words.mjs";
export const pictures=()=>Object.fromEntries(Object.keys(words).sort().map(word=>[word,words[word](style())]));
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const out=new URL("../../dist/assets/ui/phonics-words/",import.meta.url);
  for(const[word,svg]of Object.entries(pictures()))fs.writeFileSync(new URL(word+".svg",out),svg);
}
