// 「えいごのことば」の絵の仕上げ（つやと立体感）。全部の絵がこの部品を使う。
const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
const mix=(c,t,k)=>{const b=rgb(t);return"#"+rgb(c).map((v,i)=>Math.round(v+(b[i]-v)*k).toString(16).padStart(2,"0")).join("");};
const light=(c,k)=>mix(c,"#ffffff",k),dark=(c,k)=>mix(c,"#2a1638",k);
const el=(shape,attrs)=>shape.startsWith("<")?shape.replace(/^<(\w+)/,`<$1 ${attrs}`):`<path d="${shape}" ${attrs}/>`;
const line=(d,color,w)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const eye=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#2b2030"/><circle cx="${x+r*.32}" cy="${y-r*.36}" r="${r*.36}" fill="#fff"/>`;
const C=(x,y,r,ry)=>`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry||r}"/>`;
const R=(x,y,w,h,r)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
export default ()=>{
  let defs="",n=0;
  // 1つの面。shade（影）・hi（つや）・inside（模様）は、面からはみ出さない。
  const p=(shape,color,o={})=>{
    n++;let fill=color;
    if(!o.flat){defs+=`<linearGradient id="g${n}" x1=".25" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="${light(color,.34)}"/><stop offset=".5" stop-color="${color}"/><stop offset="1" stop-color="${dark(color,.3)}"/></linearGradient>`;fill=`url(#g${n})`;}
    const inner=(o.shade?el(o.shade,`fill="${dark(color,.22)}" opacity=".55"`):"")+(o.hi?el(o.hi,`fill="${light(color,.75)}" opacity=".7"`):"")+(o.inside||"");
    if(!inner)return el(shape,`fill="${fill}"`);
    defs+=`<clipPath id="c${n}">${el(shape,"")}</clipPath>`;
    return el(shape,`fill="${fill}"`)+`<g clip-path="url(#c${n})">${inner}</g>`;
  };
  // つやのある太い線（うで・取っ手）
  const limb=(d,color,w)=>line(d,color,w)+`<path d="${d}" fill="none" stroke="${light(color,.5)}" stroke-width="${w*.25}" stroke-linecap="round" opacity=".55" transform="translate(${-w*.18} ${-w*.18})"/>`;
  // 絵は240×240で描き、まわりに8ずつ余白を付ける。title は画像の説明。
  const svg=(body,title="")=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">${title}<defs>${defs}</defs><g transform="translate(8 8)">${body}</g></svg>\n`;
  return{p,limb,line,eye,C,R,svg,dark};
};
