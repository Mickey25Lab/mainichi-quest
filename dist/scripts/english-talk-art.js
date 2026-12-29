// えいごで おはなし（MQ-22）の先生と男の子の絵。マイクエ用に描いたSVGで、表情は mood で変える。
(() => {
  "use strict";
  const line = d => `<path d="${d}" class="et-line"/>`, red = "#b8433f", dark = "#2b1d1a";
  const brows = { smile:[0, 0], happy:[-6, -6], sad:[7, -7] };
  const eyes = {
    smile:x => `<ellipse cx="${x}" cy="142" rx="8.5" ry="11" fill="${dark}"/><circle cx="${x + 3}" cy="138" r="3.4" fill="#fff"/>`,
    happy:x => line(`M${x - 13} 146Q${x} 128 ${x + 13} 146`),
    sad:x => `<ellipse cx="${x}" cy="145" rx="8" ry="9" fill="${dark}"/><path d="M${x - 12} 137h24" class="et-line" stroke-width="4"/>`
  };
  const mouths = {
    smile:line("M130 177Q150 198 170 177"),
    happy:`<path d="M124 173H176Q174 206 150 206Q126 206 124 173Z" fill="${red}"/><path d="M129 173H171V180H129Z" fill="#fff"/><path d="M134 198Q150 186 166 198Q160 206 150 206Q140 206 134 198Z" fill="#ff8f86"/>`,
    sad:line("M132 192Q150 174 168 192")
  };
  const teacher = {
    skin:"#ffdcc0", neck:"#f3c4a2", brow:"#5a3325", left:76, right:224, jaw:[224, 76],
    back:`<path d="M58 142Q50 34 150 32Q250 34 242 142Q244 214 262 246Q214 262 196 236H104Q86 262 38 246Q56 214 58 142Z" fill="#8a4b2f"/>`,
    body:`<path d="M34 304Q38 244 112 232L150 250L188 232Q262 244 266 304Z" fill="#ff7a62"/><path d="M112 232L150 276L188 232L174 224H126Z" fill="#fff"/>`,
    front:`<path d="M72 140Q62 58 150 52Q238 58 228 140Q222 98 176 74Q150 112 88 112Q76 120 72 140Z" fill="#8a4b2f"/><circle cx="70" cy="176" r="6" fill="#ffd633"/><circle cx="230" cy="176" r="6" fill="#ffd633"/>`
  };
  const boy = {
    skin:"#ffd3a6", neck:"#efb988", brow:"#3b2720", left:70, right:230, jaw:[232, 68], back:"",
    body:`<path d="M36 304Q40 244 110 232H190Q260 244 264 304Z" fill="#2f80dd"/><path d="M108 233Q150 274 192 233L182 226H118Z" fill="#ffd633"/>`,
    front:`<path d="M66 134Q52 40 150 34Q160 14 184 24Q172 30 174 38Q246 50 234 134Q228 104 210 92L196 106L184 86L162 104L146 84L122 106L112 88L90 106Q72 112 66 134Z" fill="#4a3027"/>`
  };
  function face(who, mood) {
    const p = who === "teacher" ? teacher : boy, [inner, outer] = brows[mood];
    const brow = (x, side) => `<path d="M${x - 14} ${114 + (mood === "sad" ? side * inner : inner)}Q${x} 107 ${x + 14} ${114 + (mood === "sad" ? side * outer : outer)}" stroke="${p.brow}" stroke-width="6" fill="none" stroke-linecap="round"/>`;
    return `<svg class="et-face et-${who}" viewBox="0 0 300 304" aria-hidden="true">${p.back}<rect x="130" y="204" width="40" height="40" rx="16" fill="${p.neck}"/>${p.body}<circle cx="${p.left}" cy="150" r="17" fill="${p.skin}"/><circle cx="${p.right}" cy="150" r="17" fill="${p.skin}"/><path d="M${p.left} 128Q${p.left} 52 150 52Q${p.right} 52 ${p.right} 128Q${p.jaw[0]} 222 150 222Q${p.jaw[1]} 222 ${p.left} 128Z" fill="${p.skin}"/><ellipse cx="98" cy="173" rx="16" ry="10" fill="#ff8d7c" opacity=".45"/><ellipse cx="202" cy="173" rx="16" ry="10" fill="#ff8d7c" opacity=".45"/>${p.front}<g class="et-eyes">${eyes[mood](120)}${eyes[mood](180)}</g>${brow(120, 1)}${brow(180, -1)}<g class="et-mouth">${mouths[mood]}</g><g class="et-lips"><ellipse cx="150" cy="188" rx="19" ry="15" fill="${red}"/><path d="M137 197Q150 189 163 197Q158 203 150 203Q142 203 137 197Z" fill="#ff8f86"/></g></svg>`;
  }
  // 「きみの ばん！」のしゃべっている横顔。口は、開いた形と閉じた形を入れ替える。
  const speaking = `<svg viewBox="0 0 34 24" aria-hidden="true"><path class="is-open" d="M11.5 12.5L20.2 7.2A10 10 0 1 0 20.2 17.8Z"/><path class="is-shut" d="M11.5 12.5L21.3 10.6A10 10 0 1 0 21.3 14.4Z"/><circle cx="12.6" cy="6.6" r="1.7"/><path class="is-voice" d="M24 9.2q1.8 3.3 0 6.6M27.4 6.8q3.2 5.7 0 11.4M30.8 4.4q4.6 8.1 0 16.2"/></svg>`;
  const back = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 5.5L4.5 12L11 18.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  window.MQEnglishTalkArt = Object.freeze({ face, speaking, back });
})();
