// プリンセスワールドの試作（MQ-201）の進化の場面。今の scripts/acquisition-movie.js を、つぼみ・妖精・プリンセス用に描きかえたもの。
(() => {
"use strict";
const durations=[5.5,5.5,7.5,8.5,9.5,11.5],titles=['つぼみの発見','つぼみとなかよし','ようせいへの変身','プリンセスへの変身','ティアラともちものの獲得','ミラクルチャームの獲得'],labels=['さくらを はっけん！','さくらと なかよしになったよ！','ようせいに へんしん！','プリンセスに へんしん！','ティアラと もちもの ゲット！','ミラクルチャーム ゲット！']
const {sin,cos,PI,abs,max,min,pow}=Math,cl=x=>max(0,min(1,x)),smooth=x=>cl(x)**2*(3-2*cl(x)),rand=i=>abs(sin(i*783.42+2)*3827)%1
function scene(c,A,k,t,name,rarity){const live=t;t=Math.min(t,durations[k]-1.5-1/30);
const s=(a,b)=>smooth((t-a)/(b-a)),pulse=(a,b,d)=>s(a,b)*(1-s(b,d)),tau=2*PI
function group(alpha,fn){if(alpha<=0)return;c.save();c.globalAlpha*=cl(alpha);fn();c.restore()}
function oval(x,y,w,h,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fill()}
function glow(x,y,r,color,a=1){group(a,()=>{let g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'white');g.addColorStop(.32,color);g.addColorStop(1,color+'00');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)})}
function star(x,y,r,col='#fff'){c.fillStyle=col;c.beginPath();for(let j=0;j<8;j++){let a=j*PI/4,l=j%2?r*.25:r;c.lineTo(x+l*cos(a),y+l*sin(a)*1.25)}c.closePath();c.fill()}
function rays(x,y,col,a){group(a,()=>{c.translate(x,y);c.rotate(t*.22);let g=c.createLinearGradient(0,0,650,0);g.addColorStop(0,'#ffffff');g.addColorStop(.48,col+'99');g.addColorStop(1,col+'00');c.fillStyle=g;for(let i=0;i<27;i++){c.rotate(tau/27);c.beginPath();c.moveTo(0,0);c.lineTo(650,-12-36*rand(i));c.lineTo(650,24);c.fill()}})}
function sparks(x,y,r,a,gold=false,t2=t){group(a,()=>{for(let i=0;i<62;i++){let v=(rand(i)+t2*.31)%1,b=i*2.4+t2*.22,d=r*(.19+.84*v),X=x+cos(b)*d,Y=y+sin(b)*d*.73;group(sin(PI*v),()=>{glow(X,Y,14,gold?'#ffc534':'#ff9ccc',.9);k===4?oval(X,Y,3,3,"white"):star(X,Y,3+rand(i+21)*9)})}})}
function pic(id,x,y,h,flip=1,angle=0){c.save();c.translate(x,y);c.scale(flip,1);let q=cos(angle);c.scale(q<0?-1:1,1);let w=h*max(.025,abs(q));c.drawImage(A[id],-w/2,-h/2,w,h);if(abs(sin(angle))>.47){let a=sin(angle)**4;glow(0,0,h*.56,'#ffd6ee',a*.7)}c.restore()}
function ground(id,x,y,h){
const [foot,w]=[[0],[.427,.2],[.454,.15],[.432,.16],[.427,.27]][id],cy=y+h*(foot-.004)
for(let i=1;i<=9;i++){const u=i/9;oval(x,cy,h*w*(.55+.6*u),h*(.008+.018*u),'#4b123610')}
}
// Petals drift across every scene; burst>0 throws them out of a point as well.
function petal(x,y,r,a,col){c.save();c.translate(x,y);c.rotate(a);c.scale(1,.55+.45*sin(a*1.7));c.beginPath();c.moveTo(0,r);c.bezierCurveTo(-r*1.05,r*.2,-r*.75,-r,-r*.16,-r*.9);c.lineTo(0,-r*.68);c.lineTo(r*.16,-r*.9);c.bezierCurveTo(r*.75,-r,r*1.05,r*.2,0,r);c.fillStyle=col;c.fill();c.restore()}
function blossom(col){for(const [grow,fill] of [[5,'#fff'],[0,col]]){c.fillStyle=fill;for(let j=0;j<5;j++){c.save();c.rotate(j*tau/5);c.beginPath();c.ellipse(0,-24,15+grow,19+grow,0,0,tau);c.fill();c.restore()}}oval(0,0,9,9,'#ffd94a')}
const pinks=['#ffc2dc','#ff9fc8','#ffe0ee','#ffb3d4'];
function drift(n=26,a=1){group(a,()=>{for(let i=0;i<n;i++){const v=(rand(i+7)+live*(.07+.05*rand(i+31)))%1;petal(rand(i+60)*1060-50+sin(live*.9+i)*46,-30+v*790,9+rand(i+12)*10,i+live*(1+rand(i)),pinks[i%4])}})}
function burst(x,y,start,n=40,reach=430){const p=(live-start)/1.9;if(p<=0||p>=1)return;group(1-p*p,()=>{for(let i=0;i<n;i++){const b=i*2.4,d=reach*(1-(1-p)**3)*(.45+.55*rand(i+5));petal(x+cos(b)*d,y+sin(b)*d*.8+120*p*p,11+rand(i)*12,i+live*4,pinks[i%4])}})}
function car(x,j=0,h=338,angle=0){group(1-cl(j/140),()=>ground(1,x,586-h*.428,h));pic(1,x,586-h*.428-j,h,1,angle)}
function flash(a){group(a,()=>{c.fillStyle='white';c.fillRect(0,0,960,720)})}
c.drawImage(A[k<3?0:k==3?7:k==4?8:9],0,0,960,720)
if(k==0){
// A light gathers on the grass, the bud grows out of it, and lands with a little hop.
const u=cl((t-.9)/.62),grow=u<=0?0:1-Math.exp(-6*u)*cos(10*u)*(1-u),hop=4*cl((t-1.9)/.46)*(1-cl((t-1.9)/.46))*64
glow(480,560,210*(.5+.5*s(0,.9)),'#ffb3d9',s(.05,.8)*(1-s(1.5,2.4)));rays(480,500,'#ffd3ea',pulse(.5,1.2,2.5)*.7)
if(grow>0){c.save();c.translate(480,586);c.scale(grow,grow);c.translate(-480,-586);car(480,hop);c.restore()}
burst(480,500,.95);group(pulse(2,2.27,2.91),()=>{star(608,354,24);star(345,423,13)});drift()
}
if(k==1){
let jump=(a,d,h)=>{let v=cl((t-a)/d);return 4*v*(1-v)*h}
drift();car(480,jump(2.02,.52,92)+jump(2.61,.45,65),338+17*s(0,.45))
for(let i=0;i<8;i++){let v=cl((t-i*.145)/1.04);group(sin(PI*v)**.62,()=>{c.translate(480+sin(i*4)*45+sin(i*3+v*7)*31+cos(i*7)*v*90,390-248*v);c.rotate(.22*sin(v*6+i));let z=(.48+rand(i)*.44)*(.6+.55*v);c.scale(z,z);blossom(i%2?'#ff86b8':'#ffa9cd')})}
;[[306,251,1.02,-.28],[679,346,.76,.27],[365,327,.56,-.12],[534,196,.93,.18],[740,286,.54,-.16]].forEach(([x,y,h,r],i)=>{
let u=s(2.78+.085*i,3.25+.085*i);group(u,()=>{c.translate(x,y+65*(1-u));c.rotate(r);let z=h*(u+.17*sin(PI*u));c.scale(z,z);blossom(i%2?'#ff86b8':'#ffa9cd')})})}
if(k==2){
// The bud floats up and turns in the light; it becomes the fairy edge-on, 1.25 of 3 turns in.
const from=1.2,to=4.06,turns=3,swap=from+(to-from)*(1-(1-1.25/turns)**(1/1.55));
let u=cl((t-from)/(to-from)),angle=tau*turns*(1-(1-u)**1.55),a=pulse(.45,1.5,4.6),air=s(1,1.5)*(1-s(3.79,4.15))
let lift=-16*s(.3,.89)+16*s(.95,1.1)+72*air+9*pulse(4.15,4.23,4.36)
glow(480,408,395,'#ff9fd0',a);rays(480,405,'#ffd0ea',a*.78)
if(t<swap){let h=338-31*s(.45,.92)*(1-s(1,1.4)),y=586-h*.428;group(1-.75*air,()=>ground(1,480,y,h));pic(1,480,y-lift,h,1,angle)}
else{group(1-.75*air,()=>ground(2,480,440,380));pic(2,480,440-lift,380,1,angle)}
drift();sparks(480,390,400,a);glow(480,406,430,'#ffe0f2',.75*pulse(swap-.28,swap,swap+.34));burst(480,390,swap);glow(480,586,169,'#ffb8de',pulse(4.06,4.15,4.47))
}
if(k==3){
let a=s(.4,1.4)*(1-s(3.48,4.95)),b=s(1.06,2.24)*(1-s(2.83,3.99)),r=110+200*a
if(t<2.5)c.drawImage(A[0],0,0,960,720)
group(a*.5,()=>{c.fillStyle='#5a1450';c.fillRect(0,0,960,720)})
glow(480,368,510,'#ff86c4',a);rays(480,393,'#ffc0e2',a)
function ring(y,w,opacity){group(opacity,()=>{c.beginPath();c.ellipse(480,y,w,w*.174,0,0,tau);c.strokeStyle='#ffa6d680';c.lineWidth=17;c.stroke();c.strokeStyle='#ffffed';c.lineWidth=4;c.stroke()})}
t<2.5?ground(2,480,440,380):ground(3,480,340,596);ring(598,r,a);ring(598,r*.83,a)
if(t<2.5){pic(2,480,440,380);glow(480,366,200,'#ffc4e6',pulse(.1,.89,1.65))}else pic(3,480,340,596)
group(a,()=>{
let width=76+345*b,g=c.createLinearGradient(480-width,0,480+width,0)
for(let [x,col] of [[0,'#ff7ec000'],[.13,'#ffa0d499'],[.21,'#ffe0f2'],[.27,'#fff8cc'],[.35,'white'],[.65,'white'],[.73,'#fff8cc'],[.79,'#ffe0f2'],[.87,'#ffa0d499'],[1,'#ff7ec000']])g.addColorStop(x,col)
c.fillStyle=g;c.fillRect(480-width,0,width*2,598)
for(let i=0;i<56;i++){let x=480+(rand(i)-.5)*width*2.23,y=594-((rand(i+90)+t*(.55+rand(i)*.65))%1)*760;c.fillStyle=i%3?'#ffffffaa':'#fff3a5';c.fillRect(x,y,2+rand(i+93)*4,-30-rand(i)*175)}
oval(480,598,width*.84,34,'#fff9ce');glow(480,571,215,'#ffe2f4')
for(let j=0;j<3;j++){let v=(t*.8+j/3)%1;ring(590-v*656,width*.82+42,sin(v*PI)*.8)}
})
drift();sparks(480,360,503,a);flash(.79*pulse(2.1,2.5,3.01));burst(480,340,2.5,60,520);glow(480,596,210,'#ffb6dd',pulse(3.51,3.94,4.65))
}
if(k==4){
let a=pulse(3.08,4.5,5.84),y=-160+520*s(1,3.18);t<4.5?ground(3,480,384,642):ground(4,501,354,722);glow(480,358,520,'#ff9ad0',a);rays(480,354,'#ffd2ec',a)
if(t<4.5){pic(3,480,384,642);glow(480,y,209,'#ffd0ea',s(.92,1.9));pic(5,480,y,330+52*pulse(3.07,3.76,4.39))}else pic(4,501,354,722)
drift();burst(480,330,4.5,60,520);sparks(480,365,490,a);flash(s(3.66,4.34)*(1-s(4.67,5.51)));group(pulse(5.44,5.84,6.42),()=>{glow(669,419,91,'#ffe6a8')})}
if(k==5){
let v=cl((t-2)/4),a=s(.07,2.2),w=pulse(5.45,6,6.85)
glow(480,445,480,'#ffb0dc',a*.87);rays(480,445,'#ffe9a0',a*.8);sparks(480,437,525,a,true,live)
ground(2,110,536,288);ground(1,271,575,270);ground(4,752,371.24,700.8);pic(2,110,536,288);pic(1,271,575,270);pic(4,752,371.24,700.8)
if(t>=2){let y=-151+553*(1-(1-v)**2.2),h=152+88*s(2,5.9)+23*pulse(5.64,6,6.34);glow(480,y,236+115*w,'#ffe3a0',.95);pic(6,480,y,h,1,tau*4*(1-(1-v)**1.42));group(w,()=>{star(395,348,31);star(572,412,19)})}
// Confetti re-enters from the top and keeps falling through the final still.
if(live>=6)for(let i=0;i<115;i++){let z=live-6-rand(i)*1.46;if(z<0)continue;const v=178+rand(i+95)*151;z%=745/v;let x=rand(i+200)*960+31*sin(i+3*z),y=-15+z*v;if(x>329&&x<629&&y<694)continue;group(1,()=>{c.translate(x,y);c.rotate(i+z*3);petal(0,0,9+rand(i+44)*7,0,i%4?pinks[i%4]:'#ffe27a')})}
}
let p=s([2,3,4.16,4.29,5.56,6][k],[2.26,3.22,4.43,4.65,5.9,6.29][k])
if(k===5){group(p,()=>{c.drawImage(A[11],186.85943,-38.536,554.88,416.16)})}else group(p,()=>{c.translate(0,(1-p)*20+(k===4?51:0));let g=c.createLinearGradient(0,0,960,0);for(let [x,col] of [[0,'#5a104488'],[.23,'#8a1f63f0'],[.77,'#8a1f63f0'],[1,'#5a104488']])g.addColorStop(x,col);c.fillStyle=g;c.fillRect(0,613,960,k===4?56:85);c.fillStyle=k==5?'#ffd65a':'#ffb3da';c.fillRect(0,613,960,2);c.fillStyle='#fff';c.textAlign='center';c.font='bold 46px "Noto Sans CJK JP","Hiragino Sans",sans-serif';if(k===4)c.font=c.font.replace("46px","39px");c.fillText(labels[k].replace('さくら',name),480,k===4?657:672,908)})
c.drawImage(A[10],22.5,21,348,88.63)
window.RarityBadge?.draw(c,rarity,22,112,76)
}

const offsets=[0,6,12,20,29,39];
const layers=[[0,1],[0,1],[0,1,2],[0,2,3,7],[3,4,5,8],[1,2,4,6,9,11]];
// The flower sounds are not ready. The first two scenes of the robot soundtrack are car sounds, so a fanfare stands in.
const soundtracks={};
function sound(ctx,decode,k) {
  const path=k<2?"./assets/audio/correct-grand-fanfare.wav":"./assets/audio/mq4.mp3";
  return soundtracks[path]??=fetch(path)
    .then(r=>{if(!r.ok)throw Error("Acquisition audio");return r.arrayBuffer()})
    .then(data=>decode(ctx,data)).catch(e=>{delete soundtracks[path];console.warn(e);return null});
}
// Fit each transparent sprite into the patrol reference footprint without stretching.
function fit(img,id) {
  const bounds=[[0],[.825,.612,.927],[.771,.877,.954],[.632,.79,.932],[.60,.701,.927]][id];
  const out=document.createElement("canvas");
  out.width=out.height=768;
  const c=out.getContext("2d");
  c.drawImage(img,0,0,768,768);
  const pixels=c.getImageData(0,0,768,768).data;
  let l=768,r=0,t=768,b=0;
  for(let i=3;i<pixels.length;i+=4)if(pixels[i]>100){
    const n=i>>2,x=n%768,y=Math.floor(n/768);
    l=min(x,l);r=max(x,r);t=min(y,t);b=max(y,b);
  }
  if(b<=t||r<=l)return img;
  const scale=min(bounds[0]*768/(r-l+1),bounds[1]*768/(b-t+1));
  c.clearRect(0,0,768,768);
  c.drawImage(img,384-(l+r+1)*scale/2,bounds[2]*768-(b+1)*scale,768*scale,768*scale);
  return out;
}
function pictures(k,paths,index) {
  const A=[];
  return Promise.all([...layers[k],10].map(async id=>{
    const img=new Image();
    img.src=paths[id];
    await img.decode();
    A[id]=id>=1&&id<=4?fit(img,id):img;
  })).then(()=>A);
}
// Get the next movie ready while something else is on screen, so that it can start at once.
let ready=null;
function preload({k,paths,index,context,decode}) {
  const art=pictures(k,paths,index);
  art.catch(()=>{});
  ready={key:k+paths.join(),art};
  Promise.resolve().then(()=>sound(context(),decode,k)).catch(()=>{});
}
async function play({k,paths,name,rarity,index,context,decode,current,retainFrame,onShown}) {
  const early=ready?.key===k+paths.join()?ready.art:null;
  ready=null;
  let A;
  const audio=Promise.resolve().then(async()=>{
    const ctx=context();
    return [ctx,await sound(ctx,decode,k)];
  }).catch(()=>[]);
  let timer;
  try {
    A=await Promise.race([early?early.catch(()=>pictures(k,paths,index)):pictures(k,paths,index),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("image timeout")),6000)})]);
  } finally {clearTimeout(timer)}
  // Give a cold audio fetch time to finish without blocking offline play.
  try {
    await Promise.race([audio,new Promise(resolve=>{timer=setTimeout(resolve,1200)})]);
  } finally {clearTimeout(timer)}
  if(!current())return;
  const canvas=document.createElement("canvas");
  canvas.width=960;canvas.height=720;canvas.id="acquisition-movie";
  canvas.setAttribute("aria-label",name+" "+titles[k]);
  canvas.style.cssText="position:fixed;inset:0;width:100%;height:100%;object-fit:contain;background:#000;z-index:2147483100;touch-action:none";
  const c=canvas.getContext("2d");
  scene(c,A,k,0,name,rarity);
  document.body.append(canvas);
  onShown?.();
  const started=performance.now(),elapsed=()=>(performance.now()-started)/1000;
  let source,frame,finished=false,timeout;
  try {
    audio.then(([ctx,buffer])=>{
      const t=elapsed();
      if(finished||!buffer||t>=durations[k]||ctx.state!=="running")return;
      source=ctx.createBufferSource();source.buffer=buffer;
      // The fanfare file is 10 dB louder (-13.9 LUFS) than the movie soundtrack (-24), so bring it down to the same level.
      const gain=ctx.createGain();gain.gain.value=k<2?.3:1;
      source.connect(gain).connect(ctx.mqOutput||ctx.destination);
      source.start(0,(k<2?0:offsets[k])+t,durations[k]-t);
    }).catch(e=>console.warn("MQ-4 sound",e));
    await new Promise((resolve,reject)=>{
      function tick(){
        const t=elapsed();
        if(!current()||t>=durations[k])return resolve();
        try { scene(c,A,k,t,name,rarity) }catch(e){reject(e);return}
        if(k===5||t<durations[k]-1.5)frame=requestAnimationFrame(tick);
      }
      timeout=setTimeout(resolve,durations[k]*1000);
      frame=requestAnimationFrame(tick);
    });
  } finally {
    finished=true;clearTimeout(timeout);cancelAnimationFrame(frame);
    canvas.remove();
    if(current())retainFrame?.(canvas);
    if(source){source.stop();source.disconnect()}
  }
}
window.AcquisitionMovie=Object.freeze({play,preload});
})();
