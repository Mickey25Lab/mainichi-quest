// MQ-80: the pictures of the fusion: putting the robot together, its entrance and its special move.
// Every function draws one moment: the same time always gives the same picture.
// Loaded only when the crystal is full (see fusion-lab-scene.js). Coordinates are 1448 x 1086.
(function (root) {
  "use strict";
  // 絵の動き。draw(c, tech, t) は時刻 t だけで決まる（同じ t なら同じ絵になる）
  const W = 1448,
    H = 1086,
    WL = 1.18,
    LEAD = 0.5,
    T = { eye: 1.5, say: 2, wep: 2.8, name: 3.3, fin: 4.48, end: 8.4 };
  // 流れ：ウィーンとためる(0〜eye) → 顔のアップ。0.5秒後(say)に「グランド」 → 武器が出て、0.5秒後(name)に技名と攻撃 → 決めの絵(fin)
  // 武器が出てからの「ため」を0.5秒のばす。HOLD＝のばす範囲（もとの秒）。inv は新しい秒→もとの秒
  const HOLD = { 16: [0.12, 0.25], "02": [0, 0], 20: [0.05, 0.42], 19: [0.03, 0.3], "08": [0, 0], "06": [0.05, 0.5] },
    inv = (id, s) => {
      const [a, b] = HOLD[id];
      return s < a ? s : s < b + LEAD ? a + ((s - a) * (b - a)) / (b - a + LEAD) : s - LEAD;
    };
  const TECH = [
    { id: "16", name: "ツインソード", car: "フォーミュラカー", col: ["#fff", "#d08bff", "#7a1fd6", "#1d0638"], from: [800, 533] },
    { id: "02", name: "ブレードスラッシュ", car: "消防車", col: ["#fffbd0", "#ffb02e", "#f0400c", "#3a0a04"], from: [130, 1000] },
    { id: "20", name: "ニンジャスター", car: "ジェット機", col: ["#fff", "#7fdcff", "#1f6dff", "#06143f"], from: [1146, 744] },
    { id: "19", name: "ツインシューター", car: "ヘリコプター", col: ["#fff", "#ff9a8a", "#ff2418", "#3a0505"], from: [731, 420] },
    { id: "08", name: "フックスイング", car: "クレーン車", col: ["#fff", "#b6ff7a", "#2fc91e", "#06260a"], from: [1239, 865] },
    { id: "06", name: "キャノンブラスター", car: "ごみ収集車", col: ["#fff", "#8df0ff", "#12a9ff", "#04203d"], from: [459, 502] },
  ];
  const IMG = {},
    cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
    out = (t) => 1 - (1 - cl(t)) ** 3,
    TAU = Math.PI * 2;
  const rng = (s) => () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rgba = (h, a) => {
    h = h.length === 4 ? h.replace(/[0-9a-f]/g, "$&$&") : h;
    return `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;
  };
  function glow(c, x, y, r, col, a) {
    if (r <= 0 || a <= 0) return;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba("#ffffff", a));
    g.addColorStop(0.25, rgba(col, a * 0.8));
    g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function rock(c, x, y, s, a, k) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.beginPath();
    for (let i = 0; i < 7; i++) {
      const r = s * (0.72 + 0.3 * Math.sin(i * 2.3 + k * 5)),
        b = (i / 7) * TAU;
      c.lineTo(r * Math.cos(b), r * 0.8 * Math.sin(b));
    }
    c.closePath();
    c.fillStyle = "#8a5a2c";
    c.fill();
    c.lineWidth = Math.max(2, s * 0.08);
    c.strokeStyle = "#2b1808";
    c.stroke();
    c.beginPath();
    c.moveTo(-s * 0.5, -s * 0.3);
    c.lineTo(0, s * 0.05);
    c.lineTo(s * 0.55, -s * 0.2);
    c.lineTo(0, -s * 0.6);
    c.closePath();
    c.fillStyle = "#d39a52";
    c.fill();
    c.restore();
  }
  function lines(c, q, t, cx = W / 2, cy = H / 2) {
    // 集中線と、飛び散る岩（グランド＝大地の力）
    c.fillStyle = q.col[3];
    c.fillRect(0, 0, W, H);
    const r = rng(Math.floor(t * 30) * 97 + 7);
    for (let i = 0; i < 90; i++) {
      const a = r() * TAU,
        d = 180 + r() * 420,
        l = 200 + r() * 600;
      c.strokeStyle = [q.col[1], q.col[2], q.col[2], "#b07a35"][i % 4];
      c.globalAlpha = 0.35 + r() * 0.6;
      c.lineWidth = 2 + r() * 9;
      c.beginPath();
      c.moveTo(cx + d * Math.cos(a), cy + d * Math.sin(a));
      c.lineTo(cx + (d + l) * Math.cos(a), cy + (d + l) * Math.sin(a));
      c.stroke();
    }
    c.globalAlpha = 1;
    const k = rng(31);
    for (let i = 0; i < 26; i++) {
      const a = k() * TAU,
        p = (k() + t * 1.3) % 1,
        s = 18 + k() * 46,
        d = p * p * 1050 + 60;
      rock(c, cx + d * Math.cos(a), cy + d * Math.sin(a), s * (0.3 + p * 1.5), a + t * 4 * (k() - 0.5) * 4, i);
    }
  }
  function text(c, s, x, y, size, q, al = 1, align = "center") {
    c.save();
    c.globalAlpha = al;
    c.font = `${size}px "Mique Reggae Fusion",sans-serif`;
    c.textAlign = align;
    c.textBaseline = "middle";
    c.lineJoin = "round";
    c.transform(1, -0.05, -0.12, 1, x, y);
    c.lineWidth = size * 0.3;
    c.strokeStyle = "#150a02";
    c.strokeText(s, 0, 0);
    c.lineWidth = size * 0.16;
    c.strokeStyle = q.col[2];
    c.strokeText(s, 0, 0);
    const g = c.createLinearGradient(0, -size / 2, 0, size / 2);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.55, "#fff6c8");
    g.addColorStop(1, "#ffc21a");
    c.fillStyle = g;
    c.fillText(s, 0, 0);
    c.restore();
  }
  const img = (c, k, x, y, h, a = 0, al = 1) => {
    const i = IMG[k];
    if (!i) return;
    const w = (h * i.width) / i.height;
    c.save();
    c.globalAlpha *= al;
    c.translate(x, y);
    c.rotate(a);
    c.drawImage(i, -w / 2, -h / 2, w, h);
    c.restore();
  };
  function eye(c, q, u) {
    // 目のアップ
    const r = rng(Math.floor(u * 60) + 3);
    c.fillStyle = q.col[3];
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 80; i++) {
      c.fillStyle = [q.col[1], q.col[2], q.col[2], "#b07a35"][i % 4];
      c.globalAlpha = 0.3 + 0.7 * r();
      c.fillRect(r() * W * 1.3 - 300, r() * H, 250 + r() * 700, 2 + r() * 11);
    }
    c.globalAlpha = 1;
    const h = 480 * out(u / 0.14),
      x = (1 - out(u / 0.2)) * 900 - u * 30;
    c.save();
    c.beginPath();
    c.moveTo(0, H / 2 - h / 2 + 40);
    c.lineTo(W, H / 2 - h / 2 - 40);
    c.lineTo(W, H / 2 + h / 2 - 40);
    c.lineTo(0, H / 2 + h / 2 + 40);
    c.closePath();
    c.fillStyle = q.col[3];
    c.fill();
    c.save();
    c.clip();
    if (x > 0) {
      c.save();
      c.translate(x - 18, 0);
      c.scale(-1, 1);
      c.drawImage(IMG["e" + q.id], 0, H / 2 - 262, 1572, 524);
      c.restore();
    }
    c.drawImage(IMG["e" + q.id], x - 20, H / 2 - 262, 1572, 524);
    c.globalCompositeOperation = "lighter";
    const g = cl((u - 0.45) / 0.14) * cl((1.2 - u) / 0.4);
    glow(c, x + 766, H / 2, 620 * g + 1, q.col[1], 0.42 * g);
    c.restore();
    c.lineWidth = 12;
    c.strokeStyle = "#fff";
    c.stroke();
    c.restore();
    const z = cl((u - (T.say - T.eye)) / 0.16);
    if (z > 0) text(c, "グランド", W / 2, H * 0.865, 150 * (1 + 1.2 * (1 - out(z))), q, z);
  }
  // 絵の素材を、その中心 (ax,ay) を (x,y) に合わせて置く
  function put(c, key, ax, ay, x, y, sc, rot = 0, al = 1, sx = 1) {
    if (al <= 0 || sc <= 0) return;
    const w = W * sc,
      h = H * sc;
    c.save();
    c.globalAlpha *= cl(al);
    c.translate(x, y);
    c.rotate(rot);
    c.scale(sx, 1);
    c.drawImage(IMG[key], -w * ax, -h * ay, w, h);
    c.restore();
  }
  // 締めの大爆発：[絵, 絵の中心x, y, 画面のx, y, 2枚目の向き]。決めの絵が出てからも広がりながら消える
  const BOOM = {
    16: ["xvburst", 0.507, 0.497, 724, 543, 0.5, -1],
    20: ["xnburst", 0.5, 0.455, 724, 520, 1.1, 1],
    19: ["xrburst", 0.492, 0.486, 724, 600, 0.6, -1],
    "08": ["xgburst", 0.752, 0.767, 1180, 830, 0.35, 1],
    "06": ["xcblast", 0.5, 0.325, 724, 455, 0.4, -1],
  };
  const bs = (x) => 0.15 + 1.05 * out(x / 0.3) + 0.6 * x;
  function boom(c, q, x, t) {
    // x は 0〜1
    if (x <= 0) return;
    const [k, ax, ay, X, Y, r, m] = BOOM[q.id],
      z = bs(x);
    c.globalCompositeOperation = "source-over";
    put(c, k, ax, ay, X, Y, z * 1.3, r, 0.5 * (1 - x * 0.6), m);
    put(c, k, ax, ay, X, Y, z);
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 3; i++) {
      const p = cl(x * 1.5 - i * 0.13);
      if (p > 0 && p < 1) {
        c.strokeStyle = rgba(q.col[i % 2 ? 1 : 2], 0.85 * (1 - p));
        c.lineWidth = 54 * (1 - p) + 5;
        c.beginPath();
        c.arc(X, Y, 1250 * out(p), 0, TAU);
        c.stroke();
      }
    }
    c.globalCompositeOperation = "source-over";
    const g = rng(63);
    for (let i = 0; i < 20; i++) {
      const a = g() * TAU,
        v = 400 + 1300 * g(),
        e = out(x * 1.1);
      rock(c, X + v * e * Math.cos(a), Y + v * e * Math.sin(a), (14 + 38 * g()) * (0.5 + x), a + t * 9 * (g() - 0.5), i);
    }
  }
  const kick = (u, ...a) => Math.max(0, ...a.map((k) => (u < k ? 0 : 1 - (u - k) / 0.2))); // ぶつかった瞬間の画面の揺れ
  function shake(c, t, v) {
    const r = rng(Math.floor(t * 60) + 9);
    c.translate((r() - 0.5) * v, (r() - 0.5) * v);
  }
  function starCut(c, q, u, t) {
    // 手裏剣：高速回転しながら風の刃のうずをまとい、手前へ飛んできて爆発。u は秒
    const a = out(u / 0.2),
      x = cl((u - 0.62) / 0.54),
      g = cl((u - 0.42) / 0.2) ** 2;
    c.save();
    shake(c, t, 10 + 46 * kick(u, 0.62));
    c.globalCompositeOperation = "source-over";
    const f = 1 - cl(x / 0.35);
    put(c, "xnswirl", 0.516, 0.498, 724, 520, 0.5 + 1.5 * a + 1.2 * g, t * 9, f * a);
    put(c, "xnswirl", 0.516, 0.498, 724, 520, 0.3 + 0.85 * a + 0.8 * g, t * 15 + 2, 0.9 * f * a);
    put(c, "xnswirl", 0.516, 0.498, 724, 520, 1.1 + 1.6 * ((u * 1.6) % 1), t * 6 + 1, 0.5 * f * a * (1 - ((u * 1.6) % 1)));
    if (x < 0.3) {
      const h = 300 + 330 * a + 1500 * g + 900 * x,
        fa = 1 - cl(x / 0.3);
      for (let i = 4; i >= 0; i--) img(c, "w20", 724, 520, h * (1 - i * 0.02), t * 34 - i * 0.2, (i ? 0.14 : 0.9) * fa);
      c.globalCompositeOperation = "lighter";
      glow(c, 724, 520, h * 0.45, q.col[2], 0.4 * fa);
    }
    boom(c, q, x, t);
    c.restore();
  }
  function twinBeam(c, q, u, t) {
    // 2つの光をため、左右から時間差で太いビーム、命中して爆発。u は秒
    const x = cl((u - 0.74) / 0.42),
      f = 1 - cl(x / 0.4);
    c.save();
    shake(c, t, 8 * cl(u / 0.3) + 40 * kick(u, 0.34, 0.46, 0.74));
    for (const [d, s] of [
      [-1, 0.34],
      [1, 0.46],
    ]) {
      const X = 724 + d * 330,
        Y = 300,
        a = cl(u / s),
        v = u - s;
      c.globalCompositeOperation = "source-over";
      if (v > 0) {
        const p = out(v / 0.1),
          w = 0.85 + 0.1 * Math.sin(t * 70 + d);
        c.save();
        c.globalAlpha = f;
        c.translate(X, Y);
        c.rotate(d * 0.3);
        const L = 1.35 + v * 0.6;
        c.scale(w, L * p);
        c.drawImage(IMG.xrbeam, -W / 2, -H * 0.09, W, H);
        c.restore();
      }
      const z = v < 0 ? 0.1 + 0.42 * a : 0.62 + 0.05 * Math.sin(t * 60);
      put(c, "xrburst", 0.492, 0.486, X, Y, z, t * (v < 0 ? 7 : 3) * d, f * cl(a * 3));
      put(c, "xrburst", 0.492, 0.486, X, Y, z * 0.7, -t * 11 * d, 0.8 * f * cl(a * 3));
      c.globalCompositeOperation = "lighter";
      glow(c, X, Y, 60 + 150 * a, q.col[1], 0.8 * f);
      if (v < 0) {
        const k = rng(d + 30);
        for (let i = 0; i < 26; i++) {
          const b = k() * TAU,
            p = (k() + u * 3) % 1,
            e = (1 - p) * 430;
          c.strokeStyle = rgba(q.col[i % 3 ? 1 : 2], 0.9 * p);
          c.lineWidth = 3 + 6 * k();
          c.beginPath();
          c.moveTo(X + e * Math.cos(b), Y + e * Math.sin(b));
          c.lineTo(X + (e + 90 * (1 - p) + 30) * Math.cos(b + 0.1), Y + (e + 90 * (1 - p) + 30) * Math.sin(b + 0.1));
          c.stroke();
        }
      }
    }
    boom(c, q, x, t);
    c.restore();
  }
  function cannon(c, q, u, t) {
    // 大砲に光が吸いこまれ、手前へ一気に撃つ。u は秒
    const a = cl(u / 0.58),
      x = cl((u - 0.6) / 0.56),
      f = 1 - cl(x / 0.3);
    c.save();
    shake(c, t, 4 + 22 * a * a + 46 * kick(u, 0.6));
    c.globalCompositeOperation = "source-over";
    if (f > 0) {
      const X = 724,
        Y = 455;
      for (let i = 0; i < 2; i++) {
        const p = (u * 2 + i / 2) % 1;
        put(c, "xccharge", 0.5, 0.472, X, Y, 3.1 - 1.6 * p, -t * 5 - i * 2, f * Math.sin(Math.PI * p) * 0.95);
      }
      img(c, "w06", X, Y - 30, 800 * (1 + 0.12 * kick(u, 0.6)), 0, f);
      put(c, "xccharge", 0.5, 0.472, X, Y, 0.5 + 0.75 * a * a + 0.04 * Math.sin(t * 60), -t * 8, f * cl(u / 0.15));
    }
    boom(c, q, x, t);
    c.restore();
  }
  // 共通ルール（Kimi）：武器だけをゆっくり動かさない・回さない・振り子にしない。動きはエフェクトで見せ、武器が動くなら一気に
  const PX = [
    [0, 228, 119],
    [240, 440, 341],
    [452, 696, 565],
    [704, 920, 779],
    [925, 1160, 1018],
  ];
  function pillar(c, x, h, p, flip, al = 1) {
    // 噴き上がって、ちぎれて消える火柱。p は 0〜1 の進み具合（5コマ）
    if (p <= 0 || p >= 1) return;
    const v = p < 0.1 ? 0 : p < 0.24 ? 1 : p < 0.58 ? 2 : p < 0.82 ? 3 : 4,
      a = [0, 0.1, 0.24, 0.58, 0.82, 1],
      f = (p - a[v]) / (a[v + 1] - a[v]),
      [x0, x1, cx] = PX[v],
      k = h / 844,
      sy = k * ([0.9, 0.85, 0.97, 1, 1.04][v] + f * [0.3, 0.25, 0.1, 0.12, 0.12][v]),
      sx = k * (1.1 - 0.12 * f);
    c.save();
    c.globalAlpha *= al * (v === 4 ? 1 - f : 1);
    c.translate(x, H + 14);
    c.scale(flip ? -sx : sx, sy);
    c.drawImage(IMG.xpillar, x0, 0, x1 - x0, 870, x0 - cx, -844, x1 - x0, 870);
    c.restore();
  }
  function burst(c, p, al = 1, flip = 0, z = 1) {
    // まん中の下から手前へ爆発する炎。ずっと広がり続ける
    if (p <= 0 || al <= 0) return;
    const s = (0.12 + 0.83 * out(p / 0.2) + 0.8 * p) * z,
      w = W * s,
      h = H * s;
    c.save();
    c.globalAlpha *= cl(al);
    c.translate(W * 0.5, H * 0.95);
    if (flip) c.scale(-1, 1);
    c.drawImage(IMG.xburst, -w * 0.497, -h * 0.895, w, h);
    c.restore();
  }
  // 火柱：[出る時刻, 横の位置, 高さ, 続く長さ, 左右反転]。大きさも時間もばらばら。斬撃が通った左から右へ追いかける
  const PILLAR = [
    [0.17, 150, 620, 0.36, 0],
    [0.235, 430, 980, 0.4, 1],
    [0.275, 300, 360, 0.24, 0],
    [0.315, 790, 700, 0.34, 0],
    [0.355, 1210, 1180, 0.42, 1],
    [0.39, 980, 420, 0.26, 1],
    [0.43, 1400, 640, 0.34, 0],
  ];
  function sweep(c, i, p, tail, z = 1) {
    // 絵を左上から右下へ、一気に走らせて見せる
    const s = W + H,
      a = p * 1.25 * s,
      b = tail * 1.25 * s;
    c.save();
    c.translate(W / 2, H / 2);
    c.scale(z, z);
    c.translate(-W / 2, -H / 2);
    c.beginPath();
    c.moveTo(b, 0);
    c.lineTo(a, 0);
    c.lineTo(a - s, s);
    c.lineTo(b - s, s);
    c.closePath();
    c.clip();
    c.drawImage(i, 0, 0, W, H);
    c.restore();
  }
  function fireSlash(c, q, u, t) {
    // 炎だけ：巨大な炎の斬撃 → 斬ったあとから火柱が次々に噴き上がる → 手前へ大爆発
    const b = cl((u - 0.5) / 0.5);
    c.save();
    shake(c, t, 46 * kick(u, 0.1, 0.5) + 10 * cl(u * 4));
    c.globalCompositeOperation = "lighter";
    glow(c, W / 2, H, 760 + 500 * out(b * 3), q.col[2], 0.55 + 0.35 * out(b * 3));
    c.globalCompositeOperation = "source-over";
    for (const [a, x, h, d, f] of PILLAR) if (h < 800) pillar(c, x, h, (u - a) / d, f, 1 - cl((u - 0.56) / 0.1));
    {
      const p = cl((u - 0.02) / 0.15),
        d = cl((u - 0.3) / 0.2),
        z = 1.02 + 0.2 * cl((u - 0.02) / 0.5);
      if (p > 0 && p < 1) {
        c.globalCompositeOperation = "lighter";
        glow(c, W * p, H * (0.1 + 0.85 * p ** 0.8), 420, q.col[1], 0.9);
        c.globalCompositeOperation = "source-over";
      }
      if (p > 0 && d < 1) {
        c.globalAlpha = 1 - d;
        c.save();
        c.globalAlpha *= 0.45;
        c.translate(-46, 54);
        sweep(c, IMG.xslash, cl(p - 0.12), 0, z * 1.06);
        c.restore();
        sweep(c, IMG.xslash, p, 0, z);
        c.globalAlpha = 1;
      }
    }
    for (const [a, x, h, d, f] of PILLAR) if (h >= 800) pillar(c, x, h, (u - a) / d, f, 1 - cl((u - 0.56) / 0.1));
    if (b > 0) {
      burst(c, cl((b - 0.16) / 0.84), 0.8 * (1 - b * 0.3), 1, 1.18);
      burst(c, b);
      c.globalCompositeOperation = "lighter";
      for (let i = 0; i < 3; i++) {
        const p = cl(b * 1.7 - i * 0.14);
        if (p > 0 && p < 1) {
          c.strokeStyle = rgba(q.col[i % 2 ? 1 : 2], 0.8 * (1 - p));
          c.lineWidth = 60 * (1 - p) + 6;
          c.beginPath();
          c.ellipse(W / 2, H * 0.95, 1300 * out(p), 900 * out(p), 0, 0, TAU);
          c.stroke();
        }
      }
      c.globalCompositeOperation = "source-over";
      const k = rng(52);
      for (let i = 0; i < 20; i++) {
        const a = Math.PI + k() * Math.PI,
          v = 500 + 1500 * k(),
          e = out(b * 1.1);
        rock(c, W / 2 + v * e * Math.cos(a), H * 0.95 + v * e * Math.sin(a), (16 + 40 * k()) * (0.5 + b), a + t * 9 * (k() - 0.5), i);
      }
    }
    c.globalCompositeOperation = "lighter";
    const k = rng(6);
    for (let i = 0; i < 46; i++) {
      const a = Math.PI * (1 + k()),
        s = k(),
        p = (k() + t * (1.3 + k())) % 1;
      glow(c, W * (0.5 + (s - 0.5) * (1 - b)) + Math.cos(a) * p * 900 * b, H - p * H * (0.6 + 0.5 * k()), 8 + 22 * k(), q.col[1], 0.9 * (1 - p));
    }
    c.restore();
  }
  const DG = Math.atan2(H, W);
  function cut(c, v, flip) {
    // 1本の斬撃。v は走り始めてからの進み具合（0〜1で走りぬけ、その後は細く残る）
    if (v <= 0) return;
    const p = cl(v),
      a = cl((v - 1) / 3),
      w = (0.75 + 0.75 * Math.sin(Math.PI * cl(v / 2.2))) * (1 - 0.35 * a),
      L = 1.04 + 0.05 * v;
    c.save();
    c.translate(W / 2, H / 2);
    if (flip) c.scale(-1, 1);
    const one = (d, al, k) => {
      c.save();
      c.globalAlpha *= al;
      c.rotate(DG);
      c.translate(0, d);
      c.scale(L, w * k);
      if (p < 1) {
        const e = -950 + 2350 * p;
        c.beginPath();
        c.moveTo(-1100, -420);
        c.lineTo(e - 460, -420);
        c.lineTo(e - 300, -90);
        c.lineTo(e, 0);
        c.lineTo(e - 300, 90);
        c.lineTo(e - 460, 420);
        c.lineTo(-1100, 420);
        c.closePath();
        c.clip();
      }
      c.rotate(-DG);
      c.drawImage(IMG.xvslash, -W / 2, -H / 2, W, H);
      c.restore();
    };
    one(-60 - 50 * a, 0.35 * (1 - a), 0.7);
    one(70 + 60 * a, 0.35 * (1 - a), 0.7);
    one(0, 1, 1);
    c.restore();
  }
  function twinCut(c, q, u, t) {
    // X字に2本走り、交わった所で爆発する。u は秒
    const a = u / 0.09,
      b = (u - 0.2) / 0.09,
      x = cl((u - 0.36) / 0.54),
      r = rng(Math.floor(t * 60) + 9),
      hit = Math.max(0, 1 - Math.abs(u - 0.07) / 0.11, 1 - Math.abs(u - 0.27) / 0.11, u > 0.36 ? 1 - (u - 0.36) / 0.3 : 0),
      sh = 34 * hit;
    c.save();
    c.globalCompositeOperation = "source-over";
    c.fillStyle = rgba("#0a0118", 0.45 * cl(u / 0.08) * (1 - x * 0.5));
    c.fillRect(0, 0, W, H);
    c.translate((r() - 0.5) * sh, (r() - 0.5) * sh);
    const fade = 1 - cl((x - 0.06) / 0.3);
    boom(c, q, x, t);
    c.globalAlpha = fade;
    c.globalCompositeOperation = "screen";
    if (fade > 0) {
      cut(c, a, false);
      cut(c, b, true);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = "lighter";
    for (const [v, f] of [
      [a, 1],
      [b, -1],
    ])
      if (v > 0 && v < 1.15) glow(c, W / 2 + f * (v - 0.5) * W, v * H, 300, q.col[1], 0.9); // 走る先の光
    for (const [v, f] of [
      [a, 1],
      [b, -1],
    ])
      if (v > 0) {
        const k = rng(f + 20);
        for (let i = 0; i < 34; i++) {
          const s = k();
          if (s > v) continue;
          const g = (v - s) * 0.09 * (1.6 + 2 * k()),
            d = (k() < 0.5 ? -1 : 1) * (40 + 2200 * g * k()),
            l = (40 + 120 * k()) * Math.max(0, 1 - g * 1.5),
            X = W / 2 + f * (s - 0.5) * W - f * Math.sin(DG) * d,
            Y = s * H + Math.cos(DG) * d;
          if (l < 2) continue;
          const A = Math.atan2(Math.cos(DG) * Math.sign(d), -f * Math.sin(DG) * Math.sign(d)) + (k() - 0.5) * 0.9;
          c.save();
          c.translate(X, Y);
          c.rotate(A);
          c.beginPath();
          c.moveTo(-l, 0);
          c.lineTo(0, -7);
          c.lineTo(l * 0.5, 0);
          c.lineTo(0, 7);
          c.closePath();
          c.fillStyle = rgba(i % 3 ? q.col[1] : "#ffffff", 0.9 * Math.max(0, 1 - g * 1.3));
          c.fill();
          c.restore();
        }
      }
    c.restore();
  }
  const HK = [
      [-150, -195],
      [1180, 830],
    ],
    HA = Math.atan2(1190, 1580);
  function hookShot(c, q, u, t) {
    // 左上から右下へ、緑の衝撃波を引いて一気に飛ぶ
    const at = (v) => {
        const e = cl((v - 0.04) / 0.46) ** 1.4;
        return [HK[0][0] + (HK[1][0] - HK[0][0]) * e, HK[0][1] + (HK[1][1] - HK[0][1]) * e, e];
      },
      [x, y, e] = at(u),
      hit = cl((u - 0.5) / 0.5),
      nx = -Math.sin(HA),
      ny = Math.cos(HA);
    c.save();
    shake(c, t, 8 * e + 50 * kick(u, 0.5));
    c.globalCompositeOperation = "lighter";
    glow(c, 0, 0, 900 * cl(u / 0.1) * (1 - e), q.col[1], 0.8);
    // 通り道の両側へ広がる衝撃波と、残る光の帯
    for (const [w, col, o] of [
      [46, q.col[1], 0.5],
      [16, "#ffffff", 0.9],
    ]) {
      const z = w * (0.3 + 0.7 * e) * (1 - hit);
      c.beginPath();
      c.moveTo(HK[0][0], HK[0][1]);
      c.lineTo(x + nx * z, y + ny * z);
      c.lineTo(x - nx * z, y - ny * z);
      c.closePath();
      c.fillStyle = rgba(col, o * cl(u / 0.1));
      c.fill();
    }
    for (let i = 1; i < 9; i++) {
      const v = i / 9;
      if (v > e) continue;
      const a = Math.min(1, (e - v) * 2.2 + hit * 0.8),
        R = 120 + 620 * a,
        X = HK[0][0] + (HK[1][0] - HK[0][0]) * v,
        Y = HK[0][1] + (HK[1][1] - HK[0][1]) * v;
      c.save();
      c.translate(X, Y);
      c.rotate(HA);
      c.strokeStyle = rgba(i % 2 ? q.col[1] : q.col[2], 0.95 * (1 - a));
      c.lineWidth = 26 * (1 - a) + 5;
      c.beginPath();
      c.ellipse(-R * 0.25, 0, R * 0.45, R, 0, -1.35, 1.35);
      c.stroke();
      c.restore();
    }
    c.globalCompositeOperation = "source-over";
    {
      const z = 0.75 + 1.05 * e + hit * 0.35,
        w = W * z * 1.25,
        h = H * z,
        i = IMG.xcomet,
        al = 1 - hit / 0.3,
        tr = 1 - cl(hit / 0.22);
      c.save();
      c.translate(x, y);
      c.rotate(HA);
      c.globalAlpha = tr;
      c.drawImage(i, -w * 0.62, -h * 0.5, w, h);
      c.restore();
      const L = 330 + 430 * e;
      c.save();
      c.globalAlpha = cl(al);
      c.strokeStyle = "#1a1d22";
      c.lineWidth = 16 + 22 * e;
      c.beginPath();
      c.moveTo(HK[0][0] - 200, HK[0][1] - 150);
      c.lineTo(x - Math.cos(HA) * L * 0.42, y - Math.sin(HA) * L * 0.42);
      c.stroke();
      c.strokeStyle = "#c4ccd6";
      c.lineWidth = 6 + 9 * e;
      c.setLineDash([18, 13]);
      c.stroke();
      c.restore();
      for (let j = 3; j >= 0; j--) img(c, "w08", x - Math.cos(HA) * j * 46 * (1 + e), y - Math.sin(HA) * j * 46 * (1 + e), L, HA - Math.PI / 2, (j ? 0.16 : 1) * cl(al));
    }
    boom(c, q, hit, t);
    c.restore();
  }
  function gather(c, q, X, Y, p, t) {
    // 攻撃の前に、光が1か所へ集まる
    c.save();
    c.globalCompositeOperation = "lighter";
    glow(c, X, Y, 180 + 620 * p * p, q.col[2], 0.8 * p);
    glow(c, X, Y, 60 + 260 * p * p, q.col[1], 0.9 * p);
    const k = rng(71);
    for (let i = 0; i < 60; i++) {
      const a = k() * TAU,
        v = (k() + t * 2.1) % 1,
        d = 1300 * (1 - v) ** 1.4 + 30,
        l = (50 + 190 * (1 - v)) * (0.4 + p);
      c.strokeStyle = rgba(q.col[i % 3 ? 1 : 2], 0.9 * v * p);
      c.lineWidth = 3 + 8 * k();
      c.beginPath();
      c.moveTo(X + d * Math.cos(a), Y + d * Math.sin(a));
      c.lineTo(X + (d + l) * Math.cos(a + 0.06), Y + (d + l) * Math.sin(a + 0.06));
      c.stroke();
    }
    c.restore();
  }
  function weapon(c, q, sec, t) {
    // 武器の動き。sec は武器が出てからの秒、u はもとの動きの 0〜1
    const u = inv(q.id, sec) / WL;
    lines(c, q, t);
    const r = rng(Math.floor(t * 60) + 1),
      s = 8 + 14 * u,
      X = W / 2 + (r() - 0.5) * s,
      Y = H * 0.44 + (r() - 0.5) * s;
    c.globalCompositeOperation = "lighter";
    if (q.id === "02") {
      fireSlash(c, q, u, t);
      if (sec < LEAD + 0.1) gather(c, q, 120, 80, cl(sec / LEAD) * cl((LEAD + 0.1 - sec) / 0.1), t);
    } else if (q.id === "16") {
      const a = out(cl(u / 0.1)),
        h = cl((u - 0.1) / 0.2);
      glow(c, X, Y, 500 + 300 * a, q.col[2], 0.7);
      c.globalCompositeOperation = "source-over";
      if (u < 0.24) {
        for (const d of [1, -1])
          for (let k = 3; k >= 0; k--) {
            const b = out(cl(u / 0.1 - k * 0.16));
            img(c, "w16", X + d * (1 - b) * 900, Y + (1 - b) * -500, 880, d * -0.66, k ? 0.16 : 1);
          }
        c.globalCompositeOperation = "lighter";
        if (u > 0.08) {
          const z = 1 - h;
          glow(c, X, Y, 240 + 420 * h, q.col[1], 0.9 * z);
          for (let k = 0; k < 3; k++) {
            c.strokeStyle = rgba(k % 2 ? "#ffffff" : q.col[1], z);
            c.lineWidth = 30 * z + 4;
            c.beginPath();
            c.arc(X, Y, out(h) * (900 - k * 170), 0, TAU);
            c.stroke();
          }
        }
      } else twinCut(c, q, (u - 0.24) * WL, t);
    } else if (q.id === "20") starCut(c, q, u * WL, t);
    else if (q.id === "19") twinBeam(c, q, u * WL, t);
    else if (q.id === "08") {
      hookShot(c, q, u, t);
      if (sec < LEAD + 0.1) gather(c, q, 60, 40, cl(sec / LEAD) * cl((LEAD + 0.1 - sec) / 0.1), t);
    } else cannon(c, q, u * WL, t);
    c.globalCompositeOperation = "source-over";
    const n = (sec - LEAD) / WL,
      z = cl(n / 0.16);
    if (z > 0) text(c, q.name + "！", W / 2, H * 0.865, Math.min(150, 1240 / (q.name.length + 1)) * (1 + 1.4 * (1 - out(z))) + n * 6, q, z);
  }
  function path(P, p) {
    p = cl(p) * (P.length - 1);
    const i = Math.min(P.length - 2, Math.floor(p)),
      f = p - i;
    return [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f];
  }
  function runner(c, q, P, p, r = 90, n = 9) {
    for (let i = 0; i < n; i++) {
      const v = p - i * 0.02;
      if (v < 0 || v > 1) continue;
      const [x, y] = path(P, v);
      glow(c, x, y, r * (1 - (i / n) * 0.6), q.col[i < 2 ? 1 : 2], 0.75 * (1 - i / n));
    }
  }
  const ARC = [
      [1010, 12],
      [700, 30],
      [480, 70],
      [290, 160],
      [150, 300],
      [75, 470],
      [50, 680],
      [75, 880],
      [115, 1030],
    ],
    HOOK = [
      [8, 466],
      [60, 620],
      [200, 750],
      [423, 850],
      [700, 950],
      [985, 1029],
      [1180, 1000],
      [1239, 865],
    ];
  const HAND20 = [
    [770, 426],
    [790, 425],
    [806, 432],
    [820, 443],
    [825, 453],
    [834, 462],
    [839, 476],
    [839, 492],
    [836, 500],
    [843, 515],
    [857, 534],
    [872, 555],
    [887, 577],
    [897, 597],
    [899, 610],
    [893, 622],
    [882, 626],
    [871, 622],
    [860, 606],
    [848, 587],
    [830, 564],
    [816, 545],
    [819, 563],
    [828, 588],
    [837, 614],
    [845, 634],
    [844, 652],
    [836, 663],
    [823, 665],
    [810, 658],
    [801, 638],
    [794, 612],
    [782, 582],
    [774, 558],
    [770, 568],
    [764, 582],
    [765, 598],
    [770, 618],
    [774, 638],
    [770, 651],
    [758, 656],
    [744, 652],
    [735, 636],
    [727, 616],
    [722, 596],
    [724, 580],
    [728, 565],
    [723, 563],
    [717, 570],
    [708, 588],
    [706, 598],
    [707, 612],
    [704, 619],
    [696, 621],
    [683, 616],
    [676, 602],
    [675, 586],
    [678, 570],
    [688, 548],
    [699, 534],
    [701, 524],
    [708, 512],
    [710, 500],
    [730, 486],
    [727, 474],
    [738, 456],
    [750, 437],
    [762, 428],
  ];
  function live(c, q, t) {
    // 決めの絵の上で動き続けるもの。絵の座標で描く
    c.save();
    c.globalCompositeOperation = "lighter";
    const pu = 0.5 + 0.5 * Math.sin(t * 19),
      k = rng(12),
      up = (n, x0, x1, y0, ht, sz) => {
        for (let i = 0; i < n; i++) {
          const s = k(),
            p = (k() + t * (0.35 + 0.5 * k())) % 1,
            x = x0 + (x1 - x0) * s + Math.sin(t * 4 + i) * 22,
            y = y0 - ht * p;
          glow(c, x, y, sz * (0.4 + k()) * (1 - p * 0.6), q.col[i % 3 ? 1 : 2], 0.85 * (1 - p));
        }
      };
    if (q.id === "02") {
      runner(c, q, ARC, t / 0.55, 150, 12);
      runner(c, q, ARC, ((t - 1) % 1.5) / 0.8, 80, 8);
      glow(c, 118, 1028, 280 + 70 * pu, q.col[1], 0.5);
      for (let i = 0; i < 46; i++) {
        const p = (k() + t * (0.9 + 0.7 * k())) % 1,
          x = W * ((i + 0.5 * k()) / 46),
          h = (i < 14 ? 300 : 190) * (0.6 + 0.6 * k()),
          s = (26 + 30 * k()) * (1 - p),
          y = H + 20 - h * p,
          l = s * (2.2 + p * 1.5),
          b = Math.sin(t * 7 + i) * 14 * p;
        c.beginPath();
        c.moveTo(x + b, y - l);
        c.quadraticCurveTo(x + s + b, y - l * 0.2, x, y + s);
        c.quadraticCurveTo(x - s + b, y - l * 0.2, x + b, y - l);
        c.fillStyle = rgba(i % 3 ? "#ff8a1a" : "#ffe27a", 0.55 * (1 - p));
        c.fill();
      }
      up(46, 0, W, H, 760, 18);
    }
    if (q.id === "16") {
      const A = [
          [410, 334],
          [800, 533],
          [1448, 905],
        ],
        B = [
          [1094, 376],
          [800, 533],
          [0, 925],
        ];
      for (const P of [A, B]) {
        runner(c, q, P, (t - 0.2) / 0.4, 80, 12);
        runner(c, q, P, ((t - 0.8) % 1.1) / 0.6, 70, 8);
      }
      const g = 130 + 110 * pu + 160 * Math.max(0, 1 - t / 0.5);
      glow(c, 800, 533, g, q.col[1], 0.8);
      c.strokeStyle = rgba("#ffffff", 0.5);
      c.lineWidth = 5;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4 + t * 0.6;
        c.beginPath();
        c.moveTo(800 - g * Math.cos(a), 533 - g * Math.sin(a));
        c.lineTo(800 + g * Math.cos(a), 533 + g * Math.sin(a));
        c.stroke();
      }
      up(34, 0, W, 1060, 760, 15);
    }
    if (q.id === "20") {
      c.globalCompositeOperation = "source-over";
      const i = IMG.w20;
      for (let j = 6; j >= 0; j--) {
        const a = t * 17 - j * 0.16;
        c.save();
        c.transform(290, 200, 187, -216, 1146, 744);
        c.beginPath();
        c.arc(0, 0, 1.02, 0, TAU);
        c.clip();
        c.rotate(a);
        c.globalAlpha = j ? 0.1 : 0.5;
        c.drawImage(i, -1, -1, 2, 2);
        c.restore();
      }
      c.globalCompositeOperation = "lighter";
      glow(c, 1146, 744, 130 + 30 * pu, q.col[1], 0.75);
      for (let j = 0; j < 3; j++) {
        c.save();
        c.transform(290, 200, 187, -216, 1146, 744);
        c.strokeStyle = rgba(j ? "#8fe6ff" : "#ffe27a", 0.75);
        c.lineWidth = 0.045;
        c.beginPath();
        c.arc(0, 0, 1.03 + j * 0.07, t * 17 + j * 2.1, t * 17 + j * 2.1 + 1.3);
        c.stroke();
        c.restore();
      }
      runner(
        c,
        q,
        [
          [570, 440],
          [720, 580],
          [930, 680],
        ],
        (t * 2.2) % 1,
        90,
        7,
      );
      c.save();
      c.globalCompositeOperation = "source-over";
      c.beginPath();
      HAND20.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      c.clip();
      c.drawImage(IMG.f20, 0, 0, W, H);
      c.restore(); // 手は、光と手裏剣より手前に描く（手のひらと指を隠さない）
      c.globalCompositeOperation = "lighter";
      up(30, 0, W, 1060, 700, 15);
    }
    if (q.id === "19") {
      for (const [x, y, d] of [
        [323, 445, -1],
        [1116, 445, 1],
      ]) {
        glow(c, x, y, 150 + 70 * pu, q.col[2], 0.9);
        for (let j = 0; j < 7; j++) {
          const p = (t * 2.4 + j / 7) % 1,
            a = 0.3 + 0.28 * Math.sin(j * 2.1),
            X = x + d * p * 520 * (1 - a * 0.3),
            Y = y + p * 600 * (0.35 + a);
          glow(c, X, Y, 50 + 130 * p, q.col[j % 2 ? 1 : 2], 0.6 * (1 - p));
        }
      }
      c.strokeStyle = rgba("#ffe9a8", 0.3);
      for (let j = 0; j < 6; j++) {
        const a = t * 16 + j * 1.05;
        c.lineWidth = 5 + j;
        c.beginPath();
        c.ellipse(731, 136, 330 + j * 26, 62 + j * 6, 0, a, a + 0.9);
        c.stroke();
      }
      up(34, 0, W, 1060, 760, 15);
    }
    if (q.id === "08") {
      runner(c, q, HOOK, t / 0.5, 170, 14);
      runner(c, q, HOOK, ((t - 0.9) % 1.3) / 0.7, 90, 9);
      glow(c, 1239, 865, 230 + 60 * pu, q.col[2], 0.35);
      const r = rng(Math.floor(t * 14));
      c.strokeStyle = rgba("#d9ffb0", 0.85);
      for (let j = 0; j < 4; j++) {
        let x = 1239,
          y = 865,
          a = r() * TAU;
        c.lineWidth = 3 + r() * 5;
        c.beginPath();
        c.moveTo(x + 110 * Math.cos(a), y + 110 * Math.sin(a));
        for (let n = 1; n < 6; n++) c.lineTo(x + (110 + n * 36) * Math.cos(a) + (r() - 0.5) * 50, y + (110 + n * 36) * Math.sin(a) + (r() - 0.5) * 50);
        c.stroke();
      }
      up(34, 0, W, 1060, 760, 15);
    }
    if (q.id === "06") {
      glow(c, 459, 502, 210 + 70 * pu, q.col[1], 0.7);
      for (let j = 0; j < 5; j++) {
        const p = (t * 1.5 + j / 5) % 1;
        c.save();
        c.translate(459 - p * 560, 502 + p * 215);
        c.rotate(-0.36);
        c.strokeStyle = rgba(j % 2 ? "#ffffff" : q.col[1], 0.8 * (1 - p));
        c.lineWidth = 10 * (1 - p) + 4;
        c.beginPath();
        c.ellipse(0, 0, 50 + p * 120, 110 + p * 270, 0, 0, TAU);
        c.stroke();
        c.restore();
      }
      for (let j = 0; j < 9; j++) {
        const p = (t * 3 + j / 9) % 1,
          o = ((j % 3) - 1) * p * 120;
        glow(c, 459 - p * 560, 502 + p * 215 + o, 60 + 120 * p, q.col[j % 2 ? 1 : 2], 0.55 * (1 - p * 0.6));
      }
      up(34, 0, W, 1060, 760, 15);
    }
    c.restore();
    const b = rng(77);
    for (let i = 0; i < 16; i++) {
      const a = b() * TAU,
        v = 500 + 900 * b(),
        s = 14 + 34 * b(),
        x = q.from[0] + v * Math.cos(a) * t,
        y = q.from[1] + v * Math.sin(a) * t - 260 * t + 900 * t * t;
      if (t < 1.8) rock(c, x, y, s, a + t * 6 * (b() - 0.5) * 2, i);
    }
  }
  function finish(c, q, u) {
    // 決めの絵
    const e = out(u / 0.38),
      z = 3 - 1.92 * e - 0.05 * cl((u - 0.38) / 3.2),
      r = rng(Math.floor(u * 60) + 2),
      s = 46 * Math.max(0, 1 - u / 0.75),
      fx = q.from[0] + (W / 2 - q.from[0]) * e,
      fy = q.from[1] + (H / 2 - q.from[1]) * e;
    let x = W / 2 - fx * z + (r() - 0.5) * s,
      y = H / 2 - fy * z + (r() - 0.5) * s;
    x = cl(x, W - W * z, 0);
    y = cl(y, H - H * z, 0);
    c.save();
    c.translate(x, y);
    c.scale(z, z);
    c.drawImage(IMG["f" + q.id], 0, 0, W, H);
    live(c, q, u);
    c.restore();
    if (BOOM[q.id] && u < 0.3) {
      const [k, ax, ay, X, Y] = BOOM[q.id];
      put(c, k, ax, ay, X, Y, bs(1) + u * 3, 0, 1 - (u / 0.3) ** 1.2);
    }
    if (q.id === "02" && u < 0.34) burst(c, 1 + u * 3, 1 - (u / 0.34) ** 1.3);
    if (u < 0.5) {
      c.save();
      c.globalCompositeOperation = "lighter";
      const p = u / 0.5;
      for (let i = 0; i < 2; i++) {
        c.strokeStyle = rgba(q.col[1], 0.6 * (1 - p));
        c.lineWidth = 40 * (1 - p) + 4;
        c.beginPath();
        c.arc(W / 2, H / 2, (p + i * 0.15) * 1100, 0, TAU);
        c.stroke();
      }
      c.restore();
      c.fillStyle = rgba(q.col[2], 0.3 * (1 - u / 0.5));
      c.fillRect(0, 0, W, H);
    }
    const a = cl((u - 0.25) / 0.18);
    if (a > 0) {
      const n = q.name.length + 6,
        sz = Math.min(104, 1300 / n);
      text(c, "グランド・" + q.name + "！", W / 2 + (1 - out((u - 0.25) / 0.2)) * 500, H * 0.925, sz, q, a);
    }
  }
  // seen は、登場を最後に描いた時刻。必殺技は、その続きの絵から始める（場所も大きさも変えない）
  function draw(c, q, t, seen = LAND + 4) {
    c.save();
    c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0);
    c.clearRect(0, 0, W, H);
    if (t < T.eye) arrive(c, q, seen + t, cl(t / T.eye) ** 1.3);
    else if (t < T.wep) eye(c, q, t - T.eye);
    else if (t < T.fin) weapon(c, q, t - T.wep, t);
    else finish(c, q, t - T.fin);
    c.restore();
  }

  // 部品の置き場所：[切り抜きのx, y, 幅, 高さ, 元の絵の中のx, y]（build_parts.py が作る）
  const PART = {
    p02: {
      Ab: [0, 0, 298, 342, 66, 227],
      Rc: [302, 0, 258, 309, 401, 269],
      Ac: [564, 0, 324, 247, 139, 494],
      Aa: [0, 346, 200, 235, 170, 167],
      Rb: [204, 346, 226, 168, 470, 477],
      Bb: [434, 346, 227, 167, 400, 161],
      W: [0, 585, 632, 160, 56, 55],
      Lc: [636, 585, 154, 152, 59, 410],
      Tc: [0, 749, 159, 136, 310, 289],
      Lb: [163, 749, 142, 131, 63, 490],
      Ra: [309, 749, 283, 127, 474, 569],
      H: [596, 749, 161, 125, 308, 195],
      Ba: [761, 749, 130, 124, 407, 186],
      Ta: [0, 889, 108, 103, 336, 414],
      La: [112, 889, 187, 102, 16, 556],
      Bc: [303, 889, 71, 63, 558, 134],
      Tb: [378, 889, 79, 45, 356, 393],
    },
    p06: {
      Rb: [0, 0, 265, 326, 340, 426],
      LA: [269, 0, 302, 234, 37, 14],
      W: [575, 0, 217, 228, 21, 150],
      Tc: [0, 330, 268, 220, 271, 98],
      Lb: [272, 330, 133, 216, 209, 319],
      Lc: [409, 330, 101, 197, 267, 274],
      Rc: [514, 330, 172, 195, 374, 295],
      Ba: [0, 554, 213, 180, 481, 9],
      Bb: [217, 554, 181, 169, 519, 148],
      Ta: [402, 554, 205, 162, 258, 244],
      H: [611, 554, 190, 137, 305, 41],
      Ra: [0, 738, 226, 123, 362, 637],
      Bc: [230, 738, 91, 99, 524, 219],
      La: [325, 738, 96, 94, 242, 454],
      Tb: [425, 738, 77, 52, 371, 274],
    },
    p08: {
      W: [0, 0, 527, 341, 25, 4],
      Bb: [531, 0, 331, 246, 404, 104],
      Rb: [0, 345, 289, 243, 371, 400],
      Ra: [293, 345, 332, 223, 392, 539],
      Lb: [629, 345, 200, 204, 76, 426],
      Bc: [0, 592, 230, 174, 510, 147],
      Ba: [234, 592, 129, 168, 401, 121],
      Tc: [367, 592, 225, 155, 216, 202],
      Aa: [596, 592, 91, 140, 167, 166],
      Ta: [0, 770, 236, 134, 239, 308],
      H: [240, 770, 221, 121, 200, 109],
      Rc: [465, 770, 225, 119, 296, 368],
      Ab: [694, 770, 142, 119, 119, 298],
      Lc: [0, 908, 216, 105, 108, 379],
      La: [220, 908, 233, 87, 39, 576],
      Ac: [457, 908, 83, 84, 116, 302],
      Tb: [544, 908, 52, 41, 300, 319],
    },
    p16: {
      Lb: [0, 0, 285, 301, 103, 370],
      Rb: [289, 0, 249, 287, 424, 398],
      W: [542, 0, 176, 219, 52, 4],
      Lc: [722, 0, 144, 188, 281, 298],
      X: [0, 305, 137, 187, 584, 125],
      Rc: [141, 305, 170, 181, 412, 311],
      Bb: [315, 305, 171, 161, 475, 229],
      La: [490, 305, 281, 160, 82, 603],
      Ab: [0, 496, 154, 154, 152, 155],
      Aa: [158, 496, 201, 153, 156, 52],
      Ba: [363, 496, 143, 138, 445, 115],
      Ta: [510, 496, 229, 134, 269, 236],
      Tc: [0, 654, 224, 133, 286, 130],
      Ra: [228, 654, 310, 120, 425, 611],
      H: [542, 654, 150, 118, 316, 30],
      Ac: [696, 654, 104, 116, 174, 205],
      Bc: [804, 654, 59, 79, 550, 305],
      Tb: [0, 791, 100, 58, 368, 229],
    },
    p19: {
      Rb: [0, 0, 240, 271, 425, 406],
      Lb: [244, 0, 241, 244, 108, 385],
      Rc: [489, 0, 205, 197, 366, 271],
      Lc: [698, 0, 133, 196, 271, 269],
      Aa: [0, 275, 225, 192, 109, 98],
      La: [229, 275, 253, 185, 51, 570],
      Ra: [486, 275, 310, 158, 434, 585],
      Ac: [0, 471, 134, 148, 127, 242],
      Ab: [138, 471, 238, 147, 39, 197],
      W: [0, 623, 599, 133, 65, 8],
      Bc: [603, 623, 147, 126, 497, 270],
      Ba: [754, 623, 138, 125, 442, 140],
      Tc: [0, 760, 217, 123, 306, 156],
      Bb: [221, 760, 275, 107, 455, 235],
      H: [500, 760, 107, 88, 313, 91],
      Tb: [611, 760, 140, 66, 317, 251],
      Ta: [755, 760, 62, 52, 364, 296],
    },
    p20: {
      W: [0, 0, 326, 393, 30, 8],
      X: [330, 0, 278, 371, 475, 17],
      Ac: [0, 397, 355, 252, 45, 181],
      Lb: [359, 397, 327, 234, 69, 415],
      Bb: [0, 653, 226, 228, 462, 277],
      Rb: [230, 653, 209, 200, 472, 453],
      S: [443, 653, 202, 194, 552, 310],
      Ab: [649, 653, 211, 176, 146, 249],
      La: [0, 885, 356, 174, 23, 586],
      Ba: [360, 885, 156, 146, 466, 184],
      Ta: [520, 885, 140, 141, 354, 360],
      Tc: [664, 885, 179, 129, 347, 244],
      Aa: [0, 1063, 167, 126, 259, 177],
      Rc: [171, 1063, 120, 110, 443, 423],
      Lc: [295, 1063, 110, 105, 303, 392],
      H: [409, 1063, 133, 93, 369, 165],
      Ra: [546, 1063, 258, 88, 491, 589],
      Tb: [808, 1063, 87, 58, 395, 350],
    },
  };

  const SPOT = {
    "02": [0.515, 0.375, 0.36, 0.17],
    "06": [0.525, 0.19, 0.145, 0.38],
    "08": [0.435, 0.27, 0.13, 0.27],
    16: [0.53, 0.155, 0.19, 0.25],
    19: [0.49, 0.19, 0.075, 0.3],
    20: [0.56, 0.305, 0.84, 0.53],
  };
  const HEX = [
    [838, 412],
    [720, 205],
    [480, 205],
    [362, 412],
    [482, 617],
    [718, 617],
  ];
  // 光の台の上で、足先から上へ順番に組み上がり、最後に顔ができる。fuse(c, tech, t) は時刻 t だけで決まる
  const GOLD = "#ffc23a",
    FX = 980;
  // 顔がはまる時刻、目が光る時刻、全身を見せる時刻、終わり
  const FU = (id) => {
    const face = id === "06" ? 6.4 : 6.75;
    return { face, eye: face + 0.62, out: face + 1.12, end: face + 2.9 };
  };
  // 組み上がる順番：足先 → 膝下 → 膝上 → 腰 → お腹 → 胸 → 右の肩・腕・手（画面の左）→ 左の肩・腕・手 → 武器
  const DOCK = [
    ["La", 0.95],
    ["Ra", 1.1],
    ["Lb", 1.45],
    ["Rb", 1.57],
    ["Lc", 1.9],
    ["Rc", 2.02],
    ["Ta", 2.34],
    ["Tb", 2.64],
    ["Tc", 2.98],
    ["Aa", 3.45],
    ["Ab", 3.79],
    ["Ac", 4.13],
    ["Ba", 4.5],
    ["Bb", 4.84],
    ["Bc", 5.18],
  ];
  const MORE = {
    "02": [["W", 5.6]],
    "06": [
      ["LA", 3.45],
      ["W", 4.0],
    ],
    "08": [["W", 5.6]],
    16: [
      ["W", 5.52],
      ["X", 5.74],
    ],
    19: [["W", 5.6]],
    20: [
      ["S", 5.18],
      ["W", 5.6],
      ["X", 5.6],
    ],
  };
  const plan = (id) => [...DOCK, ...MORE[id]].filter((l) => PART["p" + id][l[0]]).sort((a, b) => a[1] - b[1]);
  const TA = {};
  const tone1 = (k, col) =>
    TA[k + col] ||
    (TA[k + col] = (() => {
      const i = IMG[k],
        c = document.createElement("canvas");
      c.width = i.width;
      c.height = i.height;
      const g = c.getContext("2d");
      const fill = (op, a) => {
        g.globalCompositeOperation = op;
        g.globalAlpha = a;
        g.fillStyle = col;
        g.fillRect(0, 0, c.width, c.height);
      };
      g.drawImage(i, 0, 0);
      if (col === "#070416" || col === "#ffffff") fill("source-over", 1);
      else {
        fill("color", 1);
        fill("lighter", 0.3);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = "destination-in";
      g.drawImage(i, 0, 0);
      return c;
    })()); // 形の分かる、色の光の影
  // 部品1つを、全身の中の正しい場所から (dx,dy) ずらして描く
  function bit(c, key, k, dx = 0, dy = 0, rot = 0, z = 1, al = 1, col = "") {
    if (al <= 0) return;
    const [sx, sy, w, h, bx, by] = PART[key][k],
      s = FX / 768;
    c.save();
    c.globalAlpha *= cl(al);
    c.translate((bx + w / 2 - 384) * s + dx, (by + h / 2 - 384) * s + dy);
    c.rotate(rot);
    c.scale(z * s, z * s);
    c.drawImage(col ? tone1(key, col) : IMG[key], sx, sy, w, h, -w / 2, -h / 2, w, h);
    c.restore();
  }
  // 顔。side=-1 は左半分、1 は右半分、0 は全部
  function head(c, id, dx = 0, z = 1, al = 1, col = "", side = 0) {
    if (al <= 0) return;
    const [, , w, h, bx, by] = PART["p" + id].H,
      s = FX / 768,
      im = col ? tone1("h" + id, col) : IMG["h" + id],
      a = side > 0 ? 0.5 : 0,
      b = side ? 0.5 : 1;
    c.save();
    c.globalAlpha *= cl(al);
    c.translate((bx + w / 2 - 384) * s + dx, (by + h / 2 - 384) * s);
    c.scale(z * s, z * s);
    c.drawImage(im, im.width * a, 0, im.width * b, im.height, -w / 2 + w * a, -h / 2, w * b, h);
    c.restore();
  }
  const MID = {};
  const mid = (key, k) =>
    MID[key + k] ||
    (MID[key + k] = (() => {
      const [, , w, h, bx, by] = PART[key][k],
        s = FX / 768;
      return [(bx + w / 2 - 384) * s, (by + h / 2 - 384) * s];
    })());
  const ease = (u) => {
      u = cl(u);
      return u * u * (3 - 2 * u);
    },
    FOOT = 455;
  function space(c, q, S, t, pw) {
    // 暗い空間。左は金色、右は相手の色。光が下から上へ流れる
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#05030f");
    g.addColorStop(0.6, "#120a2c");
    g.addColorStop(1, "#2a1440");
    c.fillStyle = g;
    c.fillRect(-90, -90, W + 180, H + 180);
    c.globalCompositeOperation = "lighter";
    for (const [x, col, a] of [
      [W * 0.08, "#c45f00", 0.5 + 0.4 * pw],
      [W * 0.92, S, 0.35 + 0.3 * pw],
    ]) {
      const k = c.createRadialGradient(x, H * 0.95, 0, x, H * 0.95, 900);
      k.addColorStop(0, rgba(col, a));
      k.addColorStop(1, rgba(col, 0));
      c.fillStyle = k;
      c.fillRect(-90, -90, W + 180, H + 180);
    }
    const r = rng(12);
    for (let i = 0; i < 70; i++) {
      const x = W * r(),
        v = 0.35 + r(),
        p = (r() + t * v * 0.8) % 1,
        l = 80 + 320 * v * r(),
        y = H * 1.15 - p * H * 1.5,
        a = (0.12 + 0.5 * r()) * pw * Math.sin(Math.PI * p);
      c.fillStyle = rgba(i % 6 ? (x < W / 2 ? GOLD : S) : "#ffffff", a);
      c.fillRect(x, y, 2 + 5 * v * r(), l);
    }
    c.globalCompositeOperation = "source-over";
  }
  function sparks(c, x, y, u, S, n, seed, v = 800, k = 1) {
    if (u < 0 || u > 0.5) return;
    const r = rng(seed),
      p = u / 0.5;
    c.save();
    c.globalCompositeOperation = "lighter";
    glow(c, x, y, (150 + 200 * out(p)) * k, S, 0.6 * (1 - p) * k);
    glow(c, x, y, 70 * k * (1 - p), "#ffffff", 0.7 * (1 - p));
    for (let i = 0; i < n; i++) {
      const a = r() * TAU,
        s = v * (0.35 + r()),
        d = s * out(p) * 0.5,
        l = (30 + 90 * r()) * (1 - p);
      c.strokeStyle = rgba(i % 3 ? (i % 2 ? GOLD : S) : "#ffffff", 1 - p);
      c.lineWidth = (2 + 6 * r()) * (1 - p) + 1;
      c.beginPath();
      c.moveTo(x + d * Math.cos(a), y + d * Math.sin(a) + 260 * p * p);
      c.lineTo(x + (d + l) * Math.cos(a), y + (d + l) * Math.sin(a) + 260 * p * p);
      c.stroke();
    }
    c.restore();
  }
  const BURST = {
    16: ["xvburst", 0.507, 0.497],
    20: ["xnburst", 0.5, 0.455],
    19: ["xrburst", 0.492, 0.486],
    "08": ["xgburst", 0.752, 0.767],
    "06": ["xcblast", 0.5, 0.325],
    "02": ["xburst", 0.5, 0.5],
  };
  const blast = (c, id, x, y, u, z, rot = 0) => {
    if (u < 0 || u > 0.8) return;
    const [k, ax, ay] = BURST[id];
    put(c, k, ax, ay, x, y, z * (0.2 + 1.1 * out(u / 0.35) + 0.5 * u), rot, 1 - (u / 0.8) ** 2);
  };
  // 足元の光の台（六角形の輪）
  function stage(c, S, t, a) {
    if (a <= 0) return;
    c.save();
    c.globalCompositeOperation = "lighter";
    c.translate(0, FOOT);
    c.save();
    c.scale(1, 0.2);
    glow(c, 0, 0, 760, S, 0.55 * a);
    glow(c, 0, 0, 480, GOLD, 0.6 * a);
    for (const [R, w, sp, n, col] of [
      [640, 16, 0.5, 6, GOLD],
      [560, 8, -0.8, 6, S],
      [470, 26, 1.1, 0, S],
      [380, 8, -1.4, 12, "#ffffff"],
    ]) {
      c.strokeStyle = rgba(col, 0.8 * a);
      c.lineWidth = w;
      if (n) {
        c.beginPath();
        for (let i = 0; i <= n; i++) c.lineTo(R * out(a) * Math.cos((i / n) * TAU + t * sp), R * out(a) * Math.sin((i / n) * TAU + t * sp));
        c.closePath();
        c.stroke();
      } else {
        for (let i = 0; i < 8; i++) {
          c.beginPath();
          c.arc(0, 0, R * out(a), (i / 8) * TAU + t * sp, (i / 8) * TAU + t * sp + 0.5);
          c.stroke();
        }
      }
    }
    c.restore();
    c.restore();
  }
  // 2色の光の帯が、らせんを描いて体のまわりを回る。front=手前の半分だけ／奥の半分だけ
  function ribbon(c, S, t, y, front, a, down) {
    if (a <= 0) return;
    c.save();
    c.globalCompositeOperation = "lighter";
    c.lineCap = "round";
    for (let s = 0; s < 2; s++) {
      const col = s ? S : GOLD,
        N = 34;
      let pv = null;
      for (let i = 0; i <= N; i++) {
        const b = t * (down ? 7 : 5.2) - i * 0.085 + s * Math.PI,
          R = down ? 620 : 590,
          x = R * Math.cos(b),
          d = Math.sin(b),
          yy = y + d * 95 + (down ? -i * 17 : i * 5),
          k = 1 - i / N;
        if (pv && d > 0 === front) {
          for (const [w, al, cc] of [
            [46, 0.16, col],
            [18, 0.5, col],
            [6, 0.95, "#ffffff"],
          ]) {
            c.strokeStyle = rgba(cc, al * k * a * (front ? 1 : 0.6));
            c.lineWidth = w * k * (front ? 1 : 0.7) + 1;
            c.beginPath();
            c.moveTo(...pv);
            c.lineTo(x, yy);
            c.stroke();
          }
        }
        pv = [x, yy];
      }
      if (front) {
        const b = t * (down ? 7 : 5.2) + s * Math.PI;
        if (Math.sin(b) > 0) glow(c, (down ? 620 : 590) * Math.cos(b), y + Math.sin(b) * 95, 90, col, 0.9 * a);
      }
    }
    c.restore();
  }
  // 部品と部品をつなぐ、光の骨組み。部品がはまる少し前に、下から順にのびる
  const BONE = [
    ["La", "Lb"],
    ["Lb", "Lc"],
    ["Lc", "Ta"],
    ["Ra", "Rb"],
    ["Rb", "Rc"],
    ["Rc", "Ta"],
    ["Ta", "Tb"],
    ["Tb", "Tc"],
    ["Tc", "Aa"],
    ["Aa", "Ab"],
    ["Ab", "Ac"],
    ["Tc", "Ba"],
    ["Ba", "Bb"],
    ["Bb", "Bc"],
    ["Tc", "LA"],
    ["Tc", "H"],
  ];
  function bones(c, P, S, t, list) {
    const at = { H: FU(P.slice(1)).face - 0.5 };
    list.forEach((l) => (at[l[0]] = l[1]));
    c.save();
    c.globalCompositeOperation = "lighter";
    c.lineCap = "round";
    for (const [a, b] of BONE) {
      if (!PART[P][a] || !PART[P][b]) continue;
      const u = ease((t - at[b] + 0.42) / 0.3);
      if (u <= 0) continue;
      const [x, y] = mid(P, a),
        [X, Y] = mid(P, b),
        f = 0.8 + 0.2 * Math.sin(t * 23 + x);
      for (const [w, al, col] of [
        [60, 0.14, S],
        [26, 0.35, GOLD],
        [8, 0.95, "#fff6d8"],
      ]) {
        c.strokeStyle = rgba(col, al * f);
        c.lineWidth = w;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + (X - x) * u, y + (Y - y) * u);
        c.stroke();
      }
      glow(c, X, Y, 60 * u, GOLD, 0.5 * u);
    }
    c.restore();
  }
  function fuse(c, q, t) {
    const id = q.id,
      S = RIM[id],
      P = "p" + id,
      list = plan(id),
      F = FU(id),
      [hx, hy] = mid(P, "H"),
      all = t >= F.out;
    c.save();
    c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    let sh = 0;
    for (const [k, h] of [["i", 0.8], ...list, ["H", F.face], ["O", F.out]]) {
      const u = t - h,
        p = k === "O" ? 60 : k === "H" ? 40 : k === "Tc" ? 34 : k === "i" ? 26 : 16;
      if (u >= 0 && u < 0.35) sh = Math.max(sh, p * (1 - u / 0.35));
    }
    shake(c, t, sh);
    space(c, q, S, t, 0.5 + 0.5 * ease(t / 1) - 0.45 * ease((t - F.face + 0.6) / 0.4) * (1 - ease((t - F.out) / 0.2)));
    // カメラ：組み上がっている所を見ながら上へ。最後に顔へ寄って、一気に引く
    let sx = 0,
      sy = 0,
      sw = 0;
    for (const [k, h] of [["La", 0.5], ...list]) {
      const w = Math.exp(-(((t + 0.06 - h) / 0.3) ** 2)) + 1e-9,
        [mx, my] = mid(P, k);
      sx += mx * w;
      sy += my * w;
      sw += w;
    }
    const mv = 1 - ease((t - list[list.length - 1][1] + 0.35) / 0.4),
      nr = ease((t - F.face + 0.85) / 0.55) * (1 - out((t - F.out) / 0.28));
    let z = 1.5 - 0.35 * (1 - ease((t - 0.5) / 0.5)) - 0.28 * ease((t - 1.2) / 1.7) - 0.2 * ease((t - 3) / 0.5) * 1 - 0.06 * (1 - mv),
      fx = (sx / sw) * 0.3 * mv,
      fy = (sy / sw) * 0.5 * mv;
    z += (Math.min(3.1, Math.max(2.2, 400 / ((PART[P].H[3] * FX) / 768))) + 0.12 * cl((t - F.face) / 0.9) - z) * nr;
    fx += (hx - fx) * nr;
    fy += (hy + 12 - fy) * nr;
    if (all) z += 0.07 * Math.exp(-(t - F.out) * 3);
    if (all) blast(c, id, W / 2, H / 2 + 20, t - F.out, 1.8, 0.6);
    c.save();
    c.translate(W / 2, H / 2);
    c.scale(z, z);
    c.translate(-fx, -fy);
    const y0 = t < 0.8 ? -520 + 975 * (t / 0.8) ** 1.3 : FOOT + (fy * 2 - FOOT - 60) * ease((t - 0.8) / 0.6) * mv - (1 - mv) * 200,
      ra = cl(t / 0.2) * (1 - ease((t - F.face + 0.9) / 0.4)),
      dn = t < 0.95;
    stage(c, S, t, ease((t - 0.72) / 0.3) * (1 - 0.6 * nr));
    c.globalCompositeOperation = "lighter";
    const beam = ease((t - 0.75) / 0.15) * (1 - 0.75 * ease((t - F.face + 0.8) / 0.4));
    if (beam > 0) {
      const bw = 330,
        g = c.createLinearGradient(-bw, 0, bw, 0);
      g.addColorStop(0, rgba(GOLD, 0));
      g.addColorStop(0.3, rgba(GOLD, 0.26 * beam));
      g.addColorStop(0.5, rgba("#ffffff", 0.2 * beam));
      g.addColorStop(0.7, rgba(S, 0.3 * beam));
      g.addColorStop(1, rgba(S, 0));
      c.fillStyle = g;
      c.fillRect(-bw, -1500, bw * 2, 1500 + FOOT);
    }
    const hitu = t - 0.8;
    if (hitu > 0 && hitu < 0.6)
      for (let i = 0; i < 3; i++) {
        const p = cl(hitu / 0.5 - i * 0.12);
        if (p > 0 && p < 1) {
          c.strokeStyle = rgba([GOLD, S, "#ffffff"][i], 1 - p);
          c.lineWidth = 40 * (1 - p) + 3;
          c.beginPath();
          c.ellipse(0, FOOT, 900 * out(p), 180 * out(p), 0, 0, TAU);
          c.stroke();
        }
      }
    c.globalCompositeOperation = "source-over";
    ribbon(c, S, t, y0, false, ra, dn);
    if (!all) bones(c, P, S, t, list);
    if (all) {
      c.globalCompositeOperation = "lighter";
      glow(c, 0, 0, 760, S, 0.45);
      glow(c, 0, 40, 560, GOLD, 0.4);
      c.globalCompositeOperation = "source-over";
      c.save();
      c.globalAlpha = 0.8;
      const k = (FX / 768) * 888;
      c.drawImage(tint(id, S, 26), -k / 2, -k / 2, k, k);
      c.restore();
      c.drawImage(IMG["s" + id], -FX / 2, -FX / 2, FX, FX);
    } else
      for (const pass of [0, 1])
        for (const [k, at] of list) {
          // はまった部品を先に、飛んでくる部品を手前に
          const v = t - at,
            D = k[0] === "T" ? 0.32 : 0.27;
          if (v < -D || v < 0 !== !!pass) continue;
          const [mx, my] = mid(P, k),
            mine = mx < 0 && !"WXS".includes(k),
            col = mine ? GOLD : S;
          if (v >= 0) {
            bit(c, P, k);
            if (v < 0.3) {
              c.globalCompositeOperation = "lighter";
              bit(c, P, k, 0, 0, 0, 1, 0.75 * (1 - v / 0.3) ** 2, col);
              c.globalCompositeOperation = "source-over";
            }
            continue;
          }
          const p = 1 + v / D,
            f = 1 - p * p * (3 - 2 * p) * 0.3 - p ** 3 * 0.7,
            T = k[0] === "T",
            sd = Math.sign(mx) || 1,
            dx = T ? 0 : sd * 900 * f,
            dy = T ? -60 * f : (k[0] === "W" || k === "X" ? -420 : 260) * f,
            zz = 1 + (T ? 0.9 : 0.5) * f,
            rot = T ? 0 : sd * 0.7 * f;
          c.globalCompositeOperation = "lighter";
          for (let j = 4; j; j--) {
            const e = Math.min(1, f + j * 0.06);
            bit(c, P, k, T ? 0 : sd * 900 * e, (dy * e) / (f || 1), T ? 0 : sd * 0.7 * e, 1 + (T ? 0.9 : 0.5) * e, 0.16, col);
          }
          c.globalCompositeOperation = "source-over";
          bit(c, P, k, dx, dy, rot, zz, cl(p * 3) * (T ? cl(p * 1.6) : 1));
          c.globalCompositeOperation = "lighter";
          bit(c, P, k, dx, dy, rot, zz, 0.75 * (1 - p), col);
          c.globalCompositeOperation = "source-over";
        }
    for (const [k, at] of list) {
      const v = t - at;
      if (v < 0 || v > 0.5) continue;
      const [mx, my] = mid(P, k),
        b = "WXS".includes(k);
      sparks(c, mx * 0.72, my + (k[1] === "a" && "LR".includes(k[0]) ? 50 : 0), v, mx < 0 ? GOLD : S, k === "Tc" ? 44 : b ? 36 : 20, (at * 100) | 0, k === "Tc" ? 1200 : 800, k === "Tc" ? 1.2 : 0.8);
      if (k[0] === "T" && v < 0.35) {
        const p = v / 0.35;
        c.globalCompositeOperation = "lighter";
        c.strokeStyle = rgba(S, 1 - p);
        c.lineWidth = 26 * (1 - p) + 2;
        c.beginPath();
        c.ellipse(mx, my, 120 + 620 * out(p), 30 + 110 * out(p), 0, 0, TAU);
        c.stroke();
        c.globalCompositeOperation = "source-over";
      }
    }
    ribbon(c, S, t, y0, true, ra, dn);
    // 顔：あたりが暗くなり、左右から光の半分ずつが来て、ガシャンと合わさる。まだ暗い顔に、目の光がともる
    const dk = ease((t - F.face + 0.8) / 0.35) * (1 - ease((t - F.eye - 0.05) / 0.3));
    if (!all && dk > 0) {
      c.fillStyle = rgba("#04020e", 0.68 * dk);
      c.fillRect(-3000, -3000, 6000, 6000);
    }
    const v = t - F.face,
      [ex, ey] = SPOT[id],
      eX = (ex - 0.5) * FX,
      eY = (ey - 0.5) * FX,
      ev = t - F.eye;
    if (!all && v > -0.75) {
      if (v < 0) {
        const g = cl((v + 0.75) / 0.5);
        c.globalCompositeOperation = "lighter";
        glow(c, hx, hy, 210 * g, S, 0.5 * g);
        glow(c, hx, hy, 90 * g, "#ffffff", 0.5 * g);
        const r = rng(5);
        for (let i = 0; i < 46; i++) {
          const p = (r() + (v + 0.75) * 1.7) % 1,
            a = r() * TAU,
            d = 440 * (1 - p) ** 1.5 + 20,
            l = 14 + 60 * (1 - p);
          c.strokeStyle = rgba(i % 3 ? (i % 2 ? GOLD : S) : "#ffffff", p * g);
          c.lineWidth = 1 + 3 * r();
          c.beginPath();
          c.moveTo(hx + d * Math.cos(a), hy + d * Math.sin(a));
          c.lineTo(hx + (d + l) * Math.cos(a), hy + (d + l) * Math.sin(a));
          c.stroke();
        }
        for (let i = 0; i < 3; i++) {
          const p = cl((v + 0.72) / 0.5 - i * 0.13);
          if (p > 0 && p < 1) {
            c.strokeStyle = rgba([GOLD, S, GOLD][i], 0.55 * p);
            c.lineWidth = 2 + 2 * p;
            c.beginPath();
            const R = 430 * (1 - p) + 105;
            for (let j = 0; j <= 6; j++) c.lineTo(hx + R * Math.cos((j / 6) * TAU + t * 2 + i), hy + R * Math.sin((j / 6) * TAU + t * 2 + i));
            c.closePath();
            c.stroke();
          }
        }
        if (v > -0.34) {
          const p = 1 + v / 0.34,
            d = 420 * (1 - p ** 2.2);
          for (const s of [-1, 1]) {
            const col = s < 0 ? GOLD : S;
            for (let j = 4; j; j--) head(c, id, s * d * (1 + j * 0.12), 1, 0.2, col, s);
            head(c, id, s * d, 1, 0.95, col, s);
          }
        }
        c.globalCompositeOperation = "source-over";
      } else {
        head(c, id);
        const d = 0.74 * (1 - ease(ev / 0.18));
        if (d > 0) head(c, id, 0, 1, d, "#070416");
        c.globalCompositeOperation = "lighter";
        head(c, id, 0, 1, 0.7 * (1 - v / 0.14), S);
        if (v < 0.3) {
          const p = v / 0.3,
            l = cl(1 - v / 0.1);
          c.fillStyle = rgba("#fff3cf", 0.8 * l);
          c.fillRect(hx - 4 * l, hy - 700, 8 * l, 1400);
          for (const [k, col] of [
            [1, GOLD],
            [0.7, S],
          ]) {
            c.strokeStyle = rgba(col, 1 - p);
            c.lineWidth = 16 * (1 - p) + 2;
            c.beginPath();
            c.arc(hx, hy, 150 + 420 * out(p) * k, 0, TAU);
            c.stroke();
          }
        }
        for (const d of [-1, 1]) sparks(c, hx + d * 125, hy, v, d < 0 ? GOLD : S, 16, 77 + d, 560, 0.25);
        c.globalCompositeOperation = "source-over";
      }
    }
    if (ev > -0.02 && t < F.out + 0.5) {
      const g = cl((ev + 0.02) / 0.07) * (1 - cl((ev - 0.42) / 0.4)),
        w = out(ev / 0.3);
      c.globalCompositeOperation = "lighter";
      glow(c, eX, eY, 60 * g, "#35d5ff", 0.75 * g);
      glow(c, eX, eY, 150 * g, "#1a8cff", 0.3 * g);
      c.globalCompositeOperation = "source-over";
    }
    c.restore();
    if (all) {
      const u = t - F.out;
      c.globalCompositeOperation = "lighter";
      const r = rng(41);
      for (let i = 0; i < 40; i++) {
        const p = (r() + t * (0.9 + 0.6 * r())) % 1,
          x = W * r();
        c.fillStyle = rgba(i % 3 ? (i % 2 ? GOLD : S) : "#ffffff", 0.75 * (1 - p) * cl(u / 0.3));
        c.fillRect(x, H - p * H * 1.1, 4 + 7 * r(), 80 + 150 * r());
      }
      c.globalCompositeOperation = "source-over";
      const a = cl((u - 0.3) / 0.12);
      if (a) text(c, "合体！", W / 2, H * 0.835, 240 * (1 + 1.3 * (1 - out((u - 0.3) / 0.2))), q, a);
    }
    c.restore();
  }

  // ---- 登場（1448×1086の座標） ----
  const TN = {};
  const tint = (id, col, blur) => {
    const k = id + col + blur;
    if (TN[k]) return TN[k];
    const i = IMG["s" + id],
      c = document.createElement("canvas"),
      P = 60;
    c.width = c.height = 888;
    const g = c.getContext("2d");
    if (blur) {
      g.shadowColor = col;
      g.shadowBlur = blur;
      g.shadowOffsetX = 2000;
      for (let j = 0; j < 3; j++) g.drawImage(i, P - 2000, P, 768, 768);
    } else {
      g.drawImage(i, P, P, 768, 768);
      g.globalCompositeOperation = "source-in";
      g.fillStyle = col;
      g.fillRect(0, 0, 888, 888);
    }
    return (TN[k] = c);
  };
  const pic = (c, im, x, y, h, al = 1, pad = 0) => {
    const w = (h * (768 + pad * 2)) / 768;
    c.save();
    c.globalAlpha *= cl(al);
    c.drawImage(im, x - w / 2, y - w / 2, w, w);
    c.restore();
  };
  function bolt(c, x0, y0, x1, y1, k, w, col) {
    const r = rng(k),
      p = [[x0, y0]];
    for (let i = 1; i < 10; i++) {
      const u = i / 10;
      p.push([x0 + (x1 - x0) * u + (r() - 0.5) * 150, y0 + (y1 - y0) * u + (r() - 0.5) * 60]);
    }
    p.push([x1, y1]);
    c.save();
    c.globalCompositeOperation = "lighter";
    c.lineJoin = "bevel";
    for (const [l, q, a] of [
      [w * 5, col, 0.25],
      [w * 2, col, 0.7],
      [w, "#fff", 1],
    ]) {
      c.globalAlpha = a;
      c.strokeStyle = q;
      c.lineWidth = l;
      c.beginPath();
      p.forEach(([x, y]) => c.lineTo(x, y));
      c.stroke();
    }
    c.restore();
  }
  const LAND = 0.72,
    RIM = { "02": "#ff3d22", "06": "#2f9bff", "08": "#5be02e", 16: "#b65cff", 19: "#ff3528", 20: "#3a86ff" };

  // ch：必殺技のための「ため」の強さ（0＝登場のまま、1＝いっぱい）
  function arrive(c, q, t, ch = 0) {
    const id = q.id,
      S = RIM[id],
      G = "#ffc23a",
      bot = IMG["s" + id];
    c.save();
    c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    c.clearRect(0, 0, W, H);
    if (t < LAND) {
      // とびらの光の中から、一気に手前へ飛び出してくる
      const u = cl((t - 0.12) / (LAND - 0.12)),
        z = 1.3 - 0.25 * out(t / LAND);
      shake(c, t, 10 + 16 * u);
      c.save();
      c.translate(W / 2, 497);
      c.scale(z, z);
      c.drawImage(IMG.room, -W / 2, -497, W, H);
      c.beginPath();
      HEX.forEach(([x, y]) => c.lineTo(((x - 600) * W) / 1200, ((y - 412) * W) / 1200));
      c.closePath();
      c.fillStyle = "#1b1040";
      c.fill();
      c.save();
      c.clip();
      c.globalCompositeOperation = "lighter";
      glow(c, 0, 0, 430, G, 1);
      glow(c, 0, 0, 300, S, 0.8);
      c.restore();
      c.restore();
      c.fillStyle = "rgba(8,5,32,.45)";
      c.fillRect(-60, -60, W + 120, H + 120);
      c.globalCompositeOperation = "lighter";
      for (let i = 0; i < 22; i++) {
        const b = (i / 22) * TAU + t * 0.3,
          w = 0.05 + 0.05 * Math.sin(i * 3),
          g = c.createRadialGradient(W / 2, 497, 60, W / 2, 497, 1150);
        g.addColorStop(0, rgba(i % 2 ? G : S, 0.6));
        g.addColorStop(1, rgba(i % 2 ? G : S, 0));
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(W / 2, 497);
        c.lineTo(W / 2 + 1400 * Math.cos(b - w), 497 + 1400 * Math.sin(b - w));
        c.lineTo(W / 2 + 1400 * Math.cos(b + w), 497 + 1400 * Math.sin(b + w));
        c.fill();
      }
      c.globalCompositeOperation = "source-over";
      const at = (u) => {
        const h = 230 + 750 * u ** 1.7;
        return [500 + (1010 - 0.464 * 980 - 500) * u - 235 * Math.sin(Math.PI * u), h];
      };
      {
        for (let j = 4; j; j--) {
          const [y, h] = at(Math.max(0, u - j * 0.07));
          pic(c, tint(id, j % 2 ? S : G, 0), W / 2, y, (h * 888) / 768 / (888 / 768), 0.16 * (u > 0), 60);
        }
        const [y, h] = at(u);
        pic(c, tint(id, S, 26), W / 2, y, h, 0.8, 60);
        pic(c, bot, W / 2, y, h);
        const k = 0.8 * (1 - cl(u / 0.5));
        if (k) {
          c.globalCompositeOperation = "lighter";
          pic(c, tint(id, G, 0), W / 2, y, h, k, 60);
          c.globalCompositeOperation = "source-over";
        }
      }
    } else {
      // 研究所のまん中に、ドンと着地
      const im = t - LAND,
        d = 0,
        ez = out((im - 1.5) / 0.5),
        hh = 980 - 165 * ez,
        ft = 1010 + 30 * ez,
        mx = W / 2;
      shake(c, t, im > 0 ? 50 * Math.max(0, 1 - im / 0.55) : 0);
      const z = 1.05 + 0.1 * Math.max(0, 1 - im / 0.25) * (im > 0);
      if (ch) {
        shake(c, t, ch * 28);
        c.translate(W / 2, 662);
        c.scale(1 + ch * 0.1, 1 + ch * 0.1);
        c.translate(-W / 2, -662);
      }
      c.translate(W / 2, H * 0.6);
      c.scale(z, z);
      c.translate(-W / 2, -H * 0.6);
      c.drawImage(IMG.room, -30, -22, W + 60, H + 44);
      const dk = 0.42 * (1 - cl((im - 1.6) / 1.2) * 0.55);
      c.fillStyle = `rgba(10,5,36,${dk})`;
      c.fillRect(-90, -90, W + 180, H + 180);
      if (im > 0) {
        c.globalCompositeOperation = "lighter";
        glow(c, W / 2, 560, 760, q.col[2], 0.55);
        for (let i = 0; i < 20; i++) {
          const b = (i / 20) * TAU + t * 0.1,
            w = 0.045 + 0.04 * Math.sin(i * 3),
            g = c.createRadialGradient(W / 2, 540, 60, W / 2, 540, 1100),
            k = i % 2 ? G : S;
          g.addColorStop(0, rgba(k, 0.42));
          g.addColorStop(1, rgba(k, 0));
          c.fillStyle = g;
          c.beginPath();
          c.moveTo(W / 2, 540);
          c.lineTo(W / 2 + 1400 * Math.cos(b - w), 540 + 1400 * Math.sin(b - w));
          c.lineTo(W / 2 + 1400 * Math.cos(b + w), 540 + 1400 * Math.sin(b + w));
          c.fill();
        }
        for (let i = 0; i < 3; i++) {
          const p = cl(im * 1.5 - i * 0.16);
          if (p > 0 && p < 1) {
            c.strokeStyle = rgba([G, S, "#ffffff"][i], 1 - p);
            c.lineWidth = 60 * (1 - p) + 5;
            c.beginPath();
            c.ellipse(W / 2, 990, 1150 * out(p), 250 * out(p), 0, 0, TAU);
            c.stroke();
          }
        }
        if (im < 0.7 && Math.floor(t * 16) % 2) for (const s of [-1, 1]) bolt(c, W / 2 + s * 560, -40, W / 2 + s * (300 + 90 * Math.sin(t * 40)), 980, Math.floor(t * 16) + s * 7, 9, s < 0 ? G : S);
      }
      c.globalCompositeOperation = "source-over";
      if (ch) {
        c.fillStyle = rgba(q.col[3], ch * 0.72);
        c.fillRect(-90, -90, W + 180, H + 180);
        c.globalCompositeOperation = "lighter";
        glow(c, W / 2, 640, 520 + 220 * ch, q.col[2], 0.75 * ch);
        const k = rng(9);
        for (let i = 0; i < 34; i++) {
          const a = k() * TAU,
            p = (k() + ch * 1.2) % 1,
            b = (1 - p) * 760;
          glow(c, W / 2 + b * Math.cos(a), 640 + b * Math.sin(a), 16 + 30 * p, q.col[1], 0.9 * ch);
        }
        c.globalCompositeOperation = "source-over";
      }
      c.fillStyle = "rgba(0,0,12,.55)";
      c.beginPath();
      c.ellipse(mx, ft - 10, 410 - 50 * ez, 44, 0, 0, TAU);
      c.fill();
      const sq = im > 0 ? 0.05 * Math.exp(-im * 7) * Math.cos(im * 26) : 0,
        b = im > 1 ? Math.sin(t * 2.1) * 0.005 : 0;
      c.save();
      c.translate(mx, ft);
      c.scale(1 + sq, 1 - sq + b);
      pic(c, tint(id, S, 26), 0, -0.464 * hh, hh, 0.55, 60);
      pic(c, bot, 0, -0.464 * hh, hh);
      {
        const [ex, ey] = SPOT[id],
          g = cl((im - 0.5) / 0.08) * (1 - cl((im - 0.9) / 0.5));
        if (g > 0) {
          const X = (ex - 0.5) * hh,
            Y = -0.464 * hh + (ey - 0.5) * hh;
          c.globalCompositeOperation = "lighter";
          glow(c, X, Y, 70 * g, "#35d5ff", 0.8 * g);
          c.globalCompositeOperation = "source-over";
        }
      }
      c.restore();
      if (im > 0 && im < 2.2) {
        const k = rng(21);
        for (let i = 0; i < 30; i++) {
          const a = Math.PI * (1 + k()),
            v = 520 + 900 * k(),
            X = W / 2 + Math.cos(a) * v * im,
            Y = 1000 + Math.sin(a) * v * im + 900 * im * im;
          rock(c, X, Y, 14 + 34 * k(), t * 6 * (k() - 0.5) * 2, i);
        }
      }
      if (ch) {
        const k = rng(3);
        for (let i = 0; i < 14; i++) rock(c, W * k(), 1060 - ch * (140 + 620 * k()), 16 + 34 * k(), t * 3 * (k() - 0.5), i, cl(ch * 6));
      }
      c.globalCompositeOperation = "lighter";
      const k = rng(8);
      for (let i = 0; i < 34; i++) {
        const v = (t * (0.12 + 0.2 * k()) + k()) % 1;
        glow(c, W * k() + Math.sin(t + i) * 22, H - v * H * 0.95, 7 + 13 * k(), i % 2 ? G : S, 0.85 * Math.sin(v * Math.PI));
      }
    }
    c.restore();
  }
  // The pictures of one pair take a lot of memory: let them go with the scene.
  const clearTints = () => {
    for (const k in TA) delete TA[k];
    for (const k in TN) delete TN[k];
  };
  const release = () => {
    clearTints();
    for (const k in IMG) delete IMG[k];
  };
  root.MQFusionArt = { T, TECH, WL, LEAD, PILLAR, LAND, RIM, HEX, IMG, cl, rng, glow, FU, plan, arrive, fuse, draw, clearTints, release };
})(globalThis);
