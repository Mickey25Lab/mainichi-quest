// 言葉ごとの絵の形。座標は240×240。背景は picnic のほかには入れない（Kimi決定、2026-12-30）。
const SK='#f6c79f',HR='#4b3430';
// 顔（中心120,64 / 高さ約95）。x,y,s で置く
const at=(x,y,s,b)=>`<g transform="translate(${x} ${y}) scale(${s}) translate(-120 -64)">${b}</g>`;
const face=(L,o={})=>{const{p,line,eye,C}=L,h=o.hair||HR;return (o.back||'')
 +p(C(82,66,9,11),SK)+p(C(158,66,9,11),SK)
 +p('M83 54 Q83 22 120 22 Q157 22 157 54 V70 Q157 104 120 104 Q83 104 83 70Z',SK,{shade:'M150 40 Q152 92 104 104 H160 V40Z'})
 +(o.top||p('M79 58 Q70 12 116 10 Q166 4 161 58 Q153 56 150 40 Q122 46 104 34 Q94 42 90 56Z',h,{hi:'M98 22 Q112 12 132 17 Q114 20 104 28Z'}))
 +(o.brow===false?'':line('M97 55 Q104 51 110 55',h,5)+line('M130 55 Q136 51 143 55',h,5))
 +eye(104,69,o.eye||6.5)+eye(136,69,o.eye||6.5)
 +(o.cheek?`<ellipse cx="94" cy="84" rx="7" ry="5" fill="#f08a7a" opacity=".5"/><ellipse cx="146" cy="84" rx="7" ry="5" fill="#f08a7a" opacity=".5"/>`:'')
 +(o.open?`<path d="M107 83 H133 Q131 99 120 99 Q109 99 107 83Z" fill="#a8443c"/><path d="M112 94 Q120 88 128 94 Q124 99 120 99 Q115 99 112 94Z" fill="#f08a7a"/>`:line('M107 86 Q120 96 133 86','#a8443c',5))+(o.extra||'');};
const kidTop=(L,h)=>L.p('M78 60 Q68 10 120 10 Q172 10 162 60 Q158 44 150 40 Q136 46 126 38 Q118 48 104 40 Q88 46 84 60Z',h,{hi:'M96 24 Q110 14 130 18 Q112 22 102 30Z'})+L.line('M120 12 Q118 0 128 -4',h,6);
const momHair=(L,h)=>L.p('M72 60 Q70 4 120 4 Q170 4 168 60 Q168 96 178 116 Q150 126 120 122 Q90 126 62 116 Q72 96 72 60Z',h);
const momTop=(L,h)=>L.p('M80 64 Q76 14 120 12 Q166 14 160 64 Q150 40 124 28 Q104 44 80 64Z',h,{hi:'M96 24 Q110 16 126 18 Q108 24 96 36Z'});
const manBody=(L,t,q)=>{const{p,limb,line,C}=L;return limb('M88 128 Q66 146 68 170',t,20)+limb('M152 128 Q174 146 172 170',t,20)+p(C(68,181,11),SK)+p(C(172,181,11),SK)
 +p('M92 160 H148 L150 218 H125 L120 182 L115 218 H90Z',q,{shade:'M120 160 H152 V220 H134Z'})+p('M84 232 Q82 214 102 214 H116 V232Z',HR)+p('M156 232 Q158 214 138 214 H124 V232Z',HR)
 +p('M84 122 Q86 108 104 107 H136 Q154 108 156 122 L151 172 H89Z',t,{shade:'M138 104 H160 V176 H130Z'})+p('M108 98 H132 V108 L120 122 L108 108Z',SK,{shade:'M106 98 H134 V108 Q120 114 106 108Z'})+line('M106 109 L120 124 L134 109','#fff',7);};
const steam=(L,xs,y)=>xs.map(x=>L.line(`M${x} ${y} q-9 -10 0 -20 q9 -10 0 -20`,'#b4c6d8',7)).join('');
const leaf=(L,x,y,s,r,c='#4caf50')=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${L.p('M0 0 Q-24 -30 0 -76 Q24 -30 0 0Z',c,{shade:'M0 0 V-76 Q26 -30 0 0Z'})}${L.line('M0 -4 V-58',L.dark(c,.28),2.5)}</g>`;
export default {
ant:({p,line,eye,C,svg})=>{const limb=line;const k='#6a4a55',l='#4c343f';return svg(
 limb('M112 134 L92 164 L76 196',l,9)+limb('M126 140 L124 172 L114 202',l,9)+limb('M140 138 L158 166 L160 200',l,9)
 +limb('M60 74 Q50 44 24 40',l,7)+limb('M78 70 Q82 40 106 32',l,7)
 +p(C(186,116,45,37),k,{shade:'M130 128 Q186 158 240 112 V170 H130Z',hi:C(174,94,17,8)})
 +p(C(127,124,25,22),k,{shade:'M98 134 Q128 146 156 130 V160 H98Z'})
 +p(C(69,106,43,41),k,{shade:'M20 122 Q70 150 116 116 V160 H20Z',hi:C(80,78,14,7)})
 +`<circle cx="52" cy="102" r="15" fill="#fff"/><circle cx="86" cy="102" r="15" fill="#fff"/>`+eye(50,104,9)+eye(84,104,9)
 +line('M58 126 Q68 135 79 126','#fff',5)+`<circle cx="22" cy="40" r="7" fill="${l}"/><circle cx="108" cy="32" r="7" fill="${l}"/>`)},
man:({p,limb,line,eye,C,R,svg,light})=>{const s='#f6c79f',h='#4b3430',t='#3f86d8',q='#3b4a6b';return svg(
 limb('M88 128 Q66 146 68 170',t,20)+limb('M152 128 Q180 118 184 84',t,20)
 +p(C(68,181,11),s)+p(C(185,72,12),s)
 +p('M92 160 H148 L150 218 H125 L120 182 L115 218 H90Z',q,{shade:'M120 160 H152 V220 H134Z'})
 +p('M84 232 Q82 214 102 214 H116 V232Z',h)+p('M156 232 Q158 214 138 214 H124 V232Z',h)
 +p('M84 122 Q86 108 104 107 H136 Q154 108 156 122 L151 172 H89Z',t,{shade:'M138 104 H160 V176 H130Z'})
 +p('M108 98 H132 V108 L120 122 L108 108Z',s,{shade:'M106 98 H134 V108 Q120 114 106 108Z'})
 +line('M106 109 L120 124 L134 109','#fff',7)
 +p(C(82,66,9,11),s)+p(C(158,66,9,11),s)
 +p('M83 54 Q83 22 120 22 Q157 22 157 54 V70 Q157 104 120 104 Q83 104 83 70Z',s,{shade:'M150 40 Q152 92 104 104 H160 V40Z'})
 +p('M79 58 Q70 12 116 10 Q166 4 161 58 Q153 56 150 40 Q122 46 104 34 Q94 42 90 56Z',h,{hi:'M98 22 Q112 12 132 17 Q114 20 104 28Z'})
 +line('M97 55 Q104 51 110 55',h,5)+line('M130 55 Q136 51 143 55',h,5)
 +eye(104,68,6.5)+eye(136,68,6.5)+line('M107 85 Q120 95 133 85','#a8443c',5))},
bus:({p,line,C,R,svg,dark,light})=>{const b='#f4b32c',g='#a9defa';
 const win=(x,w)=>p(R(x,66,w,44,8),g,{hi:`M${x+8} 112 L${x+26} 62 H${x+38} L${x+20} 112Z`});
 const wheel=x=>p(C(x,192,25),'#3b3f4f')+p(C(x,192,11),'#d5dbe6');
 return svg(
 p('M12 66 Q12 42 36 42 H198 Q220 42 224 64 L230 122 V180 Q230 192 218 192 H24 Q12 192 12 180Z',b,{shade:'M8 166 H236 V200 H8Z',hi:R(34,50,160,6,3),inside:`<rect x="0" y="126" width="240" height="14" fill="#e4572e"/>`})
 +win(22,36)+win(64,36)+win(152,38)
 +p('M108 66 H144 V188 H108Z','#e9f6ff',{inside:`<rect x="108" y="66" width="36" height="122" fill="${g}"/><path d="M111 150 L141 76 V104 L121 152Z" fill="#fff" opacity=".6"/>`})+line('M126 68 V186','#6b7f99',4)
 +p('M200 66 H208 Q213 66 214 72 L219 112 H200Z',g)
 +p(C(222,146,7,9),'#fff3b8')+wheel(60)+wheel(186))},
sand:L=>{const{p,limb,line,C,R,svg,dark}=L,k='#efc777',r='#e4504a',b='#4f9be8';
 const dots=[[52,164],[76,142],[92,170],[106,122],[124,150],[142,172],[160,146],[70,186],[116,190],[184,176],[36,186],[204,190],[164,190]];
 const bucket=line('M136 62 Q142 12 184 14 Q226 18 226 66','#f2b233',8)+p('M130 62 H232 L219 186 H143Z',b,{shade:'M204 56 H236 V176 H190Z',hi:'M144 76 H154 L160 150 H152Z'})+p(R(124,52,114,20,9),'#7cb8f2');
 const shovel=`<g transform="translate(18 212) rotate(-5)">`+limb('M14 -14 V14',r,13)+limb('M16 0 H112',r,13)+p('M108 -20 H146 Q184 -18 202 0 Q184 18 146 20 H108 Q102 0 108 -20Z','#5bbf6a',{hi:'M120 -12 H148 Q166 -11 178 -5 H120Z',shade:'M106 6 H206 V24 H106Z'})+`</g>`;
 return svg(bucket+p('M6 200 Q26 178 42 152 Q70 92 102 88 Q128 88 150 122 Q162 136 180 148 Q212 168 234 200 Q234 208 224 208 H16 Q6 208 6 200Z',k,{shade:'M116 84 Q130 150 196 212 H240 V130 L148 84Z',hi:'M54 156 Q76 104 100 98 Q84 120 68 160Z',inside:dots.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i%2?3.4:4.6}" fill="${dark(k,.32)}"/>`).join('')})+shovel);},
bag:L=>{const{p,line,C,R,svg}=L,k='#d9534f';return svg(line('M82 84 V52 Q82 22 120 22 Q158 22 158 52 V84','#8d3a3a',14)
 +p('M42 74 H198 Q208 74 210 86 L222 196 Q224 220 200 220 H40 Q16 220 18 196 L30 86 Q32 74 42 74Z',k,{shade:'M10 180 Q120 206 230 180 V230 H10Z'})
 +p('M30 84 Q32 74 42 74 H198 Q208 74 210 84 L214 122 Q212 142 188 142 H52 Q28 142 26 122Z','#e87a6d',{hi:R(46,82,96,8,4)})+p(R(102,124,36,38,9),'#f5c542')+`<rect x="115" y="138" width="10" height="12" rx="4" fill="#8a6414"/>`);},
bed:L=>{const{p,C,R,svg}=L,w='#a56a3f';return svg(p(R(20,170,18,46,6),w)+p(R(200,170,18,46,6),w)+p(R(10,48,24,146,10),w)+p(R(208,106,22,88,9),w)
 +p(R(26,132,186,34,8),'#f3f5fa',{shade:'M20 152 H216 V170 H20Z'})+p(R(22,158,194,28,6),'#c48552')
 +p('M36 136 Q30 100 58 98 H90 Q108 100 104 136Z','#ffe08a',{shade:'M34 126 H110 V138 H34Z'})
 +p('M96 136 Q98 108 126 108 H198 Q212 110 212 126 V170 H96Z','#4f9be8',{shade:'M92 154 H216 V174 H92Z',hi:R(126,115,66,7,3),inside:`<path d="M92 104 H122 V174 H92Z" fill="#dcecff"/>`}));},
box:L=>{const{p,svg}=L;return svg(p('M22 76 L120 114 V228 L22 184Z','#d79a5c',{shade:'M22 160 L120 204 V230 H22Z'})+p('M218 76 L120 114 V228 L218 184Z','#b97a41')+p('M22 76 L120 38 L218 76 L120 114Z','#eab97e')
 +p('M22 76 L120 114 L96 142 L2 102Z','#e3ab6b')+p('M218 76 L120 114 L144 142 L238 102Z','#cf9150')+p('M22 76 L120 38 L104 12 L10 48Z','#d79a5c')+p('M218 76 L120 38 L136 12 L230 48Z','#c58747')+`<path d="M36 76 L120 44 L204 76 L120 108Z" fill="#8a5429"/>`);},
bug:L=>{const{p,limb,line,eye,C,svg}=L,d='#3a3340';return svg([[62,104,30,84],[54,140,18,142],[66,176,38,202]].map(([a,b,c,e])=>line(`M${a} ${b} L${c} ${e}`,d,9)+line(`M${240-a} ${b} L${240-c} ${e}`,d,9)).join('')
 +line('M100 36 Q92 14 74 12',d,7)+line('M140 36 Q148 14 166 12',d,7)+`<circle cx="73" cy="13" r="7" fill="${d}"/><circle cx="167" cy="13" r="7" fill="${d}"/>`
 +p(C(120,62,46,38),d,{hi:C(120,34,20,5)})+p(C(120,146,76,82),'#e8433f',{shade:'M40 170 Q120 236 204 140 V240 H40Z',hi:C(86,96,15,10),inside:line('M120 60 V232',d,6)+[[82,122,14],[158,122,14],[76,170,13],[164,170,13],[102,202,10],[138,202,10]].map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${d}"/>`).join('')})
 +p('M66 88 Q72 52 120 52 Q168 52 174 88 Q120 66 66 88Z',d)+`<circle cx="101" cy="52" r="13" fill="#fff"/><circle cx="139" cy="52" r="13" fill="#fff"/>`+eye(103,54,8)+eye(137,54,8));},
cat:L=>{const{p,line,eye,C,svg}=L,k='#f6a93b',s='#d17a1c';return svg(p('M34 116 L36 22 Q38 12 48 20 L104 58Z',k)+p('M206 116 L204 22 Q202 12 192 20 L136 58Z',k)+p('M46 92 L47 34 L88 62Z','#f59aa0')+p('M194 92 L193 34 L152 62Z','#f59aa0')
 +p('M20 136 Q20 48 120 48 Q220 48 220 136 Q220 222 120 222 Q20 222 20 136Z',k,{hi:C(84,72,24,9),shade:'M30 180 Q120 240 222 130 V230 H30Z',inside:line('M120 44 V84',s,11)+line('M94 48 L98 76',s,10)+line('M146 48 L142 76',s,10)+line('M14 128 L42 132',s,9)+line('M18 156 L42 154',s,9)+line('M226 128 L198 132',s,9)+line('M222 156 L198 154',s,9)})
 +p(C(101,168,28,23),'#fff3df')+p(C(139,168,28,23),'#fff3df')+eye(78,126,15)+eye(162,126,15)+p('M108 146 H132 Q134 150 120 160 Q106 150 108 146Z','#e8637a')
 +line('M120 160 V170 Q112 184 99 176 M120 170 Q128 184 141 176','#7a4a24',5)+line('M56 162 L14 154 M56 176 L16 184 M184 162 L226 154 M184 176 L224 184','#8a5a2c',4));},
crab:L=>{const{p,limb,line,eye,C,svg}=L,k='#ec5a43',d='#c8402d';const side=line('M62 164 L30 172 L18 196',d,10)+line('M70 182 L46 198 L42 220',d,10)+line('M84 194 L72 212 L74 228',d,10)+line('M62 138 Q36 136 32 104',d,14)
 +p('M34 112 Q-4 96 12 50 Q18 36 30 30 L34 64 L56 38 Q74 70 58 96 Q48 112 34 112Z',k,{hi:C(22,66,5,14)});
 return svg(side+`<g transform="translate(240 0) scale(-1 1)">${side}</g>`+line('M98 104 V74 M142 104 V74',d,9)
 +p('M44 146 Q44 98 120 98 Q196 98 196 146 Q190 208 120 208 Q50 208 44 146Z',k,{shade:'M44 168 Q120 214 200 150 V212 H44Z',hi:C(88,116,24,8)})
 +`<circle cx="98" cy="68" r="17" fill="#fff" stroke="#c8402d" stroke-width="3"/><circle cx="142" cy="68" r="17" fill="#fff" stroke="#c8402d" stroke-width="3"/>`+eye(100,69,10)+eye(140,69,10)+line('M98 156 Q120 176 142 156','#7d2016',6));},
cup:L=>{const{p,limb,line,C,svg}=L,k='#fbfcff',b='#4f9be8',o='#a9bfd8';return svg(p(C(120,196,112,28),k,{shade:'M4 200 Q120 236 236 200 V230 H4Z'})+`<ellipse cx="120" cy="196" rx="112" ry="28" fill="none" stroke="${o}" stroke-width="4"/><ellipse cx="120" cy="194" rx="94" ry="20" fill="none" stroke="${b}" stroke-width="5"/><ellipse cx="120" cy="196" rx="54" ry="11" fill="#c9d6e6"/>`
 +line('M182 98 Q228 84 224 116 Q220 146 168 150',o,20)+line('M182 98 Q228 84 224 116 Q220 146 168 150','#f3f7fc',13)
 +p('M88 184 H140 L146 200 Q114 208 82 200Z','#e4ebf5')
 +p('M30 80 Q30 190 114 190 Q198 190 198 80Z',k,{shade:'M160 70 H204 V196 H96 Q160 170 160 70Z',inside:`<path d="M24 100 Q114 136 204 100" fill="none" stroke="${b}" stroke-width="9"/>`+[[62,140],[114,152],[166,140]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="8" fill="#ee7f98"/><circle cx="${x}" cy="${y}" r="3" fill="#ffe08a"/>`).join('')})
 +`<path d="M30 80 Q30 190 114 190 Q198 190 198 80" fill="none" stroke="${o}" stroke-width="4"/>`+p(C(114,80,84,21),'#f3f7fc')+`<ellipse cx="114" cy="80" rx="84" ry="21" fill="none" stroke="${o}" stroke-width="4"/>`+p(C(114,83,70,14),'#c8652a',{hi:C(88,79,20,4)}));},
dad:L=>{const{p,limb,line,C,svg}=L,t='#3c8f6a';return svg(p('M22 236 Q22 138 74 132 H126 Q178 138 178 236Z',t,{shade:'M130 130 H180 V238 H116Z'})+p('M82 118 H118 V136 L100 156 L82 136Z',SK,{shade:'M80 118 H120 V134 Q100 142 80 134Z'})+line('M78 134 L100 158 L122 134','#fff',9)
 +at(100,74,1.18,face(L,{extra:line('M106 80 Q120 74 134 80',HR,6)}))
 +p('M130 240 Q132 208 158 204 H188 Q214 208 216 240Z','#f2b233')+at(173,172,.72,face(L,{top:kidTop(L,'#5a3d34'),brow:false,cheek:true,eye:8,open:true}))+limb('M44 176 Q48 224 128 224',t,24)+p(C(136,223,14),SK));},
mom:L=>{const{p,limb,line,C,svg}=L,t='#ea7fa0',h='#6b3f2c';return svg(at(100,74,1.18,momHair(L,h))+p('M26 236 Q26 146 78 138 H122 Q174 146 174 236Z',t,{shade:'M130 130 H180 V238 H116Z'})+p('M84 118 H116 V136 Q100 162 84 136Z',SK,{shade:'M80 118 H120 V134 Q100 142 80 134Z'})
 +at(100,74,1.18,face(L,{hair:h,top:momTop(L,h),cheek:true}))
 +p('M130 240 Q132 208 158 204 H188 Q214 208 216 240Z','#5aa9e6')+at(173,172,.72,face(L,{top:kidTop(L,'#5a3d34'),brow:false,cheek:true,eye:8,open:true}))+limb('M48 180 Q52 224 128 224',t,22)+p(C(136,223,13),SK));},
men:L=>{const{svg}=L;const one=(x,y,s,t,q,h)=>`<g transform="translate(${x} ${y}) scale(${s}) translate(-120 -232)">${manBody(L,t,q)}${face(L,{hair:h})}</g>`;
 return svg(one(56,206,.8,'#48a868','#5b5568','#2f2a33')+one(184,206,.8,'#e8793a','#4a6a5a','#7a4b2a')+one(120,234,.9,'#3f86d8','#3b4a6b',HR));},
kid:L=>{const{p,limb,line,C,R,svg}=L,t='#f2b233';return svg(limb('M88 146 Q62 140 48 112',t,20)+limb('M152 146 Q178 140 192 112',t,20)+p(C(44,102,13),SK)+p(C(196,102,13),SK)
 +limb('M104 196 V214',SK,18)+limb('M136 196 V214',SK,18)+p('M82 234 Q80 214 104 214 H114 V234Z','#e4504a')+p('M158 234 Q160 214 136 214 H126 V234Z','#e4504a')
 +p('M88 172 H152 L156 206 H124 L120 194 L116 206 H84Z','#3f6fb5')+p('M86 146 Q88 130 104 130 H136 Q152 130 154 146 L153 182 H87Z',t,{shade:'M138 128 H160 V184 H130Z',inside:`<path d="M80 150 H160 V162 H80Z" fill="#fff" opacity=".85"/>`})
 +at(120,78,1.16,face(L,{top:kidTop(L,HR),brow:false,cheek:true,eye:8,open:true})));},
desk:L=>{const{p,line,C,R,svg}=L,w='#c98a4f';return svg(p(R(24,100,18,122,5),'#a56a3a')+p('M130 104 H216 V216 Q216 222 210 222 H136 Q130 222 130 216Z','#b87840')+[112,148,184].map(y=>p(R(138,y,70,30,5),'#dda468')+p(C(173,y+15,7),'#f5d06a')).join('')
 +p(R(8,84,224,22,8),w,{hi:R(20,88,150,5,2)})+p(R(34,64,62,20,4),'#4f9be8')+p(R(40,46,54,18,4),'#e4635a')+line('M46 74 H84','#fff',4)+line('M50 55 H82','#fff',4)
 +line('M176 52 L166 24 M188 52 L194 20 M182 52 V16','#f2b233',7)+p('M162 46 H202 L198 84 H166Z','#5bbf8a'));},
dog:L=>{const{p,line,eye,C,svg}=L,k='#d9a066',e='#8a5430';return svg(p('M36 126 Q32 38 120 34 Q208 38 204 126 Q206 214 120 216 Q34 214 36 126Z',k,{shade:'M40 176 Q120 236 206 130 V220 H40Z',inside:`<ellipse cx="160" cy="106" rx="36" ry="42" fill="${e}" opacity=".55"/>`})
 +p('M64 44 Q18 30 8 88 Q0 146 28 156 Q50 158 54 116 Q58 76 84 52Z',e,{hi:C(28,86,6,20)})+p('M176 44 Q222 30 232 88 Q240 146 212 156 Q190 158 186 116 Q182 76 156 52Z',e)
 +`<path d="M104 184 H136 V206 Q134 224 120 224 Q106 224 104 206Z" fill="#ee6a7c"/>`+line('M120 194 V210','#c9465c',4)
 +p(C(98,166,34,29),'#fff1de')+p(C(142,166,34,29),'#fff1de')+eye(82,112,14)+eye(158,112,14)+p('M96 136 Q120 122 144 136 Q146 152 120 162 Q94 152 96 136Z','#3b2b30',{hi:C(112,137,9,4)})+line('M120 160 V174 Q110 190 92 182 M120 174 Q130 190 148 182','#5b3a2a',5)+[[80,162],[88,172],[160,162],[152,172]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3" fill="#b98a5c"/>`).join(''));},
drum:L=>{const{p,line,C,R,svg}=L,k='#e4504a';return svg(p('M26 92 V184 Q26 222 120 222 Q214 222 214 184 V92Z',k,{shade:'M150 80 H220 V230 H130 Q160 170 150 80Z',inside:line('M26 112 L58 206 L90 124 L120 214 L150 124 L182 206 L214 112','#fff',6)})
 +`<path d="M26 184 Q26 222 120 222 Q214 222 214 184" fill="none" stroke="#f2b233" stroke-width="13" stroke-linecap="round"/>`+p(C(120,92,97,36),'#f2b233')+p(C(120,88,82,27),'#fff6e4')
 +line('M42 22 L112 82','#a56a3a',10)+line('M198 22 L134 80','#a56a3a',10)+p(C(113,83,12),'#d99a5c')+p(C(133,81,12),'#d99a5c'));},
fan:L=>{const{p,line,C,R,svg}=L,b='#5aa9e6';const blade=[0,120,240].map(a=>`<g transform="rotate(${a} 120 92)">${p('M120 92 Q86 72 96 34 Q124 14 144 38 Q148 66 120 92Z',b)}</g>`).join('');return svg(p(R(110,168,20,50,5),'#9fb0c4')+p('M62 230 Q62 210 86 210 H154 Q178 210 178 230Z','#e9eef6',{shade:'M60 222 H180 V232 H60Z'})+`<rect x="98" y="216" width="12" height="8" rx="3" fill="#e4504a"/><rect x="116" y="216" width="12" height="8" rx="3" fill="#5bbf8a"/><rect x="134" y="216" width="12" height="8" rx="3" fill="#5bbf8a"/>`
 +`<circle cx="120" cy="92" r="82" fill="#eaf5fd"/>`+blade+[0,30,60,90,120,150].map(a=>`<path d="M38 92 H202" stroke="#8fa3b8" stroke-width="3" transform="rotate(${a} 120 92)"/>`).join('')+`<circle cx="120" cy="92" r="54" fill="none" stroke="#8fa3b8" stroke-width="3"/><circle cx="120" cy="92" r="83" fill="none" stroke="#7f94ab" stroke-width="9"/>`+p(C(120,92,19),'#e9eef6'));},
flag:L=>{const{p,C,R,svg}=L;return svg(p('M58 32 Q100 12 140 32 Q184 52 226 32 V138 Q184 158 140 138 Q100 118 58 138Z','#e4504a',{shade:'M140 20 Q184 52 230 30 V160 H140Z',hi:'M66 40 Q98 24 130 38 Q98 34 66 52Z'})+p(R(42,18,16,212,7),'#b07a48')+p(C(50,17,13),'#f5c542'));},
fox:L=>{const{p,line,eye,C,svg}=L,k='#ee7b30';return svg(p('M30 118 L30 18 Q32 8 44 16 L108 64Z',k)+p('M210 118 L210 18 Q208 8 196 16 L132 64Z',k)+p('M44 84 L44 42 L78 66Z','#4b3430')+p('M196 84 L196 42 L162 66Z','#4b3430')
 +p('M14 132 Q34 54 120 54 Q206 54 226 132 Q190 176 142 218 Q120 236 98 218 Q50 176 14 132Z',k,{hi:C(92,74,24,8),inside:`<path d="M14 132 Q72 116 112 182 L120 236 L90 220Z" fill="#fff6ea"/><path d="M226 132 Q168 116 128 182 L120 236 L150 220Z" fill="#fff6ea"/><ellipse cx="120" cy="200" rx="30" ry="36" fill="#fff6ea"/>`})+`<path d="M15 132 Q50 176 98 218 Q120 236 142 218 Q190 176 225 132" fill="none" stroke="#d9661f" stroke-width="6" stroke-linecap="round"/>`
 +eye(80,124,13)+eye(160,124,13)+p(C(120,204,17,13),'#3b2b30',{hi:C(115,199,6,3)}));},
frog:L=>{const{p,line,eye,C,svg}=L,k='#5fbf4c';return svg(p(C(46,190,34,30),'#4aa83a')+p(C(194,190,34,30),'#4aa83a')+p(C(70,62,36),k)+p(C(170,62,36),k)
 +p('M20 122 Q24 60 120 60 Q216 60 220 122 Q222 212 120 214 Q18 212 20 122Z',k,{shade:'M20 176 Q120 230 222 130 V220 H20Z',inside:`<ellipse cx="120" cy="204" rx="66" ry="44" fill="#d9f0a8"/>`})
 +`<circle cx="70" cy="60" r="25" fill="#fff"/><circle cx="170" cy="60" r="25" fill="#fff"/>`+eye(73,62,15)+eye(167,62,15)+line('M62 126 Q120 176 178 126','#2c6a24',7)+`<circle cx="108" cy="104" r="4" fill="#2c6a24"/><circle cx="132" cy="104" r="4" fill="#2c6a24"/><ellipse cx="50" cy="124" rx="13" ry="8" fill="#f59a8a" opacity=".7"/><ellipse cx="190" cy="124" rx="13" ry="8" fill="#f59a8a" opacity=".7"/>`
 +p('M52 216 Q60 192 84 204 Q100 210 98 224 H54Z','#4aa83a')+p('M188 216 Q180 192 156 204 Q140 210 142 224 H186Z','#4aa83a'));},
gift:L=>{const{p,line,C,R,svg}=L,k='#e4504a',r='#f8cf4d';return svg(p('M30 108 H210 V212 Q210 224 198 224 H42 Q30 224 30 212Z',k,{shade:'M26 106 H214 V122 H26Z'})+p(R(104,108,32,116,0),r)+p(R(16,72,208,42,9),k,{hi:R(28,79,70,6,3)})+p(R(102,72,36,42,0),r)
 +p('M118 70 Q58 76 48 44 Q46 14 78 20 Q108 30 118 70Z',r,{inside:`<path d="M106 62 Q76 60 68 44 Q70 32 84 38 Q98 46 106 62Z" fill="#c98f16"/>`})+p('M122 70 Q182 76 192 44 Q194 14 162 20 Q132 30 122 70Z',r,{inside:`<path d="M134 62 Q164 60 172 44 Q170 32 156 38 Q142 46 134 62Z" fill="#c98f16"/>`})+p(R(104,52,32,26,10),'#f5c028'));},
ham:L=>{const{p,line,C,svg}=L;const cut=(x,y,rx,ry)=>p(C(x,y,rx,ry),'#d9705f')+p(C(x,y,rx-7,ry-7),'#f8aeb0',{hi:C(x-rx*.35,y-ry*.4,rx*.22,ry*.13),inside:`<ellipse cx="${x+rx*.3}" cy="${y-ry*.15}" rx="${rx*.16}" ry="${ry*.1}" fill="#ffe3df"/><ellipse cx="${x-rx*.2}" cy="${y+ry*.3}" rx="${rx*.2}" ry="${ry*.09}" fill="#ffe3df"/><ellipse cx="${x+rx*.2}" cy="${y+ry*.55}" rx="${rx*.12}" ry="${ry*.07}" fill="#ffe3df"/>`});
 return svg(p('M90 36 H186 Q228 40 228 98 Q228 156 186 160 H90Z','#d9705f',{inside:line('M130 30 Q152 98 130 168 M164 30 Q186 98 164 168 M196 30 Q214 98 196 168','#f7e3c4',5)+line('M90 74 H232 M90 122 H232','#f7e3c4',4)})+cut(92,98,56,62)+cut(66,176,54,46)+cut(150,186,54,44));},
hand:L=>{const{p,line,svg}=L,d='#d99a6c';return svg(p('M62 124 V56 Q62 40 76 40 Q90 40 90 56 V100 H94 V32 Q94 16 109 16 Q124 16 124 32 V98 H128 V40 Q128 24 143 24 Q158 24 158 40 V106 H162 V66 Q162 51 175 51 Q188 51 188 66 V156 Q188 230 124 230 Q88 230 68 200 L20 142 Q12 128 24 120 Q36 114 46 126 L62 144Z',SK,{shade:'M170 40 H200 V240 H96 Q180 220 170 130Z'})
 +line('M88 150 Q124 134 168 142',d,5)+line('M84 168 Q116 158 156 172',d,5)+line('M80 146 Q104 176 96 210',d,5));},
hat:L=>{const{p,C,svg}=L,k='#e9bd6c';return svg(p(C(120,168,114,42),k,{shade:'M6 176 Q120 214 234 176 V220 H6Z'})+`<ellipse cx="120" cy="164" rx="80" ry="24" fill="#a9782f" opacity=".45"/>`+p('M48 160 Q46 44 120 40 Q194 44 192 160 Q160 182 120 182 Q80 182 48 160Z',k,{hi:C(88,78,14,20),shade:'M160 40 Q176 120 150 186 H200 V40Z',inside:`<path d="M40 128 Q120 162 200 128 V160 Q160 184 120 184 Q80 184 40 160Z" fill="#e4504a"/>`}));},
jam:L=>{const{p,line,C,R,svg}=L;return svg(p(R(50,60,140,26,4),'#c22743')+p('M44 74 H196 Q210 82 210 104 V198 Q210 226 182 226 H58 Q30 226 30 198 V104 Q30 82 44 74Z','#d92f4c',{shade:'M170 70 H214 V230 H140 Q180 190 170 70Z',hi:R(42,96,10,90,5)})+p(R(38,22,164,46,10),'#f6f0e4',{inside:[0,1,2,3,4,5,6,7].map(i=>`<rect x="${38+i*22}" y="22" width="11" height="46" fill="#e4504a" opacity=".75"/>`).join('')})
 +p(R(62,104,116,92,14),'#fff8e8')+p('M120 184 Q82 162 88 136 Q96 122 120 128 Q144 122 152 136 Q158 162 120 184Z','#ea3f4f',{inside:[[104,144],[120,140],[136,144],[112,158],[128,158],[120,170]].map(([x,y])=>`<ellipse cx="${x}" cy="${y}" rx="2.5" ry="4" fill="#ffe08a"/>`).join('')})+p('M120 134 Q98 134 98 120 Q110 124 120 112 Q130 124 142 120 Q142 134 120 134Z','#4caf50'));},
lamp:L=>{const{p,line,C,R,svg}=L;return svg(`<path d="M50 118 H190 L222 206 H18Z" fill="#ffe99a" opacity=".55"/>`+p(R(111,110,18,96,6),'#8a5a3a')+p('M66 230 Q66 202 120 202 Q174 202 174 230Z','#8a5a3a')+p(C(120,120,22),'#fff3b0')+p('M80 20 H160 L206 120 H34Z','#f29a3a',{hi:'M88 28 H102 L78 112 H58Z',shade:'M146 20 H164 L210 122 H170Z'})+line('M152 122 V160','#b88a5a',4)+p(C(152,164,7),'#f5c542'));},
leg:L=>{const{p,line,svg}=L,d='#d99a6c';return svg(p('M84 60 H156 Q164 92 150 124 Q156 160 140 190 Q160 196 188 202 Q212 208 208 224 Q206 232 194 232 H98 Q86 232 88 216 Q96 196 90 168 Q82 144 88 124 Q80 92 84 60Z',SK,{shade:'M84 50 H104 Q98 100 106 126 Q98 150 108 178 Q110 200 104 236 H70Z',hi:'M140 128 Q144 152 132 180 Q134 150 128 130Z'})+line('M116 122 Q128 130 140 122',d,5)+line('M184 218 V230 M196 220 V230 M172 216 V230',d,4)+line('M108 212 Q114 206 110 198',d,4)
 +p('M74 10 H166 Q172 10 172 18 L166 92 Q120 104 72 92 L68 18 Q68 10 74 10Z','#3f86d8',{shade:'M66 8 H92 Q84 60 94 104 H64Z',inside:line('M68 80 Q120 92 170 80','#dceaff',6)}));},
map:L=>{const{p,line,C,svg}=L;return svg(p('M14 52 L84 26 V200 L14 226Z','#a9dba0')+p('M84 26 L156 52 V226 L84 200Z','#bfe6b4',{shade:'M84 26 L104 34 V208 L84 200Z'})+p('M156 52 L226 26 V200 L156 226Z','#a9dba0')
 +`<path d="M14 150 L50 136 Q84 124 84 162 V200 L14 226Z" fill="#7cc4ee"/><path d="M84 162 Q96 184 118 176 Q140 170 146 222 L84 200Z" fill="#8bcdf3"/>`+line('M30 84 L84 70 L120 108 L156 118 L212 74','#fff',10)+line('M196 178 L176 158 M176 178 L196 158','#e4504a',8)+line('M124 134 L142 146','#e4504a',5)+line('M154 152 L166 160','#e4504a',5)
 +p('M112 118 Q78 80 78 58 Q80 24 112 22 Q144 24 146 58 Q146 80 112 118Z','#e4504a')+`<circle cx="112" cy="57" r="13" fill="#fff"/>`);},
mask:L=>{const{p,line,svg}=L,k='#f0f6fb';return svg(line('M46 92 Q2 82 8 124 Q14 164 58 164','#9db7cc',9)+line('M194 92 Q238 82 232 124 Q226 164 182 164','#9db7cc',9)+p('M42 78 Q82 74 120 54 Q158 74 198 78 V142 Q188 186 120 204 Q52 186 42 142Z','#cfe5f5',{shade:'M42 150 Q120 210 200 120 V210 H42Z',inside:line('M42 106 Q120 92 198 106 M42 130 Q120 124 198 130 M46 154 Q120 158 194 154','#8fb4d0',5)})+line('M92 74 Q120 62 148 74','#fff',7)+`<path d="M42 78 Q82 74 120 54 Q158 74 198 78 V142 Q188 186 120 204 Q52 186 42 142Z" fill="none" stroke="#8fb4d0" stroke-width="5"/>`);},
mat:L=>{const{p,C,R,svg}=L,k='#d8574f',c='#f8dc9a',b='#3f86c8';
 // 玄関マット。手前に、ぬいだくつをそろえて置く（Kimiの指摘、2026-12-30）。平らな絵を、斜めに置いた向きに変形する
 const at=(x,y,body)=>`<g transform="matrix(.94 -.36 .42 .72 ${x} ${y})">${body}</g>`;
 const sole='M4 22 Q4 0 21 0 Q38 0 38 22 Q36 40 38 56 Q38 78 21 78 Q4 78 4 56 Q6 40 4 22Z';
 const shoe=x=>at(x[0],x[1]+9,p(sole,'#aebccf',{flat:true}))+at(x[0],x[1]+4,p(sole,'#dfe6ef',{flat:true}))+at(x[0],x[1],p(sole,b)+p(C(21,55,13,19),'#2b3550')+p(C(21,59,9,13),'#f8dc9a')+p(R(2,23,38,11,4),'#f2b233'));
 return svg(at(4,93,p(R(0,0,178,130,9),'#9c3530',{flat:true}))+at(4,84,p(R(0,0,178,130,9),k,{inside:`<rect x="12" y="12" width="154" height="106" rx="5" fill="none" stroke="${c}" stroke-width="7"/><path d="M36 38 H142 M36 65 H142 M36 92 H142" stroke="#b23f3a" stroke-width="7" stroke-linecap="round"/>`}))
 +`<g transform="translate(112 171) scale(.72)">${shoe([0,0])+shoe([38,-14.5])}</g>`);},
milk:L=>{const{p,line,eye,C,R,svg}=L;return svg(p('M34 86 L58 44 H142 L166 86Z','#7cc0f2')+p(R(54,20,92,28,5),'#4a9be4')+p('M34 86 H166 V216 Q166 226 156 226 H44 Q34 226 34 216Z','#f4f8fd',{shade:'M146 80 H170 V230 H146Z',inside:`<path d="M30 180 Q66 164 100 182 Q134 200 170 178 V230 H30Z" fill="#4a9be4"/>`})+`<path d="M34 86 H166 V216 Q166 226 156 226 H44 Q34 226 34 216Z" fill="none" stroke="#8fb0cf" stroke-width="5" stroke-linejoin="round"/>`
 +p(C(62,120,14,9),'#3b3640')+p(C(138,120,14,9),'#3b3640')+p('M72 118 Q72 100 100 100 Q128 100 128 118 L124 156 H76Z','#ffffff',{inside:`<path d="M104 96 H132 V134 Q108 138 104 96Z" fill="#3b3640"/>`})+eye(88,126,5)+`<circle cx="112" cy="126" r="5" fill="#fff"/><circle cx="112" cy="126" r="3" fill="#2b2030"/>`+p(C(100,154,29,16),'#f7aab0')+`<circle cx="90" cy="153" r="4" fill="#b95a68"/><circle cx="110" cy="153" r="4" fill="#b95a68"/>`
 +p('M150 134 H226 L218 218 Q217 228 206 228 H170 Q159 228 158 218Z','#d6edf9',{inside:`<path d="M146 156 H230 V222 H146Z" fill="#fff"/><path d="M200 156 H230 V222 H190Z" fill="#dfe8f2"/>`})+`<path d="M150 134 L158 218 Q159 228 170 228 H206 Q217 228 218 218 L226 134Z" fill="none" stroke="#9cc5dc" stroke-width="5" stroke-linejoin="round"/>`);},
mud:L=>{const{p,C,R,svg}=L,k='#8c6a4a',r='#e4504a';
 // 盛り上がった形にすると別の物に見えるため、平らな水たまりにする。長ぐつは短くし、上に素足を見せる（Kimiの指摘、2026-12-30）
 const boot=(x,y)=>`<g transform="translate(${x} ${y}) scale(1 1.08)">`+p('M9 -56 H41 Q45 -30 40 16 H12 Q5 -30 9 -56Z',SK,{shade:'M30 -60 H50 V20 H28 Q36 -30 30 -60Z'})
 +p('M0 0 H50 V44 Q54 56 72 60 Q94 66 94 88 V100 H0Z',r,{shade:'M34 0 H50 V46 Q58 62 100 70 V108 H56 Q36 90 34 0Z',inside:`<path d="M-4 86 H100 V104 H-4Z" fill="#8f2f35"/><circle cx="24" cy="62" r="4.5" fill="${k}"/><circle cx="66" cy="76" r="4" fill="${k}"/><circle cx="38" cy="74" r="3.5" fill="${k}"/>`})+p(R(-4,-7,58,15,7),'#f2b233')+`</g>`;
 // 泥を広く見せ、長ぐつは小さく、足の甲まで見えるように立たせる。下側にも泥のしずくを散らす
 const small=(x,y)=>`<g transform="translate(${x} ${y}) scale(.66)">${boot(0,0)}</g>`+p(`M${x-9} ${y+66} Q${x+4} ${y+58} ${x+20} ${y+63} Q${x+40} ${y+67} ${x+56} ${y+61} Q${x+68} ${y+59} ${x+73} ${y+67} Q${x+60} ${y+80} ${x+30} ${y+79} Q${x} ${y+79} ${x-9} ${y+66}Z`,'#7d5c3e',{flat:true});
 const mud='M8 150 Q6 126 42 126 Q72 126 96 118 Q128 107 160 118 Q182 125 206 126 Q238 130 234 156 Q231 170 218 177 Q210 184 221 194 Q234 205 225 214 Q213 222 201 208 Q190 194 172 198 Q151 201 149 214 Q147 232 134 232 Q120 230 121 215 Q120 202 101 202 Q85 202 79 212 Q72 225 61 220 Q51 214 57 203 Q59 194 46 194 Q34 196 26 206 Q14 214 7 204 Q3 194 17 184 Q26 172 8 150Z';
 return svg(`<g transform="translate(0 -12)">`+`<g transform="translate(0 5)">${p(mud,'#5f432b',{flat:true})}</g>`+p(mud,k)+small(54,88)+small(122,97)
 +`<path d="M24 150 Q30 141 46 141 M74 189 Q94 193 112 189 M202 143 Q216 143 221 152 M152 188 Q170 190 184 184" fill="none" stroke="#d6e2ea" stroke-width="4.5" stroke-linecap="round" opacity=".7"/>`
 +[[36,221,6],[97,226,5],[168,220,7],[186,232,4.5],[234,230,5],[12,226,4],[22,108,6],[38,92,4.5],[218,106,6.5],[204,86,4.5],[231,88,3.5]].map(([x,y,q])=>p(C(x,y,q),k)).join('')+`</g>`);},
mug:L=>{const{p,limb,C,R,svg}=L,k='#3f9fd0';return svg(steam(L,[74,104,134],56)+limb('M168 104 Q226 98 222 142 Q218 182 164 182',k,20)+p('M32 78 H176 V204 Q176 228 152 228 H56 Q32 228 32 204Z',k,{shade:'M140 70 H180 V232 H110 Q152 200 140 70Z',hi:R(46,104,10,84,5)})+p(C(104,78,72,19),'#7cc4e6')+`<ellipse cx="104" cy="80" rx="58" ry="12" fill="#6b3f26"/>`
 +p('M104 192 Q72 170 76 148 Q84 134 104 148 Q124 134 132 148 Q136 170 104 192Z','#ffffff'));},
nest:L=>{const{p,line,C,svg}=L,b='#a8743f';const egg=(x,r)=>`<ellipse cx="${x}" cy="104" rx="29" ry="39" fill="#fcf5db" stroke="#596168" stroke-width="3.5" transform="rotate(${r} ${x} 104)"/><ellipse cx="${x-9}" cy="86" rx="6" ry="10" fill="#fff" transform="rotate(${r} ${x} 104)"/>`;
 return svg(p(C(120,132,102,28),'#6e4724')+egg(74,-8)+egg(166,8)+egg(120,0)+line('M108 82 L116 92 L124 82 L132 92','#596168',4)
 +p('M14 126 Q60 158 120 158 Q180 158 226 126 Q226 216 120 218 Q14 216 14 126Z',b,{inside:['M10 146 Q110 190 232 142','M14 168 Q130 206 230 160','M24 188 Q130 218 214 184'].map(d=>line(d,'#6e4724',7)).join('')+['M20 138 Q90 196 200 186','M224 134 Q160 194 50 192','M60 146 Q120 200 196 200'].map(d=>line(d,'#d3a25f',6)).join('')})
 +line('M20 150 L2 138 M34 190 L14 204 M220 150 L238 140 M206 192 L228 202','#8a5a2e',7));},
nut:L=>{const{p,line,C,svg}=L;return svg(`<g transform="rotate(-24 90 100)">${p('M90 12 Q132 14 130 62 Q122 88 134 114 Q144 170 90 174 Q36 170 46 114 Q58 88 50 62 Q48 14 90 12Z','#dcab68',{shade:'M104 8 H140 V178 H92 Q118 140 104 8Z',inside:line('M72 30 Q64 90 66 160 M90 20 V170 M108 30 Q116 90 114 160','#b98442',4)+line('M52 50 H128 M50 126 H132 M48 146 H132 M60 72 H120','#b98442',4)})}</g>`
 +`<g transform="rotate(28 168 168)">${p('M168 98 Q216 150 200 192 Q190 220 168 220 Q146 220 136 192 Q120 150 168 98Z','#a8622f',{hi:'M154 132 Q138 160 148 190 Q136 160 154 132Z',inside:line('M168 118 V210 M184 142 Q190 176 182 204 M152 142 Q146 176 154 204','#7d431c',4)})}</g>`+p('M44 226 Q14 214 28 184 Q46 160 70 178 Q72 186 62 190 Q52 192 54 200 Q62 206 72 200 Q84 196 88 206 Q84 230 44 226Z','#f2d79c'));},
pan:L=>{const{p,limb,line,C,R,svg}=L;
 // 横から見た形（Kimiの指摘、2026-12-30）
 return svg(limb('M160 122 Q186 116 226 92','#4b3a3a',19)+line('M216 95 L224 90','#cfd8e4',6)+p(R(144,112,28,18,5),'#8d99ad')
 +p('M4 114 Q14 158 38 160 H126 Q150 158 160 114Z','#4a5468',{shade:'M120 100 H170 V180 H104 Q126 150 120 100Z',hi:'M18 132 Q26 150 38 154 Q32 144 31 134Z'})
 +p(C(82,112,80,17),'#8d99ad')+p(C(82,113,71,12),'#343b4a'));},
pen:L=>{const{p,R,svg}=L,k='#2f6fd0';return svg(`<g transform="rotate(42 120 120)">${p('M104 196 H136 L124 234 Q120 240 116 234Z','#c3ccd8')+p(R(98,84,44,116,6),k,{hi:R(106,92,7,92,3)})+p('M98 16 Q98 -2 120 -2 Q142 -2 142 16 V90 H98Z',L.dark(k,.18),{hi:R(106,10,7,70,3)})+p(R(96,82,48,12,3),'#f5c542')+p(R(138,8,12,64,5),'#f5c542')}</g>`+L.line('M22 226 Q52 208 78 224 Q104 238 132 220',k,7));},
picnic:L=>{const{p,line,C,R,svg}=L;
 // かごだけだと basket に見えるため、これだけは芝生と木々の景色にする（Kimi決定、2026-12-30）
 const tree=(x,y,z,c)=>`<g transform="translate(${x} ${y}) scale(${z})">`+p(R(-7,-34,14,40,3),'#94643c')+p('M0 -118 Q30 -122 34 -94 Q56 -84 46 -60 Q44 -34 14 -34 H-14 Q-44 -34 -46 -60 Q-56 -84 -34 -94 Q-30 -122 0 -118Z',c,{hi:C(-16,-96,11,7)})+`</g>`;
 const scene='<rect x="0" y="0" width="240" height="240" rx="26" fill="#bfe6fb"/>'
  +p('M0 112 Q60 84 128 104 Q190 88 240 106 V214 Q240 240 214 240 H26 Q0 240 0 214Z','#8ed06a')+tree(46,120,.8,'#3f9f45')+tree(112,112,.68,'#5fb84e')+tree(190,120,.86,'#46a84a');
 const cloth='M56 142 H190 L228 220 H14Z';
 const basket=line('M52 152 Q52 98 88 98 Q124 98 124 152','#9a6230',8)
  +p('M56 146 L70 118 L88 146Z','#fff3d6',{inside:'<path d="M54 138 H90 V143 H54Z" fill="#5fbf4c"/>'})+p(C(104,138,13),'#e8433f',{hi:C(99,132,4,3)})
  +p('M44 150 H132 L125 196 Q124 202 117 202 H59 Q52 202 51 196Z','#cf9550',{inside:line('M40 166 H136 M42 182 H134','#a56c30',3.5)+line('M66 148 L69 204 M88 148 V204 M110 148 L107 204','#a56c30',3.5)})+p(R(39,144,98,12,6),'#dba561');
 const bottle=p(R(152,128,34,74,9),'#3f8fe0',{hi:R(158,138,5,52,2),inside:'<rect x="150" y="164" width="40" height="9" fill="#fff"/>'})+p(R(154,104,30,28,7),'#f4f6fb',{shade:R(172,102,14,32,0)})+p(R(150,124,38,9,4),'#2f6fb8');
 const lunch=p('M158 214 L178 186 L200 214Z','#fff3d6',{inside:'<path d="M150 205 H206 V210 H150Z" fill="#5fbf4c"/>'})+p('M184 216 L202 188 L222 216Z','#fff3d6',{inside:'<path d="M180 207 H226 V212 H180Z" fill="#e8635a"/>'});
 return svg(scene+p(cloth,'#e4504a',{inside:[0,1,2,3].map(i=>`<path d="M${70+i*34} 140 L${38+i*54} 222 H${64+i*54} L${86+i*34} 140Z" fill="#fff" opacity=".6"/>`).join('')+'<path d="M0 156 H240 V170 H0Z M0 188 H240 V204 H0Z" fill="#fff" opacity=".5"/>'})+`<g transform="translate(14 32) scale(.84)">${basket}</g>`+bottle+lunch);},
pig:L=>{const{p,line,eye,C,svg}=L,k='#f7a8b8';return svg(p('M36 96 Q14 50 30 28 Q70 26 98 62Z','#ee8aa0')+p('M204 96 Q226 50 210 28 Q170 26 142 62Z','#ee8aa0')+p('M16 134 Q18 48 120 46 Q222 48 224 134 Q222 220 120 222 Q18 220 16 134Z',k,{shade:'M24 180 Q120 244 226 130 V230 H24Z',hi:C(86,70,24,9)})
 +eye(70,122,13)+eye(170,122,13)+p(C(120,156,45,34),'#ee7f98',{hi:C(100,134,14,5)})+`<ellipse cx="104" cy="156" rx="8" ry="13" fill="#a8405a"/><ellipse cx="136" cy="156" rx="8" ry="13" fill="#a8405a"/>`+line('M98 202 Q120 214 142 202','#a8405a',6)+`<ellipse cx="46" cy="156" rx="14" ry="9" fill="#ee6a86" opacity=".5"/><ellipse cx="194" cy="156" rx="14" ry="9" fill="#ee6a86" opacity=".5"/>`);},
plant:L=>{const{p,line,R,svg}=L;return svg(line('M120 160 V70 M120 150 Q90 130 70 118 M120 150 Q150 130 170 118','#3a8a3e',7)+leaf(L,120,96,1.12,0)+leaf(L,112,142,1.1,-42,'#5fbf4c')+leaf(L,128,142,1.1,42,'#3f9f45')+leaf(L,108,152,1.05,-78)+leaf(L,132,152,1.05,78,'#5fbf4c')
 +p('M66 166 H174 L162 220 Q160 230 150 230 H90 Q80 230 78 220Z','#d8703f',{shade:'M62 164 H178 V182 H62Z'})+p(R(56,144,128,28,8),'#e8834f',{hi:R(66,149,60,5,2)}));},
pot:L=>{const{p,limb,C,R,svg}=L,k='#e4504a';return svg(steam(L,[90,120,150],46)+limb('M36 124 Q8 122 12 144 Q14 158 38 156','#4b3a3a',12)+limb('M204 124 Q232 122 228 144 Q226 158 202 156','#4b3a3a',12)+p('M34 98 H206 V186 Q206 226 166 226 H74 Q34 226 34 186Z',k,{shade:'M170 90 H210 V230 H126 Q184 200 170 90Z',hi:R(50,122,10,66,5)})
 +p('M34 98 Q42 66 120 66 Q198 66 206 98Z','#cfd8e4',{hi:C(90,80,24,4)})+p(R(24,92,192,16,8),'#aab6c6')+p(R(104,50,32,18,8),'#4b3a3a'));},
print:L=>{const{p,line,R,svg}=L,k='#4a5f7c',r='#e23b3b';
 // 数字は文字ではなく線で描く（端末の書体で形が変わらないように）。1つ 16×24
 const digit={1:'M4 5 L9 0 V24',2:'M1 6 Q2 0 8 0 Q15 0 15 7 Q15 12 1 24 H16',3:'M1 3 Q4 0 8 0 Q15 0 15 6 Q15 11 7 11 Q16 11 16 18 Q16 24 8 24 Q3 24 0 20','+':'M8 5 V19 M1 12 H15','=':'M1 8 H15 M1 16 H15',4:'M11 24 V0 L0 16 H16'};
 const row=(y,text)=>[...text].map((c,i)=>`<g transform="translate(${[48,69,90,112,154][i]} ${y})">${line(digit[c],k,4)}</g>`).join('')
  +`<path d="M172 ${y-6} Q146 ${y-12} 142 ${y+12} Q142 ${y+36} 162 ${y+35} Q184 ${y+32} 181 ${y+8} Q176 ${y-8} 156 ${y-8}" fill="none" stroke="${r}" stroke-width="5" stroke-linecap="round"/>`;
 return svg(`<g transform="rotate(5 120 120)">${p(R(44,16,158,208,8),'#c9d6e6')}</g>`+p(R(34,12,162,216,8),'#fbfcff',{flat:true,shade:'M34 214 H196 V230 H34Z'})+`<rect x="34" y="12" width="162" height="216" rx="8" fill="none" stroke="#9fb2c8" stroke-width="5"/>`+p(R(50,28,130,20,6),'#4f9be8')+line('M62 38 H112','#fff',5)
 +row(68,'1+1=2')+row(122,'2+1=3')+row(176,'1+3=4')
 +`<g transform="translate(24 14) rotate(34 184 178)">${p('M174 212 H194 L184 236Z','#f3d3a4')}<path d="M180 227 H188 L184 236Z" fill="${r}"/>${p(R(174,142,20,72,0),r,{hi:R(178,142,4,72,0)})}${p(R(173,132,22,14,5),'#f2c94c')}</g>`);},
stamp:L=>{const{p,line,C,R,svg}=L,r='#e23b3b',w='#c58246';return svg(`<g transform="translate(-6 0)">`+p('M92 82 Q84 60 84 46 Q86 14 120 14 Q154 14 156 46 Q156 60 148 82 L156 112 H84Z',w,{hi:C(106,38,9,14)})+p(R(58,108,124,32,9),'#a9683a')+p(R(64,138,112,14,4),r)+`</g>`
 +`<g transform="translate(118 196) scale(1 .62)"><circle r="54" fill="none" stroke="${r}" stroke-width="10"/><path d="M0 -36 L10 -12 L36 -11 L16 6 L23 32 L0 17 L-23 32 L-16 6 L-36 -11 L-10 -12Z" fill="${r}"/></g>`);},
sun:L=>{const{p,line,eye,C,svg}=L;return svg([...Array(10)].map((_,i)=>`<g transform="rotate(${i*36} 120 120)">${p('M104 48 Q112 20 120 2 Q128 20 136 48Z','#f9a01f',{flat:true,shade:'M120 0 H140 V50 H120Z'})}</g>`).join('')+p(C(120,120,72),'#ffc72e',{hi:C(94,76,20,9)})+eye(97,114,9)+eye(143,114,9)+line('M98 138 Q120 160 142 138','#b5561a',7)+`<ellipse cx="78" cy="134" rx="10" ry="7" fill="#f7803c" opacity=".6"/><ellipse cx="162" cy="134" rx="10" ry="7" fill="#f7803c" opacity=".6"/>`);},
tent:L=>{const{p,line,svg}=L,k='#f28a2e';return svg(line('M34 196 L6 222 M206 196 L234 222','#8a6a4a',6)+line('M112 14 L122 34 M130 12 L118 34','#8a5a3a',8)+p('M120 28 L222 214 H18Z',k,{shade:'M120 28 L222 214 H168Z',hi:'M112 52 L52 164 L44 164 L108 46Z'})+p('M120 78 L166 214 H74Z','#4a3a4a')+p('M120 78 L74 214 H56 Q84 170 120 78Z','#ffd08a')+p('M120 78 L166 214 H184 Q156 170 120 78Z','#ffc06a')+p('M14 210 H226 V222 H14Z','#5bbf8a'));},
top:L=>{const{p,line,R,svg}=L;return svg(p('M8 228 L104 84 Q120 66 136 84 L232 228Z','#4f9a6a',{shade:'M120 60 L150 140 L136 170 L170 232 H240Z',inside:`<path d="M60 150 L104 84 Q120 66 136 84 L180 150 L156 134 L140 156 L120 134 L100 158 L84 136Z" fill="#eef5fc" stroke="#8fb0cf" stroke-width="5" stroke-linejoin="round"/><path d="M121 72 L136 84 L177 145 L156 131 L146 146Z" fill="#c3d6ea"/>`})
 +p(R(115,8,9,76,3),'#8a5a3a')+p('M124 12 Q150 4 166 16 Q184 26 200 16 V54 Q182 62 164 52 Q146 42 124 50Z','#e4504a'),'<title>山のてっぺん</title><desc>山の頂上に赤い旗が立つ</desc>');},
web:L=>{const{p,line,eye,C,svg}=L,c='#7d8ea6';const P=(r,i)=>{const a=(i*45+22.5)*Math.PI/180;return[120+r*Math.cos(a),108+r*Math.sin(a)]};let b='';for(let i=0;i<8;i++){const[x,y]=P(116,i);b+=line(`M120 108 L${x.toFixed(1)} ${y.toFixed(1)}`,c,5)}
 for(const r of[34,64,94]){let d='';for(let i=0;i<=8;i++){const[x,y]=P(r,i%8);if(!i){d=`M${x.toFixed(1)} ${y.toFixed(1)}`;continue}const a=(i*45)*Math.PI/180;d+=` Q${(120+r*.72*Math.cos(a)).toFixed(1)} ${(108+r*.72*Math.sin(a)).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`}b+=line(d,c,5)}
 const k='#4a3f58';const half=['M150 168 L128 152 L112 164','M148 178 L122 174 L108 190','M150 188 L128 194 L120 214','M158 198 L144 212 L142 230'].map(d=>line(d,k,6)).join('');const legs=half+`<g transform="translate(352 0) scale(-1 1)">${half}</g>`;
 return svg(b+legs+p(C(176,176,34,32),k,{hi:C(164,156,10,5)})+`<circle cx="164" cy="174" r="11" fill="#fff"/><circle cx="188" cy="174" r="11" fill="#fff"/>`+eye(165,175,6.5)+eye(187,175,6.5)+line('M168 193 Q176 199 184 193','#fff',4));},
wind:L=>{const{p,line,svg,dark}=L;
 // 風は、つやのない水色の流れ。細く始まり、先が巻く。葉は全部緑（Kimi決定、2026-12-30）
 const flow=(x0,y0,x1,y1,r,dir,w)=>{const c=[],turn=4.3,n=48;
  for(let i=0;i<=n;i++){const t=i/n,u=t/.62;
   if(u<1){const e=u*u*(3-2*u);c.push([x0+(x1-x0)*u,y0+(y1-y0)*e-dir*6*Math.sin(u*Math.PI)**2]);}
   else{const v=(t-.62)/.38,a=v*turn,q=r*(1-.42*v);c.push([x1+Math.sin(a)*q,y1-dir*r+dir*Math.cos(a)*q]);}}
  const side=k=>c.map(([x,y],i)=>{const a=c[Math.max(0,i-1)],b=c[Math.min(n,i+1)],d=Math.hypot(b[0]-a[0],b[1]-a[1]),t=i/n,h=w/2*Math.min(1,t/.55)*Math.min(1,(1-t)/.22);return[x-k*h*(b[1]-a[1])/d,y+k*h*(b[0]-a[0])/d];});
  const o=[...side(1),...side(-1).reverse()],at=v=>v.map(q=>q.toFixed(1)).join(' '),mid=i=>{const a=o[i%o.length],b=o[(i+1)%o.length];return[(a[0]+b[0])/2,(a[1]+b[1])/2];};
  return `<path d="M${at(mid(0))}${o.map((_,i)=>`Q${at(o[(i+1)%o.length])} ${at(mid(i+1))}`).join('')}Z" fill="#86cdf6" stroke="#86cdf6" stroke-width="2" stroke-linejoin="round"/>`;};
 const green=(x,y,k,a,c='#4caf50')=>`<g transform="translate(${x} ${y}) rotate(${a}) scale(${k})">${line('M0 12 V-4',dark(c,.28),6)}${p('M0 0 Q-34 -20 -20 -48 Q-12 -64 0 -76 Q12 -64 20 -48 Q34 -20 0 0Z',c,{shade:'M0 0 V-76 Q40 -30 0 0Z'})}${line('M0 0 V-52',dark(c,.28),3.5)}</g>`;
 return svg(flow(4,122,176,94,35,1,14)+flow(10,158,140,130,30,-1,14)+flow(44,226,196,206,21,1,12)
 +green(58,84,.5,48)+green(112,56,.46,-18,'#5fbf4c')+green(150,86,.44,58,'#3f9f45')+green(196,140,.46,78,'#5fbf4c')+green(40,196,.46,62,'#3f9f45')+green(96,192,.42,20));}
};
