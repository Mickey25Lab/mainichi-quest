// MQ-71 おうちクエストの朝のごほうび。7秒の演出だけを受け持つ（量・車の決まりは home-quest.js）。
// きのう できた クエストが光の玉になって、夜の町に集まる。ためて、えらんだ車へ入ると、車から朝が広がる。
// 絵はすべて時刻から決まる（draw(t)）ので、途中で止まっても続きから正しく描ける。
(function () {
  "use strict";
  const LENGTH = 7, W = 1400, H = 1050, TAU = Math.PI * 2;
  const CORE = { x: 700, y: 285 }, CAR = { x: 700, y: 650, size: 560 };
  const GATHER = 2.95, HUSH = 3.95, BANG = 4.15, TITLE = 5.35; // 秒
  const COLORS = ["#39c6ff", "#7fe9ff", "#2f8dff", "#a8f4ff", "#53d6ff", "#6fb4ff", "#c4fbff"]; // エネルギーは水色（Kimi決定、2027-01-02）
  const PAPER = ["#ff5a6e", "#ffa12e", "#ffe14a", "#4be38a", "#39c6ff", "#7d7bff", "#d96bff"];
  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
  const part = (t, from, to) => clamp((t - from) / (to - from));
  const easeOut = (x) => 1 - (1 - x) ** 3, easeIn = (x) => x ** 3, smooth = (x) => x * x * (3 - 2 * x);
  const spring = (x) => x >= 1 ? 1 : 1 - Math.exp(-7 * x) * Math.cos(13 * x);
  const mix = (a, b, x) => a + (b - a) * x;
  function randomFrom(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
  // 玉が着く時刻。多いほど間をつめ、後ろほど速くして勢いを出す。
  const arrivals = (count) => Array.from({ length: count }, (_, index) => mix(1.15, 2.85, count === 1 ? .5 : (index / (count - 1)) ** .8));

  function sprite(size, paint) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    paint(canvas.getContext("2d"), size / 2);
    return canvas;
  }
  // 絵のある所だけを1色にぬる（影の車、白く光る車）。canvas の filter は古い iPad で使えないため。
  function tinted(image, color, mode = "source-atop", size = [image.width, image.height]) {
    const canvas = document.createElement("canvas"); [canvas.width, canvas.height] = size;
    const g = canvas.getContext("2d");
    g.drawImage(image, 0, 0, ...size); g.globalCompositeOperation = mode; g.fillStyle = color; g.fillRect(0, 0, ...size);
    return canvas;
  }
  const glowSprite = (color) => sprite(128, (g, r) => {
    const fill = g.createRadialGradient(r, r, 0, r, r, r);
    fill.addColorStop(0, "#fff"); fill.addColorStop(.18, color); fill.addColorStop(.5, color + "55"); fill.addColorStop(1, color + "00");
    g.fillStyle = fill; g.fillRect(0, 0, r * 2, r * 2);
  });

  // items: [{icon}]、amount: もらえる量、car と town: 読み込みずみの車と町の画像、logo: 車の名前の画像（なくてもよい）
  function scene(g, { items, amount, car, town, logo = null, calm = false }) {
    const random = randomFrom(20270102), pick = (low, high) => mix(low, high, random());
    const glows = COLORS.map(glowSprite), white = glowSprite("#dff8ff"), count = items.length, times = arrivals(count);
    const stars = Array.from({ length: 60 }, () => ({ x: pick(0, W), y: pick(0, 300), r: pick(.8, 2.8), s: pick(0, TAU) }));
    const shadow = tinted(car, "#0a0a34"), shine = tinted(car, "#e4fbff"), night = tinted(town, "#1a1c62", "multiply", [700, 525]);
    { const n = night.getContext("2d"); n.globalCompositeOperation = "multiply"; n.fillStyle = "#9a90d8"; n.fillRect(0, 0, 700, 525); }
    const orbs = items.map((item, index) => {
      const angle = (index * 2.4 + .6) % TAU, side = index % 2 ? 1 : -1;
      const face = sprite(160, (s, r) => {
        const fill = s.createRadialGradient(r * .75, r * .65, 4, r, r, r * .8);
        fill.addColorStop(0, "#ffffff"); fill.addColorStop(.55, "#fffdf0"); fill.addColorStop(1, COLORS[index % 7]);
        s.fillStyle = fill; s.beginPath(); s.arc(r, r, r * .78, 0, TAU); s.fill();
        s.lineWidth = 5; s.strokeStyle = "#fff"; s.stroke();
        s.font = `${r * .84}px "Apple Color Emoji","Noto Color Emoji",sans-serif`; s.textAlign = "center"; s.textBaseline = "middle"; s.fillText(item.icon, r, r * 1.05);
      });
      return { face, side, seat: index / count * TAU, small: count > 10 ? 74 : 96, glow: glows[index % 7], color: COLORS[index % 7], at: times[index], from: [CORE.x + Math.cos(angle) * 980, CORE.y + Math.sin(angle) * 700 + 120] };
    });
    const sparks = Array.from({ length: 150 }, (_, i) => ({ a: pick(0, TAU), v: pick(260, 1500), size: pick(10, 46), life: pick(.7, 2.6), glow: i % 3 ? glows[i % 7] : white }));
    const suck = Array.from({ length: 70 }, (_, i) => ({ a: pick(0, TAU), r: pick(380, 900), at: pick(0, 1), glow: glows[i % 7], color: COLORS[i % 7] }));
    const confetti = Array.from({ length: 80 }, (_, i) => ({ x: pick(0, W), y: pick(-500, 0), v: pick(240, 520), s: pick(8, 20), w: pick(1, 5), c: PAPER[i % 7] }));

    const stamp = (image, x, y, size, alpha = 1) => { if (alpha <= 0 || size <= 0) return; g.globalAlpha = Math.min(1, alpha); g.drawImage(image, x - size / 2, y - size / 2, size, size); };
    const seatOf = (orb, t) => { const far = 1 - smooth(part(t, GATHER + .1, GATHER + .75)), a = orb.seat + t * 1.5 + 6 * (1 - far); return [CORE.x + Math.cos(a) * 235 * far, CORE.y + Math.sin(a) * 150 * far, far]; };
    const orbAt = (orb, t) => { // 大きく回りこみながら、加速して中心のまわりの席へ
      const x = part(t, orb.at - .95, orb.at), e = x * x * (1.9 - .9 * x), bend = Math.sin(x * Math.PI) * 300 * orb.side;
      const [toX, toY] = seatOf(orb, orb.at), dx = toX - orb.from[0], dy = toY - orb.from[1], far = Math.hypot(dx, dy);
      return [mix(orb.from[0], toX, e) - dy / far * bend, mix(orb.from[1], toY, e) + dx / far * bend, x];
    };
    function rays(x, y, turn, alpha, many, color) {
      g.save(); g.translate(x, y); g.rotate(turn); g.globalAlpha = alpha;
      const fill = g.createRadialGradient(0, 0, 60, 0, 0, 1150);
      fill.addColorStop(0, color + "ee"); fill.addColorStop(.45, color + "66"); fill.addColorStop(1, color + "00");
      g.fillStyle = fill; g.beginPath();
      for (let i = 0; i < many; i += 1) { const a = i / many * TAU, w = TAU / many * (i % 2 ? .2 : .32); g.moveTo(0, 0); g.lineTo(Math.cos(a - w) * 1200, Math.sin(a - w) * 1200); g.lineTo(Math.cos(a + w) * 1200, Math.sin(a + w) * 1200); g.closePath(); }
      g.fill(); g.restore();
    }
    function ring(x, y, radius, width, alpha, color, flat = 1) {
      if (alpha <= 0 || radius <= 0) return;
      g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = Math.max(.5, width); g.beginPath(); g.ellipse(x, y, radius, radius * flat, 0, 0, TAU); g.stroke();
    }
    function bolt(x1, y1, x2, y2, seed, width, color) {
      const wild = randomFrom(seed), steps = 9, path = [[x1, y1]];
      for (let i = 1; i < steps; i += 1) path.push([mix(x1, x2, i / steps) + (wild() - .5) * 110, mix(y1, y2, i / steps) + (wild() - .5) * 110]);
      path.push([x2, y2]);
      for (const [line, paint] of [[width * 3.4, color], [width, "#fff"]]) { g.lineWidth = line; g.strokeStyle = paint; g.globalAlpha = paint === "#fff" ? 1 : .45; g.beginPath(); path.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }
    }
    function words(text, x, y, size, scale, { fill = "#fff", edge = "#a33c00", turn = 0, alpha = 1 } = {}) {
      if (scale <= 0 || alpha <= 0) return;
      g.save(); g.translate(x, y); g.rotate(turn); g.scale(scale, scale); g.globalAlpha = alpha;
      g.font = `900 ${size}px "Noto Sans JP",sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
      g.strokeStyle = "rgba(30,8,60,.55)"; g.lineWidth = size * .3; g.strokeText(text, 0, size * .06);
      g.strokeStyle = edge; g.lineWidth = size * .2; g.strokeText(text, 0, 0);
      g.strokeStyle = "#fff"; g.lineWidth = size * .06; g.strokeText(text, 0, 0);
      g.fillStyle = fill; g.fillText(text, 0, 0); g.restore();
    }

    return function draw(t) {
      const got = times.filter((at) => at <= t).length, boom = t - BANG, after = boom >= 0;
      const dawn = after ? smooth(part(boom, 0, .9)) : .16 * got / count;
      const charge = part(t, GATHER, HUSH), hush = part(t, HUSH - .12, HUSH + .08) * (after ? 0 : 1);
      const lastHit = got ? t - times[got - 1] : 9;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
      const scaleX = g.canvas.width / W;
      g.scale(scaleX, scaleX);
      // カメラ：じわじわ寄り、ためで引きこみ、爆発で一気に引く
      const zoom = after ? mix(1.34, 1.03, easeOut(part(boom, 0, .55))) + .05 * part(boom, .55, 2.85) : 1 + .07 * smooth(part(t, 0, GATHER)) + .2 * easeIn(charge);
      const shake = calm ? 0 : after ? 34 * Math.exp(-boom * 4.2) + (t > TITLE + .17 ? 22 * Math.exp(-(t - TITLE - .17) * 9) : 0) : charge * (1 - hush) * 11 + 7 * Math.exp(-lastHit * 14);
      const lift = 88 * smooth(part(t, TITLE - .2, TITLE + .25)); // 量の文字が足もとにかからないよう、場面ごと上げる
      g.translate(W / 2 + Math.sin(t * 91) * shake, 520 - lift + Math.cos(t * 77) * shake); g.scale(zoom, zoom); g.translate(-W / 2, -520);

      const town$ = (image, alpha = 1) => { g.globalAlpha = alpha; g.drawImage(image, -70, -10, W + 140, H + 105); };
      const reach = after ? easeIn(part(boom, .02, .62)) * 1500 : 0; // 朝が広がった所まで
      town$(night);
      if (!after) town$(town, .1 * got / count + .12 * Math.exp(-lastHit * 6) + .1 * charge * (1 - hush));
      g.fillStyle = "#fff";
      if (!after) for (const star of stars) { g.globalAlpha = .4 + .4 * Math.sin(t * 3 + star.s); g.beginPath(); g.arc(star.x, star.y, star.r, 0, TAU); g.fill(); }
      if (after) {
        g.save(); g.beginPath(); g.arc(700, 620, reach, 0, TAU); g.clip(); town$(town);
        const sun = g.createLinearGradient(0, 0, 0, H); sun.addColorStop(0, "#ffb54a"); sun.addColorStop(.55, "#ffe2a0"); sun.addColorStop(1, "#ffc46a");
        g.globalCompositeOperation = "soft-light"; g.globalAlpha = .75; g.fillStyle = sun; g.fillRect(-100, -100, W + 200, H + 200); g.restore();
        if (reach < 1450) { g.globalCompositeOperation = "lighter"; ring(700, 620, reach, 90, .35, "#39c6ff"); ring(700, 620, reach, 26, .95, "#e4fbff"); }
        g.globalCompositeOperation = "lighter"; rays(700, 560, calm ? 0 : t * .25, mix(.62, .26, part(boom, .6, 1.3)) * part(boom, .1, .5), 16, "#ffcf5a"); rays(700, 560, calm ? 0 : -t * .17, .13 * part(boom, .2, .9), 9, "#fff3c8");
        stamp(white, 700, 560, 1100, mix(.6, .2, part(boom, .5, 1.2)));
      }
      // 床の輪
      g.globalCompositeOperation = "lighter";
      const power = after ? 1 : got / count * .55 + charge * .45;
      for (let i = 0; i < 4; i += 1) ring(700, 880, 250 + i * 95, 7 - i, (.16 + power * .75) * (.75 + .25 * Math.sin(t * 9 - i)), COLORS[(i * 2 + 1) % 7], .24);
      for (let i = 0; i < 24; i += 1) { const a = i / 24 * TAU + (calm ? 0 : t * .5); stamp(white, 700 + Math.cos(a) * 395, 880 + Math.sin(a) * 95, 26, i / 24 < power ? 1 : .15); }

      // 車。光を受けるまでは影、受けたら跳び上がって輝く
      const jump = after ? Math.sin(part(boom, .08, .85) * Math.PI) * 120 : 0, land = part(boom, .85, 1.25), squash = after ? Math.sin(land * Math.PI) * .09 : 0;
      const carY = CAR.y - jump + (after ? 0 : Math.sin(t * 40) * charge * 3), size = CAR.size * (after ? mix(1, 1.1, spring(part(boom, 0, 1))) : 1);
      const wide = size * (1 + squash), tall = size * (1 - squash), footY = carY + CAR.size * .42;
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = .45; g.fillStyle = "#050420"; g.beginPath(); g.ellipse(700, 880, 230 - jump * .6, 36, 0, 0, TAU); g.fill();
      g.globalAlpha = 1;
      const body$ = (image, alpha) => { g.globalAlpha = alpha; g.drawImage(image, 700 - wide / 2, footY - tall * .92, wide, tall); };
      body$(car, 1);
      if (!after) body$(shadow, .93 - .3 * got / count - .16 * charge * (1 - hush) - .25 * Math.exp(-lastHit * 8));
      else body$(shine, Math.exp(-boom * 3.2));
      g.globalCompositeOperation = "lighter";
      if (!after) {
        // クエストの玉と尾
        for (const orb of orbs) {
          const x = part(t, orb.at - .95, orb.at);
          if (x <= 0 || x >= 1) continue;
          for (let i = 16; i > 0; i -= 1) { const [tx, ty, tp] = orbAt(orb, t - i * .016); if (tp > 0) stamp(orb.glow, tx, ty, (150 - i * 7), .5 * (1 - i / 17)); }
          const [ox, oy] = orbAt(orb, t), big = mix(230, orb.small, x);
          stamp(orb.glow, ox, oy, big * 2, .9);
          g.globalCompositeOperation = "source-over"; stamp(orb.face, ox, oy, big); g.globalCompositeOperation = "lighter";
        }
        times.forEach((at, i) => { const d = t - at; if (d >= 0 && d < .6) { ring(CORE.x, CORE.y, 70 + easeOut(d / .6) * 420, 22 * (1 - d / .6), 1 - d / .6, COLORS[i % 7]); stamp(white, CORE.x, CORE.y, 620, (1 - d / .22)); } });
        // ためる：光が吸いこまれ、稲妻が走る
        if (charge > 0 && hush < 1) {
          for (const line of suck) {
            const x = (charge * 2.6 + line.at) % 1, r = line.r * (1 - x * x), a = line.a + x * 1.1, r2 = r + 40 + 130 * x;
            g.globalAlpha = Math.min(1, x * 2) * (1 - hush) * part(charge, 0, .15); g.strokeStyle = line.color; g.lineWidth = 2 + 5 * x; g.beginPath(); g.moveTo(CORE.x + Math.cos(a) * r, CORE.y + Math.sin(a) * r); g.lineTo(CORE.x + Math.cos(a - .1) * r2, CORE.y + Math.sin(a - .1) * r2); g.stroke();
          }
          const beat = Math.floor(t * 16);
          for (let i = 0; i < 1 + Math.floor(charge * 5); i += 1) { const a = randomFrom(beat * 31 + i * 977)() * TAU; bolt(CORE.x, CORE.y, CORE.x + Math.cos(a) * (230 + charge * 260), CORE.y + Math.sin(a) * (230 + charge * 200), beat * 7 + i, 4, COLORS[(beat + i) % 7]); }
        }
        if (got) {
          const puff = 1 + .35 * Math.exp(-lastHit * 9), body = (120 + 90 * got / count + 90 * charge) * puff * (1 - .93 * hush);
          stamp(glows[(got + Math.floor(t * 12 * charge)) % 7], CORE.x, CORE.y, body * 2.7, .9); stamp(white, CORE.x, CORE.y, body * 1.5, 1);
          g.globalCompositeOperation = "source-over";
          const ball = g.createRadialGradient(CORE.x - body * .15, CORE.y - body * .18, 2, CORE.x, CORE.y, body * .5);
          ball.addColorStop(0, "#fff"); ball.addColorStop(.6, "#d4f8ff"); ball.addColorStop(1, "#24b4ff"); g.globalAlpha = 1; g.fillStyle = ball; g.beginPath(); g.arc(CORE.x, CORE.y, body * .5, 0, TAU); g.fill();
          if (hush < .5) words(String(Math.round(amount * got / count)), CORE.x, CORE.y, 100, puff * (1 + charge * .35) * (1 - hush), { fill: "#0a6fd8", edge: "#fff" });
          g.globalCompositeOperation = "lighter"; // まわる光の輪
          for (let i = 0; i < 3; i += 1) { g.globalAlpha = (.5 + .5 * charge) * (1 - hush); g.strokeStyle = COLORS[(i * 2 + 2) % 7]; g.lineWidth = 5 + 5 * charge; g.beginPath(); g.ellipse(CORE.x, CORE.y, body * .82, body * .26, t * (1.2 + charge * 5) + i * 1.05, 0, TAU); g.stroke(); }
        }
        for (const orb of orbs) { // 着いた玉は、ためるまで中心のまわりをまわる
          if (t < orb.at) continue;
          const [x, y, far] = seatOf(orb, t), pop = 1 + .5 * Math.exp(-(t - orb.at) * 9);
          if (far <= .02) continue;
          stamp(orb.glow, x, y, orb.small * 1.9, .8); g.globalCompositeOperation = "source-over"; stamp(orb.face, x, y, orb.small * pop * mix(.5, 1, far)); g.globalCompositeOperation = "lighter";
        }
        const drop = part(t, HUSH + .08, BANG); // 光のつぶが車へ落ちる
        if (drop > 0) { const y = mix(CORE.y, 640, easeIn(drop)); g.globalAlpha = 1; g.strokeStyle = "#fff"; g.lineWidth = 14; g.beginPath(); g.moveTo(700, CORE.y + (y - CORE.y) * .3); g.lineTo(700, y); g.stroke(); stamp(white, 700, y, 260); }
      } else {
        // 光の柱、衝撃波、火花
        const pillar = 1 - part(boom, .25, .95);
        if (pillar > 0) { const w = 330 * pillar * (1 + .1 * Math.sin(t * 70)), beam = g.createLinearGradient(700 - w, 0, 700 + w, 0); beam.addColorStop(0, "#24b4ff00"); beam.addColorStop(.3, "#5fdcffcc"); beam.addColorStop(.5, "#fff"); beam.addColorStop(.7, "#5fdcffcc"); beam.addColorStop(1, "#24b4ff00"); g.globalAlpha = pillar; g.fillStyle = beam; g.fillRect(700 - w, -300, w * 2, 1200); }
        for (let i = 0; i < 4; i += 1) { const x = part(boom, i * .11, i * .11 + .95); if (x > 0 && x < 1) { ring(700, 880, easeOut(x) * 1300, 46 * (1 - x), 1 - x, COLORS[(i * 2 + 1) % 7], .3); ring(700, carY, easeOut(x) * 1050, 26 * (1 - x), .8 * (1 - x), "#fff"); } }
        for (const spark of sparks) { const x = boom / spark.life; if (x >= 1) continue; const r = spark.v * easeOut(x) * .95; stamp(spark.glow, 700 + Math.cos(spark.a) * r, carY + Math.sin(spark.a) * r * .85 + 190 * x * x, spark.size * (1.7 - x), 1 - x * x); }
        for (let i = 0; i < 14; i += 1) { const a = i * 2.4 + 1, tw = Math.max(0, Math.sin(t * 5 + i * 1.7)); stamp(white, 700 + Math.cos(a) * (250 + i * 9), carY + Math.sin(a) * 230, 70 * tw, tw * part(boom, .6, 1)); }
        g.globalCompositeOperation = "source-over";
        for (const bit of confetti) { const fall = boom - .5; if (fall < 0) continue; const y = bit.y + fall * bit.v + 260; if (y > H + 40) continue; g.globalAlpha = .95; g.fillStyle = bit.c; g.save(); g.translate(bit.x + Math.sin(t * bit.w) * 26, y); g.rotate(t * bit.w); g.scale(1, Math.cos(t * bit.w * 1.7)); g.fillRect(-bit.s / 2, -bit.s / 2, bit.s, bit.s * .62); g.restore(); }
      }
      const hit = t - TITLE - .17;
      if (hit > 0 && hit < .8) { g.globalCompositeOperation = "lighter"; ring(700, 900, easeOut(hit / .8) * 1100, 40 * (1 - hit / .8), 1 - hit / .8, "#7fe9ff", .4); }
      // ここからは画面に固定
      g.setTransform(scaleX, 0, 0, scaleX, 0, 0); g.globalCompositeOperation = "source-over";
      if (!after && charge > 0) { g.globalAlpha = charge * .35 + hush * .5; const dim = g.createRadialGradient(CORE.x, CORE.y, 60, CORE.x, CORE.y, 900); dim.addColorStop(0, "#05031e00"); dim.addColorStop(1, "#05031e"); g.fillStyle = dim; g.fillRect(0, 0, W, H); }
      if (after) { const flash = boom < .1 ? 1 : Math.exp(-(boom - .1) * 5.5); g.globalAlpha = flash; g.fillStyle = "#fffdf0"; g.fillRect(0, 0, W, H); }
      if (logo && boom > .75) { const x = spring(part(boom, .75, 1.5)), w = 620 * x; g.globalAlpha = part(boom, .75, .85); g.drawImage(logo, 700 - w / 2, 150 - w * logo.height / logo.width / 2, w, w * logo.height / logo.width); }
      const slam = part(t, TITLE, TITLE + .2);
      if (slam > 0) { const scale = mix(3.2, 1, easeOut(slam)) + .04 * Math.sin(Math.max(0, t - TITLE - .2) * 9) * Math.exp(-(t - TITLE) * 1.5); words(`＋${amount}`, 905, 958, 160, scale, { fill: "#8df0ff", edge: "#0a4fb0", alpha: slam }); words("エネルギー", 510, 966, 90, spring(part(t, TITLE + .15, TITLE + .7)), { edge: "#0a4fb0" }); }
      if (t < .35) { g.globalAlpha = 1 - t / .35; g.fillStyle = "#05031e"; g.fillRect(0, 0, W, H); }
      g.globalAlpha = 1;
    };
  }

  // 音。画面と同じ時刻表で、始まりに全部予約する。戻り値の output を下げれば全部止まる。
  function sound(context, destination, start, count) {
    const output = context.createGain(); output.gain.value = .8;
    const squeeze = context.createDynamicsCompressor(); output.connect(squeeze).connect(destination);
    const note = (at, hz, length, { type = "triangle", volume = .2, to = null, attack = .01 } = {}) => {
      const tone = context.createOscillator(), gain = context.createGain(), t = start + at;
      tone.type = type; tone.frequency.setValueAtTime(hz, t); if (to) tone.frequency.exponentialRampToValueAtTime(to, t + length);
      gain.gain.setValueAtTime(.0001, t); gain.gain.exponentialRampToValueAtTime(volume, t + attack); gain.gain.exponentialRampToValueAtTime(.0001, t + length);
      tone.connect(gain).connect(output); tone.start(t); tone.stop(t + length + .02);
    };
    const hiss = context.createBuffer(1, context.sampleRate * 2, context.sampleRate), data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const wind = (at, length, from, to, volume, peak = .5) => {
      const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain(), t = start + at;
      source.buffer = hiss; filter.type = "bandpass"; filter.Q.value = .9; filter.frequency.setValueAtTime(from, t); filter.frequency.exponentialRampToValueAtTime(to, t + length);
      gain.gain.setValueAtTime(.0001, t); gain.gain.exponentialRampToValueAtTime(volume, t + length * peak); gain.gain.exponentialRampToValueAtTime(.0001, t + length);
      source.connect(filter).connect(gain).connect(output); source.start(t); source.stop(t + length);
    };
    [110, 165, 220].forEach((hz) => note(0, hz, 3, { type: "sine", volume: .07, attack: .8 }));
    const scale = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];
    arrivals(count).forEach((at, index) => {
      const hz = scale[count === 1 ? 4 : Math.round(index / (count - 1) * Math.min(scale.length - 1, count + 2))];
      wind(Math.max(0, at - .6), .62, 350, 2600, .22, .9); note(at, hz, .5, { volume: .24 }); note(at, hz * 2, .7, { type: "sine", volume: .13 }); note(at, 140, .18, { type: "sine", volume: .35, to: 60 });
    });
    note(GATHER - .05, 70, 1.05, { type: "sawtooth", volume: .13, to: 560, attack: .8 }); note(GATHER, 140, 1, { volume: .2, to: 1120, attack: .85 }); wind(GATHER - .1, 1.1, 300, 6500, .4, .95);
    for (let i = 0; i < 12; i += 1) note(GATHER + i / 12 * .96, 440 * 2 ** (i / 9), .09, { type: "square", volume: .045 });
    note(BANG, 170, 1.3, { type: "sine", volume: .95, to: 32 }); wind(BANG, 1.5, 4200, 160, .75, .012); wind(BANG + .05, 1.9, 900, 7000, .18, .2);
    const chord = (at, tones, length, volume) => tones.forEach((hz) => { note(at, hz, length, { type: "sawtooth", volume: volume * .5, attack: .02 }); note(at, hz * 1.004, length, { volume, attack: .02 }); });
    chord(BANG + .02, [262, 330, 392, 523], .55, .11); chord(BANG + .5, [349, 440, 523, 698], .3, .1); chord(BANG + .78, [392, 494, 587, 784], .4, .11);
    chord(TITLE, [262, 392, 523, 659, 1047], 1.6, .12); note(TITLE, 110, .7, { type: "sine", volume: .7, to: 40 }); wind(TITLE, .5, 3000, 400, .35, .02);
    [1047, 1319, 1568, 2093, 2637].forEach((hz, i) => note(TITLE + .25 + i * .075, hz, .7, { type: "sine", volume: .09 }));
    return output;
  }

  const picture = (src) => { const image = new Image(); image.src = src; return image.decode().then(() => image); };
  function element(tag, className, ...children) { const node = document.createElement(tag); node.className = className; node.append(...children); return node; }

  // えらぶ画面の効果音。[始まり, 高さ, 終わりの高さ, 長さ, 大きさ]。タップの前で音を出せない端末では、音なしで進む。
  const tones = {
    pico: (step) => [[0, 1047 * 2 ** (step / 12), 1047 * 2 ** (step / 12), .07, .16], [.06, 1568 * 2 ** (step / 12), 1568 * 2 ** (step / 12), .2, .18]], // ピコン
    kira: (step) => [2093, 2637, 3136, 4186, 5274].flatMap((hz, i) => [[i * .055, hz * (step ? 1.122 : 1), hz * (step ? 1.122 : 1), .7 - i * .05, .075], [i * .055, hz * .5, hz * .5, .35, .04]]), // キラーン
    tick: (step) => [[0, step % 2 ? 494 : 587, 330, .045, .1]], // ダララララ
    stop: (step) => [[0, 196, 70, .16, .5], [.01, 784 + step * 131, 784 + step * 131, .28, .2]] // ピタッ
  };
  function play(audio, name, step = 0) {
    try {
      const context = audio();
      if (context.state !== "running") return;
      for (const [at, from, to, length, volume] of tones[name](step)) {
        const t = context.currentTime + .01 + at, tone = context.createOscillator(), gain = context.createGain();
        tone.type = name === "tick" ? "triangle" : "sine";
        tone.frequency.setValueAtTime(from, t); if (to !== from) tone.frequency.exponentialRampToValueAtTime(to, t + length);
        gain.gain.setValueAtTime(.0001, t); gain.gain.exponentialRampToValueAtTime(volume, t + .008); gain.gain.exponentialRampToValueAtTime(.0001, t + length);
        tone.connect(gain).connect(context.mqOutput || context.destination); tone.start(t); tone.stop(t + length + .02);
      }
    } catch (error) { console.warn("Home quest gift sound unavailable", error); }
  }
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const calmMotion = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
  // 紙吹雪。字と車の後ろで、演出が始まるまで降りつづける。
  function rain(stage) {
    const canvas = element("canvas", "home-quest-gift-paper"), g = canvas.getContext("2d"), random = Math.random, start = performance.now();
    canvas.width = W; canvas.height = H;
    const bits = Array.from({ length: 110 }, (_, i) => ({ x: random() * W, late: random() * 2.6, v: 210 + random() * 190, s: 13 + random() * 15, w: 1.5 + random() * 3, c: PAPER[i % PAPER.length] }));
    stage.prepend(canvas);
    const frame = () => {
      if (!canvas.isConnected) return;
      const t = (performance.now() - start) / 1000;
      g.clearRect(0, 0, W, H);
      for (const bit of bits) {
        if (t < bit.late) continue;
        const y = (t - bit.late) * bit.v % (H + 80) - 40;
        g.save(); g.fillStyle = bit.c; g.translate(bit.x + Math.sin(t * bit.w) * 28, y); g.rotate(t * bit.w); g.scale(1, Math.cos(t * bit.w * 1.7)); g.fillRect(-bit.s / 2, -bit.s / 2, bit.s, bit.s * .62); g.restore();
      }
      requestAnimationFrame(frame);
    };
    frame();
    return canvas;
  }
  // ルーレット。1秒に15回、絵を入れかえる。強いちらつきにならないよう、前の絵から次の絵へ溶かしながら替える。
  const SPIN = 15, REEL = { width: 282, height: 300 };
  const thumbnail = (image) => {
    const canvas = document.createElement("canvas"), scale = Math.min(REEL.width / image.width, REEL.height / image.height), width = image.width * scale, height = image.height * scale;
    canvas.width = REEL.width * 1.5; canvas.height = REEL.height * 1.5;
    const g = canvas.getContext("2d"); g.scale(1.5, 1.5); g.drawImage(image, (REEL.width - width) / 2, (REEL.height - height) / 2, width, height);
    return canvas;
  };
  async function roulette(buttons, pool, audio) {
    const reels = buttons.map((button) => { const canvas = element("canvas", "home-quest-gift-reel"); canvas.width = REEL.width * 1.5; canvas.height = REEL.height * 1.5; button.append(canvas); button.classList.replace("is-secret", "is-spinning"); return { button, canvas, g: canvas.getContext("2d") }; });
    const start = performance.now(), gap = Math.max(1, Math.floor(pool.length / buttons.length));
    let last = -1;
    const frame = () => {
      const turning = reels.filter(({ canvas }) => canvas.isConnected);
      if (!turning.length) return;
      const at = (performance.now() - start) / 1000 * SPIN, step = Math.floor(at);
      if (step !== last) { last = step; play(audio, "tick", step); }
      reels.forEach(({ canvas, g }, place) => {
        if (!canvas.isConnected) return;
        const show = (index, alpha) => { g.globalAlpha = alpha; g.drawImage(pool[(index + place * gap) % pool.length], 0, 0); };
        g.clearRect(0, 0, canvas.width, canvas.height); g.globalCompositeOperation = "lighter"; show(step, 1 - at % 1); show(step + 1, at % 1); g.globalCompositeOperation = "source-over";
      });
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    await wait(1500);
    for (const [place, { button, canvas }] of reels.entries()) {
      if (place) await wait(700);
      canvas.remove(); button.classList.replace("is-spinning", "is-stopped"); play(audio, "stop", place);
    }
  }
  // いつものゲージ（答える画面と同じ部品）。左に縦で出す。
  function gaugeOf({ hearts, energy, required, capsule }) {
    if (hearts !== undefined) return element("span", "home-quest-gift-gauge friendship-hearts", ...Array.from({ length: 5 }, (_, index) => element("span", "friendship-heart" + (index >= 5 - hearts ? " is-filled" : ""), "♥")));
    const fill = element("span", "energy-fill"), tube = element("span", "energy-capsule", fill);
    fill.style.height = `${Math.min(100, energy / required * 100)}%`; tube.style.setProperty("--capsule-height", `${Math.round(capsule * .66)}px`);
    return element("span", "home-quest-gift-gauge", tube, element("span", "energy-value", element("span", "", String(energy)), element("span", "energy-fraction-bar"), element("span", "", String(required))));
  }

  // 車をえらぶ画面から7秒の演出まで。絵がそろわないときは何も出さず null（次に開いたときにまた出る）。
  // 終わっても最後の絵を出したまま返す。次の画面が出てから leave() で消す（あいだに前の画面を見せないため）。
  // reel: ルーレットに出す絵（見つけている車の、今の姿）。fanfare(): いつものファンファーレ。
  // vehicles: [{index, name, art, logo, town, hearts（なかよしの前だけ）, energy, required, capsule（ゲージの高さ）}]
  // choose(index): 記録を保存して true。保存できなければ false で、もう一度えらべる。別の画面で受け取りずみなら "gone" で終わる。
  async function open(parent, { gift, yesterday, vehicles, reel = [], audio, fanfare = () => {}, choose, limitMs = 8000 }) {
    const pool = [];
    for (const art of reel) picture(art).then((image) => { pool.push(thumbnail(image)); }).catch(() => {}); // 間に合った分だけで回す
    const pictures = await Promise.race([
      Promise.all(vehicles.map(async ({ art, logo, town }) => ({ car: await picture(art), town: await picture(town), logo: await picture(logo).catch(() => null) }))).catch(() => null),
      new Promise((resolve) => setTimeout(resolve, limitMs, null))
    ]);
    if (!pictures) return null;
    const stage = element("div", "home-quest-gift-stage"), host = element("div", "home-quest-gift", stage);
    host.setAttribute("role", "dialog"); host.setAttribute("aria-modal", "true"); host.setAttribute("aria-label", "おうちクエストの ごほうび"); host.tabIndex = -1;
    const fit = () => { stage.style.transform = `translate(-50%,-50%) scale(${Math.min(host.clientWidth / W, host.clientHeight / H)})`; };
    const watcher = new ResizeObserver(fit);
    const message = element("p", "home-quest-gift-message", "だれが くるかな？"); message.setAttribute("role", "status");
    const cards = element("div", "home-quest-gift-cars");
    const shown = gift.items.slice(0, 10), badges = element("div", "home-quest-gift-badges", ...shown.map(({ icon }) => element("span", "", icon)), ...(gift.items.length > shown.length ? [element("b", "", `＋${gift.items.length - shown.length}`)] : []));
    const share = gift.amount - gift.bonus, amounts = element("div", "home-quest-gift-amounts"), bonus = element("p", "home-quest-gift-amount is-bonus", "コンプリートボーナス ", element("b", "", `＋${gift.bonus}`));
    if (share) amounts.append(element("p", "home-quest-gift-amount", "エネルギー ", element("b", "", `＋${share}`)));
    if (gift.bonus) amounts.append(bonus);
    const clock = element("div", "collection-time collection-time-panel", "あと", element("strong", "", String(api.CHOICE_SECONDS)), "秒"); clock.setAttribute("role", "timer"); clock.hidden = true;
    stage.append(element("h2", "", `${yesterday ? "きのうの " : ""}おうちクエスト`), element("p", "home-quest-gift-count", element("b", "", String(gift.items.length)), gift.all && gift.items.length > 1 ? "こ ぜんぶ できた！" : "こ できた！"), badges, amounts, cards, message, clock);
    [...badges.children, ...amounts.children].forEach((node) => node.classList.add("is-waiting"));
    let cover = host;
    const view = {
      // 進化などの最後の絵を、次の画面が出るまで残す。<dialog> は画面の一番上にあるので、そのまま残す。
      keep(node) {
        if (node.tagName === "DIALOG") { cover = node; return; }
        node.removeAttribute("id"); node.style.position = "absolute"; node.style.zIndex = "auto"; host.replaceChildren(node);
      },
      leave() {
        watcher.disconnect();
        if (cover !== host) host.remove();
        cover.style.transition = "opacity .35s"; cover.style.pointerEvents = "none"; cover.style.opacity = "0";
        setTimeout(() => { if (cover.open) cover.close(); cover.remove(); }, 350);
      }
    };
    return new Promise((resolve) => {
      let busy = false, left = api.CHOICE_SECONDS, timer = 0;
      const ask = (text) => { message.textContent = text; message.classList.add("is-asking"); };
      // 残り時間。コレクション画面と同じで、10秒までは10秒きざみ。画面を見ていない間は進めない。0になったら一番左にする。
      const draw = () => { clock.querySelector("strong").textContent = String(shownSeconds(left)); };
      const startClock = () => {
        let before = performance.now();
        left = api.CHOICE_SECONDS; clock.hidden = false; draw(); clearInterval(timer);
        timer = setInterval(() => {
          const now = performance.now();
          if (!host.isConnected) { clearInterval(timer); return; }
          if (!document.hidden) left = Math.max(0, left - Math.min(1, (now - before) / 1000));
          before = now; draw();
          if (!left) { clearInterval(timer); buttons[0].click(); }
        }, 200);
      };
      const buttons = vehicles.map((vehicle, place) => {
        const image = pictures[place].car.cloneNode(); image.alt = "";
        const button = element("button", "home-quest-gift-car is-secret", gaugeOf(vehicle), image, element("strong", "", vehicle.name), element("span", "home-quest-gift-secret", "？"));
        button.type = "button"; button.disabled = true;
        button.addEventListener("click", () => {
          if (busy) return;
          busy = true; clearInterval(timer);
          const answer = choose(vehicle.index);
          if (answer === "gone") { resolve(view); return; }
          if (!answer) { busy = false; message.textContent = "ほぞん できなかったよ。もういちど えらんでね"; message.classList.replace("is-asking", "is-error"); startClock(); return; }
          clock.hidden = true; message.classList.remove("is-asking", "is-error"); message.textContent = `${vehicle.name}に きめた！`;
          button.classList.add("is-chosen"); host.classList.add("is-chosen");
          setTimeout(() => { movie(stage, { ...pictures[place], items: gift.items.slice(0, 20), amount: gift.amount, audio }).catch((error) => console.error("Home quest gift movie stopped", error)).then(() => resolve(view)); }, 420);
        });
        return button;
      });
      cards.append(...buttons);
      parent.append(host); watcher.observe(host); fit();
      host.focus({ preventScroll: true });
      // ファンファーレと紙吹雪 → マーク → 量 → 1秒おいてルーレット → 名前とゲージ → えらぶ、の順に進める。
      const appear = (node, name, step) => { node.classList.remove("is-waiting"); play(audio, name, step); };
      void (async () => {
        try { void audio().resume?.(); } catch (_) { /* 音なしで進む */ }
        await wait(400);
        if (gift.all) { fanfare(); if (!calmMotion()) rain(stage); await wait(1400); }
        for (const [step, badge] of [...badges.children].entries()) { appear(badge, "pico", step); await wait(200); }
        await wait(1400); // マークがそろったのを見てから（Kimi、2027-01-02）
        for (const [step, amount] of [...amounts.children].entries()) { appear(amount, "kira", step); await wait(700); }
        await wait(600);
        if (pool.length > 1 && !calmMotion()) await roulette(buttons, pool.slice(), audio);
        else for (const [place, button] of buttons.entries()) { button.classList.replace("is-secret", "is-stopped"); play(audio, "stop", place); await wait(500); }
        await wait(450);
        buttons.forEach((button) => button.classList.add("is-open")); play(audio, "pico", 4);
        await wait(400);
        buttons.forEach((button) => { button.disabled = false; });
        ask(buttons.length > 1 ? "1だい えらんでね！" : "タッチしてね！"); startClock();
      })().catch((error) => { // 途中で止まっても、えらぶところまでは必ず進める
        console.error("Home quest gift opening stopped", error);
        stage.querySelectorAll(".is-waiting").forEach((node) => node.classList.remove("is-waiting")); stage.querySelectorAll(".home-quest-gift-reel").forEach((node) => node.remove());
        buttons.forEach((button) => { button.classList.remove("is-secret", "is-spinning"); button.classList.add("is-open"); button.disabled = false; });
        ask("1だい えらんでね！"); startClock();
      });
    });
  }
  async function movie(stage, { audio, ...options }) {
    const canvas = element("canvas", "home-quest-gift-movie"), wide = Math.min(W, Math.round(stage.getBoundingClientRect().width * (window.devicePixelRatio || 1)));
    canvas.width = wide; canvas.height = Math.round(wide * H / W);
    const draw = scene(canvas.getContext("2d"), { ...options, calm: calmMotion() });
    draw(0);
    stage.append(canvas); stage.querySelector(".home-quest-gift-paper")?.remove();
    try { const context = audio(); await Promise.race([context.resume(), new Promise((done) => setTimeout(done, 300))]); if (context.state === "running") sound(context, context.mqOutput || context.destination, context.currentTime + .05, options.items.length); }
    catch (error) { console.warn("Home quest gift sound unavailable", error); }
    const start = performance.now() + 50;
    await new Promise((resolve, reject) => {
      const frame = () => { try { const t = Math.max(0, (performance.now() - start) / 1000); draw(Math.min(t, LENGTH)); if (t < LENGTH + .9) requestAnimationFrame(frame); else resolve(); } catch (error) { reject(error); } };
      requestAnimationFrame(frame);
    });
  }

  const shownSeconds = (left) => { const seconds = Math.ceil(left); return seconds <= 10 ? seconds : Math.ceil(seconds / 10) * 10; };
  const api = { LENGTH, CHOICE_SECONDS: 30, scene, sound, open };
  window.MQHomeQuestGift = api;
})();
