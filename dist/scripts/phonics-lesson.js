// フォニックスでよんでみよう（MQ-157）：文字の音を聞き、つなげて、自分で単語を読む。
// 流れと間の長さは、試作の画面でKimiが決めた（2026-12-31）。正本は docs/master/learning/フォニックスでよめることば.md。
(() => {
  "use strict";
  const get = id => document.getElementById(id);
  const { speaking, back:backArrow } = window.MQEnglishTalkArt;

  /* ---- 教材 ---- */
  const vocabulary = [{ word:"cat", label:"ネコ" }, { word:"dog", label:"イヌ" }, { word:"sun", label:"たいよう" }, { word:"box", label:"はこ" }, { word:"pig", label:"ブタ" }];
  const letterCount = 3;
  const sound = name => "phonics/" + name; // 文字の音（phonics/p）と、同じ声の単語（phonics/pig）
  const guide = name => "phonics/guide-" + name;
  const chime = "talk/your-turn"; // 自分で考えて答える番の合図。「えいごで おはなし」と同じ音

  /* ---- 時間（ミリ秒） ---- */
  const wakeMs = 1200, leadMs = 600, sceneMs = 200; // 端末の音声出力が起きるまで、いつもの声の前の間、場面が変わった後の間
  const letterRepeats = 2, letterTurnMs = 900;  // 1文字ずつまねする回数と、まねする時間
  const nextLetterMs = 250;
  const hopMs = [550, 500], ownLetterMs = 320;  // ボールが次の文字へ跳ぶ時間と、自分で言うときに1文字へ止まる時間
  const thinkMs = 5600;                         // 自分で読む時間
  const answerRepeats = 2, wholeWordMs = 900;
  const finishAutoMs = 10000;                   // 押されなくても終わるまでの時間
  const silentLetterMs = 450;                   // 音の長さが分からないときに、1文字を光らせる時間

  /* ---- 場面の並び ---- */
  // 1語目だけ、1文字ずつまねする場面と、やり方の声の案内がある。2語目からは、ボールの場面から始める（Kimi決定、2026-12-31）。
  // size はゲージの進み（およその秒数）。
  function buildStops(words) {
    return words.flatMap((_, word) => [
      ...(word ? [] : Array.from({ length:letterCount }, (_unused, letter) => ({ kind:"letter", word, letter, size:3 }))),
      { kind:"listen", word, size:5 }, { kind:"follow", word, size:5 }, { kind:"read", word, size:9 }, { kind:"answer", word, size:13 },
      { kind:word === words.length - 1 ? "finish" : "praise", word, size:1 }
    ]);
  }

  /* ---- 進行 ---- */
  // 待つ・鳴らす・跳ぶは、終わったら続きへ進む。silence() で止めると続きは呼ばれず、その場面はそこで終わる。
  let run = null, timer = 0, wakeLock = null, moves = [];
  function silence() {
    window.clearTimeout(timer);
    timer = 0;
    moves.forEach(move => move.cancel());
    moves = [];
    window.MQEnglishVoice.stop();
  }
  const wait = ms => new Promise(resolve => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { timer = 0; resolve(); }, ms);
  });
  const move = (id, frames, options) => { const made = get(id).animate?.(frames, options); if (made) moves.push(made); };
  // 場面の最初の声は、画面が変わってから少し置いて始める。
  async function say(clip, begin) {
    const early = run.soundAt - Date.now();
    if (early > 0) await wait(early);
    await speak(clip, begin);
  }
  const speak = (clip, begin) => new Promise(resolve => {
    const mine = run, at = run.at;
    window.MQEnglishVoice.speak("", {
      clip, recordedOnly:true,
      onstart(ms) { if (run === mine) begin?.(ms); },
      onend:resolve,
      // 音が出なかったときは、タップで鳴らし直す。同じ場面でもう一度だめなら、止まらずに進む。
      onerror() {
        if (run !== mine) return;
        if (mine.failedAt === at) { begin?.(); void wait(silentLetterMs).then(resolve); return; }
        mine.failedAt = at;
        hold();
      }
    });
  });
  // まねする間は画面に触らないので、使える端末では画面が消えないようにする。
  function keepAwake(on) {
    if (!on) { void wakeLock?.then(lock => lock?.release()).catch(() => {}); wakeLock = null; return; }
    if (!wakeLock) wakeLock = Promise.resolve(navigator.wakeLock?.request("screen")).catch(() => null);
  }
  const letters = () => [...run.words[run.stops[run.at].word].word];
  const isFirstWord = () => run.stops[run.at].word === 0;

  const scenes = {
    // 1文字ずつ、聞いてまねする。
    async letter({ letter }) {
      showTitle("もじの おとを きいて まねしてね");
      if (!letter) await say(guide("letters"));
      showCue(true);
      lightLetters(null, letter);
      showDots(letterRepeats, 0);
      await wait(letter ? nextLetterMs : leadMs);
      for (let count = 1; count <= letterRepeats; count++) {
        await say(sound(letters()[letter]), () => { showDots(letterRepeats, count); lightLetters(letter, letter); });
        lightLetters(null, letter);
        childTurn(true);
        await wait(letterTurnMs);
        childTurn(false);
      }
    },
    // ゆっくりつなげる音を聞く。
    async listen() {
      showTitle("ゆっくり つなげるよ");
      showBall();
      if (isFirstWord()) await say(guide("link"));
      await wait(leadMs);
      await hop(0, 0, 400);
      for (const [i, letter] of letters().entries()) {
        await say(sound(letter), ms => { run.letterMs[letter] = ms; lightLetters(i); });
        if (i < letterCount - 1) await hop(i, i + 1, hopMs[i]);
      }
      await wait(500);
      lightLetters();
      await wait(300);
    },
    // お手本の音はなく、ボールに合わせて自分で言う。
    async follow() {
      showTitle("ボールに あわせて いってみよう");
      showBall();
      if (isFirstWord()) await say(guide("ball"));
      showCue(true);
      childTurn(true);
      await wait(700);
      await hop(0, 0, 400);
      for (let i = 0; i < letterCount; i++) {
        lightLetters(i);
        await wait(ownLetterMs);
        if (i < letterCount - 1) await hop(i, i + 1, hopMs[i]);
      }
      await wait(700);
      lightLetters();
      await wait(300);
    },
    // 自分で読む。文字を押すと、その音が鳴る。押しても残りの時間は戻らない（Kimi決定、2026-12-31）。
    async read() {
      showTitle("つなげると なんて よむかな？", "もじを さわると おとが でるよ");
      get("phonics-lesson-letters").className = "is-joined is-touchable";
      showAction("こたえを きく");
      get("phonics-lesson-time").hidden = false;
      // 案内の途中で文字を押したら、残りの案内は言わない。
      await new Promise(resolve => {
        run.skipGuide = resolve;
        void (async () => {
          await say(guide("read"));
          await wait(250);
          if (isFirstWord()) { await say(guide("touch")); await wait(250); }
          await say(chime);
          resolve();
        })();
      });
      run.skipGuide = null;
      move("phonics-lesson-time-fill", [{ transform:"scaleX(1)" }, { transform:"scaleX(0)" }], { duration:thinkMs, fill:"forwards" });
      await wait(thinkMs);
    },
    // 答え合わせ。「プ・イ・グ・ピッグ」を通して聞き、同じ順に光るカードに合わせてまねする。
    async answer({ word }) {
      const item = run.words[word];
      showTitle("こたえを きいて まねしてね");
      get("phonics-lesson-letters").className = "is-joined is-left";
      showDots(answerRepeats, 0);
      if (isFirstWord()) await say(guide("answer"));
      showCue(true);
      await wait(leadMs);
      for (let count = 1; count <= answerRepeats; count++) {
        showDots(answerRepeats, count);
        for (const [i, letter] of letters().entries()) {
          await say(sound(letter), ms => { run.letterMs[letter] = ms; lightLetters(i); });
          await wait(100);
        }
        lightLetters();
        await wait(150);
        await say(sound(item.word), () => { lightWord(true); if (get("phonics-lesson-picture").hidden) showPicture(true); });
        lightWord(false);
        childTurn(true);
        await wait(500);
        // 子どもが追いつけるよう、お手本より少しゆっくり光らせる。
        for (const [i, letter] of letters().entries()) {
          lightLetters(i);
          await wait((run.letterMs[letter] || silentLetterMs) * 1.2 + 120);
        }
        lightLetters();
        await wait(150);
        lightWord(true);
        await wait(wholeWordMs);
        lightWord(false);
        await wait(400);
        childTurn(false);
      }
      // MQ-109：読んだ言葉。戻ってやり直しても、1回だけ残す。
      if (!run.noted.has(item.word)) { run.noted.add(item.word); run.log?.note({ problem:item.word.toUpperCase(), outcome:"p" }); }
      run.log?.mark();
    },
    async praise() {
      showTitle("よめたね！");
      get("phonics-lesson-letters").className = "is-joined is-left";
      showPicture(false);
      await say(guide("praise"));
      await wait(500);
    },
    // 全部読めたことを伝える、いちばん大事なメッセージ。
    async finish() {
      showTitle("よめたね！");
      get("phonics-lesson-letters").className = "is-joined is-left";
      showPicture(false);
      showAction("おわる");
      await say(guide("praise"));
      await wait(200);
      get("phonics-lesson-cheer").hidden = false;
      await say(guide("cheer"));
      await wait(finishAutoMs);
    }
  };
  async function play(at) {
    const mine = run;
    for (let stop = at; stop < mine.stops.length; stop++) {
      silence();
      Object.assign(mine, { at:stop, state:"playing", soundAt:Math.max(mine.wakeAt, Date.now() + sceneMs) });
      reset();
      await scenes[mine.stops[stop].kind](mine.stops[stop]);
    }
    complete();
  }
  function restart(at) {
    run.wakeAt = Math.max(run.wakeAt, run.state === "held" ? Date.now() + wakeMs : 0);
    void play(at);
  }
  // 戻る矢印は1つ前の場面へ。確認用の進む矢印は、練習を飛ばすので学習の記録を残さない。
  function back() { if (run.at) restart(run.at - 1); }
  function skip() {
    run.log = null;
    if (run.at < run.stops.length - 1) restart(run.at + 1);
  }
  function pressAction() {
    if (run.state === "held") { restart(run.at); return; }
    const { kind } = run.stops[run.at];
    if (kind === "finish") complete();
    else if (kind === "read") restart(run.at + 1);
  }
  function pressLetter(index) {
    if (run?.state !== "playing" || run.stops[run.at].kind !== "read") return;
    if (run.skipGuide) { silence(); run.skipGuide(); }
    window.MQEnglishVoice.speak("", {
      clip:sound(letters()[index]), recordedOnly:true, onend:() => lightLetters(), onerror:() => lightLetters()
    });
    lightLetters(index);
  }
  // 別のアプリに移ると音が止まる。戻ったときに「つづける」で、同じ場面の最初からやり直す。
  function hold() { if (run?.state === "playing") freeze("held"); }
  function freeze(state) {
    silence();
    run.state = state;
    reset();
    showAction(state === "held" ? "つづける" : "");
  }
  function pause() { if (run) { run.before = run.state; freeze("paused"); } }
  function resume() {
    if (run?.state !== "paused") return;
    if (run.before === "held") freeze("held");
    else void play(run.at);
  }
  function close() {
    const mine = run;
    silence();
    keepAwake(false);
    window.MQEnglishVoice.keepOpen(false);
    run = null;
    return mine;
  }
  function complete() { if (run) close().onComplete(); }
  function quit() { if (run) close().onQuit(); }

  /* ---- 画面 ---- */
  const tiles = () => [...get("phonics-lesson-letters").children];
  // active は音に合わせて光る文字。focus は、1文字ずつまねする場面で今の文字。
  function lightLetters(active = null, focus = null) {
    tiles().forEach((tile, i) => { tile.className = "phonics-lesson-letter" + (i === active ? " is-lit" : "") + (focus === null ? "" : i === focus ? " is-now" : " is-dim"); });
  }
  function lightWord(on) { get("phonics-lesson-letters").classList.toggle("is-lit", on); }
  function childTurn(on) { get("phonics-lesson-cue").className = "word-lesson-cue" + (on ? " is-turn" : ""); }
  function showCue(on) { get("phonics-lesson-cue").hidden = !on; }
  function showTitle(text, note = "") {
    get("phonics-lesson-title").textContent = text;
    get("phonics-lesson-note").textContent = note;
  }
  function showAction(label) {
    get("phonics-lesson-action").textContent = label;
    get("phonics-lesson-action").hidden = !label;
    get("phonics-lesson-action").className = "phonics-youtube-end" + (label === "こたえを きく" ? " has-time" : "");
  }
  function showDots(count, done) {
    get("phonics-lesson-dots").replaceChildren(...Array.from({ length:count }, (_, i) => {
      const dot = document.createElement("i");
      if (i < done) dot.className = "is-done";
      return dot;
    }));
  }
  function showPicture(pop) {
    get("phonics-lesson-picture").hidden = false;
    get("phonics-lesson-picture").className = pop ? "is-new" : "";
  }
  function showBall() { get("phonics-lesson-road").hidden = false; placeBall(0); }
  // ボールは、文字の真ん中の下で弾む。最後の文字に着いたら終わる。
  const ballAt = i => `translateX(${i * 284}px)`, filled = i => `scaleX(${i / (letterCount - 1)})`;
  function placeBall(i) {
    get("phonics-lesson-ball").style.transform = ballAt(i);
    get("phonics-lesson-road-fill").style.transform = filled(i);
  }
  function hop(from, to, ms) {
    placeBall(to);
    move("phonics-lesson-ball", [{ transform:ballAt(from) }, { transform:ballAt(to) }], { duration:ms });
    move("phonics-lesson-road-fill", [{ transform:filled(from) }, { transform:filled(to) }], { duration:ms });
    move("phonics-lesson-bounce", [{ transform:"none", easing:"cubic-bezier(.3,.6,.6,1)" }, { transform:"translateY(-80px)", easing:"cubic-bezier(.4,0,.7,.4)" }, { transform:"none" }], { duration:ms });
    return wait(ms);
  }
  // 場面の初めの形に戻す。
  function reset() {
    const { word } = run.stops[run.at], item = run.words[word];
    if (run.shown !== word) {
      run.shown = word;
      get("phonics-lesson-count").textContent = (word + 1) + " / " + run.words.length;
      [...item.word].forEach((letter, i) => {
        tiles()[i].setAttribute("aria-label", letter + " の おと");
        get("phonics-lesson-small-" + i).textContent = letter;
        get("phonics-lesson-large-" + i).textContent = letter.toUpperCase();
      });
      run.images.get(item.word).alt = item.label;
      get("phonics-lesson-image").replaceChildren(run.images.get(item.word));
      get("phonics-lesson-label").textContent = item.label;
    }
    run.skipGuide = null;
    for (const id of ["road", "time", "picture", "cheer", "cue"]) get("phonics-lesson-" + id).hidden = true;
    get("phonics-lesson-letters").className = "";
    lightLetters();
    childTurn(false);
    showTitle("");
    showAction("");
    showDots(0, 0);
    const last = run.at === run.stops.length - 1;
    get("phonics-lesson-back").hidden = !run.at;
    get("phonics-lesson-skip").hidden = !run.canSkip || last;
    get("phonics-lesson-quit").hidden = last;
    const sum = stops => stops.reduce((total, { size }) => total + size, 0);
    const percent = last ? 100 : Math.round(sum(run.stops.slice(0, run.at)) / sum(run.stops) * 100);
    get("phonics-lesson-track-fill").style.width = percent + "%";
    get("phonics-lesson-track").setAttribute("aria-valuenow", percent);
  }

  /* ---- 準備 ---- */
  async function prepareArtwork(words) {
    await Promise.all([
      ...[...run.images.values()].map(image => image.decode().catch(() => {})),
      window.MQPhonicsWords.prepareReadingFonts(words),
      document.fonts?.load('400 78px "Mique Cheer"', cheerText).catch(() => {})
    ]);
  }
  // show(id) は画面の切り替え。開始は begin() まで待ち、背景と絵がそろってから声を出す。
  function start({ show, onComplete, onQuit, onQuitRequest, log = null, canSkip = false }) {
    silence();
    const words = window.MQPhonicsWords.shuffle(vocabulary);
    const images = new Map(words.map(({ word }) => {
      const image = new Image();
      image.className = "phonics-words-pictogram";
      image.src = "./assets/ui/phonics-words/" + word + ".svg";
      return [word, image];
    }));
    run = { show, onComplete, onQuit, onQuitRequest, log, canSkip, words, images, stops:buildStops(words), at:0, state:"", before:"", shown:-1, failedAt:-1, letterMs:{}, noted:new Set(), skipGuide:null, wakeAt:0, soundAt:0 };
    window.MQEnglishVoice.keepOpen(true);
    window.MQEnglishVoice.prepare(new Set([
      ...words.flatMap(({ word }) => [...word, word]).map(sound), ...["letters", "link", "ball", "read", "touch", "answer", "praise", "cheer"].map(guide), chime
    ]), { clip:true });
    return prepareArtwork(words);
  }
  function begin() {
    if (!run || run.state) return;
    keepAwake(true);
    run.wakeAt = Date.now() + wakeMs;
    run.show("phonics-words-screen");
    run.log?.mark();
    void play(0);
  }

  const cheerText = "えいごを どんどん よめるね！";
  const star = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 6.400 7 .9-5.100 4.900 1.300 7L12 17.800 5.800 21.200l1.300-7L2 9.300l7-.9z"/></svg>`;
  let cheerAt = 0;
  const cheerWords = cheerText.split(" ").map(word => `<span>${[...word].map(char => `<b style="--at:${cheerAt++}">${char}</b>`).join("")}</span>`).join("");
  const screen = document.createElement("section");
  screen.id = "phonics-words-screen";
  screen.className = "screen phonics-intro-screen phonics-words-screen";
  screen.setAttribute("aria-label", "フォニックスでよんでみよう");
  screen.innerHTML = `<div class="phonics-words-stage">
    <img id="phonics-words-background" class="phonics-words-background" alt="">
    <div class="phonics-intro-card">
      <p id="phonics-lesson-title"></p><p id="phonics-lesson-note"></p>
      <div id="phonics-lesson-letters"></div>
      <div id="phonics-lesson-road" hidden><b id="phonics-lesson-road-fill"></b><div id="phonics-lesson-ball"><i id="phonics-lesson-bounce"></i></div></div>
      <div id="phonics-lesson-picture" hidden><div id="phonics-lesson-image"></div><span id="phonics-lesson-label"></span></div>
      <p id="phonics-lesson-cheer" aria-label="${cheerText}" hidden>${star}${cheerWords}${star}</p>
      <div class="phonics-lesson-guide"><div id="phonics-lesson-cue" class="word-lesson-cue" hidden>${speaking}<span>まねしてね</span></div><div id="phonics-lesson-dots" class="lesson-dots" aria-hidden="true"></div></div>
    </div>
    <div id="phonics-lesson-track" class="lesson-track" role="progressbar" aria-label="進みぐあい" aria-valuemin="0" aria-valuemax="100"><b id="phonics-lesson-track-fill"></b></div>
    <header class="topbar"><div class="progress-badge"><span id="phonics-lesson-count">1 / 5</span></div></header>
    <button id="phonics-lesson-back" class="lesson-back" type="button" aria-label="まえに もどる" hidden>${backArrow}</button>
    <button id="phonics-lesson-skip" class="lesson-skip" type="button" aria-label="つぎへ すすむ（確認用）" hidden>${backArrow}</button>
    <button id="phonics-lesson-quit" class="lesson-close collection-close-icon" type="button" aria-label="やめる"><span aria-hidden="true"></span></button>
    <button id="phonics-lesson-action" class="phonics-youtube-end" type="button" hidden></button>
    <div id="phonics-lesson-time" hidden><b id="phonics-lesson-time-fill"></b></div>
  </div>`;
  get("app").append(screen);
  get("phonics-lesson-letters").append(...Array.from({ length:letterCount }, (_, i) => {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.innerHTML = `<span id="phonics-lesson-small-${i}" class="is-small"></span><span id="phonics-lesson-large-${i}" class="is-large"></span>`;
    tile.addEventListener("click", () => pressLetter(i));
    return tile;
  }));
  for (const [id, press] of [["back", back], ["skip", skip], ["action", pressAction]])
    get("phonics-lesson-" + id).addEventListener("click", () => { if (run?.state && run.state !== "paused") press(); });
  get("phonics-lesson-quit").addEventListener("click", () => { if (run) (run.onQuitRequest || quit)(); });
  window.addEventListener("blur", hold);
  document.addEventListener("visibilitychange", () => { if (document.hidden) hold(); });
  window.MQPhonicsLesson = Object.freeze({ start, begin, quit, pause, resume });
})();
