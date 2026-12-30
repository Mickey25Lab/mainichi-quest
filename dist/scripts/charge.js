// Visual-only charge timeline. The caller owns rewards, saving and transitions.
window.MQCharge = async function playCharge({
  kind,
  amount,
  label,
  art,
  logoPath,
  artHeight,
  large,
  medalPath,
  holder,
  clock,
  paint,
  getAudio,
  stageScaleFor
}) {
  const m = {
    search: 0,
    time: 1,
    quest: 2
  }[kind];
  const root = document.createElement('div');
  root.id = 'phonics-scan-showcase';
  root.className = 'mq-charge';
  root.dataset.kind = kind;
  root.innerHTML = '<div class="mq-charge-scene"><canvas width="1536" height="998"></canvas><img alt=""></div>';
  const scene = root.firstElementChild,
    canvas = scene.firstElementChild,
    g = canvas.getContext('2d');
  const logo = scene.lastElementChild;
  logo.onerror = () => logo.hidden = true;
  logo.src = logoPath;
  const car = new Image();
  car.src = art;
  let timeout;
  try {
    await Promise.race([car.decode(), new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new Error('Charge artwork timeout')), 3500);
    })]);
  } finally {
    clearTimeout(timeout);
  }
  // MQ-140: a large form stands on a lower floor; the smaller forms keep their place.
  const side = 665 * (large ? large.size : artHeight),
    centerY = large ? 440 : 348,
    floorY = large ? 612 : 438,
    textY = large ? 150 : 197,
    spread = large ? 1.35 : 1,
    artTop = large ? 618 - side * large.foot : centerY - side * (artHeight === .435 ? .62 : .5);
  // The medal is decoration: a missing or slow file must not stop the charge.
  async function loadMedalLayer() {
    const image = new Image();
    image.src = medalPath;
    let slow;
    try {
      const ready = await Promise.race([image.decode().then(() => true), new Promise(resolve => slow = setTimeout(resolve, 1500))]);
      if (!ready) return null;
    } catch {
      return null;
    } finally {
      clearTimeout(slow);
    }
    const layer = document.createElement('canvas'),
      b = layer.getContext('2d');
    layer.width = layer.height = 780;
    b.filter = 'brightness(1.35) saturate(1.2)';
    b.shadowColor = 'rgba(67,224,255,.9)';
    b.shadowBlur = 9;
    b.drawImage(image, 30, 30, 720, 720);
    return layer;
  }
  const medal = medalPath ? await loadMedalLayer() : null;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const count = clock.querySelector('.time-energy-count');
  clock.hidden = m !== 1;
  const C = ['#57dcff', '#ff69bf', '#ffd345'],
    hold = 1.5,
    D = [2.5 + hold, 2.5 + hold, 3.5 + hold],
    {
      sin,
      cos,
      PI,
      pow
    } = Math,
    T = PI * 2,
    L = x => Math.min(1, Math.max(0, x)),
    E = x => L(x) ** 2 * (3 - 2 * L(x)),
    rnd = i => (sin(i * 445.7) * 43878 % 1 + 1) % 1;
  let t = 0,
    ac,
    bus;
  function beep(when, h, end, len, vol) {
    let o = ac.createOscillator(),
      v = ac.createGain(),
      p = ac.currentTime + when;
    o.frequency.setValueAtTime(h, p);
    o.frequency.exponentialRampToValueAtTime(end, p + len * .8);
    v.gain.setValueAtTime(0, p);
    v.gain.linearRampToValueAtTime(vol, p + .025);
    v.gain.exponentialRampToValueAtTime(.0001, p + len);
    o.connect(v).connect(bus);
    o.start(p);
    o.stop(p + len);
  }
  const rate = i => i < 5 ? 5 : i < 20 ? 10 : i < 40 ? 18 : i < 70 ? 30 : 50;
  const times = [.2];
  for (let i = 1; m === 1 && i < amount; i++) times.push(times[i - 1] + 1 / rate(i));
  const launch = i => times[i],
    impact = i => launch(i) + .36;
  if (m === 1) D[1] = impact(amount - 1) + .64 + hold;
  function sound() {
    try {
      ac = getAudio();
      bus = ac.createGain();
      bus.connect(ac.mqOutput || ac.destination);
      if (!m) for (let j = 0; j < 5; j++) {
        beep(.16 + j * .38, 245 + j * 20, 1180 + j * 50, .34, .072);
        beep(.45 + j * .38, 165, 62, .28, .105);
      }
      if (m === 1) for (let j = 0; j < amount; j++) beep(impact(j), 580 + Math.min(100,j) * 6, 960 + Math.min(100,j) * 9, .12, .028 * Math.sqrt(Math.min(1, 10 / rate(j))));
      if (m === 2) for (let j = 0; j < 10; j++) beep(.14 + j * .25, 940 + j * 98, 960 + j * 98, .55, .028);
      for (let h of [523, 784, 1046]) beep(D[m] - hold - .45, h, h * 1.002, .44, .048);
    } catch {}
  }
  function haze(x, y, w, h, c, a = 1) {
    g.save();
    g.translate(x, y);
    g.scale(w, h);
    g.globalAlpha = L(a);
    let q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    q.addColorStop(0, c);
    q.addColorStop(.42, c + '77');
    q.addColorStop(1, c + '00');
    g.fillStyle = q;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  function line(x, y, X, Y, w, c, a) {
    g.globalAlpha = L(a);
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(X, Y);
    g.stroke();
    g.globalAlpha = 1;
  }
  function star(x, y, r, a) {
    haze(x, y, r * 2, r * 2, C[m], a * .65);
    g.globalAlpha = L(a);
    g.fillStyle = '#fffde6';
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      let d = i % 2 ? r * .16 : r;
      g.lineTo(x + d * cos(i * PI / 4), y + d * sin(i * PI / 4));
    }
    g.fill();
    g.globalAlpha = 1;
  }
  // One clock drives impacts, remaining shots, body tint and the actual gauge.
  function draw() {
    let c = C[m],
      x = m === 1 ? 674 : 582,
      y = centerY,
      end = D[m] - hold - .45,
      finish = E((t - end + .12) / .23),
      k = 0,
      hit = 0;
    g.setTransform(1.5, 0, 0, 998 / 665, 0, 0);
    g.globalCompositeOperation = 'source-over';
    let bg = g.createLinearGradient(0, 0, 0, 665);
    ['#0a0d13 #0a0d13 #090c12', '#39132f #ac497e #3a1330', '#63330b #e49422 #773507'][m].split(' ').forEach((v, i) => bg.addColorStop(i * .5, v));
    g.fillStyle = bg;
    g.fillRect(0, 0, 1024, 665);
    haze(x, y, 620, 450, c, m ? .48 : .15);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 100; i++) {
      let a = rnd(i) * T,
        r = 80 + 510 * rnd(i + 138),
        b = rnd(i + 24);
      if (m === 2 && i < 38) {
        let u = a + t * .055;
        g.globalAlpha = .035 + b * .048;
        g.fillStyle = '#ffb423';
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 900 * cos(u), y + 900 * sin(u));
        g.lineTo(x + 900 * cos(u + .065), y + 900 * sin(u + .065));
        g.fill();
        g.globalAlpha = 1;
      }
      if (m === 1 && i < 25) {
        let p = (i * 91 + t * 52) % 1500;
        line(p - 450, 675, p + 120, -10, b * 22, c, .04 * b);
      }
      let px = rnd(i + 5) * 1024,
        py = (800 + rnd(i + 90) * 665 - t * (15 + 30 * b)) % 665;
      if (m && i % 4 === 0) haze(px, py, 4 + b * 27, 4 + b * 27, c, .16 * b);else star(px, py, 1 + 4 * b, .33 + .29 * sin(t * 4 + i));
    }
    haze(x, floorY, 210 * spread, 40, c, .5);
    g.globalCompositeOperation = 'source-over';
    haze(x, floorY + 1, 145 * spread, 23, '#100811', .92);
    if (medal) {
      g.globalAlpha = .63;
      g.drawImage(medal, x - 312, 400 - 312, 624, 624);
      g.globalAlpha = 1;
    }
    g.globalCompositeOperation = 'lighter';
    let z = L((t - .16) / 1.9) * 5,
      f = z % 1;
    if (!m) {
      for (let j = 0; j < 5; j++) {
        let u = L(z - j);
        k += E((u - .69) / .31);
        hit += Math.exp(-(((z - j - .93) * 6) ** 2));
      }
      k = Math.round(amount * k / 5);
      if (z < 5) {
        let R = 478 - 402 * pow(f, 1.75);
        haze(x, y, R, R * .83, c, .48);
        for (let i = 0; i < 145; i++) {
          let a = i * 2.4,
            d = R * (.78 + .52 * rnd(i)),
            u = cos(a),
            v = .81 * sin(a),
            l = (12 + 74 * f) * rnd(i + 13);
          line(x + d * u, y + d * v, x + (d + l) * u, y + (d + l) * v, 1 + rnd(i), c, .45 * sin(PI * f) * rnd(i + 75));
        }
        for (let j = 0; j < 14; j++) {
          g.beginPath();
          g.ellipse(x, y, R + j * 2, R * .8 + j * 2, 0, 0, T);
          g.strokeStyle = c;
          g.lineWidth = 3;
          g.globalAlpha = .085 * sin(PI * f) * (1 - j / 14);
          g.stroke();
        }
        g.globalAlpha = 1;
      }
    }
    if (m === 1) for (let i = 0; i < amount; i++) {
      let age = t - impact(i);
      if (age < -1e-8) break;
      k++;
      hit += Math.exp(-Math.max(0, age) / .13) * Math.min(1, 10 / rate(i));
    }
    let shrink = 1 - .8 * E((t - 1.65) / 1.37);
    function orbit(front) {
      for (let j = 0; j < 2; j++) {
        g.save();
        g.translate(x, y);
        g.rotate(j ? .96 : -.44);
        let p = L((t - j * .065) / .59),
          zoom = 1 + 7 * pow(1 - p, 3.4),
          R = (j ? 225 : 300) * spread * shrink * zoom,
          H = 99 * spread * shrink * zoom;
        for (let i = 0; i < 120; i++) {
          let a = i * T / 120,
            b = a + T / 119;
          if (sin(a) > 0 !== front) continue;
          let l = .5 + .5 * cos(a - t * (j ? 5 : 4) + j * 3),
            v = E(p / .18) * (1 - finish);
          for (let w of [16, 6, 1.8]) line(R * cos(a), H * sin(a), R * cos(b), H * sin(b), w, w < 3 ? '#fffbdc' : c, v * (.19 + .8 * l) * (w < 3 ? 1 : w < 7 ? .54 : .13));
          if (l > .998) star(R * cos(a), H * sin(a), 12, v);
        }
        g.restore();
      }
    }
    if (m === 2) {
      orbit(false);
      k = Math.round(amount * E((t - .67) / 2.36));
      hit = E(t / 2.95) * (1 - finish);
    }
    g.globalCompositeOperation = 'source-over';
    let w = side;
    let glow = m === 2 ? E((t - 1.65) / 1.37) * (1 - .72 * E((t - 3.02) / .46)) : 0;
    if (glow) {
      g.globalCompositeOperation = 'lighter';
      haze(x, y, 216 * spread, 166 * spread, '#ffe691', glow * .92);
      haze(x, y + 22, 270, 5, '#fff3ae', glow * .76);
      g.globalCompositeOperation = 'source-over';
    }
    g.save();
    if (m === 1 && hit) g.filter = 'brightness(' + (1 + .105 * hit) + ')';
    if (glow) g.filter = 'brightness(' + (1 + .65 * glow) + ') saturate(' + (1 + .22 * glow) + ')';
    g.shadowColor = glow ? '#fff5af' : c;
    g.shadowBlur = 9 + hit * 12 + glow * 47;
    g.drawImage(car, x - w / 2, artTop, w, w);
    g.restore();
    if (m === 1 && k) {
      const age = Math.max(0, t - impact(k - 1)),
        speed = rate(k - 1);
      const floor = .45 * L((speed - 5) / 25);
      g.save();
      g.globalAlpha = (floor + (.65 - floor) * Math.exp(-age / .067)) * (1 - E((age - .055) / .14));
      g.drawImage(pink, x - w / 2, artTop, w, w);
      g.restore();
    }
    if (m === 2) {
      g.save();
      g.globalAlpha = .64 * E((t - 2.28) / .74) * (1 - E((t - 3.05) / .44));
      g.drawImage(white, x - w / 2, artTop, w, w);
      g.restore();
    }
    g.globalCompositeOperation = 'lighter';
    if (m === 2) {
      orbit(true);
      for (let i = 0; i < 64; i++) {
        let a = i * 2.4 + t * .91,
          r = (170 + 152 * rnd(i)) * shrink;
        star(x + r * cos(a), y + r * .76 * sin(a), 2 + 6 * rnd(i + 10), (.55 + .45 * sin(i + t * 7)) * E((t - .17) / .47) * (1 - finish));
      }
    }
    if (m === 1) {
      for (let i = k; i < amount; i++) {
        let u = (t - launch(i)) / .36;
        if (u < 0) break;
        let pt = v => [259 + 354 * v, 196 + 179 * v - (26 + 28 * sin(i * 2.4)) * sin(v * PI)];
        for (let j = 1; j <= 18; j++) {
          let a = pt(L(u - j * .021)),
            b = pt(L(u - (j - 1) * .021));
          line(...a, ...b, 10 - j * .5, c, (1 - j / 18) * .5);
          line(...a, ...b, 2, '#fff7fc', 1 - j / 18);
        }
        let [X, Y] = pt(u);
        haze(X, Y, 36, 36, c, .8);
        star(X, Y, 11, .96);
      }
      count.textContent = amount - k || '';
      haze(259, 196, 125, 125, c, .24);
      haze(613, 375, 78, 63, c, hit * .36);
    }
    if (!m) haze(x, y + 53, 340, 143, c, hit * .36);
    if (m === 2) {
      g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 146; i++) {
        let X = rnd(i) * 1050 + 30 * sin(i + 4 * t),
          Y = (rnd(i + 9) * 720 + 185 * t) % 720 - 35;
        g.save();
        g.translate(X, Y);
        g.rotate(i + t * 3);
        g.fillStyle = ['#fffacf', '#ffda36', '#ff8054', '#fff', '#98edff'][i % 5];
        g.globalAlpha = Math.abs(X - x) < 124 * spread && Math.abs(Y - y) < (large ? 190 : 91) ? .13 : .9;
        g.fillRect(0, 0, 6 * cos(i + 6 * t), 12);
        g.restore();
      }
      g.globalCompositeOperation = "lighter";
    }
    if (finish) {
      let Y = textY + 18 * (1 - finish);
      haze(x, Y - 25, 195, 62, c, .36 * finish);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = finish;
      g.textAlign = 'center';
      g.font = '1000 80px system-ui';
      g.save();
      g.shadowColor = ['#008ace', '#cd1779', '#bb6300'][m];
      g.shadowBlur = 14;
      g.shadowOffsetY = 3;
      g.fillStyle = 'white';
      g.fillText('+' + label, x, Y);
      g.restore();
      g.globalAlpha = 1;
    }
    paint(k);
  }
  const white = document.createElement('canvas'),
    pink = document.createElement('canvas');
  white.width = car.naturalWidth;
  white.height = car.naturalHeight;
  const mask = white.getContext('2d');
  mask.drawImage(car, 0, 0);
  mask.globalCompositeOperation = 'source-in';
  mask.fillStyle = 'white';
  mask.fillRect(0, 0, white.width, white.height);
  pink.width = white.width;
  pink.height = white.height;
  const tint = pink.getContext('2d');
  tint.drawImage(white, 0, 0);
  tint.globalCompositeOperation = 'source-in';
  tint.fillStyle = '#ff48b7';
  tint.fillRect(0, 0, pink.width, pink.height);
  function layout() {
    const w = root.clientWidth,
      h = root.clientHeight;
    const scale = Math.min(w / 1024, h / 665);
    scene.style.transform = 'translate(-50%,-50%) scale(' + scale + ')';
    holder.style.transform = 'translate(-50%,-50%) scale(' + stageScaleFor(w, h) / (scale || 1) + ')';
  }
  scene.append(holder, clock);
  document.getElementById('collection-screen').append(root);
  try {
    layout();
    window.addEventListener('resize', layout);
    draw();
    const start = performance.now();
    if (!reduced) sound();
    await new Promise((resolve, reject) => {
      function tick(now) {
        try {
          const elapsed = Math.max(0, (now - start) / 1000);
          t = reduced ? D[m] : Math.min(elapsed, D[m]);
          if (!reduced || !root.dataset.done) draw();
          if (t === D[m]) root.dataset.done = 'true';
          if (!root.isConnected || elapsed >= (reduced ? hold : D[m])) resolve();else requestAnimationFrame(tick);
        } catch (error) {
          reject(error);
        }
      }
      requestAnimationFrame(tick);
    });
  } finally {
    window.removeEventListener('resize', layout);
    if (!root.dataset.done) root.remove();
    bus?.disconnect();
  }
};
