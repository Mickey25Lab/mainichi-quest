(() => {
  "use strict";
  // Fixed vehicle ID minus one, independent of garage sort order.
  const buddies = [
    { animal: "オオカミ", name: "テリー", src: "./assets/collection/11_beast_pet/01_wolf.webp" },
    { animal: "ライオン", name: "レオ", src: "./assets/collection/11_beast_pet/02_lion.webp" },
    { animal: "イルカ", name: "フィン", src: "./assets/collection/11_beast_pet/03_dolphin.webp" },
    { animal: "クマ", name: "ベアード", src: "./assets/collection/11_beast_pet/04_bear.webp" },
    { animal: "ハト", name: "メル", src: "./assets/collection/11_beast_pet/05_pigeon.webp" },
    { animal: "アライグマ", name: "クルル", src: "./assets/collection/11_beast_pet/06_raccoon.webp" },
    { animal: "サイ", name: "ロックス", src: "./assets/collection/11_beast_pet/07_rhino.webp" },
    { animal: "キリン", name: "キッキー", src: "./assets/collection/11_beast_pet/08_giraffe.webp" },
    { animal: "アルマジロ", name: "マルボン", src: "./assets/collection/11_beast_pet/09_armadillo.webp" },
    { animal: "カブトムシ", name: "カブト", src: "./assets/collection/11_beast_pet/10_beetle.webp" },
    { animal: "ゾウ", name: "ジャンボ", src: "./assets/collection/11_beast_pet/11_elephant.webp" },
    { animal: "クジラ", name: "バルーン", src: "./assets/collection/11_beast_pet/12_whale.webp" },
    { animal: "カエル", name: "ケロ", src: "./assets/collection/11_beast_pet/13_frog.webp" },
    { animal: "パンダ", name: "パンタ", src: "./assets/collection/11_beast_pet/14_panda.webp" },
    { animal: "クジャク", name: "ジュエル", src: "./assets/collection/11_beast_pet/15_peacock.webp" },
    { animal: "チーター", name: "ライトニング", src: "./assets/collection/11_beast_pet/16_cheetah.webp" },
    { animal: "ハヤブサ", name: "ファルク", src: "./assets/collection/11_beast_pet/17_falcon.webp" },
    { animal: "ホッキョクグマ", name: "ブラン", src: "./assets/collection/11_beast_pet/18_polar_bear.webp" },
    { animal: "トンボ", name: "アクセル", src: "./assets/collection/11_beast_pet/19_dragonfly.webp" },
    { animal: "ワシ", name: "スカイホーク", src: "./assets/collection/11_beast_pet/20_eagle.webp" },
  ];
  const ts = [2.12, 2.67, 3.08, 3.4, 3.65];
  const path = [[216, -3], [222, 22], [207, 49], [213, 57], [187, 91], [197, 100], [232, 126], [221, 148], [242, 159], [207, 193], [213, 201], [192, 222], [158, 244], [172, 250], [207, 271], [200, 281], [235, 308], [222, 336], [229, 345], [202, 375], [189, 379], [172, 405], [181, 420], [213, 442], [202, 451], [230, 477], [221, 501], [236, 511], [213, 543], [217, 563]];
  const stops = [4, 10, 16, 22, 29];
  const forks = [[2, [[184, 56], [180, 67], [149, 82]]], [6, [[254, 107], [269, 111], [298, 87], [309, 86]]], [9, [[183, 181], [166, 188], [130, 165]]], [12, [[126, 233], [110, 239], [86, 222]]], [16, [[260, 299], [280, 269], [302, 274], [338, 242]]], [19, [[230, 384], [246, 373], [272, 399]]], [23, [[185, 459], [162, 454], [122, 482]]], [25, [[256, 475], [267, 461], [287, 459]]]];
  const tau = Math.PI * 2;
  const pulse = (t, width) => Math.exp(-((t / width) ** 2));
  function smooth(t) {
    const v = Math.min(1, Math.max(0, t));
    return v * v * (3 - 2 * v);
  }

  // Draw a tapered polygon so even the moving tip ends in a point.
  function fissure(c, points, end, width) {
    if (end <= 0) return;
    const left = [], right = [];
    for (let i = 0; i < end; i++) {
      const [x,y] = points[i], [u,v] = points[i+1];
      const r = width * (1 - .35 * i / points.length) * Math.min(1, end-i);
      const scale = r / Math.hypot(u-x,v-y);
      left.push([x+(v-y)*scale,y-(u-x)*scale]);
      right.push([x-(v-y)*scale,y+(u-x)*scale]);
      if (i+1 >= end) left.push([x+(u-x)*(end-i), y+(v-y)*(end-i)]);
    }
    c.beginPath();
    for (const [x,y] of left.concat(right.reverse())) c.lineTo(x,y);
    c.fillStyle = "#26272c";
    c.fill();
  }

  // Keep the split path continuous, but mask the ink just inside each shell.
  let ink;
  function fissureLayer(egg,end) {
    if (!ink) {
      const layer=document.createElement("canvas");
      layer.width=layer.height=640;
      ink=layer.getContext("2d");
    }
    ink.clearRect(0,0,640,640);
    ink.save();
    ink.translate(102.5,40);
    fissure(ink,path,end,5);
    for (const [i,branch] of forks) fissure(ink,[path[i],...branch],branch.length*smooth((end-i)/2),2.35);
    ink.restore();
    ink.save();
    ink.globalCompositeOperation="destination-in";
    ink.drawImage(egg,6,6,628,628);
    ink.restore();
    return ink.canvas;
  }

  function shell(c, egg, t, b) {
    let tilt = 0, end = 0;
    for (const [at,len,hz,amp] of [[.67,.51,5.5,9],[1.39,.61,8,12],[3.76,.5,12,4]]) {
      const dt = t-at;
      if (dt>0 && dt<len) tilt += amp*Math.sin(dt*hz*tau)*Math.sin(Math.PI*dt/len);
    }
    ts.forEach((at,i) => {
      tilt += (-1)**i*6*pulse(t-at-.055,.052);
      end += (stops[i]-end)*smooth((t-at)/.159);
    });
    const h = 245+122.5*(1-(1-smooth(t/.68))**2);
    const cracks=end>0 ? fissureLayer(egg,end) : null;
    for (const side of b>0 ? [-1,1] : [0]) {
      c.save();
      if (side) c.translate(480+side*b*850,405-320*b+1420*b*b);
      else c.translate(480-tilt*3.2,589-h/2-Math.abs(tilt)*.6);
      c.rotate((side ? side*b*117 : -tilt)*tau/360);
      c.scale(h/560,h/560);
      c.translate(-217.5,-280);
      if (side) {
        c.beginPath();
        for (const [x,y] of path) c.lineTo(x,y);
        c.lineTo(217+side*350,600);
        c.lineTo(217+side*350,-40);
        c.clip();
      }
      c.drawImage(egg,-102.5,-40,640,640);
      if (cracks) c.drawImage(cracks,-102.5,-40);
      c.restore();
    }
  }

  function star(c,x,y,r,color) {
    c.fillStyle = color;
    c.beginPath();
    for (let j=0;j<8;j++) {
      const angle = j*tau/8, size = j%2 ? r*.26 : r;
      c.lineTo(x+Math.cos(angle)*size*.76,y+Math.sin(angle)*size);
    }
    c.fill();
  }

  function scene(c,t,b) {
    const warm = smooth((t-3.62)/.8);
    const bg = c.createRadialGradient(480,355,0,480,355,610);
    bg.addColorStop(0,"#c1ffff");
    bg.addColorStop(.33,"#5096ef");
    bg.addColorStop(.69,"#173263");
    bg.addColorStop(1,"#080f32");
    c.fillStyle=bg;
    c.fillRect(0,0,960,720);
    c.save();
    c.translate(480,355);
    c.rotate(-t*tau/60);
    c.globalCompositeOperation="lighter";
    const rays=c.createRadialGradient(0,0,0,0,0,352);
    rays.addColorStop(0,"#fff3a8");
    rays.addColorStop(.55,"#69dfff");
    rays.addColorStop(1,"#529fff00");
    c.fillStyle=rays;
    c.globalAlpha=warm*.046;
    for(let i=0;i<13;i++) {
      c.rotate(tau/13);
      for(let j=1;j<=10;j++) {
        c.beginPath();
        c.moveTo(0,0);
        c.lineTo(355,-j*5);
        c.lineTo(355,j*5);
        c.fill();
      }
    }
    c.restore();
    for(let i=0;i<155;i++) {
      const k=1+(i%7)*.24;
      star(c,i*371%960,(i*i*31+1440-t*k*10)%720,k*(1.4+Math.sin(3*t+i)),"#b5e8ffb0");
      if(i<38) star(c,480+320*Math.sin(i*24),590-((i*151+t*63)%530),3+Math.sin(i+t*5),"#fff5afa5");
    }
    for(const [r,w] of [[308,2],[282,4],[258,1],[216,1]]) {
      c.lineWidth=w;
      for(let j=-1;j<6;j++) {
        const a=(t*29*(w===4?-1:1)+j*60)*tau/360;
        c.strokeStyle=j<0?"#5fc5ff66":"#b1efffaf";
        c.beginPath();
        c.ellipse(480,591,r,r*.174,0,a,a+(j<0?tau:.38));
        c.stroke();
      }
    }
    c.save();
    c.translate(480,588);
    c.scale(1,.15);
    const shadow=c.createRadialGradient(0,0,0,0,0,178);
    shadow.addColorStop(0,"#001038ca");
    shadow.addColorStop(1,"#00103800");
    c.fillStyle=shadow;
    c.fillRect(-180,-180,360,360);
    c.restore();
  }

  function title(c,parts,y,opacity) {
    if (!opacity) return;
    c.save();
    c.globalAlpha=opacity;
    c.lineJoin="round";
    c.textBaseline="middle";
    const font=size=>`700 ${size}px "Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans CJK JP","Yu Gothic",sans-serif`;
    const widths=parts.map(([text,size])=>{
      c.font=font(size);
      return c.measureText(text).width;
    });
    const total=widths.reduce((a,b)=>a+b,0);
    const scale=Math.min(1,1260/total);
    c.translate(700,y);
    c.scale(scale,scale);
    let x=-total/2;
    parts.forEach(([text,size,gold],i)=>{
      c.font=font(size);
      for(const [color,w,dy] of [["#041435",size*.19,2],[gold?"#ad4200":"#074887",size*.10,0]]) {
        c.strokeStyle=color;
        c.lineWidth=w;
        c.strokeText(text,x,dy);
      }
      c.fillStyle=gold?"#ffdf36":"#fff";
      c.fillText(text,x,0);
      x+=widths[i];
    });
    c.restore();
  }

  function draw(c,t,egg,pet,vehicle,buddy,rarity) {
    const b=t-4.36;
    c.save();
    c.scale(1400/960,1400/960);
    scene(c,t,b);
    if (b<.37) shell(c,egg,t,b);
    if (b>.11) {
      const h=130+328*smooth((b-.11)/.47)+10*pulse(t-4.94,.13);
      const lift=100*pulse(t-4.89,.17)+23*pulse(t-5.32,.085)+smooth((t-5.5)/.45)*6*(1-Math.cos(tau*(t-5.5)/1.84));
      const size=h*640/560;
      c.drawImage(pet,480-size/2,591-h/2-lift-size/2,size,size);
      for(let i=0;i<90 && b<2.5;i++) {
        const z=b-i%10*.022;
        if(z<=0) continue;
        const r=55+(195+i*131%300)*(1-Math.exp(-z*1.9));
        star(c,480+Math.cos(i*2.4)*r,350+Math.sin(i*2.4)*r+57*z*z,(6+i%11)*Math.min(1,z*6)*(1-smooth((z-.65)/1.55)),i%2?"#ffea84":"#fff");
      }
    }
    c.globalAlpha=smooth((t-4.04)/.35)*(1-smooth((t-4.47)/.48));
    c.fillStyle="#fffde4";
    c.fillRect(0,0,960,720);
    c.restore();
    title(c,[[vehicle+"のバディ",64],["（あいぼう）",47]],89,smooth((t-6)/.28));
    c.save();
    c.globalAlpha=smooth((t-6)/.28);
    window.RarityBadge?.draw(c,rarity,33,135,106);
    c.restore();
    title(c,[[buddy.animal+"の",73],[buddy.name,104,true],["がうまれたよ",73]],948,smooth((t-6.24)/.28));
  }

  async function play(index,vehicle,eggPath,audioContext,decodeAudio,rarity,retainFrame) {
    const buddy=buddies[index];
    const dialog=document.createElement("dialog");
    dialog.style.cssText="position:fixed;inset:0;margin:0;width:100%;height:100%;max-width:none;max-height:none;padding:0;border:none;border-radius:0;background:#000;overflow:hidden";
    dialog.setAttribute("aria-label",vehicle+"のバディ、"+buddy.animal+"の"+buddy.name+"がうまれたよ");
    dialog.oncancel=e=>e.preventDefault();
    const canvas=document.createElement("canvas");
    canvas.width=1400;
    canvas.height=1050;
    canvas.style.cssText="display:block;width:100%;height:100%;object-fit:contain";
    dialog.append(canvas);
    document.body.append(dialog);
    let sound, timeout;
    try {
      dialog.showModal();
      const egg=new Image(), pet=new Image();
      egg.src=eggPath;
      pet.src=buddy.src;
      const audio=Promise.resolve().then(async()=>{
        const ctx=audioContext();
        const response=await fetch("./assets/audio/buddy-hatch.mp3");
        const buffer=await decodeAudio(ctx,await response.arrayBuffer());
        const node=ctx.createBufferSource();
        node.buffer=buffer;
        node.connect(ctx.mqOutput||ctx.destination);
        return node;
      }).catch(()=>null);
      const limit=new Promise(resolve=>{ timeout=setTimeout(resolve,3000); });
      await Promise.race([Promise.all([egg.decode(),pet.decode()]),limit]);
      if (!egg.naturalWidth || !pet.naturalWidth) throw new Error("Missing hatch artwork");
      sound=await Promise.race([audio,limit]);
      const c=canvas.getContext("2d");
      const start=performance.now();
      sound?.start();
      await new Promise((resolve,reject)=>{
        function tick() {
          try {
            const t=(performance.now()-start)/1000;
            draw(c,Math.min(t,11.6),egg,pet,vehicle,buddy,rarity);
            if(t<11.6) requestAnimationFrame(tick);
            else resolve();
          } catch(error) { reject(error); }
        }
        tick();
      });
      // MQ-130: hand the last picture over in the same task that closes the dialog.
      retainFrame?.(canvas);
    } finally {
      clearTimeout(timeout);
      dialog.remove();
      sound?.disconnect();
    }
  }
  window.BuddyHatch={ get:index=>buddies[index], play };
})();
