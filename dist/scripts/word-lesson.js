// えいごのことば（MQ-77）：お手本を聞いてまねする練習と、テストを1つのモードにまとめる。
// 1〜3日目は全部の言葉を3回ずつまねする。4日目からは1回ずつまねしてテストし、
// 間違えた言葉だけをもう一度まねする。次の日は、前のテストで間違えた言葉を3回にする。
// 記録は、テスト履歴（mq.dolch-test.v1.…）に追記する。過去の記録は変更しない。
(() => {
  "use strict";
  const imitationDays = 3, fullRepeats = 3, lightRepeats = 1;
  // 合格の目安（仮）：英語・意味とも9割以上、1語あたり平均15秒以内を、違う日に2回続ける。
  const passRate = .9, passSecondsPerWord = 15;
  const leadMs = 600, imitateMs = 2000;
  const get = id => document.getElementById(id);
  const vocabularyFor = part => part === "part3" ? window.MQPhonicsWords.getPart3Vocabulary()
    : part === "part2" ? window.MQPhonicsWords.getPart2Vocabulary() : window.MQPhonicsWords.getBasicVocabulary();
  const missedWords = run => Object.keys(run?.mistakes || {}).filter(word => run.mistakes[word].spelling || run.mistakes[word].meaning);
  const lessonRuns = history => history.runs.filter(run => run.lesson);
  function cleared(run) {
    const total = Object.keys(run.mistakes).length;
    return total > 0 && run.english >= total * passRate && run.meaning >= total * passRate && run.seconds <= total * passSecondsPerWord;
  }
  // その日の内容を決める。days は、最後まで終えた日（日本時間）の一覧。
  function plan(history, today) {
    const finished = (history.lesson?.days || []).filter(day => day !== today).length;
    const testing = finished >= imitationDays;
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
    history.lesson = { days:[], ...history.lesson };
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
  function cue(kind) {
    const node = get("word-lesson-cue");
    node.className = "word-lesson-cue" + (kind ? " is-" + kind : "");
    node.textContent = kind === "listen" ? "きいてね" : kind === "imitate" ? "まねしてね" : "";
  }
  function showAction(label) {
    get("word-lesson-action").textContent = label || "";
    get("word-lesson-action").hidden = !label;
  }
  function renderDots() {
    get("word-lesson-dots").replaceChildren(...Array.from({ length: round.repeats }, (_, index) => {
      const dot = document.createElement("i");
      if (index < round.done) dot.className = "is-done";
      return dot;
    }));
  }
  function showWord() {
    const { word, meaning, label } = round.words[round.index];
    round.done = 0;
    round.repeats = round.repeatsFor(word);
    get("word-lesson-main").hidden = false;
    get("word-lesson-ready").hidden = true;
    get("word-lesson-count").textContent = (round.index + 1) + " / " + round.words.length;
    get("word-lesson-word").replaceChildren(spelled(word.toLowerCase(), "phonics-words-primary"), spelled(word, "phonics-words-secondary"));
    const image = round.images.get(word);
    image.alt = label;
    get("word-lesson-picture").replaceChildren(image);
    get("word-lesson-meaning").innerHTML = meaning; // 教材の固定データだけを表示する。
    listen(leadMs);
  }
  function listen(delay = 0) {
    const mine = round;
    showAction("");
    renderDots();
    cue("listen");
    mine.state = "playing";
    later(() => {
      window.MQEnglishVoice.speak(mine.words[mine.index].word, {
        onend() { if (round === mine) leaveTimeToImitate(); },
        // 音が出なかったときは、タップで鳴らし直す。同じ言葉でもう一度だめなら、止まらずに進む。
        onerror() {
          if (round !== mine) return;
          if (mine.failedIndex === mine.index) { leaveTimeToImitate(); return; }
          mine.failedIndex = mine.index;
          hold();
        }
      });
    }, delay);
  }
  function leaveTimeToImitate() {
    cue("imitate");
    later(() => {
      round.done++;
      renderDots();
      if (round.done < round.repeats) listen();
      else if (++round.index < round.words.length) showWord();
      else finishRound();
    }, imitateMs);
  }
  function hold() {
    if (round?.state !== "playing") return;
    silence();
    cue("");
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
  function imitate(words, repeatsFor, onFinish) {
    round = { words, repeatsFor, onFinish, index:0, done:0, repeats:0, state:"playing", images:lesson.images };
    window.MQEnglishVoice.prepare(words.map(item => item.word));
    keepAwake(true);
    showWord();
  }
  function offerTest() {
    round = { state:"ready" };
    get("word-lesson-main").hidden = true;
    get("word-lesson-ready").hidden = false;
    cue("");
    showAction("はじめる");
  }
  function pressAction() {
    if (round?.state === "held") listen();
    else if (round?.state === "ready") { round = null; startTest(); }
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
          action:mine.missed.length ? "まちがえた ことばを まねする" : ""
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
    updateLesson(saved => { if (!saved.days.includes(lesson.today)) saved.days.push(lesson.today); });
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
    round = lesson = null;
    mine.onQuit();
  }
  function pause() {
    if (lesson?.stage === "test") { window.MQDolchTest.pause(); return; }
    if (round?.state === "playing") { hold(); round.state = "paused"; showAction(""); }
  }
  function resume() {
    if (lesson?.stage === "test") { window.MQDolchTest.resume(); return; }
    if (round?.state === "paused") listen();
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
  function start({ part = "part1", profileId, today, show, onComplete, onQuit, onQuitRequest, record = true, sampleDays }) {
    silence();
    round = null;
    const words = window.MQPhonicsWords.shuffle(vocabularyFor(part));
    const history = record ? window.MQDolchTest.readHistory(profileId, part)
      : { runs:[], lesson:{ days:Array.from({ length:sampleDays || 0 }, (_, index) => "sample-" + index) } };
    const images = new Map(words.map(({ word }) => {
      const image = new Image();
      image.className = "phonics-words-pictogram";
      image.src = "./assets/ui/phonics-words/" + word.toLowerCase() + ".svg";
      return [word, image];
    }));
    lesson = { part, profileId:String(profileId), today, show, onComplete, onQuit, onQuitRequest, record, words, images, missed:[], stage:"imitate", plan:plan(history, today) };
    window.MQEnglishVoice.prepare(words.map(item => item.word));
    return prepareArtwork(words);
  }
  function begin() {
    if (!lesson || round) return;
    lesson.show("word-lesson-screen");
    imitate(lesson.words, lesson.plan.repeatsFor, lesson.plan.testing ? offerTest : complete);
  }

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
        <div class="word-lesson-guide"><div id="word-lesson-cue" class="word-lesson-cue" aria-live="polite"></div><div id="word-lesson-dots" aria-hidden="true"></div></div>
      </div>
      <div id="word-lesson-ready" hidden><p>つぎは テスト！</p></div>
    </div>
    <button id="word-lesson-quit" class="quit-button" type="button">やめる</button>
    <header class="topbar"><div class="progress-badge"><span id="word-lesson-count">1 / 12</span></div></header>
    <button id="word-lesson-action" class="phonics-youtube-end" type="button" hidden></button>
  </div>`;
  get("app").append(screen);
  get("word-lesson-action").addEventListener("click", pressAction);
  get("word-lesson-quit").addEventListener("click", () => { if (lesson) (lesson.onQuitRequest || quit)(); });
  // 別のアプリに移ると音が止まる。戻ったときに「つづける」から再開する。
  window.addEventListener("blur", hold);
  document.addEventListener("visibilitychange", () => { if (document.hidden) hold(); });
  window.MQWordLesson = Object.freeze({ start, begin, quit, pause, resume, plan, passState, isPassed });
})();
