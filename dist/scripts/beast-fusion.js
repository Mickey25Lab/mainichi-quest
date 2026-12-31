(() => {
  "use strict";
  const {sin,cos,PI,min,max} = Math;
  const tau = 2*PI;
  const smooth = (t,a,b) => {
    const u = min(1,max(0,(t-a)/(b-a)));
    return u*u*(3-2*u);
  };
  // Trim transparent padding once, then reuse cached silhouettes during the flash.
  async function sprite(url) {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const c = canvas.getContext("2d");
    const w = canvas.width = image.naturalWidth, h = canvas.height = image.naturalHeight;
    c.drawImage(image,0,0);
    const data = c.getImageData(0,0,w,h).data;
    let l=w,r=-1,top=h,b=-1;
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(data[(y*w+x)*4+3]) {
      l=min(l,x); r=max(r,x); top=min(top,y); b=y;
    }
    if(r<0) throw Error("Empty fusion artwork");
    canvas.width=r-l+1; canvas.height=b-top+1;
    c.drawImage(image,-l,-top);
    return canvas;
  }
  function mask(image,color) {
    const layer=document.createElement("canvas");
    layer.width=image.width; layer.height=image.height;
    const c=layer.getContext("2d");
    c.drawImage(image,0,0);
    c.globalCompositeOperation="source-in";
    c.fillStyle=color;
    c.fillRect(0,0,layer.width,layer.height);
    return layer;
  }
  // Double the previous logo's drawn width and height, not its source bitmap.
  // Keep the beast unchanged where possible; reserve space only if its bounding
  // box would overlap the larger logo. The caption has its own bottom band.
  function completionLayout(beast,logo,height) {
    const aspect=beast.width/beast.height;
    const previousWidth=min(280,max(120,640-height*aspect/2-48));
    const logoWidth=2*min(previousWidth,100*logo.width/logo.height);
    const logoHeight=logoWidth*logo.height/logo.width;
    const left=30,top=28, gap=16, bottom=830;
    const overlaps=left+logoWidth+gap>640-height*aspect/2 &&
      top+logoHeight+gap>441-height/2;
    const newHeight=overlaps?min(height,bottom-(top+logoHeight+gap)):height;
    const centerY=overlaps?max(441,top+logoHeight+gap+newHeight/2):441;
    return {logoWidth,logoHeight,beastHeight:newHeight,centerY};
  }
  // The rarity badge sits under the logo. Shrink the beast only when its opaque
  // pixels would really touch the badge, keeping its feet where they were.
  function clearOfBadge(beast,badge,height,centerY) {
    const size=128,probe=document.createElement("canvas");
    probe.width=probe.height=size;
    const p=probe.getContext("2d");
    p.drawImage(beast,0,0,size,size);
    const alpha=p.getImageData(0,0,size,size).data;
    const bottom=centerY+height/2,aspect=beast.width/beast.height,gap=12;
    const touches=h=>{
      const w=h*aspect,left=640-w/2,top=bottom-h;
      for(let y=0;y<size;y++) for(let x=0;x<size;x++) if(alpha[(y*size+x)*4+3]>40 &&
        left+x/size*w<badge.right+gap && left+(x+1)/size*w>badge.left-gap &&
        top+y/size*h<badge.bottom+gap && top+(y+1)/size*h>badge.top-gap) return true;
      return false;
    };
    let fitted=height;
    while(fitted>height*.7 && touches(fitted)) fitted-=4;
    return {beastHeight:fitted,centerY:bottom-fitted/2};
  }
  function scene(c,[robot,pet,beast,logo],options={},rarity=null) {
    const {heights=[468,157,559], centers=[390,908], blue="#37afff",gold="#ffaf33",lightning=true}=options;
    // Keep sprite proportions; use the extra vertical space for larger artwork and breathing room.
    const fitHeight=(image,target,maxWidth,maxHeight)=>min(target,maxHeight,maxWidth*image.height/image.width);
    const fitted=[fitHeight(robot,heights[0]*1.24,690,690),fitHeight(pet,heights[1]*1.24,380,420),fitHeight(beast,heights[2]*1.29,1100,720)];
    const completion=completionLayout(beast,logo,fitted[2]);
    const badge=window.RarityBadge&&rarity ? {left:30,top:28+completion.logoHeight+10,height:100} : null;
    if(badge) {
      badge.right=badge.left+window.RarityBadge.layout(c,rarity,badge.height).width;
      badge.bottom=badge.top+badge.height;
      Object.assign(completion,clearOfBadge(beast,badge,completion.beastHeight,completion.centerY));
    }
    const images=[robot,pet,beast];
    const white=[mask(robot,"white"),mask(pet,"white"),mask(beast,"#030818")];
    const tint=images.map(a=>mask(a,"#5dc7ff"));
    let seed=70;
    const random=()=> (seed=seed*16807%2147483647)/2147483647;
    const stars=Array.from({length:340},()=>Array.from({length:5},random));
    function glow(x,y,r,color,alpha) {
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color); g.addColorStop(1,color+"00");
      c.globalAlpha=alpha; c.fillStyle=g; c.fillRect(x-r,y-r,2*r,2*r);
    }
    function line(x,y,u,v,color,width) {
      c.strokeStyle=color; c.lineWidth=width;
      c.beginPath(); c.moveTo(x,y); c.lineTo(u,v); c.stroke();
    }
    function draw(k,x,y,h,opacity,flash,tone) {
      const img=images[k], w=h*img.width/img.height;
      const box=[x-w/2,y-h/2,w,h];
      c.globalAlpha=opacity;
      c.drawImage(img,...box);
      if(tone) { c.globalAlpha=opacity*tone; c.drawImage(tint[k],...box); }
      if(flash) {
        c.globalAlpha=opacity*flash;
        if(k<2 && opacity>.2) { c.shadowColor="#cdf6ff"; c.shadowBlur=30*flash; }
        c.drawImage(white[k],...box);
        c.shadowBlur=0;
      }
    }
    function caption(t) {
      c.save();
      c.globalAlpha=smooth(t,9.04,9.49);
      c.translate(0,14*(1-c.globalAlpha));
      c.drawImage(logo,30,28,completion.logoWidth,completion.logoHeight);
      if(badge) window.RarityBadge.draw(c,rarity,badge.left,badge.top,badge.height);
      c.textAlign="center"; c.textBaseline="middle"; c.lineJoin="round";
      function label(s,x,y,size,color) {
        c.font="900 "+size+"px 'Hiragino Sans', 'Noto Sans CJK JP', sans-serif";
        c.lineWidth=10; c.strokeStyle="#092257"; c.fillStyle=color;
        c.strokeText(s,x,y); c.fillText(s,x,y);
      }
      [..."合体してビーストモードに進化！"].forEach((s,i)=>label(s,640+(i-7)*58,901,54,i>=4&&i<=10?"#ffdf58":"white"));
      for(const [i,str] of [[0,"がったい"],[12,"しんか"]])
        [...str].forEach((s,j)=>label(s,640+(i-6.5)*58+(j-(str.length-1)/2)*27,854,23,"white"));
      c.restore();
    }
    return function frame(t) {
      c.save();
      // Native 4:3 composition in 1280×960 design units, uniformly scaled to the shared stage.
      c.scale(1400/1280,1400/1280);
      c.fillStyle="#030615"; c.fillRect(0,0,1280,960);
      glow(640,480,900,"#103567",.95);
      c.globalAlpha=.8;
      for(let i=-14;i<=14;i++) line(640+32*i,796,640+138*i,960,"#09213e",1);
      for(let i=0;i<7;i++) line(0,798+i*i*4,1280,798+i*i*4,"#09213e",1);
      c.fillStyle="#a0daff";
      for(const [a,b,d] of stars) {
        c.globalAlpha=.35+.3*sin(3*t+80*d);
        c.fillRect(a*1280,(b*960-12*d*t+960)%960,1.5,1.5);
      }
      const u=smooth(t,4,5), power=smooth(t,1.65,4);
      if(t<5.45) {
        const pts=centers.map((ox,k)=>{
          const x=ox+(640-ox)*u,h=fitted[k];
          const foot=796-(316-h/2)*u-(42+7*sin(t*5+k))*power*(1-u);
          c.shadowColor=blue; c.shadowBlur=9;
          for(let j=0;j<4;j++) {
            const phase=t*5+j*1.12+k*.55;
            const r=(111+j*26+15*sin(phase)+4*sin(t*9+j))*(k ? .54 : 1)*(1-.48*u);
            c.globalAlpha=(.6+.32*sin(phase+.6))*smooth(t,0,.42)*(1-smooth(t,4.35,5));
            for(let l=-1;l<2;l++) {
              const a=l<0?0:t*2.18+j*1.15+l*PI;
              c.beginPath(); c.ellipse(x,foot+9+4*sin(phase),r,r*.222,0,a,a+(l<0?tau:.77));
              c.strokeStyle=l<0?blue:"#bbfaff"; c.lineWidth=l<0?2:3; c.stroke();
            }
          }
          c.shadowBlur=0;
          return [x,foot-h/2,h];
        });
        function orbit(front) {
          if(t<1.5 || t>=5) return;
          const strength=smooth(t,1.5,2.6);
          stars.forEach(([a,b,d,e,z],n)=>{
            const q=a*tau+t*(1.68+.28*z)+2.2*u;
            if((sin(q)>0)!==front) return;
            const r=(.62+.44*b)*(1-.88*u);
            const point=v=>[640+558*r*cos(v),479+r*(300*sin(v)+72*cos(v)+60*sin(2*v+3*d))];
            const [x,y]=point(q),color=n%7?"#9debff":gold;
            const v=strength*(.38+.62*sin(7*t+31*d)**2);
            c.globalAlpha=v*.55; line(x,y,...point(q-.104),color,1+e*2);
            c.globalAlpha=v; c.fillStyle=color;
            c.beginPath(); c.arc(x,y,1+e*2,0,tau); c.fill();
            if(n%15===0) { line(x-7,y,x+7,y,color,2); line(x,y-6,x,y+6,color,2); }
          });
        }
        orbit(false);
        const zap=[2.24,2.96,3.57,3.91,4.32].find(s=>t>=s&&t<s+.19);
        if(lightning && zap) {
          const [[x,y],[a,b]]=pts;
          c.globalAlpha=1-(t-zap)/.19; c.shadowBlur=14; c.shadowColor=blue;
          c.beginPath(); c.moveTo(x,y);
          for(let i=1;i<=30;i++) c.lineTo(x+(a-x)*i/30,y+(b-y)*i/30+sin(i*.21)*64+18*sin(i*179+Math.floor(t*30)));
          c.strokeStyle="#c8faff"; c.lineWidth=3; c.stroke(); c.shadowBlur=0;
        }
        pts.forEach(([x,y,h],k)=>{
          for(let j=4;j>0&&u>0&&u<1;j--) draw(k,x+(k?1:-1)*j*42*sin(PI*u),y,h,.105*sin(PI*u),0,.82);
          draw(k,x,y,h,smooth(t,.13*k,.51+.13*k)*(1-smooth(t,5.04,5.41)),smooth(t,3.05,4.59),power*.2);
        });
        orbit(true);
      }
      c.globalCompositeOperation="screen";
      if(t>=5&&t<6.65) {
        const r=12+674*((t-5)/1.55)**1.48;
        const v=smooth(t,5,5.18)*(1-smooth(t,6.08,6.49));
        glow(640,480,r*1.45,blue,v);
        c.globalAlpha=v; c.strokeStyle="#aceaff"; c.lineWidth=7+r*.05;
        c.shadowBlur=24; c.shadowColor=blue;
        c.beginPath(); c.arc(640,480,r,0,tau); c.stroke(); c.shadowBlur=0;
        const w=4+820*smooth(t,5.53,6.27)**2;
        const beam=c.createLinearGradient(640-w,0,640+w,0);
        ["#ffb84000",gold,"#fffbe4",gold,"#ffb84000"].forEach((color,i)=>beam.addColorStop(i/4,color));
        c.globalAlpha=smooth(t,5.34,5.52)*(1-smooth(t,6.23,6.55)); c.fillStyle=beam;
        c.fillRect(640-w,0,2*w,960);
        glow(640,480,160,"#ffffff",v);
      }
      if(t>=6.25) {
        const p=smooth(t,6.48,8.52), g=smooth(t,6.25,6.65)*(.38+.62*p)*(1-smooth(t,8.52,10));
        if(g>0) {
          glow(640,480,580,"#81eaff",g);
          c.save(); c.translate(640,480); c.rotate(t*.13);
          const rays=c.createRadialGradient(0,0,0,0,0,540);
          rays.addColorStop(0,"#ffffff"); rays.addColorStop(1,"#47cfff00");
          c.fillStyle=rays; c.globalAlpha=g*.84;
          for(let i=0;i<19;i++) {
            c.rotate(tau/19); c.beginPath(); c.moveTo(0,0); c.lineTo(540,-30); c.lineTo(540,30); c.fill();
          }
          c.restore();
          for(const [a,b,d,e,z] of stars) {
            const q=a*tau,r=70+((b+.43*t)%1)*625;
            c.globalAlpha=g*d;
            line(640+r*cos(q),480+r*sin(q),640+(r+23*e)*cos(q),480+(r+23*e)*sin(q),z<.34?gold:blue,2);
          }
        }
        c.globalCompositeOperation="source-over";
        if(t>=6.43) draw(2,640,480+(completion.centerY-480)*smooth(t,8.42,9.36),168+(completion.beastHeight-168)*p,smooth(t,6.43,6.56),1-smooth(t,7.17,8.42),.27*(1-smooth(t,8.5,10)));
        if(t>9.04) caption(t);
      }
      c.restore();
    };
  }

  async function play({name,rarity,urls,options,audioContext,decodeAudio,retainFrame}) {
    const dialog=document.createElement("dialog");
    dialog.id="beast-fusion";
    dialog.setAttribute("aria-label",name+"のビースト合体");
    dialog.style.cssText="position:fixed;inset:0;margin:0;width:100%;height:100%;max-width:none;max-height:none;padding:0;border:0;border-radius:0;background:#000;color:white;overflow:hidden";
    dialog.oncancel=e=>e.preventDefault();
    const canvas=document.createElement("canvas");
    canvas.width=1400; canvas.height=1050;
    canvas.style.cssText="display:block;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(100%, calc(100dvh * 4 / 3));height:auto;aspect-ratio:4 / 3;max-width:100%;max-height:100%;object-fit:contain";
    const message=document.createElement("p");
    message.style.cssText="position:absolute;inset:40% 0 auto;text-align:center";
    message.textContent="読み込み中…";
    dialog.append(canvas,message);
    document.body.append(dialog);
    const controller=new AbortController();
    let frame,source,timeout,ctx,buffer,draw,started,offset=0,running=false,held=false;
    const now=()=>buffer ? ctx.currentTime : performance.now()/1000;
    function pause() {
      if(!running) return;
      offset+=now()-started;
      running=false;
      cancelAnimationFrame(frame);
      // Let the shared fade finish first: an abrupt stop can click.
      if(source) { source.stop(ctx.currentTime+.03); source=null; }
    }
    function tick() {
      if(!running) return;
      const t=offset+now()-started;
      if(t>=14) {
        // MQ-130: hand the last picture over in the same task that closes the dialog.
        retainFrame?.(canvas);
        return dialog.close();
      }
      if(!held) {
        try { draw(min(t,10)); held=t>=10; }
        catch(error) { console.warn("Fusion drawing failed",error); dialog.close(); return; }
      }
      frame=requestAnimationFrame(tick);
    }
    function resume() {
      if(!dialog.open||document.hidden||running||!draw) return;
      if(buffer && ctx.state!=="running") {
        message.hidden=false;
        const button=document.createElement("button");
        button.type="button"; button.textContent="タップして再生";
        button.onclick=async()=>{
          try { await ctx.resume(); } catch { buffer=null; }
          if(ctx.state!=="running") buffer=null;
          resume();
        };
        message.replaceChildren(button);
        return;
      }
      message.hidden=true;
      if(buffer && offset<buffer.duration) {
        source=ctx.createBufferSource();
        source.buffer=buffer; source.connect(ctx.mqOutput||ctx.destination);
        source.start(0,offset);
      }
      started=now(); running=true; tick();
    }
    function visibility() { if(document.hidden) pause(); else resume(); }
    const closed=new Promise(resolve=>{dialog.onclose=()=>resolve(null);});
    try {
      dialog.showModal();
      document.addEventListener("visibilitychange",visibility);
      const audio=(async()=>{
        ctx=audioContext();
        if(ctx.state!=="running") ctx.resume().catch(()=>{});
        const response=await fetch("./assets/audio/beast-fusion.mp3",{signal:controller.signal});
        return decodeAudio(ctx,await response.arrayBuffer());
      })().catch(()=>null);
      const limit=new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error("Fusion load timeout")),12000);});
      const result=await Promise.race([closed,limit,Promise.all([Promise.all(urls.map(sprite)),audio])]);
      if(!result||!dialog.open) return;
      clearTimeout(timeout);
      buffer=result[1];
      draw=scene(canvas.getContext("2d"),result[0],options,rarity);
      resume();
      await closed;
    } catch(error) {
      console.warn("Fusion unavailable",error);
      message.textContent="ビーストモードに進化！";
      message.hidden=false;
      await Promise.race([closed,new Promise(resolve=>setTimeout(resolve,2500))]);
    } finally {
      clearTimeout(timeout); controller.abort(); pause();
      document.removeEventListener("visibilitychange",visibility);
      dialog.remove();
    }
  }
  window.BeastFusion={play};
})();
