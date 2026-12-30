const test=require("node:test"),assert=require("node:assert/strict");
const blink=require("../dist/scripts/avatar-blink.js"),avatar=require("../dist/scripts/player-avatar.js");
// 手で進める時計。
function clock(){
  let now=0,id=0,list=[];
  return {wait:(fn,ms)=>{list.push({id:++id,at:now+ms,fn});return id;},cancel:key=>{list=list.filter(t=>t.id!==key);},
    run(ms){const end=now+ms;for(;;){const t=list.filter(x=>x.at<=end).sort((a,b)=>a.at-b.at||a.id-b.id)[0];if(!t)break;list=list.filter(x=>x!==t);now=t.at;t.fn();}now=end;},get now(){return now;},get size(){return list.length;}};
}

test("2人×50レベルのすべてに、目の場所がある",()=>{
  for(const person of avatar.people)for(let level=1;level<=50;level+=1){
    const [left,right]=blink.eyesOf(person,level);
    assert.ok(left.x>=200&&left.x<=220&&right.x>=295&&right.x<=310,`${person} ${level}`);
    for(const eye of [left,right])assert.ok(eye.y>=325&&eye.y<=340,`${person} ${level}`);
  }
  assert.equal(blink.eyesOf("Papa",1),null);assert.equal(blink.eyesOf("Minato",51),null);
});

test("毎回ちがう間隔で、半目・閉じる・半目・開くの順にまばたきする",()=>{
  const time=clock(),seen=[],randoms=[0,1,.5],canvas={hidden:true};
  const blinker=blink.createBlinker(canvas,{...time,wait:time.wait,cancel:time.cancel,random:()=>randoms.shift()??0,visible:()=>true,paint:v=>seen.push([time.now,v])});
  blinker.start({}, "Minato",6);assert.equal(canvas.hidden,false);
  time.run(2699);assert.deepEqual(seen,[]);
  time.run(9000);
  assert.deepEqual(seen.slice(0,4),[[2700,.5],[2742,1],[2823,.5],[2872,0]]);
  const starts=seen.filter((_,i)=>i%4===0).map(x=>x[0]);
  assert.deepEqual(starts.slice(1,2).map((v,i)=>v-starts[i]),[5500]);
});

test("人物が変わる時は前の動きを止め、見えない間は描かない",()=>{
  const time=clock(),seen=[],canvas={hidden:true};let visible=false;
  const blinker=blink.createBlinker(canvas,{wait:time.wait,cancel:time.cancel,random:()=>0,visible:()=>visible,paint:v=>seen.push(v)});
  blinker.start({},"Minato",6);time.run(20000);assert.deepEqual(seen,[]);
  visible=true;time.run(3000);assert.ok(seen.length>0);
  blinker.start({},"Sumire",8);const pending=time.size;assert.equal(pending,1);
  canvas.width=512;blinker.stop();assert.equal(time.size,0);assert.equal(canvas.hidden,true);assert.equal(canvas.width,0);
});

test("描けない時は、まばたきだけを止める",()=>{
  const time=clock(),canvas={hidden:true};
  const blinker=blink.createBlinker(canvas,{wait:time.wait,cancel:time.cancel,random:()=>0,visible:()=>true,paint(){throw new Error("x");}});
  blinker.start({},"Minato",6);time.run(10000);
  assert.equal(time.size,0);assert.equal(canvas.hidden,true);
});

test("絵を出したら始め、別の子に変わる時に止める",()=>{
  const calls=[],loaders=[],image={hidden:true,src:"",removeAttribute(){this.src="";}};
  const show=avatar.createView(image,{start:(_,p,l)=>calls.push([p,l]),stop:()=>calls.push("stop")},()=>{const l={};loaders.push(l);return l;});
  show("Minato",6);loaders[0].onload();show("Sumire",8);loaders[0].onload();
  assert.deepEqual(calls,["stop",["Minato",6],"stop"]);
});
