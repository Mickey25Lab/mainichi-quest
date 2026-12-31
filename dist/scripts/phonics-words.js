// 家庭内MVP：フォニックスでよんでみよう。保存データはこのモジュールでは変更しない。
(() => {
  "use strict";
  const vocabulary = [
    [{word:"CAT",picture:"🐱",label:"ねこ"},{word:"DOG",picture:"🐶",label:"いぬ"},{word:"SUN",picture:"☀️",label:"たいよう"},{word:"BOX",picture:"📦",label:"はこ"},{word:"PIG",picture:"🐷",label:"ぶた"}]
  ];
  // Part 1: 12 basic nouns. The lesson and test live in word-lesson.js / dolch-test.js.
  // Ruby markup is static lesson data, never generated from user input.
  // TOP now belongs to Part 3 only. Keep its established image/reading definition shared.
  const topVocabulary = {word:"TOP",label:"いちばん上",meaning:"いちばん<ruby>上<rt>うえ</rt></ruby>"};
  const basicVocabulary = [
    {word:"BED",label:"ベッド",meaning:"ベッド"},
    {word:"BOX",label:"箱",meaning:"<ruby>箱<rt>はこ</rt></ruby>"},
    {word:"CAT",label:"猫",meaning:"<ruby>猫<rt>ねこ</rt></ruby>"},
    {word:"DOG",label:"犬",meaning:"<ruby>犬<rt>いぬ</rt></ruby>"},
    {word:"LEG",label:"足",meaning:"<ruby>足<rt>あし</rt></ruby>"},
    {word:"MAN",label:"男の人",meaning:"<ruby>男<rt>おとこ</rt></ruby>の<ruby>人<rt>ひと</rt></ruby>"},
    {word:"PIG",label:"ブタ",meaning:"ブタ"},
    {word:"SUN",label:"太陽",meaning:"<ruby>太陽<rt>たいよう</rt></ruby>"},
    {word:"HAND",label:"手",meaning:"<ruby>手<rt>て</rt></ruby>"},
    {word:"MILK",label:"牛乳",meaning:"<ruby>牛乳<rt>ぎゅうにゅう</rt></ruby>"},
    {word:"NEST",label:"鳥の巣",meaning:"<ruby>鳥<rt>とり</rt></ruby>の<ruby>巣<rt>す</rt></ruby>"},
    {word:"WIND",label:"風",meaning:"<ruby>風<rt>かぜ</rt></ruby>"}
  ];
  // Part 2: 16 short-vowel nouns. POT replaces TOP (now exclusively Part 3).
  const part2Vocabulary = [
    {word:"POT",label:"なべ",meaning:"なべ"},
    {word:"FROG",label:"カエル",meaning:"カエル"},
    {word:"FOX",label:"キツネ",meaning:"キツネ"},
    {word:"ANT",label:"アリ",meaning:"アリ"},
    {word:"MUG",label:"マグカップ",meaning:"マグカップ"},
    {word:"MASK",label:"マスク",meaning:"マスク"},
    {word:"JAM",label:"ジャム",meaning:"ジャム"},
    {word:"HAT",label:"ぼうし",meaning:"ぼうし"},
    {word:"BAG",label:"かばん",meaning:"かばん"},
    {word:"CUP",label:"カップ",meaning:"カップ"},
    {word:"PEN",label:"ペン",meaning:"ペン"},
    {word:"DRUM",label:"たいこ",meaning:"たいこ"},
    {word:"TENT",label:"テント",meaning:"テント"},
    {word:"BUS",label:"バス",meaning:"バス"},
    {word:"DAD",label:"お父さん",meaning:"お<ruby>父<rt>とう</rt></ruby>さん"},
    {word:"MOM",label:"お母さん",meaning:"お<ruby>母<rt>かあ</rt></ruby>さん"}
  ];
  // Part 3 shares the test/lesson card schema with Part 1.
  // TOP uses the existing standalone vocabulary entry and SVG; it is no longer in Part 1.
  const part3Vocabulary = [
    {word:"CRAB",label:"カニ",meaning:"カニ"},
    {word:"SAND",label:"砂",meaning:"<ruby>砂<rt>すな</rt></ruby>"},
    {word:"PRINT",label:"プリント",meaning:"プリント"},
    {word:"HAM",label:"ハム",meaning:"ハム"},
    {word:"NUT",label:"ナッツ",meaning:"ナッツ"},
    {word:"PLANT",label:"植物",meaning:"<ruby>植物<rt>しょくぶつ</rt></ruby>"},
    {word:"MAP",label:"地図",meaning:"<ruby>地図<rt>ちず</rt></ruby>"},
    {word:"DESK",label:"机",meaning:"<ruby>机<rt>つくえ</rt></ruby>"},
    {word:"LAMP",label:"ランプ",meaning:"ランプ"},
    {word:"FAN",label:"扇風機",meaning:"<ruby>扇風機<rt>せんぷうき</rt></ruby>"},
    {word:"PAN",label:"フライパン",meaning:"フライパン"},
    {word:"GIFT",label:"プレゼント",meaning:"プレゼント"},
    {word:"STAMP",label:"スタンプ",meaning:"スタンプ"},
    {word:"FLAG",label:"はた",meaning:"はた"},
    {word:"KID",label:"子ども",meaning:"<ruby>子<rt>こ</rt></ruby>ども"},
    {word:"MAT",label:"マット",meaning:"マット"},
    topVocabulary,
    {word:"BUG",label:"虫",meaning:"<ruby>虫<rt>むし</rt></ruby>"},
    {word:"WEB",label:"クモの巣",meaning:"クモの<ruby>巣<rt>す</rt></ruby>"},
    {word:"MEN",label:"男の人たち",meaning:"<ruby>男<rt>おとこ</rt></ruby>の<ruby>人<rt>ひと</rt></ruby>たち"}
  ];
  const shuffle = items => {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; --i) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i],copy[j]] = [copy[j],copy[i]];
    }
    return copy;
  };
  let session = null, pictureTimer = 0;
  const get = id => document.getElementById(id);
  // Shared font map for the five-word mode and えいごのことば: 49 Andika glyphs + Q/t/y in Jost.
  function wordLetter(char, className) {
    const letter = document.createElement("span");
    letter.className = className + (char === "Q" || char === "t" || char === "y" ? " is-jost" : "");
    letter.textContent = char;
    return letter;
  }
  function appendSpelledWord(target, text, className) {
    target.replaceChildren(...Array.from(text, char => wordLetter(char, className)));
  }
  function clearPictureTimer() {
    if (pictureTimer) clearTimeout(pictureTimer);
    pictureTimer = 0;
  }
  function stopAudio() { window.MQEnglishVoice.stop(); }
  function render() {
    if (!session) return;
    const current = session.words[session.index], word = current.word;
    const combined = session.step >= word.length;
    const wrap = get("phonics-words-letters");
    wrap.classList.toggle("is-combined", combined);
    wrap.replaceChildren();
    Array.from(word).forEach((character, index) => {
      const tile = wordLetter(character, "phonics-words-letter");
      if (!combined && index === session.step) tile.classList.add("is-selected");
      wrap.append(tile);
    });
    get("phonics-words-progress-count").textContent = (session.index + 1) + " / " + session.words.length;
    get("phonics-words-picture").hidden = true;
    get("phonics-words-picture").replaceChildren();
    get("phonics-words-action").textContent = session.heard ? "いえたよ" : session.step >= word.length - 1 ? "きいてみる" : "つぎへ";
  }
  function pictureAfterOneSecond(current) {
    pictureTimer = window.setTimeout(() => {
      pictureTimer = 0;
      if (!session || session.words[session.index] !== current || !session.heard) return;
      const region = get("phonics-words-picture");
      const icon = document.createElement("img");
      icon.className = "phonics-words-pictogram";
      icon.alt = current.label;
      icon.decoding = "async";
      icon.src = "./assets/ui/phonics-words/" + current.word.toLowerCase() + ".svg";
      region.replaceChildren(icon);
      region.hidden = false;
    },1000);
  }
  function speakWord(word, current) {
    window.MQEnglishVoice.speak(word, {
      onstart() {
        if (session && session.words[session.index] === current && session.heard) pictureAfterOneSecond(current);
      }
    });
  }
  function next() {
    if (!session) return;
    const current = session.words[session.index];
    const wordLength = current.word.length;
    if (session.step < wordLength - 1) {
      session.step++;
      render();
      return;
    }
    if (!session.heard) {
      session.heard = true;
      session.step = wordLength;
      render();
      get("phonics-words-action").textContent = "いえたよ";
      // Start inside the tap: iPad only unlocks audio in the gesture itself.
      speakWord(current.word, current);
      return;
    }
    clearPictureTimer();
    stopAudio();
    // MQ-109：読んだ言葉。
    session.log?.note({ problem:current.word, outcome:"p" });
    session.log?.mark();
    if (session.index + 1 === session.words.length) {
      const complete = session.onComplete;
      session = null;
      complete();
      return;
    }
    session.index++;
    session.step = 0;
    session.heard = false;
    render();
  }
  function quit() {
    if (!session) return;
    const callback = session.onQuit;
    session = null;
    clearPictureTimer();
    stopAudio();
    callback();
  }
  // The app asks "やめていい？" first; without a handler the button quits directly.
  function requestQuit() {
    if (!session) return;
    if (session.onQuitRequest) session.onQuitRequest();
    else quit();
  }
  async function prepareReadingFonts(words) {
    try {
      if (!document.fonts) return;
      await alphabetFontsReady;
      const alphabet = words.map(item => item.word + " " + item.word.toLowerCase()).join(" ");
      await Promise.all([
        document.fonts.load('700 128px "Andika"', alphabet),
        document.fonts.load('700 55px "Andika"', alphabet),
        document.fonts.load('700 128px "Jost"', "Q t y"),
        document.fonts.load('700 55px "Jost"', "Q t y")
      ]);
      await document.fonts.ready;
    } catch (error) { console.warn("Reading alphabet font preparation failed", error); }
  }
  function start({onComplete,onQuit,onQuitRequest,log=null}) {
    clearPictureTimer();
    stopAudio();
    const words = vocabulary.flatMap(shuffle);
    window.MQEnglishVoice.prepare(words.map(item => item.word));
    session = { words, index:0, step:0, heard:false,onComplete,onQuit,onQuitRequest,log };
    render();
    return Promise.resolve();
  }
  const css = document.createElement("style");
  css.textContent = `
    #phonics-words-screen{position:absolute;inset:0;z-index:2;overflow:hidden}
    #phonics-words-screen:not(.active){display:none!important}
    .phonics-words-stage{position:absolute;left:50%;top:50%;width:1400px;height:1050px;transform:translate(-50%,-50%) scale(var(--stage-scale,1));transform-origin:center;overflow:hidden;font-family:"Noto Sans JP",sans-serif}
    .phonics-words-background{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:brightness(.68)}
    .phonics-words-stage::after{content:"";position:absolute;inset:0;background:rgba(3,20,45,.18);pointer-events:none}
    /* Keep the card's 145px top, align its bottom with the YouTube player's 867.5625px bottom. */
    .phonics-words-stage .phonics-intro-card{display:flex;align-items:center;justify-content:center;top:145px;transform:translateX(-50%);min-height:0;height:calc(var(--phonics-video-bottom) - 145px);box-sizing:border-box}
    .phonics-words-main{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:0}
    #phonics-words-letters{display:inline-flex;align-items:stretch;gap:8px;max-width:100%;border-radius:18px}
    .phonics-words-letter{display:flex;align-items:center;justify-content:center;width:112px;height:160px;box-sizing:border-box;border-radius:18px;font:700 106px/1 "Andika",sans-serif;color:#132b50}
    .phonics-words-letter.is-jost,.phonics-words-glyph.is-jost{font-family:"Jost",sans-serif}
    .phonics-words-letter.is-selected,#phonics-words-letters.is-combined{background:#adf0ff}
    #phonics-words-letters.is-combined .phonics-words-letter{border-radius:0}
    #phonics-words-picture{position:absolute;right:35px;top:170px;bottom:145px;width:250px;display:flex;align-items:center;justify-content:center}
    #phonics-words-picture[hidden]{display:none!important}
    .phonics-words-pictogram{display:block;width:100%;max-height:100%;object-fit:contain}
    /* Match the approved intro CTA. */
    #phonics-words-action{bottom:44px;z-index:7;width:var(--phonics-cta-width);height:var(--phonics-cta-height)}
    #phonics-words-screen #phonics-words-action:active:disabled{transform:translateX(-50%);box-shadow:0 6px 0 #4f79a2,0 12px 22px rgba(3,52,109,.18)}
    #phonics-words-screen #phonics-words-action:disabled{opacity:.52;filter:saturate(.45);cursor:default;pointer-events:none;-webkit-tap-highlight-color:transparent}
    .phonics-words-word-pair{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;min-width:450px}
    .phonics-words-primary{font:700 128px/1.1 "Andika",sans-serif;color:#132b50;letter-spacing:3px;white-space:nowrap}
    .phonics-words-secondary{font:700 55px/1.1 "Andika",sans-serif;color:#60758f;letter-spacing:3px;white-space:nowrap}
    .phonics-words-glyph{display:inline-block;font-family:"Andika",sans-serif}
    
    #phonics-words-back{z-index:7}
  `;
  document.head.append(css);
  // Noto Sans JP remains the common UI/Japanese-label font; only alphabet glyphs use these.
  const alphabetFontStylesheet = document.createElement("link");
  alphabetFontStylesheet.rel = "stylesheet";
  alphabetFontStylesheet.href = "https://fonts.googleapis.com/css2?family=Andika:wght@700&family=Jost:wght@700&display=swap";
  // Allow the test mode to wait for the same font stylesheet before its first frame.
  const alphabetFontsReady = new Promise((resolve) => {
    alphabetFontStylesheet.addEventListener("load", resolve, { once:true });
    alphabetFontStylesheet.addEventListener("error", resolve, { once:true });
  });
  document.head.append(alphabetFontStylesheet);
  const screen = document.createElement("section");
  screen.id = "phonics-words-screen";
  screen.className = "screen phonics-intro-screen phonics-words-screen";
  screen.setAttribute("aria-label", "フォニックスでよめることば");
  screen.innerHTML = `<div class="phonics-words-stage">
    <img id="phonics-words-background" class="phonics-words-background" alt="">
    <div class="phonics-intro-card"><div class="phonics-words-main"><div id="phonics-words-letters"></div></div><div id="phonics-words-picture" hidden></div></div>
    <button id="phonics-words-back" class="quit-button" type="button">やめる</button>
    <header class="topbar"><div class="progress-badge" id="phonics-words-progress" aria-live="polite"><span id="phonics-words-progress-count">1 / 5</span></div></header>
    <button id="phonics-words-action" class="phonics-youtube-end" type="button">つぎへ</button>
  </div>`;
  get("app").append(screen);
  get("phonics-words-action").addEventListener("click", next);
  get("phonics-words-back").addEventListener("click",requestQuit);
  window.MQPhonicsWords = Object.freeze({start,quit,alphabetFontsReady,prepareReadingFonts,appendSpelledWord,shuffle,getBasicVocabulary: () => basicVocabulary.map(w => ({...w})),getPart2Vocabulary: () => part2Vocabulary.map(w => ({...w})),getPart3Vocabulary: () => part3Vocabulary.map(w => ({...w}))});
})();