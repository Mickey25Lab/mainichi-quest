// MQ-80: the invitation, warp, professor and crystal scenes, drawn over the garage.
// Everything lives in a shadow root, so its ids and styles cannot meet the app's.
(function (root) {
  "use strict";
  const MARKUP = `<div id="bg"></div><div id="s"><canvas id="v" width="1200" height="900"></canvas>
<h1 id="t"></h1>
<button id="env" aria-label="ふうとうを開ける"><svg viewBox="0 0 640 405"><defs><linearGradient id="ea" x2="0" y2="1"><stop stop-color="#3a3f7d"/><stop offset="1" stop-color="#12133a"/></linearGradient><linearGradient id="eb" x2="0" y2="1"><stop stop-color="#565dab"/><stop offset="1" stop-color="#262a66"/></linearGradient></defs><g stroke="#ffd35c" stroke-width="6" stroke-linejoin="round"><rect x="4" y="4" width="632" height="397" rx="22" fill="#0a0b26"/><path d="M8 20 250 220 8 390ZM632 20 390 220 632 390Z" fill="url(#ea)"/><path d="M14 396 284 196q36-24 72 0L626 396Z" fill="url(#ea)"/><path id="flap" d="M12 8H628L354 236q-34 26-68 0Z" fill="url(#eb)"/></g><g id="seal"><circle cx="320" cy="230" r="78" fill="#ffcf4a" stroke="#8a5200" stroke-width="6"/><circle cx="320" cy="230" r="64" fill="#241052" stroke="#fff2b8" stroke-width="4"/><image href="./assets/ui/collection/garage_icons/icon_fusion_lab.webp" x="266" y="176" width="108" height="108"/></g></svg></button>
<div id="ks"><i></i><b style="left:88%;top:8%;--s:1.5;--t:0s"></b><b style="left:52%;top:56%;--s:1;--t:.14s"></b><b style="left:10%;top:82%;--s:.8;--t:.26s"></b></div>
<button id="c" hidden aria-label="れんだしてワープする"><div id="card"><div class="h l"><i></i></div><div class="h r"><i></i></div><svg id="dc" viewBox="0 0 700 457"><g fill="none" stroke="#ffd766"><circle cx="350" cy="168" r="68" stroke-width="6" fill="#0b0620" fill-opacity=".45"/><circle cx="350" cy="168" r="78" stroke-width="3" stroke-dasharray="22 11"/><path stroke-width="4" d="M62 133h130l28 20h48M62 179h94l22 17h98M638 133H508l-28 20h-48M638 179h-94l-22 17h-98"/><path stroke-width="3" opacity=".6" d="M62 156h60M638 156h-60"/></g><g fill="#fff3c2" stroke="#8a5a0c" stroke-width="3"><circle cx="62" cy="133" r="7"/><circle cx="62" cy="179" r="7"/><circle cx="638" cy="133" r="7"/><circle cx="638" cy="179" r="7"/></g></svg><svg id="z" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M60 0 46 52 57 46 41 100" fill="none" stroke="#fff" stroke-width="5" vector-effect="non-scaling-stroke"/></svg><img id="em" src="./assets/ui/collection/garage_icons/icon_fusion_lab.webp" alt=""><div id="ti"><img src="./assets/fusion_lab/invitation_title.webp" alt="合体研究所への招待状"></div><div id="fr"></div><div id="lp"></div></div></button>
<svg id="hint" hidden viewBox="0 0 150 110"><path d="M52 5h46v48h32L75 105 20 53h32Z" fill="#ffe23b" stroke="#8a3b00" stroke-width="8" stroke-linejoin="round"/></svg>
<div id="lab" hidden><div id="core"></div><div id="rm"></div><div id="door"><i id="dl"></i><i id="dR"></i></div><div id="rays"></div><div class="rb" id="rl"><img src="./assets/collection/03_super_robot/01_patrol_car_super_robot.webp" alt=""><b>？</b></div><div class="rb" id="rr"><img src="./assets/collection/03_super_robot/01_patrol_car_super_robot.webp" alt=""><b>？</b></div><p id="pick" hidden></p><canvas id="lv" width="1200" height="900"></canvas><div id="halo"></div><div id="gem"><div id="gf"><img src="./assets/fusion_lab/crystal_0.webp" alt=""><img src="./assets/fusion_lab/crystal_1.webp" alt=""><img src="./assets/fusion_lab/crystal_2.webp" alt=""><img src="./assets/fusion_lab/crystal_3.webp" alt=""><img src="./assets/fusion_lab/crystal_4.webp" alt=""><img src="./assets/fusion_lab/crystal_5.webp" alt=""><img src="./assets/fusion_lab/crystal_6.webp" alt=""><img src="./assets/fusion_lab/crystal_7.webp" alt=""><i></i></div><b class="st" style="left:12%;top:22%"></b><b class="st" style="left:74%;top:60%;animation-delay:.8s"></b><b class="st" style="left:70%;top:8%;animation-delay:1.2s"></b><b class="st" style="left:0;top:66%;animation-delay:.4s"></b><b class="st" style="left:46%;top:84%;animation-delay:1.5s"></b></div></div>
<div id="sub" hidden><div id="sb"></div><div id="sh"></div><div id="sr"></div><div id="sw"><div id="sg"></div></div><canvas id="sv" width="1200" height="900"></canvas><div id="stx"><p id="st1"></p><p id="st2"></p></div></div>
<div id="dr" hidden><div><img id="pf" src="./assets/fusion_lab/professor.webp" alt="ロボット博士"></div></div><button id="say" hidden></button><button id="ok" hidden>OK</button>
<button id="go" hidden aria-label="つぎへ"></button><button id="ex" hidden aria-label="コレクションを見るのをやめる"></button><button id="bk" hidden aria-label="ガレージへもどる"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19h8a5.5 5.5 0 0 0 0-11H4.5M9 3.5 4.5 8 9 12.5"/></svg></button></div><div id="fl"></div>`;
  const CSS_URL = "./scripts/fusion-lab-scene.css",
    FONT_URL = "./assets/fusion_lab/reggae-one-subset.woff2";
  const BACKDROPS = ["room", "room_light", "space", "space_shards"].map((name) => `./assets/fusion_lab/${name}.webp`);
  const IMAGES = [...new Set([...BACKDROPS, ...Array.from(MARKUP.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g), (match) => match[1])])];
  let styles = null,
    loading = null;
  const kept = [];

  // The page font arrives in pieces, by letter and by weight: the small readings (700) could show
  // before the words (800, 900). Settles when all three are there, or after limitMs.
  function letters(text, limitMs) {
    const plain = text.replace(/<[^>]*>/g, ""),
      fonts = [700, 800, 900].map((weight) => `${weight} 16px "Noto Sans JP"`);
    if (!document.fonts?.load || fonts.every((font) => document.fonts.check(font, plain))) return null;
    return Promise.race([
      Promise.allSettled(fonts.map((font) => document.fonts.load(font, plain))),
      new Promise((resolve) => setTimeout(resolve, limitMs)),
    ]);
  }

  // Resolves true only when every picture, the styles and the letters are ready to draw.
  function preload() {
    loading ??= Promise.all([
      ...IMAGES.map((src) => {
        const image = new Image();
        image.src = src;
        kept.push(image);
        return image.decode();
      }),
      fetch(CSS_URL)
        .then((response) => {
          if (!response.ok) throw new Error("fusion lab styles " + response.status);
          return response.text();
        })
        .then((text) => {
          styles = text.replaceAll("../assets/", new URL("./assets/", document.baseURI).href);
        }),
      new FontFace("Mique Reggae", `url(${FONT_URL})`)
        .load()
        .then((face) => document.fonts.add(face))
        .catch(() => {}),
      letters("招待状しょうたいじょうが とどいたよ！カードを おしてね！エネルギーが たまってきたぞ！OK", 3000),
    ]).then(
      () => true,
      (error) => {
        console.error("Fusion lab could not be loaded", error);
        loading = null;
        kept.length = 0;
        return false;
      },
    );
    return loading;
  }
  function ready(limitMs) {
    return Promise.race([preload(), new Promise((resolve) => setTimeout(resolve, limitMs, false))]);
  }

  // The fusion itself is only needed once the crystal is full, so nobody else downloads it.
  let play = null;
  function script(src) {
    return new Promise((resolve, reject) => {
      const tag = document.createElement("script");
      tag.src = src;
      tag.onload = resolve;
      tag.onerror = () => {
        tag.remove();
        reject(new Error("fusion script " + src));
      };
      document.head.append(tag);
    });
  }
  function preloadPlay() {
    play ??= Promise.all([
      (async () => {
        await script("./scripts/fusion-play-art.js");
        await script("./scripts/fusion-play-sound.js");
        await script("./scripts/fusion-play.js");
      })(),
      fetch("./scripts/fusion-play.css").then((response) => {
        if (!response.ok) throw new Error("fusion styles " + response.status);
        return response.text();
      }),
      new FontFace("Mique Reggae Fusion", "url(./assets/fusion_lab/reggae-one-fusion.woff2)")
        .load()
        .then((face) => document.fonts.add(face))
        .catch(() => {}),
    ]).then(
      ([, text]) => text,
      (error) => {
        console.error("The fusion could not be loaded", error);
        play = null;
        return null;
      },
    );
    return play;
  }
  function readyPlay(limitMs) {
    return Promise.race([preloadPlay().then((text) => {
        if (text !== null) root.MQFusionPlay.prefetch();
        return text !== null;
      }), new Promise((resolve) => setTimeout(resolve, limitMs, false))]);
  }

  // kind: "invite" | "visit" | "charge". The scene waits, dimmed, until begin().
  // begin() settles when the child leaves it; the caller then removes it.
  function mount(parent, options) {
    const host = document.createElement("div");
    host.id = "fusion-lab-scene";
    host.setAttribute("role", "dialog");
    host.setAttribute("aria-modal", "true");
    host.setAttribute("aria-label", "合体研究所");
    const view = host.attachShadow({ mode: "open" });
    view.innerHTML = `<style>${styles}</style>${MARKUP}`;
    parent.append(host);
    const fit = () => view.getElementById("s").style.setProperty("--u", Math.min(host.clientWidth / 100, host.clientHeight / 75) + "px");
    const watcher = new ResizeObserver(fit);
    watcher.observe(host);
    fit();
    const $ = (id) => view.getElementById(id),
      first = options.kind === "invite";
    let start, stop, resolve, fusion;
    const finished = new Promise((done) => {
      resolve = done;
    });
    if (options.tablet) void preloadPlay();
    if (options.kind === "charge") $("bg").className = "clear";
    play();
    return {
      host,
      // The called robot's movie is never cut off by the garage's clock.
      moviePlaying: () => Boolean(fusion?.moviePlaying()),
      begin() {
        start();
        return finished;
      },
      remove() {
        stop();
        watcher.disconnect();
        host.remove();
        fusion?.release();
      },
      async fadeOut() {
        host.style.pointerEvents = "none";
        host.style.opacity = "0";
        await new Promise((done) => setTimeout(done, 400));
        this.remove();
      },
    };
    function play() {
      const g = $("v").getContext("2d"),
        W = 1200,
        H = 900,
        K = ["#b45cff", "#5a5cff", "#2ea8ff", "#2fe07a", "#ffe23b", "#ff9a2b", "#ff3b4e"];
      $("lp").innerHTML = K.map((k) => `<b style="--k:${k}"></b>`).join("");
      const L = [...$("lp").children],
        wait = (t) => new Promise((r) => setTimeout(r, t));
      let mode = "",
        t0 = 0,
        dur = 1,
        busy = false,
        alive = true;
      const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
      const sound = () => {
        try {
          const x = options.audio();
          if (x && x.state !== "running") x.resume();
          return x;
        } catch (_) {
          return null;
        }
      };
      // One shared output, so that leaving in the middle of the warp also ends its sound.
      let out = null;
      const speaker = (ac) => {
        if (!out) {
          out = ac.createGain();
          out.connect(ac.mqOutput || ac.destination);
        }
        return out;
      };
      const tone = (f, d, o = {}) => {
        const ac = sound();
        if (!ac) return;
        const t = ac.currentTime + (o.at || 0),
          s = ac.createOscillator(),
          a = ac.createGain();
        s.type = o.w || "triangle";
        s.frequency.setValueAtTime(f, t);
        if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + d);
        a.gain.setValueAtTime(0.0001, t);
        a.gain.exponentialRampToValueAtTime(o.v || 0.16, t + (o.up || 0.015));
        a.gain.exponentialRampToValueAtTime(0.0001, t + d);
        s.connect(a).connect(speaker(ac));
        s.start(t);
        s.stop(t + d + 0.05);
      };
      const wind = (d, f, to, v, up) => {
        const ac = sound();
        if (!ac) return;
        const n = (ac.sampleRate * d) | 0,
          b = ac.createBuffer(1, n, ac.sampleRate),
          x = b.getChannelData(0);
        for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
        const s = ac.createBufferSource(),
          q = ac.createBiquadFilter(),
          a = ac.createGain(),
          t = ac.currentTime;
        s.buffer = b;
        q.type = "bandpass";
        q.Q.value = 0.8;
        q.frequency.setValueAtTime(f, t);
        q.frequency.exponentialRampToValueAtTime(to, t + d * 0.85);
        a.gain.setValueAtTime(0.001, t);
        a.gain.exponentialRampToValueAtTime(v, t + up);
        a.gain.exponentialRampToValueAtTime(0.001, t + d);
        s.connect(q).connect(a).connect(speaker(ac));
        s.start();
      };
      const S = Array.from({ length: 260 }, (_, i) => ({
        a: Math.random() * 6.283,
        r: 0.12 + Math.random() * 1.1,
        z: Math.random(),
        k: i % 4 ? K[i % 7] : "#fff",
      }));
      const tunnel = (p, e, dt) => {
        const sp = 0.25 + p * p * 2.6;
        g.globalCompositeOperation = "source-over";
        g.fillStyle = `rgba(6,2,24,${0.42 - 0.2 * p})`;
        g.fillRect(0, 0, W, H);
        g.save();
        g.translate(W / 2 + Math.sin(e * 1.7) * 46 * p, H / 2 + Math.cos(e * 1.3) * 34 * p);
        g.rotate(calm ? 0 : e * 0.22 + p * p * 0.8);
        g.globalCompositeOperation = "lighter";
        for (let i = 0; i < 15; i++) {
          const z = 1 - ((i / 15 + e * sp * 0.34) % 1),
            r = 70 / (z + 0.045),
            al = Math.min(1, (1 - z) * 1.5) * (z < 0.12 ? z / 0.12 : 1);
          if (r > 1500) continue;
          g.globalAlpha = al * 0.75;
          g.strokeStyle = K[i % 7];
          g.lineWidth = 2 + 13 * (1 - z) ** 3;
          g.beginPath();
          for (let j = 0; j <= 14; j++) {
            const a = (j / 14) * 6.283 + i * 0.35,
              rr = r * (1 + (j % 2 ? 0.055 : -0.055));
            g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          g.closePath();
          g.stroke();
        }
        for (const s of S) {
          const z1 = s.z;
          s.z -= dt * sp * 0.55;
          if (s.z < 0.03) {
            s.z = 1;
            s.a = Math.random() * 6.283;
            continue;
          }
          const f = 170,
            r1 = (s.r * f) / (z1 + 0.02 + 0.05 * p),
            r2 = (s.r * f) / s.z,
            c = Math.cos(s.a),
            n = Math.sin(s.a);
          g.globalAlpha = Math.min(1, 1.25 - s.z);
          g.strokeStyle = s.k;
          g.lineWidth = 1 + 3.6 * (1 - s.z) ** 2;
          g.beginPath();
          g.moveTo(c * r1, n * r1);
          g.lineTo(c * r2, n * r2);
          g.stroke();
        }
        g.globalAlpha = 1;
        const R = 70 + p ** 5 * 900,
          q = g.createRadialGradient(0, 0, 0, 0, 0, R);
        q.addColorStop(0, "#fff");
        q.addColorStop(0.25, "#c9f4ffcc");
        q.addColorStop(1, "#6b4bff00");
        g.fillStyle = q;
        g.beginPath();
        g.arc(0, 0, R, 0, 7);
        g.fill();
        g.restore();
      };
      const R = (k, r) => `<ruby>${k}<rt>${r}</rt></ruby>`;
      let lit = 0;
      const C = (i, k, on) => $(i).classList.toggle(k, on),
        GI = [...view.querySelectorAll("#gf img")];
      const gem = (n) => {
        lit = n;
        GI.forEach((x, i) => x.classList.toggle("on", i === n));
        const l = $("lab");
        C("lab", "lit", n > 0);
        C("gem", "lit", n > 0);
        C("lab", "full", n === 7);
        l.style.setProperty("--g", n ? K[n - 1] : "#0000");
      };
      const pulse = () => {
        const x = $("gem");
        x.classList.remove("pp");
        void x.offsetWidth;
        x.classList.add("pp");
      };
      const labReset = () => {
        $("lab").className = "";
        gem(0);
        C("dr", "sm", false);
        C("say", "sm", false);
      };
      let sparks = [],
        shake = 0;
      const burst = (n, k, v = 1) => {
        for (let i = 0; i < n; i++) {
          const a = Math.random() * 6.283,
            s = (260 + Math.random() * 620) * v;
          sparks.push({
            x: 600,
            y: 425,
            vx: Math.cos(a) * s,
            vy: Math.sin(a) * s,
            t: 0,
            d: 0.35 + Math.random() * 0.4,
            k: i % 3 ? k : "#fff",
            r: 3 + Math.random() * 7,
          });
        }
        sparks.push({ ring: 1, t: 0, d: 0.42, k });
      };
      const cardFx = (dt) => {
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
        g.clearRect(0, 0, W, H);
        sparks = sparks.filter((s) => (s.t += dt) < s.d);
        g.globalCompositeOperation = "lighter";
        for (const s of sparks) {
          const q = s.t / s.d;
          g.globalAlpha = 1 - q;
          if (s.ring) {
            g.strokeStyle = s.k;
            g.lineWidth = 16 * (1 - q);
            g.beginPath();
            g.arc(600, 425, 120 + 520 * q, 0, 7);
            g.stroke();
          } else {
            g.fillStyle = s.k;
            g.beginPath();
            g.arc(s.x + s.vx * s.t, s.y + s.vy * s.t, s.r * (1 - q) + 1, 0, 7);
            g.fill();
          }
        }
        g.globalAlpha = 1;
        shake *= 0.86;
        $("card").style.setProperty("--x", (Math.random() - 0.5) * shake + "%");
        $("card").style.setProperty("--y", (Math.random() - 0.5) * shake + "%");
      };
      let last = 0;
      const loop = (n) => {
        const e = Math.max(0, (n - t0) / 1000),
          dt = Math.min(0.05, (n - last) / 1000);
        last = n;
        if (mode === "warp") tunnel(Math.min(1, e / dur), e, dt);
        else if (mode === "card") cardFx(dt);
        else if (mode === "sub") subFx(dt);
        if (alive) requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      const NEED = first ? [3, 5, 7, 9, 11, 13, 15] : [1, 2, 3, 4, 5, 6, 7],
        TITLE = { env: R("招待状", "しょうたいじょう") + "が とどいたよ！", card: "カードを おしてね！", en: "エネルギーが たまってきたぞ！" };
      let li = 0,
        n = 0,
        total = 0;
      const hide = (...a) => a.forEach((i) => $(i).setAttribute("hidden", "")),
        show = (...a) => a.forEach((i) => $(i).removeAttribute("hidden"));
      let ht;
      const toCard = () => {
        li = n = total = 0;
        sparks = [];
        L.forEach((b) => {
          b.className = "";
          b.style.setProperty("--p", "0%");
        });
        const c = $("c");
        c.className = "rise";
        hide("say", "dr", "env", "lab", "sub");
        show("c");
        if (!first) show("bk", "ex");
        clearTimeout(ht);
        ht = setTimeout(() => {
          if (mode === "card" && !busy) {
            if (!li) $("t").innerHTML = TITLE.card;
            show("t", "hint");
          }
        }, 2000);
        hide("t", "hint");
        g.clearRect(0, 0, W, H);
        $("v").style.clipPath = "";
        mode = "card";
        busy = false;
      };
      let kt;
      const kira = () => {
        [
          [2093, 0],
          [2637, 0.07],
          [3136, 0.14],
          [4186, 0.21],
        ].forEach(([f, at], i) => {
          tone(f, i === 3 ? 1.5 : 0.5, { at, w: "sine", v: i === 3 ? 0.16 : 0.1, up: 0.004 });
          tone(f * 2.01, 0.35, { at, w: "sine", v: 0.025, up: 0.004 });
        });
        tone(5274, 1.1, { at: 0.3, w: "sine", v: 0.05, up: 0.004 });
      };
      const toEnv = () => {
        mode = "";
        g.clearRect(0, 0, W, H);
        $("env").className = "";
        hide("c", "hint", "say", "dr", "lab", "sub");
        show("t", "env");
        $("t").innerHTML = TITLE.env;
        gem(0);
        busy = false;
        const k = $("ks");
        k.className = "";
        clearTimeout(kt);
        kt = setTimeout(() => {
          if ($("env").hasAttribute("hidden") || $("env").className) return;
          k.className = "go";
          kira();
        }, 620);
      };
      $("env").onclick = async () => {
        if (busy) return;
        busy = true;
        $("env").classList.add("eo");
        $("ks").className = "";
        wind(0.35, 900, 3000, 0.3, 0.05);
        tone(523, 0.5, { v: 0.13 });
        tone(784, 0.6, { at: 0.12, v: 0.13 });
        tone(1047, 0.8, { at: 0.24, v: 0.13 });
        await wait(520);
        $("env").classList.add("ed");
        await wait(180);
        toCard();
        burst(34, "#ffe23b", 1.1);
      };
      const press = (e) => {
        e.preventDefault();
        if (busy || mode !== "card") return;
        n++;
        total++;
        const k = K[li];
        $("em").animate([{ scale: 1 }, { scale: 0.86 }, { scale: 1.12 }, { scale: 1 }], { duration: 150 });
        shake = Math.min(5, 1.1 + li * 0.55);
        L[li].style.setProperty("--p", (n / NEED[li]) * 100 + "%");
        const f = 196 * 2 ** ((li * 2 + (n / NEED[li]) * 2) / 12);
        tone(f, 0.16, { w: "square", v: 0.05, to: f * 1.25 });
        tone(85, 0.13, { to: 45, w: "sine", v: 0.28 });
        burst(7 + li * 2, k, 0.8);
        if (n >= NEED[li]) {
          L[li].classList.add("on");
          burst(36, k, 1.25);
          [1, 1.26, 1.5, 2].forEach((m, i) => tone(392 * 2 ** ((li * 2) / 12) * m, 0.45, { at: i * 0.045, v: 0.12 }));
          shake = 7;
          li++;
          n = 0;
          if (li === 1) {
            $("t").innerHTML = TITLE.en;
            show("t");
            $("t").animate([{ scale: 0.6 }, { scale: 1.18 }, { scale: 1 }], { duration: 380 });
          }
          if (li === 7) launch();
        }
      };
      $("c").addEventListener("pointerdown", press);
      $("c").addEventListener("keydown", (e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) press(e);
      });
      const launch = async () => {
        busy = true;
        hide("hint", "t");
        $("bg").className = "dark";
        tone(65, 0.9, { to: 520, w: "sawtooth", v: 0.12, up: 0.6 });
        const iv = setInterval(() => {
          shake = 8;
          burst(12, K[(Math.random() * 7) | 0], 1.2);
        }, 70);
        await wait(first ? 750 : 450);
        clearInterval(iv);
        if (left) return;
        shake = 0;
        const D = first ? 5 : 2,
          v = $("v");
        sparks = [];
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        g.fillStyle = "#060218";
        g.fillRect(0, 0, W, H);
        mode = "warp";
        dur = D;
        t0 = performance.now();
        $("c").classList.add("open");
        v.animate([{ clipPath: "circle(0% at 50% 47%)" }, { clipPath: "circle(75% at 50% 47%)" }], { duration: 420, easing: "ease-in" });
        wind(D + 0.4, 160, 3800, 0.55, D * 0.8);
        tone(55, D + 0.3, { to: 440, w: "sawtooth", v: 0.07, up: D * 0.7 });
        tone(110, D + 0.3, { to: 1320, w: "sine", v: 0.1, up: D * 0.8 });
        await wait(700);
        hide("c");
        await wait(D * 1000 - 960);
        if (left) return;
        const F = $("fl").style;
        if (options.fusion && lit === 7) F.background = "#8d78ff"; // the colour the next scene starts from
        F.transition = "opacity .22s";
        F.opacity = 1;
        await wait(260);
        if (left) return;
        if (options.fusion && lit === 7) return toFusion();
        mode = "lab";
        t0 = performance.now();
        g.clearRect(0, 0, W, H);
        const keep = said ? lit : 0;
        labReset();
        if (said) {
          gem(keep);
          C("dr", "sm", true);
          C("say", "sm", true);
          C("lab", "gm", true);
        }
        [523, 659, 784, 1047].forEach((f, i) => tone(f, 1.4, { at: i * 0.09, v: 0.13 }));
        tone(90, 0.9, { to: 40, w: "sine", v: 0.3 });
        show("lab", "dr");
        if (options.kind === "visit") {
          options.onMusic?.(true);
          void toTablet();
        }
        F.transition = "opacity .9s";
        F.opacity = 0;
        await wait(700);
        busy = false;
        if (said) rest();
        else {
          li = -1;
          talk();
        }
      };
      // With a finished crystal the warp leads straight to the fusion. It opens in this stage, still
      // covered by the colour of the warp, and leaving it in any way leaves the lab.
      const toFusion = async () => {
        const text = await preloadPlay();
        if (left) return;
        if (text === null) return done();
        mode = "";
        g.clearRect(0, 0, W, H);
        fusion = root.MQFusionPlay.mount($("s"), {
          styles: styles + text,
          letters,
          audio: options.audio,
          playerName: options.playerName,
          onControls(shown) {
            (shown ? show : hide)("bk", "ex");
          },
          onMusic: options.fusion.onMusic,
          onFused: options.fusion.onFused,
          records: options.fusion.records,
        });
        // The fusion has covered itself in the same colour: nothing changes on the screen here.
        $("fl").style.cssText = "";
        options.fusion.onStart();
        await fusion.finished;
        done();
      };
      // The robots made so far hover beside the machine. Without them, or if they cannot load, the lab is as before.
      const toTablet = async () => {
        if (!options.tablet) return;
        const text = await preloadPlay();
        if (left || text === null) return;
        fusion = root.MQFusionPlay.mount($("s"), {
          styles: styles + text,
          letters,
          audio: options.audio,
          playerName: options.playerName,
          onControls() {},
          onMusic: options.onMusic,
          records: options.tablet.records,
          tablet: {
            timeIsUp: options.tablet.timeIsUp,
            onView(way) {
              C("s", "tab", way !== "small");
              C("s", "movie", way === "movie");
            },
          },
        });
      };
      // Five days in a row: one colour a day, and the last day lights the three that are left.
      const DAYS = 5;
      const DY = [0, "いちにち", "ふつか", "みっか", "よっか", "いつか"],
        DAY = (n) => R(n + "日", DY[n]),
        IRO = R("7色", "なないろ"),
        // The name is what someone typed: it goes in as words, never as markup.
        NAME_OF = options.playerName ? options.playerName.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`) + (options.playerName.length > 9 ? "の<br>" : "の ") : "",
        PICK = "<b>すきな</b> 2" + R("体", "たい") + "を えらべるよ！";
      const RULE = "<b>" + DAY(DAYS) + " つづけて</b> クエストを たっせいすると、<br>" + R("虹", "にじ") + "の <b>クリスタル</b>が かんせいするぞ！";
      const GT = R("合体", "がったい"),
        TALK = [
          [
            "よく " +
              R("来", "き") +
              "たな！ わしは ロボット" +
              R("博士", "はかせ") +
              "じゃ！<br>ここは " +
              GT +
              R("研究所", "けんきゅうじょ") +
              "じゃ！",
          ],
          [
            "これが <b>" + GT + "マシーン</b>じゃ！<br>" + NAME_OF + "<b>お" + R("気", "き") + "に" + R("入", "い") + "り</b>の スーパーロボットを<br><b>2" + R("体", "たい") + "</b> えらんで、" + GT + "できるのじゃ！",
            () => {
              C("dr", "sm", true);
              C("say", "sm", true);
              C("lab", "bots", true);
              $("pick").innerHTML = PICK;
              show("pick");
              tone(180, 0.7, { to: 720, w: "sine", v: 0.15 });
              tone(980, 0.6, { at: 0.35, v: 0.1 });
            },
          ],
          [IRO + "に ひかる <b>クリスタル</b>を<br>とびらに はめると、うごきだすのじゃ！", () => (hide("pick"), fuse())],
          [
            "きみに クリスタルを あげよう！<br>いまは まだ とうめいじゃ。",
            () => {
              botsOff();
              C("lab", "gm", true);
              gem(0);
              [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.8, { at: i * 0.08, v: 0.11 }));
            },
          ],
          [
            RULE,
            async () => {
              for (const n of [1, 2, 3, 4, 7]) {
                if (li !== 4) return;
                gem(n);
                pulse();
                ding();
                await wait(420);
              }
            },
          ],
          ["でも、" + DAY(1) + "でも " + R("休", "やす") + "むと、<br>クリスタルは とうめいに もどってしまう。<br>がんばるんじゃぞ！", () => gem(0)],
        ];
      let said = !first,
        tid;
      const speak = (h) => {
        const box = $("say");
        box.innerHTML = "<span>" + h + "</span>";
        show("say");
        const words = box.firstChild,
          late = letters(h, 1500);
        if (late) {
          words.style.visibility = "hidden";
          late.then(() => {
            words.style.visibility = "";
            if (words.isConnected) fitWords(box);
          });
        }
        fitWords(box);
        $("dr").classList.add("tk");
        clearTimeout(tid);
        tid = setTimeout(() => $("dr").classList.remove("tk"), 1300);
        for (let i = 0; i < 7; i++) tone(230 + Math.random() * 190, 0.07, { at: i * 0.085, w: "square", v: 0.035 });
      };
      const fitWords = (box) => {
        // Lines break only where the words say so; a wide font shrinks a little instead.
        box.style.setProperty("--fit", 1);
        const style = getComputedStyle(box),
          room = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
          width = box.firstChild.offsetWidth;
        if (width > room) box.style.setProperty("--fit", (room / width) * 0.99);
      };
      // ロボットが足元から光になり、パイプを通ってマシーンへ入る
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
        HEX = [
          [838, 412],
          [720, 205],
          [480, 205],
          [362, 412],
          [482, 617],
          [718, 617],
        ],
        SEG = PIPE.slice(1).map((p, i) => Math.hypot(p[0] - PIPE[i][0], p[1] - PIPE[i][1])),
        LEN = SEG.reduce((a, b) => a + b);
      const at = (u) => {
        let d = Math.max(0, Math.min(1, u)) * LEN,
          i = 0;
        while (i < SEG.length - 1 && d > SEG[i]) d -= SEG[i++];
        const q = d / SEG[i],
          a = PIPE[i],
          b = PIPE[i + 1];
        return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];
      };
      const suck = () =>
        new Promise((done) => {
          const v = $("lv").getContext("2d"),
            T0 = performance.now(),
            D = 1.9,
            FL = 1.15,
            END = 3.5,
            sp = [];
          let pv = T0;
          const R0 = ["rl", "rr"].map((i) => $(i)),
            col = ["#b77bff", "#ff7ac0"];
          const box = R0.map((e) => {
            const a = e.getBoundingClientRect(),
              b = $("s").getBoundingClientRect(),
              k = 1200 / b.width;
            return { x: (a.left - b.left) * k, y: (a.top - b.top) * k, w: a.width * k, h: a.height * k };
          });
          const f = () => {
            const n = performance.now(),
              t = (n - T0) / 1000,
              dt = Math.min(0.05, (n - pv) / 1000);
            pv = n;
            v.globalCompositeOperation = "source-over";
            v.clearRect(0, 0, 1200, 900);
            v.globalCompositeOperation = "lighter";
            const p = Math.max(0, Math.min(1, (t - 0.35) / D));
            R0.forEach((e, s) => {
              const m = s ? 1 : -1,
                b = box[s],
                X = (x) => (s ? x : 1200 - x),
                cut = b.y + b.h * (0.97 - 0.94 * p);
              e.style.filter = `brightness(${1.08 + p * 0.4}) drop-shadow(0 0 .3em ${col[s]})`;
              e.style.clipPath = `inset(-5% -5% ${3 + 94 * p}% -5%)`;
              if (p >= 1) e.style.opacity = 0;
              const cx = b.x + b.w / 2;
              if (t < 0.45) {
                v.globalAlpha = 1 - t / 0.45;
                v.strokeStyle = "#fff";
                v.lineWidth = 6;
                v.beginPath();
                v.ellipse(X(1033), 650, 95 * (0.4 + t * 1.6), 20 * (0.4 + t * 1.6), 0, 0, 7);
                v.stroke();
              }
              if (p > 0 && p < 1) {
                // 消えていく境目の光
                v.globalAlpha = 1;
                const w = b.w * (0.36 + 0.1 * Math.sin(p * 9)),
                  q = v.createRadialGradient(cx, cut, 4, cx, cut, w);
                q.addColorStop(0, "#ffffff");
                q.addColorStop(0.25, col[s]);
                q.addColorStop(1, col[s] + "00");
                v.save();
                v.translate(0, cut * 0.86);
                v.scale(1, 0.14);
                v.fillStyle = q;
                v.fillRect(cx - w, cut - w, w * 2, w * 2);
                v.restore();
                for (let i = 0; i < 7; i++)
                  sp.push({
                    s,
                    x: cx + (Math.random() - 0.5) * b.w * 0.62,
                    y: cut + Math.random() * 26,
                    o: t,
                    d: 0.45 + Math.random() * 0.35,
                    r: 2 + Math.random() * 5,
                    j: Math.random(),
                  });
              }
              // カプセルの中の光の柱
              const col_ = Math.max(0, Math.min(1, (t - 0.5) / 0.5)) * Math.max(0, Math.min(1, (D + 0.75 - t) / 0.4));
              if (col_) {
                v.globalAlpha = col_ * 0.3;
                const q = v.createLinearGradient(X(1033) - 62, 0, X(1033) + 62, 0);
                q.addColorStop(0, col[s] + "00");
                q.addColorStop(0.5, col[s]);
                q.addColorStop(1, col[s] + "00");
                v.fillStyle = q;
                v.fillRect(X(1033) - 62, 325, 124, Math.max(0, cut - 325 + 10));
              }
              // パイプの中を流れる光
              const hd = (t - 0.85) / FL,
                tl = (t - (D + 0.65)) / 0.8;
              if (hd > 0 && tl < 1) {
                const u0 = Math.max(0, tl),
                  u1 = Math.min(1, hd);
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
                    const [x, y] = at(u0 + ((u1 - u0) * i) / 40);
                    i ? v.lineTo(X(x), y) : v.moveTo(X(x), y);
                  }
                  v.stroke();
                }
                for (let i = 0; i < 6; i++) {
                  const u = (t * 1.1 + i / 6) % 1;
                  if (u > u0 && u < u1) {
                    const [x, y] = at(u),
                      q = v.createRadialGradient(X(x), y, 1, X(x), y, 30);
                    q.addColorStop(0, "#fff");
                    q.addColorStop(1, col[s] + "00");
                    v.globalAlpha = 1;
                    v.fillStyle = q;
                    v.fillRect(X(x) - 30, y - 30, 60, 60);
                  }
                }
              }
            });
            for (let i = sp.length; i--;) {
              const a = sp[i],
                q = (t - a.o) / a.d;
              if (q >= 1) {
                sp.splice(i, 1);
                continue;
              }
              const tx = a.s ? 1035 : 165,
                x = a.x + (tx - a.x) * q * q * (0.6 + 0.4 * a.j),
                y = a.y + (325 - a.y) * q * q;
              v.globalAlpha = 1 - q * 0.4;
              v.fillStyle = a.j > 0.6 ? "#fff" : col[a.s];
              v.beginPath();
              v.ellipse(x, y, a.r * (1 - q * 0.5), a.r * (1 + q * 2.6), 0, 0, 7);
              v.fill();
            }
            // 力がたまるマシーン
            const pw = Math.max(0, Math.min(1, (t - 1.9) / 1.4));
            if (pw) {
              for (const [w, a, c] of [
                [44, 0.3, "#c18bff"],
                [20, 0.5, "#ff9ad2"],
                [7, 1, "#fff"],
              ]) {
                v.globalAlpha = a * pw * (0.8 + 0.2 * Math.sin(t * 40));
                v.strokeStyle = c;
                v.lineWidth = w * pw;
                v.lineJoin = "miter";
                v.beginPath();
                HEX.forEach(([x, y], i) => (i ? v.lineTo(x, y) : v.moveTo(x, y)));
                v.closePath();
                v.stroke();
              }
            }
            v.globalAlpha = 1;
            $("lab").classList.toggle("shk", t > 2.5 && t < END);
            if (t < END) requestAnimationFrame(f);
            else {
              v.clearRect(0, 0, 1200, 900);
              done();
            }
          };
          f();
        });
      const botsOff = () => {
        C("lab", "bots", false);
        ["rl", "rr"].forEach((i) => ($(i).style.cssText = ""));
      };
      const fuse = async () => {
        busy = true;
        C("say", "end", true);
        C("lab", "bots", true);
        C("lab", "gm", true);
        gem(7);
        pulse();
        ding();
        await wait(1000);
        C("lab", "in", true);
        tone(300, 0.8, { to: 900, w: "sine", v: 0.12 });
        await wait(820);
        tone(110, 0.35, { to: 50, w: "square", v: 0.14 });
        tone(1568, 0.7, { v: 0.14 });
        pulse();
        await wait(520);
        // 光になる→吸い上げ→たまる
        tone(220, 2.1, { at: 0.3, to: 1760, w: "sine", v: 0.09, up: 0.5 });
        for (let i = 0; i < 14; i++) tone(900 + i * 130 + Math.random() * 90, 0.22, { at: 0.4 + i * 0.13, w: "sine", v: 0.035 });
        wind(2.4, 300, 4200, 0.35, 1.6);
        tone(60, 1.9, { at: 1.7, to: 420, w: "sawtooth", v: 0.09, up: 1.6 });
        await suck();
        // 扉が開いて光があふれる
        tone(90, 0.5, { to: 38, w: "square", v: 0.2 });
        wind(0.9, 3500, 400, 0.45, 0.05);
        C("lab", "op", true);
        C("lab", "gm", false);
        await wait(850);
        const F = $("fl").style;
        F.transition = "opacity .18s";
        F.opacity = 1;
        [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 1.3, { at: i * 0.07, v: 0.13 }));
        await wait(520);
        botsOff();
        F.transition = "opacity 1s";
        F.opacity = 0;
        await wait(900);
        C("lab", "op", false);
        C("lab", "in", false);
        await wait(900);
        busy = false;
        C("say", "end", false);
      };
      const talk = () => {
        li++;
        C("say", "end", false);
        if (li >= TALK.length) {
          said = true;
          return rest();
        }
        speak(TALK[li][0]);
        if (TALK[li][1]) TALK[li][1]();
        fitWords($("say")); // The box gets narrower when the professor steps aside.
      };
      const ding = () => {
        const f = 392 * 2 ** ([0, 2, 4, 5, 7, 9, 12][lit - 1] / 12);
        tone(f, 0.7, { v: 0.15 });
        tone(f * 1.5, 0.7, { at: 0.06, v: 0.1 });
      };
      const AT = (n) => "あと <b>" + DAY(n) + "</b>！ ",
        CHEER = {
          0: AT(5) + "きょうの クエストから<br>はじめるのじゃ！",
          1: AT(4) + "いい スタートじゃ！<br>そのちょうしじゃ！",
          2: AT(3) + "ひかりが ふえてきたのう！<br>どんどん いくのじゃ！",
          3: AT(2) + "はんぶんを こえたぞ！<br>きみなら できるのじゃ！",
          4: AT(1) + (options.doneToday ? "あしたは" : "きょうの クエストで") + "<br>のこりの ひかりが ぜんぶ ともるぞ！",
        },
        TOMORROW = AT(DAYS) + "あしたの クエストから<br>はじめるのじゃ！",
        LOST = "とうめいに もどってしまったのう…。<br>だいじょうぶ！ また あつめるのじゃ！";
      if (options.kind !== "charge") letters([...(first ? [PICK, ...TALK.map(([words]) => words)] : []), ...Object.values(CHEER), TOMORROW, LOST, RULE].join(""), 9000);
      let lost = Boolean(options.lost),
        more = null;
      const rest = () => {
        // After a missed day the professor says one more thing: the rule, which may be forgotten.
        if (lost) {
          speak(LOST);
          kt = setTimeout(() => (more = () => closing(RULE)), 600);
        } else closing(!lit && options.doneToday ? TOMORROW : CHEER[lit]);
        (first ? options.onInvited : options.onArrived)?.();
        show("bk");
      };
      const closing = (words) => {
        more = null;
        C("say", "end", true);
        C("say", "ask", true);
        speak(words);
        // Whenever the way on is to leave, the words themselves carry the button.
        // It comes a little later, so that a tap on the words before does not leave.
        kt = setTimeout(() => show("ok"), 600);
      };
      // 亜空間：クエスト達成のあと、クリスタルに光が1つ入る
      const SG = GI.map((x) => {
          const i = new Image();
          i.src = x.src;
          i.alt = "";
          $("sg").append(i);
          return i;
        }),
        NAME = ["むらさき", "あいいろ", "あおいろ", "みどり", "きいろ", "オレンジ", "あかいろ"],
        YAY = ["やったね！", "いいかんじ！", "はんぶん こえたよ！", "つぎで かんせいだよ！"];
      let sv,
        ss = [],
        orbs = [],
        ring = [],
        sT = 0;
      const sgem = (n) => SG.forEach((x, i) => x.classList.toggle("on", i === n));
      const STAR = [...Array(70)].map(() => ({
        a: Math.random() * 6.283,
        r: Math.random(),
        v: 0.04 + Math.random() * 0.09,
        z: 1 + Math.random() * 2.6,
      }));
      const subFx = (dt) => {
        const v = sv,
          cx = 600,
          cy = 375;
        sT += dt;
        v.globalCompositeOperation = "source-over";
        v.globalAlpha = 1;
        v.clearRect(0, 0, 1200, 900);
        v.globalCompositeOperation = "lighter";
        for (const q of STAR) {
          q.r += q.v * dt * (0.4 + q.r);
          if (q.r > 1) {
            q.r = 0.04;
            q.a = Math.random() * 6.283;
          }
          const a = q.a + q.r * 1.1,
            x = cx + Math.cos(a) * q.r * 820,
            y = cy + Math.sin(a) * q.r * 700;
          // The lights fly in front of the crystal; the stars stay clear of it.
          if (q.r < 0.2) continue;
          v.globalAlpha = Math.min(1, (q.r - 0.2) * 3) * 0.75;
          v.fillStyle = "#dfe4ff";
          v.beginPath();
          v.arc(x, y, q.z * (0.5 + q.r), 0, 7);
          v.fill();
        }
        for (let i = 0; i < lit; i++) {
          const a = sT * 0.55 + (i * 6.283) / Math.max(1, lit),
            x = cx + Math.cos(a) * 270,
            y = cy + Math.sin(a) * 78 + Math.sin(sT * 1.4 + i) * 10,
            k = Math.sin(a) * 0.35 + 0.85,
            q = v.createRadialGradient(x, y, 1, x, y, 30 * k);
          q.addColorStop(0, "#fff");
          q.addColorStop(0.28, K[i]);
          q.addColorStop(1, K[i] + "00");
          v.globalAlpha = k;
          v.fillStyle = q;
          v.fillRect(x - 32, y - 32, 64, 64);
        }
        for (const orb of orbs) {
          orb.t += dt;
          const u = Math.min(1, orb.t / orb.d),
            e = u * u * (3 - 2 * u),
            R_ = (1 - e) * 470,
            a = 2.2 + orb.a + e * 7.5,
            x = cx + Math.cos(a) * R_,
            y = cy + Math.sin(a) * R_ * 0.8 + (1 - e) * 90;
          for (let i = 0; i < 5; i++)
            ss.push({
              x,
              y,
              vx: (Math.random() - 0.5) * 90,
              vy: (Math.random() - 0.5) * 90,
              t: 0,
              d: 0.5 + Math.random() * 0.5,
              k: Math.random() < 0.4 ? "#fff" : orb.k,
              r: 3 + Math.random() * 7,
            });
          const rr = 70 + 20 * Math.sin(sT * 22),
            q = v.createRadialGradient(x, y, 3, x, y, rr);
          q.addColorStop(0, "#fff");
          q.addColorStop(0.22, "#fff");
          q.addColorStop(0.4, orb.k);
          q.addColorStop(1, orb.k + "00");
          v.globalAlpha = 1;
          v.fillStyle = q;
          v.fillRect(x - 95, y - 95, 190, 190);
        }
        ring = ring.filter((q) => (q.t += dt) < q.d);
        for (const q of ring) {
          const u = q.t / q.d;
          v.globalAlpha = (1 - u) ** 1.5;
          v.strokeStyle = q.k;
          v.lineWidth = 26 * (1 - u) + 2;
          v.beginPath();
          const w = q.w * (0.25 + u),
            h = w * 1.28;
          v.moveTo(cx, cy - h);
          v.lineTo(cx + w, cy);
          v.lineTo(cx, cy + h);
          v.lineTo(cx - w, cy);
          v.closePath();
          v.stroke();
        }
        ss = ss.filter((q) => (q.t += dt) < q.d);
        for (const q of ss) {
          const u = q.t / q.d;
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          v.globalAlpha = 1 - u;
          v.fillStyle = q.k;
          const z = q.r * (1 - u * 0.6);
          v.beginPath();
          if (q.s) {
            v.moveTo(q.x, q.y - z * 2.6);
            v.lineTo(q.x + z * 0.5, q.y - z * 0.5);
            v.lineTo(q.x + z * 2.6, q.y);
            v.lineTo(q.x + z * 0.5, q.y + z * 0.5);
            v.lineTo(q.x, q.y + z * 2.6);
            v.lineTo(q.x - z * 0.5, q.y + z * 0.5);
            v.lineTo(q.x - z * 2.6, q.y);
            v.lineTo(q.x - z * 0.5, q.y - z * 0.5);
          } else v.arc(q.x, q.y, z, 0, 7);
          v.fill();
        }
      };
      const toSub = () => {
        sv = $("sv").getContext("2d");
        ss = [];
        ring = [];
        orbs = [];
        hide("lab", "dr", "say", "t", "env");
        $("bg").className = "dark";
        $("st1").className = $("st2").className = "";
        sgem(lit);
        C("sub", "full", false);
        $("sub").style.setProperty("--g", lit ? K[lit - 1] : "#8a7bff");
        show("sub");
        mode = "sub";
      };
      const charge = async () => {
        busy = true;
        const F = $("fl").style;
        F.transition = "opacity .25s";
        F.opacity = 1;
        await wait(270);
        toSub();
        F.transition = "opacity .8s";
        F.opacity = 0;
        tone(196, 3, { w: "sine", v: 0.06, up: 1 });
        tone(294, 3, { w: "sine", v: 0.05, up: 1 });
        await wait(1300);
        const c = lit;
        // The last day lights every colour that is left, all at once.
        const next = c + 1 < DAYS ? c + 1 : 7,
          colors = K.slice(c, next);
        orbs = colors.map((k, i) => ({ t: 0, d: 1.5, k, a: (i * 6.283) / colors.length }));
        tone(330, 1.5, { to: 1320, w: "sine", v: 0.1, up: 0.9 });
        wind(1.5, 500, 3600, 0.18, 1.1);
        await wait(1500);
        orbs = [];
        lit = next;
        sgem(lit);
        gem(lit);
        $("sub").style.setProperty("--g", K[c]);
        colors.forEach((k, i) => ring.push({ t: -0.14 * i, d: 0.9, k, w: 330 }));
        ring.push({ t: -0.12, d: 1, k: "#fff", w: 250 });
        for (let i = 0; i < 70; i++) {
          const a = Math.random() * 6.283,
            p = 140 + Math.random() * 520;
          ss.push({
            x: 600,
            y: 375,
            vx: Math.cos(a) * p,
            vy: Math.sin(a) * p,
            t: 0,
            d: 0.6 + Math.random() * 0.9,
            k: i % 3 ? colors[i % colors.length] : "#fff",
            r: 3 + Math.random() * 7,
            s: i % 2,
          });
        }
        $("sg").animate(
          [
            { scale: 1, filter: "brightness(3)" },
            { scale: 1.2, filter: "brightness(1.8)" },
            { scale: 1, filter: "brightness(1)" },
          ],
          { duration: 750, easing: "ease-out" },
        );
        kira();
        ding();
        await wait(650);
        if (lit === 7) {
          C("sub", "full", true);
          [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 1.4, { at: i * 0.1, v: 0.14 }));
          $("st1").innerHTML = IRO + " そろった！";
          $("st2").innerHTML = "クリスタル " + R("完成", "かんせい") + "！ " + R("合体", "がったい") + R("研究所", "けんきゅうじょ") + "へ いこう！";
        } else {
          $("st1").innerHTML = "あと " + DAY(DAYS - lit) + "！";
          $("st2").innerHTML = '<span style="color:color-mix(in srgb,' + K[c] + ' 55%,#fff)">' + NAME[c] + "</span>の ひかりが ふえたよ！ " + YAY[c];
        }
        $("st1").className = "go";
        await wait(260);
        $("st2").className = "go";
        await wait(700);
        busy = false;
        show("go");
        timer = setTimeout(done, 7000);
      };
      $("say").onclick = () => {
        if (more) more();
        else if (!busy && !said) talk();
      };
      let timer = 0,
        left = false;
      const done = () => {
        if (left) return;
        left = true;
        out?.gain.setTargetAtTime(0, out.context.currentTime, 0.12);
        clearTimeout(timer);
        clearTimeout(ht);
        clearTimeout(kt);
        resolve();
      };
      $("go").onclick = done;
      $("bk").onclick = done;
      $("ok").onclick = done;
      $("ex").onclick = () => options.onExit?.();
      hide("env", "lab");
      gem(options.lights);
      stop = () => {
        alive = false;
        done();
        clearTimeout(timer);
        clearTimeout(ht);
        clearTimeout(kt);
        clearTimeout(tid);
        fusion?.remove();
      };
      start = () => ({ invite: toEnv, visit: toCard, charge })[options.kind]();
    }
  }
  root.MQFusionLabScene = { preload, ready, readyPlay, mount };
})(globalThis);
