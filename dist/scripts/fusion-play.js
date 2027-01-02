// MQ-80: the fusion itself, from the finished crystal to the professor's last words.
// fusion-lab-scene.js opens it after the warp, inside its own stage, when all seven lights are on.
// The pictures are drawn by fusion-play-art.js, the sounds are made by fusion-play-sound.js.
(function (root) {
  "use strict";
  const art = root.MQFusionArt;
  const { T, LAND, RIM, HEX, IMG, cl, FU } = art;
  const R = (k, r) => `<ruby>${k}<rt>${r}</rt></ruby>`;
  const WARP = "#8d78ff"; // the colour at the end of the warp, as in fusion-lab-scene.js
  const FILES = "./assets/fusion_lab/";

  // This first round has one main robot and six partners (Kimi, 2027-01-01). The numbers are those of vehicle-master.js.
  const MAIN = "10";
  const PAIRS = {
    "02": { born: "ファイヤードーザー", effects: ["slash", "pillar", "burst"] },
    "06": { born: "ダストドーザー", effects: ["ccharge", "cblast"], weapon: true },
    "08": { born: "クレーンドーザー", effects: ["comet", "gburst"], weapon: true },
    16: { born: "フォーミュラドーザー", effects: ["vslash", "vburst"], weapon: true },
    19: { born: "ヘリコドーザー", effects: ["rbeam", "rburst"] },
    20: { born: "ジェットドーザー", effects: ["nswirl", "nburst"], weapon: true },
  };
  const SUBS = Object.keys(PAIRS).sort();
  // Where the robot with its weapon starts and ends in its picture, so that both sides of the slot keep the same room.
  const SPAN = { 10: [19, 661], "02": [16, 612], "06": [160, 641], "08": [149, 642], 16: [58, 614], 19: [73, 646], 20: [71, 623] };
  const seat = (i) => {
    const [a, b] = SPAN[i],
      w = Math.min(134, (94 * 800) / (b - a));
    return `width:${w.toFixed(1)}%;left:${(50 - (w * (a + b)) / 1600).toFixed(1)}%;top:${(91 - w * 0.958 * 0.7356).toFixed(1)}%`;
  };

  // Vehicles that take a rest, and new ones, are not in this round's list.
  // The ones to choose from come first, the others follow in the order of the garage.
  const rows = () => {
    const { vehicles, displayOrder } = root.MQVehicleMaster;
    const listed = displayOrder.filter((i) => i < 20).map((i) => vehicles[i].number);
    return [MAIN, ...SUBS, ...listed.filter((i) => i !== MAIN && !PAIRS[i])];
  };
  // The pictures, by the names fusion-play-art.js draws them with: those every fusion needs, and those of one pair.
  const basicPictures = (row) => ({
    room: "room",
    light: "room_light",
    professor: "professor",
    c0: "crystal_0",
    c7: "crystal_7",
    ...Object.fromEntries(row.map((i) => ["t" + i, "robots/card_" + i])),
    ...Object.fromEntries([MAIN, ...SUBS].map((i) => ["k" + i, "robots/equipped_" + i])),
  });
  const pairPictures = (id) => ({
    ["f" + id]: "robots/finish_" + id,
    ["e" + id]: "robots/eyes_" + id,
    ["s" + id]: "robots/robot_" + id,
    ["p" + id]: "robots/parts_" + id,
    ["h" + id]: "robots/face_" + id,
    ...(PAIRS[id].weapon ? { ["w" + id]: "robots/weapon_" + id } : {}),
    ...Object.fromEntries(PAIRS[id].effects.map((name) => ["x" + name, "robots/effect_" + name])),
  });

  const GT = R("合体", "がったい"),
    ERA = R("選", "えら"),
    TSUGI = R("次", "つぎ"),
    DAYS = R("5日", "いつか");
  const HEAD = [
    ["メイン", R("本体", "ほんたい")],
    ["サブ", R("武器", "ぶき") + "・パーツ"],
  ];
  const WORDS = {
    loading: "よみこんでいるよ…",
    failed: "うまく よみこめなかったよ",
    again: "もういちど",
    done: () => `おおっ！ ${R("7色", "なないろ")}の <b>クリスタル</b>が かんせいしたな！<br>${DAYS} つづけて、よく がんばったのう！`,
    rule: `まずは ${R("本体", "ほんたい")}となる <b>メイン</b>。<br>${TSUGI}に ${R("武器", "ぶき")}や パーツとなる <b>サブ</b>の<br>スーパーロボットを ${ERA}ぶのじゃ！`,
    next: TSUGI + "へ",
    choose: ERA + "ぶ",
    pick: [`${HEAD[0][1]}となる <b>メイン</b>を ${ERA}ぼう！`, `${HEAD[1][1]}となる <b>サブ</b>を ${ERA}ぼう！`],
    hint: [R("今回", "こんかい") + "は ブルドーザーだよ", `<b>${R("6台", "ろくだい")}</b>の ${R("中", "なか")}から ${ERA}べるよ`],
    notYet: `${TSUGI}の ${GT}から ${ERA}べるよ`,
    taken: `メインに ${ERA}んだよ`,
    empty: `<span>${ERA}んでね</span>`,
    sure: `この <span class="n2">2</span>${R("体", "たい")}で ${GT}するよ！`,
    start: GT + R("開始", "かいし") + "！",
    change: ERA + "びなおす",
    move: R("必殺技", "ひっさつわざ") + "！",
    replay: "もう" + R("一度", "いちど"),
    born: (robot, name) => `すごい ${R("必殺技", "ひっさつわざ")}じゃ！<br>${name ? name + "だけの " : ""}<b>${robot}</b>の<br>たんじょうじゃ！`,
    clear: `クリスタルは とうめいに もどったぞ。<br>また <b>${DAYS} つづけて</b> クエストを たっせいすると、<br>${TSUGI}の ${GT}が できるのじゃ！`,
    gift: `これは <b>${GT}メモライザー</b>という タブレットじゃ！<br>${GT}した ロボットが ${R("記録", "きろく")}されるぞ。`,
    gift2: `ボタンを おせば、いつでも<br>もう${R("一度", "いちど")} <b>${GT}</b>させて よびだせるのじゃ！`,
    look: R("見", "み") + "る",
    call: "よびだす！",
    home: R("戻", "もど") + "る",
    bye: (name) => `きょうは <b>だいせいこう</b>じゃ！<br>${name ? name + "、" : ""}ほんとうに よく やったのう！`,
  };

  const STARS = `<b class="st" style="left:12%;top:22%"></b><b class="st" style="left:74%;top:60%;animation-delay:.8s"></b><b class="st" style="left:70%;top:8%;animation-delay:1.2s"></b><b class="st" style="left:0;top:66%;animation-delay:.4s"></b>`;
  // The stand of light under the new robot.
  const STAND = `<div id="bot" hidden><i class="ra"></i><i class="ha"></i><svg class="pe" viewBox="0 0 1000 1000" aria-hidden="true"><defs><linearGradient id="pA" x2="0" y2="1"><stop offset="0" stop-color="var(--r)" stop-opacity="0"/><stop offset="1" stop-color="var(--r)" stop-opacity=".4"/></linearGradient><linearGradient id="pB" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".85"/><stop offset="1" stop-color="var(--r)" stop-opacity="0"/></linearGradient><radialGradient id="pC"><stop offset="0" stop-color="#fff3c4"/><stop offset=".45" stop-color="var(--r)"/><stop offset="1" stop-color="#120a3a"/></radialGradient><linearGradient id="pD"><stop offset="0" stop-color="#4a2a00"/><stop offset=".25" stop-color="#ffc23a"/><stop offset=".5" stop-color="#fff6d0"/><stop offset=".75" stop-color="#ffc23a"/><stop offset="1" stop-color="#4a2a00"/></linearGradient></defs><path class="pk" d="M150 970 L850 970 L640 1240 L360 1240Z" fill="url(#pB)"/><path class="pw" d="M-55 874 L-55 330 L1055 330 L1055 874 A555 136 0 0 1 -55 874Z" fill="url(#pA)"/><path d="M-55 874 v40 a555 136 0 0 0 1110 0 v-40Z" fill="url(#pD)"/><path d="M-55 896 a555 136 0 0 0 1110 0" fill="none" stroke="var(--r)" stroke-width="9"/><ellipse cx="500" cy="874" rx="555" ry="136" fill="#120a3a"/><ellipse cx="500" cy="874" rx="535" ry="128" fill="url(#pC)" opacity=".85"/><polygon points="945,874 722,980 278,980 55,874 277,768 722,768" fill="none" stroke="#fff3c4" stroke-width="7"/><polygon points="810,874 655,947 345,947 190,874 345,801 655,801" fill="none" stroke="#fff" stroke-width="5" opacity=".7"/><ellipse cx="500" cy="874" rx="555" ry="136" fill="none" stroke="#ffe08a" stroke-width="9"/><ellipse class="pr" cx="500" cy="874" rx="555" ry="136" pathLength="100" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" stroke-dasharray="9 24.33"/><ellipse cx="500" cy="890" rx="450" ry="88" fill="#05021a" opacity=".5"/></svg><img alt=""><i class="gl"></i><div class="sp"><b style="left:2%;animation-delay:-0s;animation-duration:2.2s"></b><b style="left:13%;animation-delay:-1.3s;animation-duration:2.6s"></b><b style="left:26%;animation-delay:-0.6s;animation-duration:1.9s"></b><b style="left:41%;animation-delay:-1.7s;animation-duration:2.4s"></b><b style="left:58%;animation-delay:-0.3s;animation-duration:2.1s"></b><b style="left:72%;animation-delay:-1.1s;animation-duration:2.7s"></b><b style="left:86%;animation-delay:-0.8s;animation-duration:2s"></b><b style="left:97%;animation-delay:-1.9s;animation-duration:2.5s"></b></div></div>`;
  const MARKUP = `<div id="s"><canvas id="v" width="1200" height="900" hidden></canvas><canvas id="tv" width="1200" height="900"></canvas>
<div id="lab" hidden><div id="core"></div><div id="rm"></div><div id="door"><i id="dl"></i><i id="dR"></i></div><div id="rays"></div><div class="rb" id="rl"><img alt=""></div><div class="rb" id="rr"><img alt=""></div><canvas id="lv" width="1200" height="900"></canvas><div id="halo"></div><div id="gem"><div id="gf"><img class="on" src="${FILES}crystal_7.webp" alt=""><img src="${FILES}crystal_0.webp" alt=""><i></i></div>@STARS</div>@STAND</div>
<div id="top" hidden></div>
<div id="pk" hidden><p id="pt"></p><div id="sl0"></div><div id="md"><p id="nx" aria-live="polite"></p><button class="ar" id="up" aria-label="うえへ"><span>▲</span></button><div id="gr"></div><button class="ar" id="dn" aria-label="したへ"><span>▼</span></button></div><div id="sl1"></div></div>
<div id="tb" hidden><div class="fr"><i class="c1"></i><i class="c2"></i><div class="sc"><div class="hx"></div><div id="tr"></div><div class="ln"></div></div></div><div class="nv"><button class="ta" id="tl" hidden aria-label="前のロボット"><span aria-hidden="true"></span></button><button class="ta" id="tn" hidden aria-label="次のロボット"><span aria-hidden="true"></span></button><div id="dt" hidden aria-label="ロボットの一覧"></div></div><button id="tx"></button><button id="ti" aria-label="合体メモライザーを ひらく"></button></div><button id="bk" hidden aria-label="もどる"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19h8a5.5 5.5 0 0 0 0-11H4.5M9 3.5 4.5 8 9 12.5"/></svg></button><div id="tg" hidden></div><div id="ld" hidden></div><div id="nm" hidden></div><div id="dr" hidden><div><img src="${FILES}professor.webp" alt="ロボット博士"></div></div><button id="say" hidden></button><button id="ok" hidden></button>
<button id="go" hidden></button><button id="go2" hidden></button><div id="fl"></div></div>`;

  // Two beams of light carry the robots along the pipes into the machine.
  const PIPE = [
      [1037, 330],
      [1031, 253],
      [1031, 231],
      [1032, 210],
      [1028, 192],
      [1012, 174],
      [992, 163],
      [968, 160],
      [943, 163],
      [915, 174],
      [895, 191],
      [874, 212],
      [847, 236],
      [822, 261],
      [798, 286],
      [772, 313],
    ],
    SEG = PIPE.slice(1).map((p, i) => Math.hypot(p[0] - PIPE[i][0], p[1] - PIPE[i][1])),
    LENGTH = SEG.reduce((a, b) => a + b);
  const along = (u) => {
    let d = cl(u) * LENGTH,
      i = 0;
    while (i < SEG.length - 1 && d > SEG[i]) d -= SEG[i++];
    const q = d / SEG[i],
      a = PIPE[i],
      b = PIPE[i + 1];
    return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];
  };

  class Stop extends Error {}

  // options: styles, letters(text, ms), audio(), playerName, onControls(shown), onMusic(playing), onFused({ main, sub }), records(),
  // and on a visit without a finished crystal: tablet { onView("small" | "open" | "movie"), timeIsUp() }
  function mount(parent, options) {
    const host = document.createElement("div"),
      view = host.attachShadow({ mode: "open" });
    host.id = "fusion-play";
    view.innerHTML = `<style>${options.styles}</style>${MARKUP.replace("@STARS", STARS).replace("@STAND", STAND)}`;
    parent.append(host);
    if (options.tablet) {
      view.getElementById("s").className = "over";
      host.style.pointerEvents = "none"; // The lab below stays usable.
    } else view.getElementById("fl").style.cssText = `background:${WARP};opacity:1`;
    const $ = (id) => view.getElementById(id);
    const NAME = Object.fromEntries(root.MQVehicleMaster.vehicles.map((v) => [v.number, v.nameJa]));
    const ROW = rows();
    const PLAYER = String(options.playerName || "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

    let run = 0,
      sub = SUBS[0],
      raf = 0,
      cur = -1,
      from = -1,
      kept = false, // the list stays as it is between the first and the second choice
      seen = LAND + 4, // the last moment drawn of the entrance: the special move goes on from there
      sounds = null,
      ended = false,
      given = false,
      finish;
    const finished = new Promise((resolve) => (finish = resolve));

    // ---- Time. It stands still while the app is in the background, as the sounds do ----
    let off = 0,
      hid = document.hidden ? performance.now() : 0;
    const clock = () => (hid || performance.now()) - off;
    const onVisibility = () => {
      if (document.hidden) hid = hid || performance.now();
      else {
        if (hid) off += performance.now() - hid;
        hid = 0;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    const sleep = (s) =>
      new Promise((done) => {
        const e = clock() + s * 1000,
          f = () => {
            const d = e - clock();
            if (ended || (d <= 2 && !hid)) done();
            else setTimeout(f, hid ? 200 : Math.max(4, d));
          };
        f();
      });
    const alive = (n) => {
      if (n !== run) throw new Stop();
    };
    const wait = async (s, n) => {
      await sleep(s);
      alive(n);
    };
    const cue = (n, list) => list.forEach(([t, f]) => sleep(t).then(() => n === run && f()));

    // ---- Loading ----
    const load = (key, file) => {
      if (IMG[key]) return Promise.resolve();
      const image = new Image();
      image.src = FILES + file + ".webp";
      return image.decode().then(() => {
        if (!ended) IMG[key] = image;
      });
    };
    let basics = null;
    const pairs = {},
      voices = {};
    const base = () =>
      (basics ??= Promise.all([
        ...Object.entries(basicPictures(visiting ? [] : ROW)).map(([key, file]) => load(key, file)),
        options.letters(
          [
            ...Object.values(WORDS)
              .flat()
              .map((w) =>
                typeof w === "function"
                  ? w(
                      Object.values(PAIRS)
                        .map((p) => p.born)
                        .join(""),
                      PLAYER,
                    )
                  : w,
              ),
            ...ROW.map((i) => NAME[i]),
            "OK",
          ].join(""),
          3000,
        ),
      ]).catch((error) => {
        basics = null;
        throw error;
      }));
    const need = (id) =>
      (pairs[id] ??= Promise.all([...Object.entries(pairPictures(id)).map(([key, file]) => load(key, file))]).catch((error) => {
        delete pairs[id];
        throw error;
      }));
    // Without its voice the special move still has its words and its sounds.
    const voice = (id) =>
      (voices[id] ??= (async () => {
        const response = await fetch(`${FILES}robots/voice_${id}.mp3`);
        if (!response.ok) throw new Error("fusion voice " + response.status);
        return await options.audio().decodeAudioData(await response.arrayBuffer());
      })().catch((error) => {
        console.error("Fusion voice could not be loaded", error);
        delete voices[id];
        return null;
      }));

    // ---- Small tools ----
    const sound = () => {
      const ac = options.audio();
      if (ac.state !== "running") void ac.resume();
      if (!sounds) {
        const out = ac.createGain();
        // The mix has room above it for the loudest moment; this brings it level with the rest of the lab.
        out.gain.value = 2;
        out.connect(ac.mqOutput || ac.destination);
        sounds = Object.assign(root.MQFusionSound.create(ac, out), { out });
      }
      return sounds;
    };
    const C = (i, k, on) => $(i).classList.toggle(k, on),
      show = (...a) => a.forEach((i) => ($(i).hidden = false)),
      hide = (...a) => a.forEach((i) => ($(i).hidden = true));
    const button = (id, words) => {
      $(id).innerHTML = words;
      show(id);
    };
    const gem = (n) => {
      const [full, clear] = view.querySelectorAll("#gf img");
      full.classList.toggle("on", n > 0);
      clear.classList.toggle("on", !n);
      C("lab", "lit", n > 0);
      C("gem", "lit", n > 0);
      C("lab", "full", n > 0);
    };
    const tap = (n, elements) =>
      new Promise((resolve, reject) => {
        const end = (settle, value) => {
          clearInterval(watch);
          elements.forEach((e) => (e.onclick = null));
          settle(value);
        };
        elements.forEach((e, i) => {
          e.onclick = (event) => {
            event.stopPropagation();
            sound().pop();
            end(resolve, i);
          };
        });
        const watch = setInterval(() => n !== run && end(reject, new Stop()), 80);
      });
    const reset = () => {
      kept = false;
      view.querySelectorAll(".fly").forEach((e) => e.remove());
      cancelAnimationFrame(raf);
      hide("lab", "dr", "say", "ok", "pk", "v", "nm", "go", "go2", "top", "tg", "ld", "bot", "tb", "bk", "tl", "tn", "dt");
      ["nm", "go", "go2", "bot", "lab"].forEach((i) => ($(i).className = ""));
      ["rl", "rr", "bot", "fl"].forEach((i) => ($(i).style.cssText = ""));
      C("dr", "sm", false);
      $("say").className = "";
      $("lv").getContext("2d").clearRect(0, 0, 1200, 900);
      sound().newBus();
    };
    const flash = async (n, colour) => {
      const f = $("fl").style;
      f.background = colour;
      f.transition = "opacity .13s";
      f.opacity = 1;
      await wait(0.14, n);
    };
    const fadeIn = (colour, sec) => {
      const f = $("fl").style;
      f.cssText = `background:${colour};opacity:1`;
      void $("fl").offsetWidth;
      f.transition = `opacity ${sec}s`;
      f.opacity = 0;
    };
    let talking = 0;
    const speak = (words, way) => {
      const box = $("say");
      box.innerHTML = `<span>${words}</span>`;
      C("say", "end", true);
      C("say", "ask", true);
      hide("ok");
      show("dr", "say");
      // Lines break only where the words say so; a long name shrinks them a little instead.
      box.style.setProperty("--fit", 1);
      const style = getComputedStyle(box),
        space = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
        width = box.firstChild.offsetWidth;
      if (width > space) box.style.setProperty("--fit", (space / width) * 0.99);
      C("dr", "tk", true);
      clearTimeout(talking);
      talking = setTimeout(() => C("dr", "tk", false), 1300);
      for (let i = 0; i < 7; i++) sound().tone(230 + Math.random() * 190, 0.07, { at: i * 0.085, w: "square", v: 0.035 });
      const n = run;
      setTimeout(() => n === run && button("ok", way), 600);
    };
    const line = async (n, words, way) => {
      speak(words, way);
      await wait(0.65, n);
      await tap(n, [$("ok"), $("say")]);
    };
    // After "rest" seconds the picture hardly moves: draw it less often.
    const canvas = (n, draw, rest = Infinity) => {
      show("v");
      const c = $("v").getContext("2d"),
        t0 = clock();
      let last = -1;
      cancelAnimationFrame(raf);
      const f = () => {
        if (n !== run) return;
        const t = (clock() - t0) / 1000;
        if (t < rest || t - last > 0.05) {
          last = t;
          draw(c, t);
        }
        raf = requestAnimationFrame(f);
      };
      f();
    };
    const tech = () => art.TECH.find((q) => q.id === sub);
    const lab = () => {
      reset();
      if (!visiting) show("lab");
    };
    const professor = () => {
      C("dr", "sm", true);
      C("say", "sm", true);
    };
    const place = () => {
      $("rl").firstChild.src = `${FILES}robots/equipped_${MAIN}.webp`;
      $("rr").firstChild.src = `${FILES}robots/equipped_${sub}.webp`;
      C("lab", "pair", true);
      C("lab", "bots", true);
    };
    const robot = () => {
      const file = new URL(`${FILES}robots/robot_${sub}.webp`, document.baseURI).href,
        b = $("bot");
      b.style.setProperty("--r", RIM[sub]);
      b.style.setProperty("--m", `url(${file})`);
      b.querySelector("img").src = file;
    };
    // The last picture of the special move melts straight into the lab, with no flash between them.
    const melt = () => {
      const v = $("v"),
        x = document.createElement("canvas");
      x.width = v.width;
      x.height = v.height;
      x.getContext("2d").drawImage(v, 0, 0);
      x.className = "melt";
      $("s").append(x);
      x.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, easing: "ease-in-out", fill: "forwards" }).onfinish = () => x.remove();
    };

    // ---- The two robots turn into light from the feet up and run through the pipes into the machine ----
    const suck = (n) =>
      new Promise((resolve, reject) => {
        const v = $("lv").getContext("2d"),
          t0 = clock(),
          D = 1.9,
          END = 3.5,
          sparks = [],
          robots = [$("rl"), $("rr")],
          col = ["#ffc23a", RIM[sub]],
          stage = $("s").getBoundingClientRect(),
          k = 1200 / stage.width;
        const box = robots.map((e) => {
          const a = e.getBoundingClientRect();
          return { x: (a.left - stage.left) * k, y: (a.top - stage.top) * k, w: a.width * k, h: a.height * k };
        });
        const f = () => {
          if (n !== run) return reject(new Stop());
          const t = ((clock() - t0) / 1000) * 1.5,
            p = cl((t - 0.35) / D);
          v.globalCompositeOperation = "source-over";
          v.clearRect(0, 0, 1200, 900);
          v.globalCompositeOperation = "lighter";
          robots.forEach((e, s) => {
            const b = box[s],
              X = (x) => (s ? x : 1200 - x),
              cut = b.y + b.h * (0.97 - 0.94 * p),
              cx = b.x + b.w / 2;
            e.style.clipPath = `inset(-5% -5% ${3 + 94 * p}% -5%)`;
            if (p >= 1) e.style.opacity = 0;
            if (p > 0 && p < 1) {
              v.globalAlpha = 1;
              const w = b.w * 0.42,
                q = v.createRadialGradient(cx, cut, 4, cx, cut, w);
              q.addColorStop(0, "#fff");
              q.addColorStop(0.25, col[s]);
              q.addColorStop(1, col[s] + "00");
              v.save();
              v.translate(0, cut * 0.86);
              v.scale(1, 0.14);
              v.fillStyle = q;
              v.fillRect(cx - w, cut - w, w * 2, w * 2);
              v.restore();
              for (let i = 0; i < 7; i++)
                sparks.push({ s, x: cx + (Math.random() - 0.5) * b.w * 0.62, y: cut + Math.random() * 26, o: t, d: 0.45 + Math.random() * 0.35, r: 2 + Math.random() * 5, j: Math.random() });
            }
            const u0 = cl((t - D - 0.65) / 0.8),
              u1 = cl((t - 0.85) / 1.15);
            if (u1 > 0 && u0 < 1)
              for (const [w, a, c] of [
                [46, 0.28, col[s]],
                [24, 0.55, col[s]],
                [9, 1, "#fff"],
              ]) {
                v.globalAlpha = a;
                v.strokeStyle = c;
                v.lineWidth = w;
                v.lineCap = v.lineJoin = "round";
                v.beginPath();
                for (let i = 0; i <= 40; i++) {
                  const [x, y] = along(u0 + ((u1 - u0) * i) / 40);
                  v.lineTo(X(x), y);
                }
                v.stroke();
              }
          });
          for (let i = sparks.length; i--;) {
            const a = sparks[i],
              q = (t - a.o) / a.d;
            if (q >= 1) {
              sparks.splice(i, 1);
              continue;
            }
            const to = a.s ? 1035 : 165;
            v.globalAlpha = 1 - q * 0.4;
            v.fillStyle = a.j > 0.6 ? "#fff" : col[a.s];
            v.beginPath();
            v.ellipse(a.x + (to - a.x) * q * q * (0.6 + 0.4 * a.j), a.y + (325 - a.y) * q * q, a.r * (1 - q * 0.5), a.r * (1 + q * 2.6), 0, 0, 7);
            v.fill();
          }
          const power = cl((t - 1.9) / 1.4);
          if (power)
            for (const [w, a, c] of [
              [44, 0.3, col[0]],
              [20, 0.5, col[1]],
              [7, 1, "#fff"],
            ]) {
              v.globalAlpha = a * power;
              v.strokeStyle = c;
              v.lineWidth = w * power;
              v.lineJoin = "miter";
              v.beginPath();
              HEX.forEach(([x, y]) => v.lineTo(x, y));
              v.closePath();
              v.stroke();
            }
          v.globalAlpha = 1;
          C("lab", "shk", t > 2.5 && t < END);
          if (t < END) requestAnimationFrame(f);
          else {
            v.clearRect(0, 0, 1200, 900);
            resolve();
          }
        };
        f();
      });

    // ---- Choosing: the main robot's place on the left, the partner's on the right, every vehicle between them ----
    const slot = (k, i, now) => {
      const e = $("sl" + k);
      e.className = "slot " + (i ? "in" : now ? "now" : "");
      e.innerHTML = `<h3><b>${HEAD[k][0]}</b>${HEAD[k][1]}</h3><div class="pd">${
        i ? `<img src="${FILES}robots/equipped_${i}.webp" alt="" style="${seat(i)}">` : "<i>？</i>"
      }</div><p>${i ? NAME[i] : now ? WORDS.empty : ""}</p>`;
    };
    const fillList = () => {
      const g = $("gr"),
        roll = (way) => {
          sound().pop();
          g.scrollTo({ top: g.scrollTop + way * g.clientHeight * 0.64, behavior: "smooth" });
        },
        arrows = () => {
          $("dn").disabled = g.scrollTop + g.clientHeight > g.scrollHeight - 8;
          $("up").disabled = g.scrollTop < 8;
        };
      g.innerHTML = ROW.map((i) => `<button class="cd" data-i="${i}"><img src="${FILES}robots/card_${i}.webp" alt=""><span>${NAME[i]}</span></button>`).join("");
      g.onscroll = arrows;
      g.scrollTop = 0;
      arrows();
      $("dn").onclick = () => roll(1);
      $("up").onclick = () => roll(-1);
    };
    const choose = async (n, step) => {
      const ids = step ? SUBS : [MAIN];
      if (!step || !kept) {
        reset();
        show("lab", "pk");
        C("lab", "bg", true);
        fillList();
        slot(0, step ? MAIN : "", !step);
        kept = true;
      }
      slot(1, "", Boolean(step));
      $("pt").innerHTML = WORDS.pick[step];
      const hint = (words, no = "") => {
        $("nx").className = no;
        $("nx").innerHTML = words;
      };
      hint(WORDS.hint[step]);
      let back = 0;
      const open = [];
      for (const e of $("gr").children) {
        const i = e.dataset.i,
          can = ids.includes(i),
          used = Boolean(step) && i === MAIN;
        e.className = "cd" + (can ? " ok" : " no") + (used ? " used" : "");
        e.setAttribute("aria-disabled", String(!can));
        e.onclick = null;
        if (can) open.push(e);
        else
          e.onclick = () => {
            sound().tone(150, 0.16, { to: 110, w: "square", v: 0.06 });
            e.animate([{ translate: "0" }, { translate: "-4%" }, { translate: "4%" }, { translate: "0" }], 200);
            hint(used ? WORDS.taken : WORDS.notYet, "no");
            clearTimeout(back);
            back = setTimeout(() => n === run && hint(WORDS.hint[step]), 1800);
          };
      }
      $("gr").scrollTo({ top: 0, behavior: "smooth" });
      const card = open[await tap(n, open)],
        i = card.dataset.i;
      clearTimeout(back);
      hint(WORDS.hint[step]);
      if (step) {
        if (i !== sub) art.clearTints();
        sub = i;
        need(i).catch(() => {});
        void voice(i);
      }
      card.classList.add("on");
      const picture = card.firstChild,
        A = picture.getBoundingClientRect(),
        B = $("sl" + step)
          .querySelector(".pd")
          .getBoundingClientRect(),
        o = $("pk").getBoundingClientRect(),
        copy = picture.cloneNode();
      copy.className = "fly";
      copy.style.cssText = `left:${A.left - o.left}px;top:${A.top - o.top}px;width:${A.width}px;height:${A.height}px`;
      $("pk").append(copy);
      const { wind, clang, tone } = sound(),
        dx = B.left + B.width / 2 - A.left - A.width / 2,
        dy = B.top + B.height / 2 - A.top - A.height / 2;
      wind(0.35, 700, 4200, 0.25, 0.25);
      const flight = copy.animate(
        [{ transform: "none" }, { transform: `translate(${dx / 2}px,-${A.height * 0.5}px) scale(1.5)`, offset: 0.5 }, { transform: `translate(${dx}px,${dy}px) scale(1.2)` }],
        { duration: 420, easing: "ease-in", fill: "forwards" },
      );
      await wait(0.42, n);
      flight.cancel();
      copy.remove();
      slot(step, i);
      $("sl" + step).classList.add("hit");
      clang(0.34, 0.12);
      tone(784, 0.5, { at: 0.06, v: 0.12 });
      tone(1175, 0.6, { at: 0.14, v: 0.1 });
      if (!step) card.className = "cd no used";
      await wait(step ? 1.5 : 0.75, n);
    };

    // ---- The tablet with the robots made so far ----
    // It is given right after the first fusion. On later visits (options.tablet) it hovers over the lab of
    // fusion-lab-scene.js, which stays below it, and the garage's clock goes on.
    const visiting = Boolean(options.tablet);
    let idle = false;
    // A movie that has started is always shown to its end: the garage waits for it when the time is up.
    const moviePlaying = () => visiting && !ended && !idle && (cur === CALL || cur === FUSE || cur === ENTRANCE || cur === MOVE);
    const movieEnd = async (n) => {
      if (visiting && options.tablet.timeIsUp()) {
        await wait(1.2, n);
        idle = true;
        await wait(1, n); // The garage closes the lab now.
      }
      idle = true;
    };
    let page = 0,
      replay = false;
    let records = [];
    // Only robots this version can draw; the save keeps the others.
    const openAlbum = async () => {
      records = options.records().filter(({ main, sub: id }) => main === MAIN && PAIRS[id]);
      await Promise.all([
        ...records.map(({ sub: id }) => load("s" + id, "robots/robot_" + id)),
        options.letters(records.map((_, i) => leaf(i)).join("") + records.map(({ date }) => dayName(Number(date.slice(8)))).join("") + "年月日ねんがつ0123456789", 3000),
      ]);
    };
    const DAYNAME = ["", "ついたち", "ふつか", "みっか", "よっか", "いつか", "むいか", "なのか", "ようか", "ここのか", "とおか"];
    const KANA = ["", "いち", "に", "さん", "し", "ご", "ろく", "しち", "はち", "く", "じゅう", "じゅういち", "じゅうに"];
    const dayName = (d) => DAYNAME[d] || (d === 20 ? "はつか" : (d > 19 ? KANA[Math.floor(d / 10)] : "") + "じゅう" + (d % 10 === 4 ? "よっか" : (d % 10 ? KANA[d % 10] : "") + "にち"));
    // A long reading must not push the numbers apart.
    const Y = (words, kana, end) => `<u class="${end ? "e" : ""}" data-k="${kana}">${words}</u>`;
    const leaf = (i) => {
      const { main, sub: id, date } = records[i],
        [y, m, d] = date.split("-").map(Number),
        one = (k, label, v) => `<span class="${k}"><img src="${FILES}robots/equipped_${v}.webp" alt="" decoding="sync"><small>${label}</small><b style="--n:${Math.max(6, NAME[v].length)}">${NAME[v]}</b></span>`;
      return `<section style="--r:${RIM[id]}"><div class="bt"><i class="rg"></i><i class="bm"></i><img src="${FILES}robots/robot_${id}.webp" alt="" decoding="sync" draggable="false"></div><div class="in"><h2 style="--l:${Math.max(8, PAIRS[id].born.length)}">${PAIRS[id].born}</h2><div class="pq">${one("m", "メイン", main)}<em>×</em>${one("s", "サブ", id)}</div><p><small>${GT}した${R("日", "ひ")}</small>${Y(y + "年", "ねん", 1)}${Y(m + "月", KANA[m] + "がつ")}${Y(d + "日", dayName(d))}</p></div></section>`;
    };
    // The last robot is followed by the first one again.
    const many = () => records.length > 1,
      round = (i) => (i + records.length) % records.length;
    const turnTo = (i) => {
      page = i;
      sub = records[i].sub;
      $("tr").innerHTML = [i - 1, i, i + 1].map((k) => (many() ? leaf(round(k)) : k === i ? leaf(i) : "<section></section>")).join("");
      $("tr").style.transform = "";
      $("dt").innerHTML = many() ? records.map((_, k) => `<button data-k="${k}" aria-label="${k + 1}体目"${k === i ? ' class="selected"' : ""}></button>`).join("") : "";
      art.clearTints();
    };
    // Where the small tablet hovers. It is the same tablet: opening it only brings it closer.
    const MINI = "translate(-32%,-22%) scale(.29)";
    const tablet = (mini) => {
      turnTo(page);
      const t = $("tb");
      t.className = mini ? "mini" : "";
      t.style.transform = mini ? MINI : "";
      t.style.opacity = "";
      $("tx").innerHTML = WORDS.call;
      show("tb");
    };
    const grow = async (n, open) => {
      const t = $("tb"),
        { wind, tone } = sound();
      wind(0.45, open ? 300 : 1600, open ? 1600 : 300, 0.3, 0.3);
      tone(open ? 220 : 440, 0.5, { to: open ? 440 : 220, w: "sine", v: 0.14 });
      if (open) t.className = "";
      const a = t.animate([{ transform: open ? MINI : "none" }, { transform: open ? "none" : MINI }], { duration: 480, easing: "cubic-bezier(.3,0,.15,1)", fill: "forwards" });
      await wait(0.49, n);
      t.style.transform = open ? "" : MINI;
      if (!open) t.className = "mini";
      a.cancel();
    };
    // Swipes, the arrows and the two buttons. Settles with "call" or "close".
    const browse = (n) =>
      new Promise((resolve, reject) => {
        const track = $("tr"),
          area = $("tb").querySelector(".sc"),
          wide = () => area.clientWidth;
        let from = null,
          dx = 0,
          moving = false;
        const at = (x) => (track.style.transform = `translateX(calc(-100% / 3 + ${x}px))`);
        const slide = async (way, to = round(page + way)) => {
          if (moving || !many()) return;
          if (to !== round(page + way)) track.children[way + 1].outerHTML = leaf(to);
          moving = true;
          const { wind, tone } = sound();
          wind(0.22, 900, 5200, 0.4, 0.06);
          tone(1175, 0.16, { at: 0.13, to: 1568, w: "sine", v: 0.07 });
          track.classList.add("go");
          const a = track.animate([{ transform: `translateX(calc(-100% / 3 + ${dx}px))` }, { transform: `translateX(calc(-100% / 3 - ${way * wide()}px))` }], { duration: 230, easing: "cubic-bezier(.3,0,.2,1)", fill: "forwards" });
          await sleep(0.23);
          if (n !== run) return;
          dx = 0;
          turnTo(to);
          // The pictures of the new page are already here: only the place of the track changes.
          a.cancel();
          track.classList.remove("go");
          moving = false;
        };
        const end = (settle, value) => {
          clearInterval(watch);
          area.onpointerdown = area.onpointermove = area.onpointerup = area.onpointercancel = null;
          ["tx", "bk", "tl", "tn", "dt"].forEach((i) => ($(i).onclick = null));
          settle(value);
        };
        area.onpointerdown = (e) => {
          if (moving) return;
          from = e.clientX;
          area.setPointerCapture(e.pointerId);
        };
        area.onpointermove = (e) => {
          if (from === null) return;
          dx = e.clientX - from;
          at(many() ? dx : dx * 0.2);
        };
        area.onpointerup = area.onpointercancel = () => {
          if (from === null) return;
          from = null;
          const way = -Math.sign(dx);
          if (Math.abs(dx) > wide() * 0.08 && many()) return void slide(way);
          dx = 0;
          at(0);
        };
        $("tl").onclick = () => slide(-1);
        $("tn").onclick = () => slide(1);
        $("dt").onclick = (e) => {
          const to = Number(e.target.dataset.k ?? page);
          if (to !== page) void slide(Math.sign(to - page), to);
        };
        $("tx").onclick = () => moving || end(resolve, "call");
        $("bk").onclick = () => moving || end(resolve, "close");
        const watch = setInterval(() => n !== run && end(reject, new Stop()), 80);
      });
    // The robot turns back into two lights that circle out of the tablet, and the view flies into it.
    const callOut = async (n) => {
      const { press, tone, wind, low } = sound(),
        q = tech(),
        box = $("s").getBoundingClientRect(),
        pic = $("tr").children[1].querySelector(".bt").getBoundingClientRect(),
        k = 1200 / box.width,
        X = (pic.left + pic.width / 2 - box.left) * k,
        Y = (pic.top + pic.height / 2 - box.top) * k,
        R0 = (pic.width / 2) * k;
      $("tb").className = "out";
      press(1.6, 0.5, 0.45, () => {
        tone(60, 1.3, { to: 150, w: "sawtooth", v: 0.12, up: 0.9 });
        wind(1.4, 160, 1500, 0.45, 1.1, "lowpass");
        low([73.4, 110], 1.3, 0.07, 0, 0.6, 700);
      });
      canvas(n, (c) => art.fuse(c, q, 0));
      // Behind the tablet, in front of the lab: the lab must not show between the two.
      $("v").style.zIndex = 5;
      $("v").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450 });
      const fly = $("tv").getContext("2d"),
        t0 = clock(),
        cols = ["#ffc23a", RIM[sub]];
      await new Promise((resolve, reject) => {
        const f = () => {
          if (n !== run) return reject(new Stop());
          const t = (clock() - t0) / 1000;
          fly.clearRect(0, 0, 1200, 900);
          fly.globalCompositeOperation = "lighter";
          for (let s = 0; s < 2; s++)
            for (let j = 26; j >= 0; j--) {
              const u = t - 0.25 - j * 0.011;
              if (u < 0) continue;
              const a = u * (5 + u * 3) + s * Math.PI,
                r = R0 * (0.25 + 1.0 * u) * 1.05,
                x = X + (600 - X) * cl(u / 1.25) + Math.cos(a) * r,
                y = Y + (470 - Y) * cl(u / 1.25) + Math.sin(a) * r * 0.36 + R0 * 0.55 * (1 - cl(u / 1) * 1.2),
                w = (j ? 11 * (1 - j / 27) : 34) * (1 + u * 0.5),
                g = fly.createRadialGradient(x, y, 0, x, y, w * 1.7);
              g.addColorStop(0, j ? cols[s] : "#fff");
              g.addColorStop(0.35, cols[s]);
              g.addColorStop(1, cols[s] + "00");
              fly.globalAlpha = (j ? 0.5 : 1) * (1 - cl((t - 1.25) / 0.25));
              fly.fillStyle = g;
              fly.fillRect(x - w * 1.7, y - w * 1.7, w * 3.4, w * 3.4);
            }
          if (t > 1.5) return resolve();
          requestAnimationFrame(f);
        };
        f();
      });
      fly.clearRect(0, 0, 1200, 900);
    };
    // The last picture of the special move shrinks back into the tablet.
    const swallow = () => {
      const v = $("v"),
        x = document.createElement("canvas"),
        box = $("s").getBoundingClientRect(),
        pic = $("tr").children[1].querySelector(".bt").getBoundingClientRect();
      x.width = v.width;
      x.height = v.height;
      x.getContext("2d").drawImage(v, 0, 0);
      x.className = "melt";
      $("s").append(x);
      x.animate(
        [
          { transform: "none", opacity: 1, borderRadius: "0" },
          { transform: `translate(${pic.left + pic.width / 2 - box.left - box.width / 2}px,${pic.top + pic.height / 2 - box.top - box.height / 2}px) scale(${pic.width / box.width})`, opacity: 1, borderRadius: "3em", offset: 0.68 },
          { transform: `translate(${pic.left + pic.width / 2 - box.left - box.width / 2}px,${pic.top + pic.height / 2 - box.top - box.height / 2}px) scale(${pic.width / box.width})`, opacity: 0, borderRadius: "3em" },
        ],
        { duration: 900, easing: "ease-in-out", fill: "forwards" },
      ).onfinish = () => x.remove();
    };

    // ---- The scenes, in order. A scene that returns a number goes to that scene next ----
    const CHOOSE_SUB = 3,
      FUSE = 5,
      ENTRANCE = 6,
      MOVE = 7,
      BORN = 8,
      GIFT = 10,
      TABLET = 11,
      BYE = 12,
      VISIT = 13,
      CALL = 14,
      LAST = 12;

    const SCENES = [
      async (n) => {
        lab();
        gem(7);
        C("lab", "gm", true);
        professor();
        fadeIn(WARP, 0.8);
        await wait(0.5, n);
        sound().kira();
        await wait(0.4, n);
        await line(n, WORDS.done(), WORDS.next);
      },
      async (n) => {
        lab();
        gem(7);
        C("lab", "gm", true);
        professor();
        await line(n, WORDS.rule, WORDS.choose);
      },
      (n) => choose(n, 0),
      (n) => choose(n, 1),
      // Are you sure? Both stand on their platforms with their equipment on and face each other.
      async (n) => {
        lab();
        place();
        gem(7);
        C("lab", "gm", true);
        $("top").innerHTML = WORDS.sure;
        $("tg").innerHTML = `<span class="tl"><small>メイン</small>${NAME[MAIN]}</span><span class="tr"><small>サブ</small>${NAME[sub]}</span>`;
        show("top", "tg");
        sound().tone(180, 0.7, { to: 720, w: "sine", v: 0.15 });
        await wait(0.7, n);
        button("go", WORDS.start);
        button("go2", WORDS.change);
        return (await tap(n, [$("go"), $("go2")])) ? CHOOSE_SUB : undefined;
      },
      // The fusion: light, pipes, machine, then the new robot is put together from its feet to its face.
      async (n) => {
        const q = tech();
        const { tone, wind, press, low, clang, slam, HEFT, descend } = sound();
        if (!replay) {
        lab();
        place();
        gem(7);
        C("lab", "gm", true);
        await wait(0.15, n);
        C("lab", "in", true);
        tone(300, 0.6, { to: 900, w: "sine", v: 0.12 });
        await wait(0.55, n);
        tone(110, 0.35, { to: 50, w: "square", v: 0.14 });
        tone(1568, 0.7, { v: 0.14 });
        await wait(0.1, n);
        tone(220, 1.5, { at: 0.2, to: 1760, w: "sine", v: 0.09, up: 0.5 });
        for (let i = 0; i < 12; i++) tone(900 + i * 130, 0.2, { at: 0.25 + i * 0.1, w: "sine", v: 0.035 });
        wind(2, 300, 4200, 0.35, 1.3);
        cue(n, [
          [
            1,
            () =>
              press(3.4, 0.42, 0.45, () => {
                for (const f of [41.2, 55, 82.4, 110]) tone(f, 2, { to: f * 1.34, w: "sawtooth", v: 0.07, up: 1.7 });
                wind(2, 90, 420, 0.5, 1.7, "lowpass");
              }),
          ],
        ]);
        await suck(n);
        tone(90, 0.5, { to: 38, w: "square", v: 0.2 });
        C("lab", "op", true);
        C("lab", "gm", false);
        await wait(0.3, n);
        await flash(n, "#ffd28a");
        hide("lab");
        fadeIn("#ffd28a", 0.35);
        }
        canvas(n, (c, t) => art.fuse(c, q, t));
        if (replay) {
          hide("lab", "tb", "dr", "say", "ok", "bot");
          $("v").style.zIndex = "";
        }
        const parts = art.plan(q.id),
          F = FU(q.id);
        descend();
        cue(n, [
          [
            0.8,
            () =>
              press(3.6, 0.6, 0.5, () => {
                tone(140, 0.9, { to: 28, w: "sine", v: 0.6, up: 0.005 });
                wind(0.8, 1300, 90, 0.5, 0.008, "lowpass");
                low([73.4, 110, 146.8], 0.7, 0.07, 0, 0.01, 700);
              }),
          ],
          [0.95, () => low([41.2, 82.4], F.face - 1.2, 0.05, 0, F.face - 2, 420)],
          ...parts.map((part, i) => [part[1] - 0.02, () => clang(...HEFT(parts, i))]),
          ...[
            [0.95, 1.6, 55, 0.022, 380],
            [2.3, 1.35, 61.7, 0.034, 520],
            [3.4, 1.25, 73.4, 0.046, 700],
            [4.45, 1.3, 82.4, 0.058, 900],
          ].map(([at, d, f, v, cut]) => [at, () => low([f, f * 1.5, f * 2, f * 3], d, v, 0, d * 0.7, cut)]),
          [
            F.face - 0.75,
            () => {
              wind(0.75, 160, 1500, 0.45, 0.68, "lowpass");
              tone(48, 0.74, { to: 190, w: "sawtooth", v: 0.1, up: 0.68 });
            },
          ],
          [F.face, () => clang(0.8, 1)],
          [
            F.eye,
            () => {
              low([65.4, 98, 130.8], 1, 0.09, 0, 0.05, 1100);
              tone(60, 0.6, { to: 40, w: "sine", v: 0.4 });
            },
          ],
          [F.out - 0.12, () => wind(0.25, 300, 2200, 0.45, 0.2, "lowpass")],
          [F.out, slam],
          [F.out + 0.3, () => low([98, 130.8, 146.8, 196], 1.5, 0.085, 0, 0.02, 1000)],
        ]);
        await wait(F.end - 0.25, n);
        await flash(n, "#ffd28a");
      },
      // The entrance. The robot stays where it lands, and the special move starts from there.
      async (n) => {
        reset();
        const q = tech(),
          { tone, wind, slam, low, thud } = sound();
        void voice(sub);
        canvas(n, (c, t) => art.arrive(c, q, (seen = t)), LAND + 4);
        fadeIn("#ffd28a", 0.3);
        tone(70, 0.9, { to: 180, w: "sawtooth", v: 0.07, up: 0.5 });
        cue(n, [
          [0.05, () => wind(0.6, 500, 5000, 0.5, 0.3)],
          [
            LAND,
            () => {
              slam();
              low([65.4, 98, 130.8, 196], 2.4, 0.05, 0.03, 0.02, 1100);
            },
          ],
          [
            LAND + 1.95,
            () => {
              $("nm").innerHTML = `<b><small>${GT}</small>${PAIRS[sub].born}！</b>`;
              $("nm").className = "up";
              show("nm");
              thud(0.35);
            },
          ],
        ]);
        await wait(LAND + 2.6, n);
        await movieEnd(n);
        $("go").className = "rt sm";
        button("go", WORDS.move);
        await tap(n, [$("go")]);
      },
      // The special move. Its name stays on the last picture; the buttons are at the top.
      async (n) => {
        const recorded = await Promise.race([voice(sub), sleep(2).then(() => null)]);
        alive(n);
        for (let first = true; ; first = false) {
          if (!first) seen = Math.max(seen, LAND + 4);
          reset();
          idle = false;
          if (first) {
            $("nm").className = "up bye";
            show("nm");
          }
          const q = tech(),
            start = seen;
          sound().move(q, recorded);
          canvas(n, (c, t) => art.draw(c, q, t, start), T.end + 1);
          await wait(T.end, n);
          await movieEnd(n);
          $("go").className = $("go2").className = "tr";
          button("go", replay ? WORDS.home : WORDS.next);
          button("go2", WORDS.replay);
          if ((await tap(n, [$("go"), $("go2")])) === 0) return replay ? TABLET : undefined;
        }
      },
      // Back in the lab: first the new robot alone on its stand, then the professor.
      async (n) => {
        // The child has seen everything now. From here on the fusion is theirs, and the crystal is used.
        if (!given) options.onFused({ main: MAIN, sub });
        given = true;
        if (from === MOVE) melt();
        lab();
        robot();
        show("bot");
        $("bot").style.animation = "none";
        sound().thud(0.3);
        await wait(0.9, n);
        professor();
        sound().praise();
        await line(n, WORDS.born(PAIRS[sub].born, PLAYER), WORDS.next);
      },
      // The picture does not change: the robot moves aside on its stand, the crystal appears and turns clear.
      async (n) => {
        const b = $("bot"),
          { tone, wind, press, kira, low } = sound();
        hide("say", "ok");
        gem(7);
        C("lab", "lit", false);
        b.style.animation = "none";
        await wait(0.1, n);
        const A = b.getBoundingClientRect();
        b.className = "sd";
        const B = b.getBoundingClientRect(),
          dx = A.left + A.width / 2 - B.left - B.width / 2,
          dy = A.top + A.height / 2 - B.top - B.height / 2;
        press(2.2, 0.3, 0.4, () => {
          tone(70, 1.1, { to: 104, w: "sawtooth", v: 0.16, up: 0.5 });
          wind(1.1, 180, 520, 0.35, 0.5, "lowpass");
        });
        b.animate([{ transform: `translate(${dx}px,${dy}px) scale(${A.width / B.width})` }, { transform: "none" }], { duration: 1000, easing: "cubic-bezier(.5,0,.2,1)" });
        await wait(1.05, n);
        tone(70, 0.4, { to: 40, w: "sine", v: 0.25 });
        C("lab", "lit", true);
        C("lab", "gm", true);
        tone(1319, 0.14, { w: "sine", v: 0.16, up: 0.004 });
        tone(2093, 0.7, { at: 0.1, w: "sine", v: 0.16, up: 0.004 });
        await wait(1, n);
        tone(1400, 1, { to: 300, w: "sine", v: 0.1 });
        gem(0);
        await wait(0.5, n);
        await line(n, WORDS.clear, WORDS.next);
      },
      // The tablet: the new robot flies into it as a picture of light. The professor explains it only the first time.
      async (n) => {
        replay = false;
        hide("say", "ok");
        if (!records.length) return BYE;
        page = records.length - 1;
        const { wind, tone, kira, press } = sound();
        tablet(true);
        $("tb").classList.add("blank");
        $("tb").animate([{ transform: MINI + " translateY(-60%)", opacity: 0 }, { transform: MINI, opacity: 1 }], { duration: 500, easing: "cubic-bezier(.2,.9,.3,1)" });
        tone(330, 0.5, { to: 660, w: "sine", v: 0.14 });
        await wait(0.6, n);
        const bot = $("bot").querySelector("img"),
          A = bot.getBoundingClientRect(),
          o = $("s").getBoundingClientRect(),
          B = $("tr").children[1].querySelector(".bt").getBoundingClientRect(),
          copy = bot.cloneNode();
        copy.className = "gh";
        copy.style.cssText = `left:${A.left - o.left}px;top:${A.top - o.top}px;width:${A.width}px;height:${A.height}px;--r:${RIM[sub]}`;
        $("s").append(copy);
        wind(0.7, 300, 2600, 0.35, 0.5);
        const to = `translate(${B.left + B.width / 2 - A.left - A.width / 2}px,${B.top + B.height / 2 - A.top - A.height / 2}px) scale(${B.width / A.width})`;
        copy.animate([{ transform: "none", opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: to, opacity: 1 }], { duration: 800, easing: "ease-in-out", fill: "forwards" });
        await wait(0.8, n);
        $("tb").classList.remove("blank");
        kira();
        await wait(0.1, n);
        copy.remove();
        await wait(0.3, n);
        if (records.length > 1) return BYE;
        await line(n, WORDS.gift, WORDS.next);
        await line(n, WORDS.gift2, WORDS.look);
      },
      // The tablet itself.
      async (n) => {
        if (visiting) options.tablet.onView("open");
        if (from === GIFT || from === VISIT) {
          page = records.length - 1;
          hide("say", "ok", "dr");
          await grow(n, true);
        } else {
          const back = replay && !$("v").hidden;
          turnTo(page);
          lab();
          gem(0);
          tablet(false);
          if (back) {
            swallow();
            await wait(0.9, n);
          }
        }
        replay = false;
        show("bk");
        if (many()) show("tl", "tn", "dt");
        const what = await browse(n);
        hide("bk", "tl", "tn", "dt");
        if (what === "call") return CALL;
        sound().pop();
        await grow(n, false);
        return visiting ? VISIT : BYE;
      },
      async (n) => {
        const { low, kira } = sound();
        professor();
        if (records.length) sub = records[records.length - 1].sub;
        robot();
        show("bot");
        $("bot").style.cssText += ";animation:none";
        $("bot").className = "sd";
        kira();
        low([98, 146.8, 196, 293.7], 2.6, 0.045, 0.5, 0.02, 1300);
        C("bot", "yes", true);
        await line(n, WORDS.bye(PLAYER), "OK");
      },
      async (n) => {
        options.tablet.onView("small");
        if (from !== TABLET) {
          page = records.length - 1;
          reset();
          tablet(true);
          $("tb").animate([{ opacity: 0 }, { opacity: 1 }], 300);
        }
        C("tb", "ping", true);
        await tap(n, [$("ti")]);
        C("tb", "ping", false);
        return TABLET;
      },
      async (n) => {
        idle = true;
        void voice(sub);
        await need(sub);
        alive(n);
        idle = false;
        replay = true;
        if (visiting) options.tablet.onView("movie");
        await callOut(n);
        return FUSE;
      },
    ];
    const controls = (i) => i <= 4, // The way out is open until the fusion starts.
      music = (i) => i <= 4 || (i >= BORN && i !== CALL); // The fusion, the entrance and the special move have their own sounds.

    const go = async (i) => {
      from = cur;
      cur = i;
      idle = false;
      const n = ++run;
      options.onControls(controls(i));
      options.onMusic(music(i));
      const late = setTimeout(() => {
        if (n !== run || i === VISIT) return; // On a visit the lab is already usable: the tablet just comes when it is ready.
        $("ld").textContent = WORDS.loading;
        $("ld").className = "busy"; // Words alone, fading in: a short wait must not flash another screen.
        show("ld");
      }, 1000);
      try {
        await base();
        if (i > CHOOSE_SUB && i <= MOVE) await need(sub);
        if (i === GIFT || i === VISIT) await openAlbum();
        clearTimeout(late);
        alive(n);
        hide("ld");
        const next = await SCENES[i](n);
        alive(n);
        if (next !== undefined) return go(next);
        if (i !== LAST) return go(i + 1);
        finish();
      } catch (error) {
        clearTimeout(late);
        if (error instanceof Stop || n !== run) return;
        console.error("Fusion scene stopped", error);
        idle = true;
        if (i === VISIT) return; // The lab is complete without the tablet.
        options.onControls(true);
        $("ld").innerHTML = `${WORDS.failed}<button>${WORDS.again}</button>`;
        $("ld").className = "";
        show("ld");
        $("ld").lastChild.onclick = () => go(i === CALL ? TABLET : i);
      }
    };
    void go(visiting ? VISIT : 0);
    return {
      finished,
      moviePlaying,
      remove() {
        if (ended) return;
        ended = true;
        run++;
        cancelAnimationFrame(raf);
        clearTimeout(talking);
        document.removeEventListener("visibilitychange", onVisibility);
        sounds?.out.gain.setTargetAtTime(0, sounds.out.context.currentTime, 0.12);
        options.onMusic(null);
        finish();
      },
      // The pictures go last, once nothing is on the screen any more.
      release() {
        sounds?.mute();
        art.release();
        early = [];
        host.remove();
      },
    };
  }
  // Fetches the first pictures while the child is still tapping the card.
  let early = [];
  function prefetch() {
    early = Object.values(basicPictures(rows())).map((file) => {
      const image = new Image();
      image.src = `${FILES}${file}.webp`;
      return image;
    });
  }
  root.MQFusionPlay = { MAIN, SUBS, rows, basicPictures, pairPictures, prefetch, mount };
})(globalThis);
