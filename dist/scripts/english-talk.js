// えいごで おはなし（MQ-22）：先生の問いかけを聞き、答えを選んでまねし、最後に先生と会話する。
// 流れと間の長さは、試作の画面でKimiが決めた（2026-12-29）。正本は docs/master/learning/えいごで おはなし.md。
// 選んだ答えと時間は、app.js が渡す log に残す（MQ-109）。最後まで終えると、ほかのモードと同じく1回分として日次クエストと育成に進む。
(() => {
  "use strict";
  const get = id => document.getElementById(id);
  const all = selector => [...get("english-talk-screen").querySelectorAll(selector)];
  const { face, speaking, back:backArrow } = window.MQEnglishTalkArt;

  /* ---- 教材 ---- */
  const answer = (id, en, ja, mood, icon) => ({ id, en, ja, mood, icon });
  // 1回分ずつに分けた教材。app.js のモードの表の talkLesson が、この名前を指す。
  const lessons = {
    "1-1":[
      { id:"hello", en:"Hello!", ja:"こんにちは！", icon:"wave", answers:[answer("hello", "Hello!", "こんにちは！", "happy", "wave")] },
      { id:"good-morning", en:"Good morning!", ja:"おはよう！", icon:"sun", answers:[answer("good-morning", "Good morning!", "おはよう！", "happy", "sun")] },
      { id:"how-are-you", en:"How are you?", ja:"げんき？", icon:"smile", answers:[
        answer("im-great", "I'm great!", "すごく げんき！", "happy", "star"),
        answer("im-good", "I'm good.", "げんきだよ。", "smile", "thumb"),
        answer("not-so-good", "Not so good.", "あんまり げんきじゃないよ。", "sad", "rain")] },
      { id:"nice-to-meet-you", en:"Nice to meet you.", ja:"はじめまして。", icon:"shake", answers:[answer("nice-to-meet-you-too", "Nice to meet you, too.", "こちらこそ、はじめまして。", "smile", "shake")] }
    ],
    "1-2":[
      { id:"thank-you", en:"Thank you.", ja:"ありがとう。", icon:"gift", answers:[answer("youre-welcome", "You're welcome.", "どういたしまして。", "smile", "gift")] },
      { id:"goodbye", en:"Goodbye!", ja:"さようなら！", icon:"house", answers:[
        answer("bye", "Bye!", "バイバイ！", "happy", "wave"),
        answer("see-you", "See you!", "またね！", "smile", "house")] },
      { id:"see-you-tomorrow", en:"See you tomorrow!", ja:"また あしたね！", icon:"moon", answers:[answer("see-you-tomorrow", "See you tomorrow!", "また あしたね！", "smile", "sun")] },
      { id:"have-a-nice-day", en:"Have a nice day!", ja:"よい いちにちを！", icon:"rainbow", answers:[answer("you-too", "You too!", "あなたもね！", "happy", "rainbow")] }
    ]
  };
  let lesson = lessons["1-1"]; // 今のレッスン。start() で選ぶ
  const guides = {
    "n-choose":"自分の気持ちに合った答えを選ぼう！", "n-all":"ほかの答え方も、言ってみよう！",
    "n-talk":"最後は、先生と英語でお話ししよう！", "n-more":"ほかにも、こんな言い方があるよ。",
    "n-answer":"こたえてみよう！"
  };
  const praises = [["good-job", "Good job!", "よくできました！"], ["great", "Great!", "すばらしい！"], ["you-did-it", "You did it!", "やったね！"], ["nice-work", "Nice work!", "がんばったね！"]];

  /* ---- 間の長さ（ミリ秒）と回数 ---- */
  const waits = {
    ask:800, card:800,
    pick:500,    // カードを押してから、男の子の声まで
    echo:2000,   // 英語を聞いた子どもが、すぐ声に出せる間。次の日本語と重ねない
    wait:2500,   // まねする時間
    repeat:300,  // まねした後
    think:4000,  // 「おはなし」で答える時間
    breath:1000  // 「おはなし」でまねした後。まねする時間と合わせて3.5秒にする
  };
  const repeats = 3;
  // 「おはなし」で自分が答える番の合図（Kimi決定、2026-12-31）。最初の2問は「こたえてみよう！」の声の後に鳴らし、合図の意味を覚えてもらう。後の問いは合図だけ。
  // 「自分で考えて話す」の合図なので、まねする番には鳴らさない。
  const chime = "talk/your-turn", spokenCues = 2;
  const wakeMs = 1200;                          // 端末の音声出力が起きるまで、最初の声を待たせる
  const auto = { home:5000, choose:10000, done:10000 }; // 押されなくても進むまでの時間
  const voiceMs = 1400;                         // ゲージの計算に使う、声1つのおよその長さ
  // 子どもは日本語やほめ言葉もすぐまねする。言い終わるまで次の声を待つため、直前の声と同じ長さに、まね始めるまでの0.7秒を足す（Kimi決定、2026-12-31）。
  const mimicMs = 700, longestVoiceMs = 3000;

  // 子どもの番の口は、お手本の声の前後に0.5秒ずつ閉じる（Kimi決定、2026-12-31）。まねした後は次の声まで0.3秒空くので、番の終わりは0.2秒だけ閉じる。
  // 音声の終わりには声の余韻があるので、お手本の口は0.2秒早く閉じ、その分、子どもの番の口も早く動かす（early）。
  const mouthRest = { before:500, after:200, answer:500, early:200 };

  /* ---- 音と場面の並び ---- */
  // kind：teacher＝先生の英語、boy＝男の子の英語、teacher-ja／boy-ja＝日本語、child＝子どもの番、gap＝間。on は光らせる場所。
  const teacher = (q, on, more) => ({ kind:"teacher", clip:"english/" + q.id, text:q.en, on, ...more });
  const teacherJa = (q, on) => ({ kind:"teacher-ja", clip:"talk/" + q.id, japanese:q.ja, on });
  const guide = (id, on, more) => ({ kind:"teacher-ja", clip:"talk/" + id, japanese:guides[id], on, ...more });
  const boy = (a, on, more) => ({ kind:"boy", clip:"english/" + a.id + "-boy", text:a.en, on, ...more });
  const boyJa = (a, on, more) => ({ kind:"boy-ja", clip:"talk/" + a.id + "-boy", japanese:a.ja, on, ...more });
  const gap = (key, on, more) => ({ kind:"gap", ms:waits[key], on, ...more });
  // ms はゲージの計算に使うおよその長さ。実際の長さは、直前の声を鳴らした時間で決まる。
  const mimic = (on, more) => ({ kind:"gap", mimic:true, ms:voiceMs + mimicMs, on, ...more });
  // 子どもの番は2種類。まねする番は黄色の「まねしてみよう！」、自分で考えて答える番は水色の「きみの ばん！」とピコン。文字を読めなくても分かるようにする（Kimi決定、2026-12-31）。
  const child = (on, more) => ({ kind:"child", ms:waits.wait, label:"まねしてみよう！", on, ...more });
  const answerTurn = (on, more) => ({ ...child(on, more), ms:waits.think, label:"きみの ばん！", chime });
  // 英語の後は、いつも子どもが声に出す番。日本語は先に1回だけ聞かせる（Kimi決定、2026-12-30）。
  const practice = (a, on) => [boyJa(a, on), mimic(on),
    Array.from({ length:repeats }, () => [boy(a, on), child(on), gap("repeat", on)])];
  // 答えがいくつもあるときの、カードの並び。選んだ答えが先。
  const order = (q, picked) => [picked, ...q.answers.keys()].filter((x, i, list) => list.indexOf(x) === i);
  // 「おはなし」の1つ分。stage：blank＝案内中、teacher＝先生だけ、ask＝答える番、said＝男の子が答えた後、all＝ほかの答えも並べる。
  // 先生が言い終えてから0.8秒は先生だけを見せ、男の子の吹き出しと答える番を同時に出す（Kimi決定、2026-12-30）。
  // 声で知らせる問いでは、先生の英語をまねしても重ならないだけ待ってから、吹き出しと声を出す。
  // 正しい発音を聞いた後に、もう一度まねする（Kimi決定、2026-12-29）。
  function conversation(q, i, picked) {
    const a = q.answers[picked];
    const cue = i < spokenCues ? [mimic(i, { stage:"teacher" }), guide("n-answer", i, { stage:"ask", light:"a" }), gap("repeat", i, { stage:"ask" })] : gap("ask", i, { stage:"teacher" });
    const own = [teacher(q, i, { stage:"teacher" }), cue, answerTurn(i, { stage:"ask" }), boy(a, i, { stage:"said", card:picked }),
      child(i, { stage:"said", card:picked })];
    if (q.answers.length === 1) return [own, gap("breath", i, { stage:"said" })];
    return [own, gap("card", i, { stage:"said" }), guide("n-more", i, { stage:"said" }),
      order(q, picked).slice(1).map((card, at) => {
        const more = { stage:"all", card };
        // ほかの答えも、1つずつまねする番を出す。出さないと、ただ聞くだけになる（Kimi決定、2026-12-31）。
        return [at ? [] : gap("card", i, { stage:"all" }), boyJa(q.answers[card], i, more), mimic(i, more), boy(q.answers[card], i, more),
          child(i, more), gap(at ? "breath" : "card", i, { stage:"all" })];
      })];
  }
  function build(screen, index = 0, picks = [], praise = praises[0]) {
    const q = lesson[index], picked = picks[index] || 0;
    const steps = {
      home:() => [],
      choose:() => [teacherJa(q, "q"), mimic(), teacher(q, "q"), gap("echo"), q.answers.length > 1 ? guide("n-choose") : []],
      answer:() => [q.answers.length > 1 ? gap("pick") : [], practice(q.answers[picked], picked),
        q.answers.length > 1 ? [gap("card"), guide("n-all"), order(q, picked).slice(1).map(i => [gap("card"), practice(q.answers[i], i)])].flat(9).map(step => ({ ...step, others:true })) : [],
        gap("card")],
      talk:() => [guide("n-talk"), gap("card", 0, { stage:"blank" }), lesson.map((item, i) => conversation(item, i, picks[i] || 0))],
      done:() => [{ kind:"teacher", clip:"english/" + praise[0], text:praise[1] }, mimic(), { kind:"teacher-ja", clip:"talk/" + praise[0], japanese:praise[2] }]
    }[screen]();
    return steps.flat(9);
  }
  const length = steps => steps.reduce((sum, step) => sum + (step.clip ? voiceMs : step.ms), 0);

  /* ---- 進行 ---- */
  let run = null, timer = 0, autoTimer = 0, mouthTimer = 0, wakeLock = null, lastPraise = null, lastFriend = null;
  function silence() {
    window.clearTimeout(timer);
    window.clearTimeout(autoTimer);
    window.clearTimeout(mouthTimer);
    timer = autoTimer = mouthTimer = 0;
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
  const other = (list, last) => {
    const rest = list.filter(item => item !== last), from = rest.length ? rest : list;
    return from[Math.floor(Math.random() * from.length)];
  };
  // at から順に進める。止まった後は、同じ所からやり直す。
  function play() {
    const mine = run;
    if (mine.at >= mine.steps.length) { settle(); return; }
    const step = mine.steps[mine.at];
    mine.state = "playing";
    showButtons();
    const next = () => { if (run !== mine || mine.steps[mine.at] !== step) return; mine.at++; play(); };
    // 合図の音は待たずに、子どもの番のゲージと同時に始める。
    if (step.chime) { later(() => { show(step); window.MQEnglishVoice.speak("", { clip:step.chime }); later(next, step.ms); }, Math.max(0, mine.wakeAt - Date.now())); return; }
    if (!step.clip) { show(step); later(next, step.mimic ? mine.voice + mimicMs : step.ms); return; }
    let began = 0;
    later(() => {
      window.MQEnglishVoice.speak(step.text || step.japanese, {
        clip:step.clip, japanese:step.japanese,
        onstart(ms) { began = Date.now(); if (run === mine) show(step, ms); },
        onend() { mine.voice = began ? Math.min(Math.max(Date.now() - began, 0), longestVoiceMs) : voiceMs; next(); },
        // 音が出なかったときは、タップで鳴らし直す。同じ所でもう一度だめなら、止まらずに進む。
        onerror() {
          if (run !== mine) return;
          if (mine.failed === step) { mine.voice = voiceMs; show(step); later(next, voiceMs); return; }
          mine.failed = step;
          hold();
        }
      });
    }, Math.max(0, mine.wakeAt - Date.now()));
  }
  function enter(screen, { index = run.index, from } = {}) {
    silence();
    Object.assign(run, { screen, index, steps:build(screen, index, run.picks, run.praise), at:0 });
    if (from !== undefined) run.at = run.steps.findIndex(step => step.kind === "teacher" && step.on === from);
    render();
    if (screen !== "done") run.log?.mark();
    play();
    if (screen !== "choose") arm();
  }
  function pick(index, auto = false) {
    silence();
    run.log?.note({ problem:lesson[run.index].id.toUpperCase(), answer:lesson[run.index].answers[index].id.toUpperCase(), outcome:"p", auto });
    run.picks[run.index] = index;
    Object.assign(run, { screen:"answer", steps:build("answer", run.index, run.picks), at:0 });
    if (lesson[run.index].answers.length > 1) all(".et-answer")[index].classList.add("is-mine");
    show(null);
    play();
  }
  // 音の並びが終わったとき。
  function settle() {
    const { screen } = run;
    if (screen === "answer") { if (run.index < lesson.length - 1) enter("choose", { index:run.index + 1 }); else enter("talk"); return; }
    if (screen === "talk") { run.log?.note({ problem:"TALK", outcome:"p" }); enter("done"); return; }
    if (screen === "choose" && lesson[run.index].answers.length === 1) { pick(0); return; }
    show(null);
    run.state = "waiting";
    showButtons();
    if (screen === "choose") arm();
  }
  // 押されなくても進める。選ばなければ一番左の答え。残りの時間は画面に出さない。
  function arm() {
    window.clearTimeout(autoTimer);
    const { screen } = run, act = { home:startLesson, choose:() => pick(0, true), done:complete }[screen];
    if (!act || (screen === "choose" && run.state !== "waiting")) return;
    autoTimer = window.setTimeout(() => { autoTimer = 0; act(); }, auto[screen]);
  }
  const startLesson = () => enter("choose", { index:0 });
  // 1つ前へ戻る。まねしている途中なら、その問いかけの最初へ戻る。先へ進むボタンは置かない（Kimi決定）。
  function back() {
    const last = lesson.length - 1, on = run.steps[run.at]?.on;
    run.gauge = 0;
    if (run.screen === "done") enter("talk", { from:last });
    else if (run.screen === "talk" && on > 0) enter("talk", { from:on - 1 });
    else enter("choose", { index:run.screen === "talk" ? last : run.screen === "choose" ? Math.max(0, run.index - 1) : run.index });
  }
  // 確認用。Previewだけに出す。1つ先の問いかけや「ほかの答え」へ飛ばす。練習を飛ばすので、学習の記録は残さない。
  function skip() {
    const { screen, index, steps, at } = run;
    run.log = null;
    if (screen === "home") { startLesson(); return; }
    if (screen === "choose") { pick(0); return; }
    const next = steps.findIndex((step, i) => i > at && (step.kind === "teacher" || ["talk/n-all", "talk/n-more"].includes(step.clip)));
    if (next < 0) { if (screen === "talk") enter("done"); else if (index < lesson.length - 1) enter("choose", { index:index + 1 }); else enter("talk"); return; }
    silence();
    run.at = next;
    show(null);
    play();
  }
  function stopHere(state) {
    silence();
    if (run.state === "playing") { run.state = state; show(null); showButtons(); }
  }
  // 別のアプリに移ると音が止まる。戻ったときに「つづける」から再開する。
  function hold() { if (run?.screen) stopHere("held"); }
  function release() {
    if (!run || run.state === "paused") return;
    arm();
  }
  function goOn() { run.wakeAt = Date.now() + wakeMs; play(); arm(); }
  function pause() {
    if (!run) return;
    run.before = run.state;
    stopHere("paused");
    run.state = "paused";
    showButtons();
  }
  function resume() {
    if (run?.state !== "paused") return;
    run.state = run.before;
    if (run.state === "playing") goOn();
    else { showButtons(); arm(); }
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
  const icon = name => `<img src="./assets/ui/english-talk/${name}.svg" alt="">`;
  const portrait = a => `<div class="et-art">${face("boy", a.mood)}<b>${icon(a.icon)}</b></div>`;
  // 長い英語は字を小さくし、吹き出しの中に1行で収める。
  const long = text => "et-en" + (text.length > 15 ? " is-long" : "");
  const body = (name, html) => { get("english-talk-body").innerHTML = `<div class="et-card et-is-${name}">${html}</div>`; };
  function render() {
    const { screen, index } = run, q = lesson[index];
    run.duel = "";
    if (screen === "home") {
      body("home", `<h1>えいごで おはなし</h1><div class="et-duo">${face("teacher", "happy")}${face("boy", "happy")}</div><button id="english-talk-start" type="button"><span>${run.title}</span>${lesson.map(item => icon(item.icon)).join("")}</button>${run.canJump ? `<button id="english-talk-jump" type="button">おはなしから始める</button>` : ""}`);
      get("english-talk-start").addEventListener("click", startLesson);
      // 確認用。Previewだけに出す。練習をしていないので、学習の記録は残さない。
      if (run.canJump) get("english-talk-jump").addEventListener("click", () => { run.log = null; enter("talk"); });
    } else if (screen === "choose") {
      body("choose", `<div class="et-asker">${face("teacher", "smile")}</div><div class="et-bubble et-side" data-on="q"><div class="${long(q.en)}">${q.en}</div><div class="et-ja">${q.ja}</div></div><div class="et-row" id="english-talk-row">${q.answers.map((a, i) => `<button class="et-answer" type="button" data-on="${i}">${portrait(a)}<span class="et-en">${a.en}</span><span class="et-ja">${a.ja}</span></button>`).join("")}</div>`);
      // カードは、答えを選ぶときだけ反応する。ほかのときは押しても何も起きない。先生の案内の途中で押したら、案内を切って進む。
      all(".et-answer").forEach((button, i) => button.addEventListener("click", () => { if (canPick()) pick(i); }));
    } else if (screen === "talk") body("talk", `<div id="english-talk-duel"></div>`);
    else {
      body("done", `<h1><span class="et-en">${run.praise[1]}</span><span>${run.praise[2]}</span></h1><div class="et-cheer" id="english-talk-cheer"><u></u><img src="${run.friend.src}" alt="">${Array.from({ length:6 }, (_, i) => `<i style="--angle:${i * 36 - 180}deg"></i>`).join("")}</div><div class="et-list">${lesson.map((item, i) => { const a = item.answers[run.picks[i] || 0]; return `<div>${icon(a.icon)}<span><span class="et-en">${item.en}</span><span class="et-en">${a.en}</span></span></div>`; }).join("")}</div>${Array.from({ length:26 }, (_, i) => `<span class="et-confetti" style="left:${(i * 41) % 100}%;background:${["#ff7a62", "#ffc21f", "#3f97e8", "#58c48a"][i % 4]};animation-duration:${3 + (i % 5) * .6}s;animation-delay:-${(i % 7) * .5}s"></span>`).join("")}`);
      get("english-talk-cheer").style.setProperty("--foot", run.friend.foot);
    }
    show(null);
  }
  // 先に話す先生だけを見せ、英語を言い終えたら、答えのカードを出す（Kimi決定、2026-12-30）。
  const asked = () => run.at > run.steps.findIndex(step => step.kind === "teacher");
  const canPick = () => run?.screen === "choose" && lesson[run.index].answers.length > 1 && ["playing", "waiting"].includes(run.state) && asked();
  // 「おはなし」の絵。吹き出しは、話す順に出す。先生の案内中（blank）はどちらも出さず、先生の番（teacher）は先生だけ。
  function drawDuel(i, stage) {
    const key = i + stage;
    if (run.duel === key) return;
    const q = lesson[i], picked = run.picks[i] || 0, a = q.answers[picked], blank = stage === "blank", quiet = blank || stage === "teacher";
    run.duel = key;
    const cards = q.answers.length > 1 && (stage === "said" || stage === "all") ? order(q, picked).slice(0, stage === "all" ? undefined : 1) : [];
    const card = (n, place) => { const x = q.answers[n]; return `<div class="et-option ${stage === "all" && !place ? "is-still" : ""}" data-card="${n}">${portrait(x)}<span><span class="et-en">${x.en}</span><span class="et-ja">${x.ja}</span></span></div>`; };
    get("english-talk-duel").innerHTML = (blank ? "" : `<div class="et-bubble et-down et-left ${stage === "teacher" ? "is-new" : ""}" data-on="q"><div class="${long(q.en)}">${q.en}</div><div class="et-ja">${q.ja}</div></div>`)
      + (quiet || cards.length ? "" : `<div class="et-bubble et-down et-right is-new" data-on="a">${stage === "said" ? `<div class="${long(a.en)}">${a.en}</div>` : `<div class="et-question">${guides["n-answer"]}</div>`}<div class="et-ja">${a.ja}</div></div>`)
      + `<div class="et-who et-left">${face("teacher", "smile")}</div>`
      + (stage === "all" ? "" : `<div class="et-who et-right">${face("boy", quiet ? "smile" : a.mood)}${quiet ? "" : `<b>${icon(a.icon)}</b>`}</div>`)
      + (cards.length ? `<div class="et-options">${cards.map(card).join("")}</div>` : "");
  }
  // 進みぐあいは、数字のないゲージで見せる。戻る矢印を押したときだけ短くなる。
  function showGauge() {
    if (run.screen === "home") return;
    const { screen, index, steps, at, picks } = run;
    const done = length(steps.slice(0, at)), talk = length(build("talk", 0, picks));
    const parts = lesson.map((_, i) => [length(build("choose", i)), length(build("answer", i, picks))]);
    const sum = list => list.flat().reduce((a, b) => a + b, 0), total = sum(parts) + talk;
    const now = screen === "done" ? total : screen === "talk" ? total - talk + done : sum(parts.slice(0, index)) + (screen === "answer" ? parts[index][0] : 0) + done;
    run.gauge = Math.max(run.gauge, now / total);
    get("english-talk-track-fill").style.width = Math.round(run.gauge * 100) + "%";
    get("english-talk-track").setAttribute("aria-valuenow", Math.round(run.gauge * 100));
  }
  function showButtons() {
    const { screen, state } = run, held = state === "held";
    get("english-talk-track").hidden = screen === "home";
    get("english-talk-quit").hidden = screen === "done";
    get("english-talk-back").hidden = screen === "home" || (screen === "choose" && !run.index);
    get("english-talk-skip").hidden = !run.canJump || screen === "done";
    get("english-talk-action").hidden = !held && screen !== "done";
    get("english-talk-action").textContent = held && screen !== "done" ? "つづける" : "おわる";
    get("english-talk-action").classList.toggle("is-low", screen !== "done");
  }
  // 今の音に合わせて、光る場所・口・子どもの番の表示を変える。null はどこも光らせない。
  // ms は、鳴らし始めた声の長さ。分からないときは渡さない。
  function show(step, ms) {
    showGauge();
    const { screen } = run, kind = step?.kind, talk = screen === "talk";
    if (talk) {
      const now = step || run.steps[run.at];
      if (now) drawDuel(typeof now.on === "number" ? now.on : 0, typeof now.on === "number" ? now.stage || "ask" : "blank");
      all(".et-option").forEach(node => node.classList.toggle("is-lit", step?.card !== undefined && node.dataset.card === String(step.card)));
    }
    if (screen === "choose" || screen === "answer") {
      get("english-talk-row").classList.toggle("is-hidden", screen === "choose" && !asked());
      get("english-talk-row").classList.toggle("is-asking", canPick());
    }
    const on = talk ? step?.light || { teacher:"q", boy:"a", child:"a" }[kind] : step?.on;
    const practicing = screen === "answer" && typeof on === "number";
    all("[data-on]").forEach(node => {
      const hit = on !== undefined && node.dataset.on === String(on), isAnswer = node.classList.contains("et-answer");
      node.classList.toggle("is-lit", hit && (kind !== "gap" || isAnswer));
      if (isAnswer) node.classList.toggle("is-dim", practicing && !hit);
    });
    if (step?.others) all(".et-answer.is-mine").forEach(node => node.classList.add("is-spent"));
    window.clearTimeout(mouthTimer);
    all(".et-face").forEach(node => node.classList.remove("is-talking"));
    if (kind === "teacher" || kind === "teacher-ja") all(".et-teacher").forEach(node => node.classList.add("is-talking"));
    // 子どもの番も、男の子の口を動かす。止まっていると、子どもも黙ってしまうため（Kimi決定、2026-12-31）。
    if (["boy", "boy-ja", "child"].includes(kind)) {
      const place = talk ? all(".et-who.et-right")[0] || all(".et-option.is-lit")[0] : all(".et-answer")[step.on];
      const mouth = place?.querySelector(".et-boy")?.classList;
      if (kind !== "child") {
        mouth?.add("is-talking");
        run.closedEarly = kind === "boy" && ms > mouthRest.early ? mouthRest.early : 0;
        if (run.closedEarly) mouthTimer = window.setTimeout(() => mouth?.remove("is-talking"), ms - mouthRest.early);
      } else {
        // 答える番の前は、お手本が話していないので早めない。
        const before = mouthRest.before - (step.chime ? 0 : run.closedEarly), after = step.chime ? mouthRest.answer : mouthRest.after;
        mouthTimer = window.setTimeout(() => {
          mouth?.add("is-talking");
          mouthTimer = window.setTimeout(() => mouth?.remove("is-talking"), step.ms - before - after);
        }, before);
      }
    }
    const cue = get("english-talk-cue"), turn = kind === "child";
    cue.hidden = !turn;
    if (turn) {
      cue.classList.toggle("is-answer", Boolean(step.chime));
      get("english-talk-cue-label").textContent = step.label;
      get("english-talk-cue-fill").animate?.([{ transform:"scaleX(1)" }, { transform:"scaleX(0)" }], { duration:step.ms, fill:"forwards" });
    }
  }

  /* ---- 準備 ---- */
  // 絵の足もとの位置（0〜1）。絵ごとに下の余白が違うので、影をぴったり付けるために調べる。
  function footOf(image) {
    try {
      const size = 160, canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const context = canvas.getContext("2d", { willReadFrequently:true });
      context.drawImage(image, 0, 0, size, size);
      const { data } = context.getImageData(0, 0, size, size);
      for (let i = data.length - 1; i > 0; i -= 4) if (data[i] > 60) return (Math.floor(i / 4 / size) + 1) / size;
    } catch (error) { console.warn("Could not measure the artwork", error); }
    return .93;
  }
  async function prepareArtwork(friend) {
    const image = new Image(), icons = [...new Set(lesson.flatMap(q => [q.icon, ...q.answers.map(a => a.icon)]))];
    image.src = friend.src;
    const words = lesson.flatMap(q => [q.en, ...q.answers.map(a => a.en)]).concat(praises.map(p => p[1]));
    await Promise.all([
      image.decode().then(() => { friend.foot = footOf(image); }).catch(() => {}),
      ...icons.map(name => { const small = new Image(); small.src = `./assets/ui/english-talk/${name}.svg`; return small.decode().catch(() => {}); }),
      window.MQPhonicsWords.prepareReadingFonts(words.map(word => ({ word })))
    ]);
  }
  // lessonId：教材の名前、title：はじめの画面のボタンに出す名前。friends：最後に応援する絵の候補。show(id) は画面の切り替え。背景と絵がそろうまで、begin() を待つ。
  function start({ lessonId, title, friends, show:showScreen, onComplete, onQuit, onQuitRequest, log = null, canJump = false }) {
    silence();
    lesson = lessons[lessonId];
    lastPraise = other(praises, lastPraise);
    lastFriend = other(friends, lastFriend);
    run = { show:showScreen, onComplete, onQuit, onQuitRequest, log, canJump, title, praise:lastPraise, friend:{ src:lastFriend, foot:.93 },
      screen:"", state:"", steps:[], at:0, index:0, picks:[], gauge:0, duel:"", closedEarly:0, voice:voiceMs, wakeAt:Date.now() + wakeMs };
    const clips = [...lesson.flatMap((_, i) => [...build("choose", i), ...build("answer", i)]), ...build("talk"), ...build("done", 0, [], lastPraise)];
    window.MQEnglishVoice.keepOpen(true);
    window.MQEnglishVoice.prepare(new Set(clips.flatMap(step => [step.clip, step.chime].filter(Boolean))), { clip:true });
    return prepareArtwork(run.friend);
  }
  function begin() {
    if (!run || run.screen) return;
    keepAwake(true);
    get("english-talk-track-fill").style.width = "0";
    run.show("english-talk-screen");
    enter("home");
  }

  const screen = document.createElement("section");
  screen.id = "english-talk-screen";
  screen.className = "screen phonics-intro-screen phonics-words-screen";
  screen.setAttribute("aria-label", "えいごで おはなし");
  screen.innerHTML = `<div class="phonics-words-stage">
    <img id="english-talk-background" class="phonics-words-background" alt="">
    <div id="english-talk-body"></div>
    <div id="english-talk-cue" hidden><u id="english-talk-cue-fill"></u>${speaking}<span id="english-talk-cue-label"></span></div>
    <div id="english-talk-track" class="lesson-track" role="progressbar" aria-label="進みぐあい" aria-valuemin="0" aria-valuemax="100" hidden><b id="english-talk-track-fill"></b></div>
    <button id="english-talk-back" class="lesson-back" type="button" aria-label="まえに もどる" hidden>${backArrow}</button>
    <button id="english-talk-skip" class="lesson-skip" type="button" aria-label="つぎへ すすむ（確認用）" hidden>${backArrow}</button>
    <button id="english-talk-quit" class="lesson-close collection-close-icon" type="button" aria-label="やめる"><span aria-hidden="true"></span></button>
    <button id="english-talk-action" class="phonics-youtube-end" type="button" hidden></button>
  </div>`;
  get("app").append(screen);
  for (const [id, move] of [["english-talk-back", back], ["english-talk-skip", skip]]) get(id).addEventListener("click", () => {
    if (!run || run.state === "paused") return;
    run.wakeAt = Math.max(run.wakeAt, run.state === "held" ? Date.now() + wakeMs : 0);
    move();
  });
  get("english-talk-quit").addEventListener("click", () => { if (run) (run.onQuitRequest || quit)(); });
  get("english-talk-action").addEventListener("click", () => { if (run?.screen === "done") complete(); else if (run?.state === "held") goOn(); });
  window.addEventListener("blur", hold);
  window.addEventListener("focus", release);
  document.addEventListener("visibilitychange", () => { if (document.hidden) hold(); else release(); });
  window.MQEnglishTalk = Object.freeze({ start, begin, quit, pause, resume, build });
})();
