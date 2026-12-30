const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const avatar=require("../dist/scripts/player-avatar.js");
const memory=(data={})=>({getItem:k=>data[k]??null,setItem:(k,v)=>{data[k]=String(v);}});

test("2人×50レベルの前面と背面の絵が、すべてある",()=>{
  for(const pathOf of [avatar.frontPath,avatar.backPath])for(const person of avatar.people)for(let level=1;level<=50;level+=1){
    const file=path.join("dist",pathOf(person,level));
    const head=fs.readFileSync(file).subarray(0,12).toString("latin1");
    assert.match(head,/^RIFF[^]{4}WEBP$/,file);
  }
  for(const level of [0,51,1.5,undefined])assert.equal(avatar.frontPath("Minato",level),null);
  assert.equal(avatar.frontPath("Papa",1),null);
  assert.equal(avatar.backPath("Sumire",7),"./assets/avatar/back/Sumire/Sumire-Lv07-back.webp");
});

test("女の子はすみれ、男の子・回答しない・未登録はミナト",()=>{
  const storage=memory();
  assert.equal(avatar.rememberGenders(storage,{a:"girl",b:"boy",c:"no_answer"}),true);
  assert.equal(avatar.rememberGenders(storage,{a:"girl"}),false);
  const who=(profileId,displayName="そら")=>avatar.personOf({profileId,displayName},storage);
  assert.deepEqual(["a","b","c","d"].map(id=>who(id)),["Sumire","Minato","Minato","Minato"]);
  // 登録した性別は、名前より優先する。
  assert.equal(who("b","すみれ"),"Minato");
});

test("性別の登録がない記録だけ、すみれの名前で決める",()=>{
  const who=displayName=>avatar.personOf({profileId:"x",displayName},memory());
  for(const name of ["すみれ","スミレ","Sumire","sumire","すみれちゃん"," すみれ "])assert.equal(who(name),"Sumire",name);
  for(const name of ["ミナト","じゅんたろうくん","すみれのパパ"])assert.equal(who(name),"Minato",name);
  assert.equal(avatar.personOf({profileId:"x",displayName:"そら"},memory({[avatar.GENDERS_KEY]:"{壊れた"})),"Minato");
});

test("すばやく切り替えても、読み込みに失敗しても、別の子の姿を残さない",()=>{
  const loaders=[],image={hidden:true,src:"",removeAttribute(){this.src="";}};
  const show=avatar.createView(image,null,()=>{const loader={};loaders.push(loader);return loader;});
  show("Minato",6);loaders[0].onload();
  assert.equal(image.hidden,false);assert.match(image.src,/Minato-Lv06-front/);
  show("Sumire",8);assert.equal(image.hidden,true);assert.equal(image.src,"");
  show("Minato",19);
  loaders[1].onload();assert.equal(image.hidden,true); // 遅れて届いた、前の子の絵
  loaders[2].onerror();assert.equal(image.hidden,true);
  show("Minato",19);loaders[3].onload(); // 次の表示で読み直す
  assert.match(image.src,/Minato-Lv19-front/);
  show(null,1);assert.equal(image.hidden,true);
});
