// MQ-80: the sounds of the fusion, made on the spot. Only the robot's voice is a recording.
(function (root) {
  "use strict";
  const { T, WL, LEAD, PILLAR, rng } = root.MQFusionArt;
  // 効果音はその場で作る（音のファイルは声だけ）。声がはっきり聞こえるよう、声の間は小さくする
  function schedule(ax, out, q, voice, t0) {
    const sfx = ax.createGain(),
      lim = ax.createDynamicsCompressor();
    lim.threshold.value = -10;
    lim.ratio.value = 8;
    lim.attack.value = 0.003;
    lim.release.value = 0.15;
    const post = ax.createGain();
    post.gain.value = 0.34;
    sfx.connect(lim);
    lim.connect(post);
    post.connect(out);
    const g = sfx.gain;
    g.setValueAtTime(0.8, t0);
    for (const [a, b] of [
      [T.say, T.say + 0.74],
      [T.name, T.fin - 0.06],
    ]) {
      g.setValueAtTime(0.8, t0 + a - 0.06);
      g.linearRampToValueAtTime(0.3, t0 + a);
      g.setValueAtTime(0.3, t0 + b);
      if (b < T.wep) g.linearRampToValueAtTime(0.8, t0 + b + 0.06);
    }
    g.setValueAtTime(0.3, t0 + T.fin - 0.05);
    g.linearRampToValueAtTime(1, t0 + T.fin);
    const len = ax.sampleRate * 2,
      nb = ax.createBuffer(1, len, ax.sampleRate),
      d = nb.getChannelData(0),
      r = rng(4);
    for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
    const env = (t, du, v, at = 0.01) => {
      const e = ax.createGain();
      e.gain.setValueAtTime(0.0001, t);
      e.gain.exponentialRampToValueAtTime(v, t + Math.min(at, du * 0.9));
      e.gain.exponentialRampToValueAtTime(v * 0.12, Math.max(t + du * 0.75, t + Math.min(at, du * 0.9) + 0.005));
      e.gain.linearRampToValueAtTime(0, t + du + 0.002);
      e.connect(sfx);
      return e;
    };
    const noise = (t, du, f0, f1, v, type = "bandpass", Q = 1, at) => {
      t += t0;
      const s = ax.createBufferSource(),
        f = ax.createBiquadFilter();
      s.buffer = nb;
      s.loop = true;
      f.type = type;
      f.Q.value = Q;
      f.frequency.setValueAtTime(f0, t);
      f.frequency.exponentialRampToValueAtTime(f1, t + du);
      s.connect(f);
      f.connect(env(t, du, v, at));
      s.start(t);
      s.stop(t + du + 0.01);
    };
    const tone = (t, du, f0, f1, v, type = "sine", at) => {
      t += t0;
      const o = ax.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + du);
      o.connect(env(t, du, v, at));
      o.start(t);
      o.stop(t + du + 0.01);
    };
    const E = T.eye;
    tone(0, E, 48, 290, 0.75, "sawtooth", 0.5);
    tone(0, E, 48.7, 296, 0.6, "sawtooth", 0.5);
    tone(0, E, 97, 585, 0.3, "triangle", 0.9);
    noise(0, E, 160, 1500, 1.5, "bandpass", 1.4, 1.2);
    tone(0, E, 40, 70, 0.9, "sine", 0.3); // ためる
    noise(T.eye, 0.35, 2600, 260, 1.3);
    tone(T.eye, 0.5, 150, 38, 1.5);
    tone(T.eye + 0.05, 0.45, 70, 60, 0.5, "sawtooth"); // 目のアップ
    const w = T.wep,
      L = WL,
      id = q.id,
      w5 = w + LEAD;
    if (id === "02" || id === "08") {
      noise(w, LEAD, 180, 1700, 1.3, "lowpass", 0.7, 0.45);
      tone(w, LEAD, 52, 170, 0.7, "sawtooth", 0.45);
    }
    if (id === "16") {
      noise(w, 0.12, 1500, 6000, 1.2, "bandpass", 0.8, 0.1);
      tone(w + L * 0.1, 0.45, 2600, 1900, 0.3, "triangle");
      noise(w + 0.15, 0.6, 300, 1500, 0.6, "bandpass", 1, 0.5);
      const s = w5 + L * 0.24;
      for (const k of [0, 0.2]) {
        noise(s + k, 0.26, 7500, 500, 2.2, "bandpass", 0.7, 0.02);
        tone(s + k, 0.24, 3200, 220, 0.45, "sawtooth");
        noise(s + k + 0.05, 0.3, 5200, 3000, 0.5, "highpass", 0.7);
      }
      tone(s + 0.36, 0.6, 200, 36, 1.7);
      noise(s + 0.36, 0.6, 5200, 200, 2, "lowpass", 0.7);
      for (let i = 0; i < 7; i++) noise(s + 0.4 + i * 0.06, 0.045, 6500 - i * 500, 3000, 0.9 * (1 - i / 9), "bandpass", 3);
    }
    if (id === "02") {
      noise(w5 + L * 0.02, 0.4, 5000, 350, 2, "bandpass", 0.6, 0.05);
      tone(w5 + L * 0.02, 0.35, 260, 60, 0.8, "triangle");
      for (const [a, x, h] of PILLAR)
        if (h > 600) {
          noise(w5 + L * a, 0.34, 500 + h, 260, h / 620, "bandpass", 0.6, 0.05);
          tone(w5 + L * a, 0.22, 150, 48, h / 900);
        }
      tone(w5 + L * 0.5, 0.8, 170, 34, 1.7);
      noise(w5 + L * 0.5, 0.8, 3600, 160, 2.2, "lowpass", 0.6, 0.03);
    }
    const bang = (t, f = 180) => {
      tone(t, 0.6, f, 34, 1.7);
      noise(t, 0.6, 4800, 180, 2, "lowpass", 0.7);
    }; // 大爆発
    if (id === "20") {
      for (let i = 0; i < 30; i++) {
        const p = (i / 30) ** 0.75;
        noise(w + 1.1 * p, 0.08, 700 + i * 70, 2100 + i * 105, 1.1, "bandpass", 2);
      }
      noise(w, 1.12, 500, 4200, 1, "bandpass", 0.8, 1);
      bang(w5 + 0.62);
      noise(w5 + 0.64, 0.4, 7000, 1800, 1, "bandpass", 1);
    }
    if (id === "19") {
      tone(w, 0.84, 90, 1000, 0.4, "sawtooth", 0.75);
      for (const k of [0.34, 0.46]) {
        tone(w5 + k, 0.34, 2400, 150, 0.55, "sawtooth");
        noise(w5 + k, 0.3, 6000, 500, 1.3);
        tone(w5 + k, 0.2, 160, 50, 0.9);
      }
      bang(w5 + 0.74);
    }
    if (id === "08") {
      noise(w5, L * 0.5, 300, 5200, 1.9, "bandpass", 1, L * 0.46);
      tone(w5, L * 0.48, 160, 1100, 0.35, "sawtooth", L * 0.44);
      bang(w5 + L * 0.5, 210);
    }
    if (id === "06") {
      tone(w, 1.08, 50, 800, 0.5, "sawtooth", 1);
      tone(w, 1.08, 100, 1500, 0.3, "sine", 1);
      noise(w, 1.08, 400, 5000, 0.8, "bandpass", 1, 1);
      bang(w5 + 0.6, 150);
      tone(w5 + 0.6, 0.55, 1500, 120, 0.5, "sawtooth");
    }
    const f = T.fin;
    tone(f, 1.3, 130, 32, 1.5);
    tone(f, 0.35, 300, 60, 0.7, "triangle");
    noise(f, 1.5, 3200, 110, 1.5, "lowpass", 0.7);
    noise(f + 0.12, 1.1, 900, 90, 0.8, "lowpass", 0.7); // 一撃
    for (let i = 0; i < 9; i++) noise(f + 0.2 + i * 0.09 + 0.03 * r(), 0.13, 500 + 700 * r(), 140, 0.55 * (1 - i / 11), "lowpass"); // 岩
    if (id === "02" || id === "16") noise(f, 0.5, 7000, 900, 0.8);
    if (id === "02") noise(f + 0.2, 2.4, 700, 260, 0.5, "bandpass", 0.6, 0.3);
    if (id === "20") for (let i = 0; i < 22; i++) noise(f + 0.15 + i * 0.1, 0.09, 1500, 2900, 0.5 * (1 - i / 24), "bandpass", 2);
    if (id === "19" || id === "06") {
      tone(f, 1.5, id === "06" ? 420 : 700, id === "06" ? 90 : 130, 0.5, "sawtooth");
      noise(f, 1.9, 2600, 500, 0.7, "bandpass", 0.7);
    }
    if (id === "08") {
      tone(f, 1.4, 1240, 1180, 0.3, "triangle");
      tone(f, 1.1, 1870, 1790, 0.18, "sine");
    }
    if (voice) {
      // 声は1つの録音。「グランド」と技名のすき間（いちばん静かな所）で分け、それぞれの時刻に鳴らす
      const x = voice.getChannelData(0),
        sr = voice.sampleRate,
        n = (sr * 0.01) | 0;
      let cut = 0.72,
        best = 9;
      for (let a = 0.62; a < 0.86; a += 0.005) {
        let e = 0;
        for (let i = 0, j = (a * sr) | 0; i < n; i++) e += Math.abs(x[j + i] || 0);
        if (e / n < best - 1e-5) {
          best = e / n;
          cut = a + 0.005;
        }
      }
      for (const [at, from, to] of [
        [T.say, 0, cut],
        [T.name, cut, voice.duration],
      ]) {
        const s = ax.createBufferSource();
        s.buffer = voice;
        s.connect(out);
        s.start(t0 + at, from, to - from);
      }
    }
    return sfx;
  }

  // ax: the app's audio context. out: where every sound of the scene goes.
  function create(ax, out) {
    let bus = null;
    const SOFT = Float32Array.from({ length: 4097 }, (_, i) => {
      const x = (i / 2048 - 1) * 2,
        a = Math.abs(x);
      return a < 0.7 ? x : Math.sign(x) * (0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27));
    });
    const newBus = () => {
      if (!ax) return;
      if (bus)
        try {
          bus.disconnect();
        } catch {}
      bus = ax.createGain();
      const q = ax.createGain(),
        l = ax.createWaveShaper();
      q.gain.value = 0.5;
      l.curve = SOFT;
      bus.connect(q).connect(l).connect(out);
    }; // 重なって大きくなりすぎた所だけ、なめらかに丸めて音割れを防ぐ
    const tone = (f, d, o = {}) => {
      if (!ax || !bus) return;
      const t = ax.currentTime + (o.at || 0),
        s = ax.createOscillator(),
        a = ax.createGain();
      s.type = o.w || "triangle";
      s.frequency.setValueAtTime(f, t);
      if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + d);
      a.gain.setValueAtTime(1e-4, t);
      a.gain.exponentialRampToValueAtTime(o.v || 0.16, t + (o.up || 0.015));
      a.gain.exponentialRampToValueAtTime(1e-4, t + d);
      s.connect(a).connect(bus);
      s.start(t);
      s.stop(t + d + 0.05);
    };
    const wind = (d, f, to, v, up, type = "bandpass") => {
      if (!ax || !bus) return;
      const n = (ax.sampleRate * d) | 0,
        b = ax.createBuffer(1, n, ax.sampleRate),
        x = b.getChannelData(0);
      for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
      const s = ax.createBufferSource(),
        q = ax.createBiquadFilter(),
        a = ax.createGain(),
        t = ax.currentTime;
      s.buffer = b;
      q.type = type;
      q.Q.value = 0.8;
      q.frequency.setValueAtTime(f, t);
      q.frequency.exponentialRampToValueAtTime(to, t + d * 0.85);
      a.gain.setValueAtTime(0.001, t);
      a.gain.exponentialRampToValueAtTime(v, t + up);
      a.gain.exponentialRampToValueAtTime(0.001, t + d);
      s.connect(q).connect(a).connect(bus);
      s.start();
    };
    const pop = () => tone(880, 0.16, { to: 1320, v: 0.12 }),
      thud = (v = 0.5) => {
        tone(120, 0.5, { to: 32, w: "sine", v });
        wind(0.35, 900, 90, v * 0.7, 0.01, "lowpass");
      },
      low = (fs, d, v = 0.1, at = 0, up = 0.03, cut = 900) => {
        // 低くて太い音。高い所は削る
        if (!ax || !bus) return;
        const q = ax.createBiquadFilter();
        q.type = "lowpass";
        q.frequency.value = cut;
        q.connect(bus);
        const t = ax.currentTime + at;
        for (const f of fs)
          for (const k of [0.995, 1.006]) {
            const s = ax.createOscillator(),
              a = ax.createGain();
            s.type = "sawtooth";
            s.frequency.value = f * k;
            a.gain.setValueAtTime(1e-4, t);
            a.gain.exponentialRampToValueAtTime(v, t + up);
            a.gain.exponentialRampToValueAtTime(1e-4, t + d);
            s.connect(a).connect(q);
            s.start(t);
            s.stop(t + d + 0.05);
          }
      };
    // 大きな部屋の響き（1つを使い回す）と、音を押しつぶして太くする仕組み。drive が大きいほど、歪んで重くなる。大きさは level を超えない
    const REV = new WeakMap(),
      verb = () => {
        if (!REV.has(bus)) {
          const n = (ax.sampleRate * 2.4) | 0,
            b = ax.createBuffer(2, n, ax.sampleRate);
          for (let c = 0; c < 2; c++) {
            const x = b.getChannelData(c);
            let l = 0;
            for (let i = 0; i < n; i++) {
              const u = i / n;
              l += (Math.random() * 2 - 1 - l) * (0.5 - 0.42 * u);
              x[i] = l * (1 - u) ** 3.2;
            }
          }
          const v = ax.createConvolver();
          v.buffer = b;
          v.connect(bus);
          REV.set(bus, v);
        }
        return REV.get(bus);
      };
    const TANH = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 4));
    const press = (drive, level, wet, f) => {
      if (!ax || !bus) return;
      const out = bus,
        rv = verb(),
        i = ax.createGain(),
        s = ax.createWaveShaper(),
        o = ax.createGain(),
        w = ax.createGain();
      i.gain.value = drive / 4;
      s.curve = TANH;
      o.gain.value = level;
      w.gain.value = wet;
      i.connect(s).connect(o).connect(out);
      o.connect(w).connect(rv);
      bus = i;
      try {
        f();
      } finally {
        bus = out;
      }
    };
    // 重い金属がはまる音。p：0＝最初の足（小さく短い「ガシャ」）→ 1＝最後（低く長く響く「ズガシャーン」）。進むほど、低い・長い・厚い・響く
    const metal = (p) => {
      const L = 0.75 + 2.4 * p,
        D = 1.12 - 0.5 * p;
      tone(130 * D, 0.35 * L, { to: 38 * D, w: "sine", v: 0.34, up: 0.004 });
      wind(0.14 * L, 1000, 260 * D, 0.5, 0.004);
      [98, 147, 233, 311, 466, 622].forEach((f, i) => tone(f * D, (0.4 - 0.04 * i) * L, { to: f * D * 0.92, w: i % 2 ? "sawtooth" : "square", v: 0.085 / (1 + i * 0.12), up: 0.003 }));
      const at = 0.08 + 0.05 * p;
      [185, 277, 392, 554].forEach((f, i) => tone(f * D, (0.3 - 0.035 * i) * L, { at, to: f * D * 0.94, w: "sawtooth", v: 0.08 / (1 + i * 0.15), up: 0.003 }));
      wind(0.3 * L, 1900 - 900 * p, 420 - 200 * p, 0.34, 0.09);
      if (p >= 0.3) [207, 331, 487].forEach((f, i) => tone(f * D, 0.5 + 1.3 * p - 0.15 * i, { at: 0.02, to: f * D * 0.985, w: "triangle", v: 0.03 + 0.05 * p, up: 0.004 })); // 鉄骨の長い響き
      if (p >= 0.55) {
        const q = (p - 0.55) / 0.45;
        tone(92, 0.7 + 0.9 * q, { to: 27, w: "sine", v: 0.3 + 0.25 * q, up: 0.005 });
        wind(0.7 + 0.9 * q, 520, 70, 0.35 + 0.35 * q, 0.012, "lowpass");
      } // 床がゆれる音
      if (p >= 0.8) {
        low([55, 82.4, 110, 164.8], 1.6, 0.05, 0.02, 0.03, 800);
        wind(0.9, 300, 90, 0.4, 0.2, "lowpass");
      }
    };
    const clang = (v = 0.4, p = 0) => press(1 + 3.2 * p, v, 0.06 + 0.55 * p, () => metal(p));
    const slam = () =>
      press(4.4, 0.8, 0.75, () => {
        metal(1);
        tone(110, 1.8, { to: 26, w: "sine", v: 0.5, up: 0.005 });
        wind(1.6, 1300, 90, 0.5, 0.008, "lowpass");
        low([73.4, 98, 147, 220], 2.4, 0.06, 0.04, 0.05, 900);
      });
    // 部品ごとの重さ：足 → 腰と胸 → 右うで → 左うで → 武器。段が変わるたびに、はっきり一段重くする
    const HEFT = (L, i) => {
      const g = (k) => (/^[LR][abc]$/.test(k) ? 0 : k[0] === "T" ? 1 : k[0] === "A" || k === "LA" ? 2 : k[0] === "B" ? 3 : 4),
        G = g(L[i][0]),
        n = L.slice(0, i).filter((l) => g(l[0]) === G).length,
        p = i === L.length - 1 ? 1 : Math.min(0.94, [0, 0.32, 0.56, 0.76, 0.9][G] + 0.035 * n),
        two = L.filter((l) => l[1] === L[i][1]).length > 1;
      return [(0.29 + 0.5 * p) / (two ? 1.1 : 1), p];
    };
    // 光が、らせんで降りてくる間の、低くうなりながら高まる音。「ドゥン」がだんだん速く、強くなって、着地につながる
    const descend = () =>
      press(4.6, 0.72, 0.55, () => {
        [
          [0, 0.6],
          [0.27, 0.75],
          [0.48, 0.9],
          [0.64, 1],
        ].forEach(([at, v]) => {
          tone(150, 0.26, { at, to: 46, w: "sine", v: 0.5 * v, up: 0.006 });
          tone(98, 0.2, { at, to: 62, w: "square", v: 0.13 * v, up: 0.006 });
        });
        for (const f of [55, 82.4, 110, 164.8]) tone(f, 0.86, { to: f * 1.5, w: "sawtooth", v: 0.075, up: 0.74 });
        wind(0.84, 140, 900, 0.5, 0.76, "lowpass");
      });
    const praise = () => [784, 1047, 1319].forEach((f, i) => tone(f, 0.5, { at: i * 0.11, v: 0.11 }));
    const kira = () =>
      [
        [2093, 0],
        [2637, 0.07],
        [3136, 0.14],
        [4186, 0.21],
      ].forEach(([f, at], i) => tone(f, i === 3 ? 1.5 : 0.5, { at, w: "sine", v: i === 3 ? 0.14 : 0.09, up: 0.004 }));
    const mute = () => {
      if (bus)
        try {
          bus.disconnect();
        } catch {}
      bus = null;
    };
    return {
      newBus,
      mute,
      tone,
      wind,
      pop,
      thud,
      low,
      press,
      clang,
      slam,
      HEFT,
      descend,
      praise,
      kira,
      move: (q, voice) => {
        if (bus) schedule(ax, bus, q, voice, ax.currentTime + 0.02);
      },
    };
  }
  root.MQFusionSound = { create };
})(globalThis);
