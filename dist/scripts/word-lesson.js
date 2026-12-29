// えいごのことば（MQ-77）：お手本を聞いてまねする練習と、テストを1つのモードにまとめる。
// 1〜3回目は全部の言葉を3回ずつまねする。4回目からは1回ずつまねしてテストし、
// 間違えた言葉だけをもう一度まねする。その次は、前のテストで間違えた言葉を3回にする。
// 日数ではなく、最後まで終えた回数で数える。1日に2回すれば、2日目にテストが始まる。
// 記録は、テスト履歴（mq.dolch-test.v1.…）に追記する。過去の記録は変更しない。
(() => {
  "use strict";
  const imitationRounds = 3, fullRepeats = 3, lightRepeats = 1;
  // 合格の目安（仮）：英語・意味とも9割以上、1語あたり平均15秒以内を、違う日に2回続ける。
  const passRate = .9, passSecondsPerWord = 15;
  // 声の間は英会話モード（MQ-22、Kimi決定）に合わせる。最初の声は、端末の音声出力が起きるまで待つ。
  const wakeMs = 1200, leadMs = 600, meaningMs = 500, repeatMs = 600, imitateMs = 2000;
  // 押されなくても先へ進むまでの時間（Kimi決定、2026-12-29）。
  const testAutoMs = 5000, missedAutoMs = 10000;
  const get = id => document.getElementById(id);
  const vocabularyFor = part => part === "part3" ? window.MQPhonicsWords.getPart3Vocabulary()
    : part === "part2" ? window.MQPhonicsWords.getPart2Vocabulary() : window.MQPhonicsWords.getBasicVocabulary();
  const missedWords = run => Object.keys(run?.mistakes || {}).filter(word => run.mistakes[word].spelling || run.mistakes[word].meaning);
  const lessonRuns = history => history.runs.filter(run => run.lesson);
  function cleared(run) {
    const total = Object.keys(run.mistakes).length;
    return total > 0 && run.english >= total * passRate && run.meaning >= total * passRate && run.seconds <= total * passSecondsPerWord;
  }
  // 今回の内容を決める。rounds は、最後まで終えた回数。
  function plan(history) {
    const testing = (history.lesson?.rounds || 0) >= imitationRounds;
    const missed = new Set(testing ? missedWords(lessonRuns(history).at(-1)) : []);
    return { testing, repeatsFor: word => !testing || missed.has(word) ? fullRepeats : lightRepeats };
  }
  function passState(history, run) {
    if (!cleared(run)) return "";
    if (history.lesson?.passedOn) return "passed";
    const earlier = lessonRuns(history).filter(item => item.day !== run.day).at(-1);
    return earlier && cleared(earlier) ? "passed" : "almost";
  }
  function isPassed(profileId, part) { return Boolean(window.MQDolchTest.readHistory(profileId, part).lesson?.passedOn); }
  function updateLesson(change) {
    if (!lesson.record) return;
    const history = window.MQDolchTest.readHistory(lesson.profileId, lesson.part);
    history.lesson = { rounds:0, ...history.lesson };
    change(history.lesson);
    try { localStorage.setItem(window.MQDolchTest.historyKey(lesson.profileId, lesson.part), JSON.stringify(history)); }
    catch (error) { console.warn("Could not save word lesson progress", error); }
  }

  let lesson = null, round = null, timer = 0, wakeLock = null;
  function silence() {
    window.clearTimeout(timer);
    timer = 0;
    window.MQEnglishVoice.stop();
  }
  function later(fn, ms) {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { timer = 0; fn(); }, ms);
  }
  // まねする間は画面に触らないので、使える端末では画面が消えないようにする。
  function keepAwake(on) {
    if (!on) { void wakeLock?.then(lock => lock?.release()).catch(() => {}); wakeLock = null; return; }
    if (!wakeLock) wakeLock = Promise.resolve(navigator.wakeLock?.request("screen")).catch(() => null);
  }
  function spelled(word, className) {
    const node = document.createElement("span");
    node.className = className;
    window.MQPhonicsWords.appendSpelledWord(node, word, "phonics-words-glyph");
    return node;
  }
  // 「まねしてね」は、最初の英語と日本語が終わり、1回目の声が始まるときに出す（Kimi決定、2026-12-29）。
  // 次の言葉に移るまでは出したままにする。4回目からは最初の英語と日本語がないので、ずっと出す。
  // 子どもの番だけ、しゃべっている顔の口が動く。
  function showGuide(on) { get("word-lesson-guide").className = "word-lesson-guide" + (on ? "" : " is-waiting"); }
  function childTurn(on) { get("word-lesson-cue").className = "word-lesson-cue" + (on ? " is-turn" : ""); }
  function showAction(label) {
    get("word-lesson-action").textContent = label || "";
    get("word-lesson-action").hidden = !label;
    get("word-lesson-guide").hidden = Boolean(label);
  }
  function renderTrack() {
    const percent = Math.round((round.index + round.done / round.repeats) / round.words.length * 100);
    get("word-lesson-track-fill").style.width = percent + "%";
    get("word-lesson-track").setAttribute("aria-valuenow", percent);
  }
  // 丸は、その回の声が始まるときに灯す。
  function renderDots() {
    get("word-lesson-dots").replaceChildren(...Array.from({ length: round.repeats }, (_, index) => {
      const dot = document.createElement("i");
      if (index < round.done) dot.className = "is-done";
      return dot;
    }));
    renderTrack();
  }
  function showWord(delay = leadMs) {
    const { word, meaning, label } = round.words[round.index];
    round.done = 0;
    round.repeats = round.repeatsFor(word);
    get("word-lesson-count").textContent = (round.index + 1) + " / " + round.words.length;
    get("word-lesson-main").hidden = false;
    get("word-lesson-ready").hidden = true;
    get("word-lesson-word").replaceChildren(spelled(word.toLowerCase(), "phonics-words-primary"), spelled(word, "phonics-words-secondary"));
    const image = round.images.get(word);
    image.alt = label;
    get("word-lesson-picture").replaceChildren(image);
    get("word-lesson-meaning").innerHTML = meaning; // 教材の固定データだけを表示する。
    present(delay);
  }
  // 間をおいてから声を出し、終わったら next へ進む。redo は、止まった後にやり直す所。
  function say(delay, redo, begin, options, next) {
    const mine = round;
    mine.state = "playing";
    mine.redo = redo;
    showAction("");
    childTurn(false);
    later(() => {
      begin?.();
      window.MQEnglishVoice.speak(mine.words[mine.index].word, {
        ...options,
        onend() { if (round === mine) next(); },
        // 音が出なかったときは、タップで鳴らし直す。同じ言葉でもう一度だめなら、止まらずに進む。
        onerror() {
          if (round !== mine) return;
          if (mine.failedIndex === mine.index) { next(); return; }
          mine.failedIndex = mine.index;
          hold();
        }
      });
    }, delay);
  }
  // まず英語、日本語の意味の順に聞かせる。その後、英語をまねする時間をくり返す。
  // 4回目からは意味を覚えているので、すぐにまねする（Kimi決定、2026-12-29）。
  function present(delay) {
    round.done = 0;
    renderDots();
    showGuide(lesson.plan.testing);
    if (lesson.plan.testing) { repeat(delay, 1); return; }
    say(delay, present, null, {}, () =>
      say(meaningMs, present, null, { japanese:round.words[round.index].label }, () => repeat(repeatMs, 1)));
  }
  function repeat(delay, count) {
    say(delay, wait => repeat(wait, count), () => { round.done = count; renderDots(); showGuide(true); }, {}, () => {
      childTurn(true);
      later(() => {
        if (count < round.repeats) repeat(0, count + 1);
        else if (++round.index < round.words.length) showWord();
        else finishRound();
      }, imitateMs);
    });
  }
  function hold() {
    if (round?.state !== "playing") return;
    silence();
    childTurn(false);
    round.state = "held";
    showAction("つづける");
  }
  function finishRound() {
    const { onFinish } = round;
    silence();
    round = null;
    keepAwake(false);
    onFinish();
  }
  function prepareVoice(words) {
    const names = words.map(item => item.word);
    window.MQEnglishVoice.prepare(names);
    window.MQEnglishVoice.prepare(names, { japanese:true });
  }
  function imitate(words, repeatsFor, onFinish) {
    round = { words, repeatsFor, onFinish, index:0, done:0, repeats:0, state:"playing", images:lesson.images };
    prepareVoice(words);
    keepAwake(true);
    showWord(wakeMs);
  }
  function offerTest() {
    round = { state:"ready" };
    get("word-lesson-main").hidden = true;
    get("word-lesson-ready").hidden = false;
    get("word-lesson-track-fill").style.width = "100%";
    showAction("はじめる");
    armTest();
  }
  // 別のアプリを見ている間は、テストを始めない。
  function armTest() {
    later(() => { if (document.hidden) armTest(); else pressAction(); }, testAutoMs);
  }
  function pressAction() {
    if (round?.state === "held") round.redo(wakeMs);
    else if (round?.state === "ready") { silence(); round = null; startTest(); }
  }
  function startTest() {
    const mine = lesson;
    mine.stage = "test";
    const ready = window.MQDolchTest.start({
      part:mine.part, profileId:mine.profileId, day:mine.record ? mine.today : undefined, record:mine.record,
      onResult(run) {
        mine.missed = missedWords(run);
        const state = passState(mine.record ? window.MQDolchTest.readHistory(mine.profileId, mine.part) : { runs:[] }, run);
        if (state === "passed") updateLesson(saved => { saved.passedOn = saved.passedOn || mine.today; });
        return {
          message:state === "passed" ? "ごうかく！" : state === "almost" ? "つぎの日も できたら ごうかく！" : "",
          action:mine.missed.length ? "まちがえた ことばを まねする" : "",
          autoMs:mine.missed.length ? missedAutoMs : 0
        };
      },
      onComplete() {
        if (!mine.missed.length) { complete(); return; }
        mine.stage = "imitate";
        mine.show("word-lesson-screen");
        imitate(mine.words.filter(item => mine.missed.includes(item.word)), () => fullRepeats, complete);
      },
      onQuitRequest:mine.onQuitRequest,
      onQuit:quit
    });
    void ready.then(() => { if (lesson === mine && mine.stage === "test") mine.show("dolch-test-screen"); });
  }
  function complete() {
    updateLesson(saved => { saved.rounds++; });
    window.MQEnglishVoice.keepOpen(false);
    const { onComplete } = lesson;
    lesson = null;
    onComplete();
  }
  function quit() {
    if (!lesson) return;
    const mine = lesson;
    if (mine.stage === "test") {
      // テストを先に止める。テストからの通知で、もう一度ここに来る。
      mine.stage = "closing";
      window.MQDolchTest.quit();
      if (!lesson) return;
    }
    silence();
    keepAwake(false);
    window.MQEnglishVoice.keepOpen(false);
    round = lesson = null;
    mine.onQuit();
  }
  function pause() {
    if (lesson?.stage === "test") { window.MQDolchTest.pause(); return; }
    if (round?.state === "playing") { hold(); round.state = "paused"; showAction(""); }
    else if (round?.state === "ready") silence();
  }
  function resume() {
    if (lesson?.stage === "test") { window.MQDolchTest.resume(); return; }
    if (round?.state === "paused") round.redo(leadMs);
    else if (round?.state === "ready") armTest();
  }
  async function prepareArtwork(words) {
    const fonts = document.fonts;
    try {
      await Promise.all([
        ...[...lesson.images.values()].map(image => image.decode().catch(() => {})),
        window.MQPhonicsWords.prepareReadingFonts(words),
        fonts?.load('800 48px "Noto Sans JP"', words.map(item => item.label).join("")),
        fonts?.load('600 21px "Noto Sans JP"', words.map(item => item.meaning.replace(/<[^>]*>/g, "")).join(""))
      ]);
    } catch (error) { console.warn("Word lesson preparation failed", error); }
  }
  // show(id) は画面の切り替え。開始は begin() まで待ち、背景と絵がそろってから声を出す。
  function start({ part = "part1", profileId, today, show, onComplete, onQuit, onQuitRequest, record = true, sampleRounds = 0, onJump = null }) {
    silence();
    round = null;
    const words = window.MQPhonicsWords.shuffle(vocabularyFor(part));
    const history = record ? window.MQDolchTest.readHistory(profileId, part)
      : { runs:[], lesson:{ rounds:sampleRounds } };
    const images = new Map(words.map(({ word }) => {
      const image = new Image();
      image.className = "phonics-words-pictogram";
      image.src = "./assets/ui/phonics-words/" + word.toLowerCase() + ".svg";
      return [word, image];
    }));
    lesson = { part, profileId:String(profileId), today, show, onComplete, onQuit, onQuitRequest, onJump, record, words, images, missed:[], stage:"imitate", plan:plan(history) };
    prepareVoice(words);
    window.MQEnglishVoice.keepOpen(true);
    return prepareArtwork(words);
  }
  function begin() {
    if (!lesson || round) return;
    get("word-lesson-jump").hidden = !lesson.onJump;
    lesson.show("word-lesson-screen");
    imitate(lesson.words, lesson.plan.repeatsFor, lesson.plan.testing ? offerTest : complete);
  }

  // 英会話モード（MQ-22）で決めた、しゃべっている横顔。口は開いた形と閉じた形を入れ替える。
  const speakingFace = `<svg viewBox="0 0 34 24" aria-hidden="true"><path class="is-open" d="M11.5 12.5L20.2 7.2A10 10 0 1 0 20.2 17.8Z"/><path class="is-shut" d="M11.5 12.5L21.3 10.6A10 10 0 1 0 21.3 14.4Z"/><circle cx="12.6" cy="6.6" r="1.7"/><path class="is-voice" d="M24 9.2q1.8 3.3 0 6.6M27.4 6.8q3.2 5.7 0 11.4M30.8 4.4q4.6 8.1 0 16.2"/></svg>`;
  const screen = document.createElement("section");
  screen.id = "word-lesson-screen";
  screen.className = "screen phonics-intro-screen phonics-words-screen";
  screen.setAttribute("aria-label", "えいごのことば");
  screen.innerHTML = `<div class="phonics-words-stage">
    <img id="word-lesson-background" class="phonics-words-background" alt="">
    <div class="phonics-intro-card">
      <div id="word-lesson-main">
        <div id="word-lesson-word" class="phonics-words-word-pair"></div>
        <div class="word-lesson-sense"><div id="word-lesson-picture"></div><div id="word-lesson-meaning"></div></div>
        <div id="word-lesson-guide" class="word-lesson-guide"><div id="word-lesson-cue" class="word-lesson-cue">${speakingFace}<span>まねしてね</span></div><div id="word-lesson-dots" aria-hidden="true"></div></div>
      </div>
      <div id="word-lesson-ready" hidden><p>つぎは テスト！</p></div>
    </div>
    <div id="word-lesson-track" role="progressbar" aria-label="進みぐあい" aria-valuemin="0" aria-valuemax="100"><b id="word-lesson-track-fill"></b></div>
    <header class="topbar"><div class="progress-badge"><span id="word-lesson-count">1 / 12</span></div></header>
    <button id="word-lesson-jump" type="button" hidden>4回目から始める</button>
    <button id="word-lesson-quit" class="lesson-close collection-close-icon" type="button" aria-label="やめる"><span aria-hidden="true"></span></button>
    <button id="word-lesson-action" class="phonics-youtube-end" type="button" hidden></button>
  </div>`;
  get("app").append(screen);
  get("word-lesson-action").addEventListener("click", pressAction);
  get("word-lesson-jump").addEventListener("click", () => { if (lesson?.onJump) { silence(); lesson.onJump(); } });
  get("word-lesson-quit").addEventListener("click", () => { if (lesson) (lesson.onQuitRequest || quit)(); });
  // 別のアプリに移ると音が止まる。戻ったときに「つづける」から再開する。
  window.addEventListener("blur", hold);
  document.addEventListener("visibilitychange", () => { if (document.hidden) hold(); });
  window.MQWordLesson = Object.freeze({ start, begin, quit, pause, resume, plan, passState, isPassed });
})();
