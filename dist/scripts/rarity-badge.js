(() => {
  "use strict";
  // MQ-125: one rarity badge for every acquisition canvas. "レア度" stands at the
  // left; the rarity name and its 1-4 stars are two centred rows at the right.
  // All sizes derive from the badge height, so each scene keeps its own units.
  const family='"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans CJK JP",sans-serif';
  const label="レア度";
  function layout(c,rarity,height) {
    const measure=(text,size)=>{c.font=`900 ${size}px ${family}`;return c.measureText(text).width;};
    const labelSize=height*.27,nameSize=height*.35,starSize=height*.37,pad=height*.26,gap=height*.24;
    c.save();
    const labelWidth=measure(label,labelSize);
    const valueWidth=Math.max(measure(rarity.label,nameSize),measure(rarity.stars,starSize));
    c.restore();
    return {labelSize,nameSize,starSize,pad,labelWidth,valueX:pad+labelWidth+gap,valueWidth,
      width:pad+labelWidth+gap+valueWidth+pad,height};
  }
  function draw(c,rarity,x,y,height) {
    if(!rarity) return;
    const m=layout(c,rarity,height);
    c.save();
    c.beginPath();
    // iPadOS 15 has no roundRect.
    const r=height*.24,right=x+m.width,bottom=y+height;
    c.moveTo(x+r,y);
    c.arcTo(right,y,right,bottom,r); c.arcTo(right,bottom,x,bottom,r);
    c.arcTo(x,bottom,x,y,r); c.arcTo(x,y,right,y,r);
    c.closePath();
    c.fillStyle="rgba(4,22,61,.87)"; c.fill();
    c.lineWidth=height*.035; c.strokeStyle="#7fdcff"; c.stroke();
    c.textAlign="center"; c.textBaseline="middle";
    const text=(value,size,cx,cy,color)=>{c.font=`900 ${size}px ${family}`;c.fillStyle=color;c.fillText(value,cx,cy);};
    text(label,m.labelSize,x+m.pad+m.labelWidth/2,y+height*.52,"#a9e4ff");
    text("ど",m.labelSize*.46,x+m.pad+m.labelWidth*5/6,y+height*.29,"#a9e4ff");
    const center=x+m.valueX+m.valueWidth/2;
    text(rarity.label,m.nameSize,center,y+height*.31,"#fff");
    text(rarity.stars,m.starSize,center,y+height*.71,"#ffd83d");
    c.restore();
  }
  window.RarityBadge=Object.freeze({layout,draw});
})();
