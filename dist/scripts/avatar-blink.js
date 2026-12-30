// アバターのまばたき（MQ-51）。絵は1枚のまま、まばたきの間だけ、目のまわりのまぶたを上に重ねて描く。
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.MQAvatarBlink = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const WIDTH = 512, HEIGHT = 724;
  // 半目、閉じる、半目、開く（ミリ秒）。まばたきの間隔は毎回ちがう（制作時の見本と同じ）。
  const STEPS = Object.freeze([[0, .5], [42, 1], [123, .5], [172, 0]]);
  const delay = (random) => 2700 + random() * 2600;
  // レベル1から50の、目の中心 [画面の左の目 x, y, 右の目 x, y]。
  const EYES = Object.freeze({
    Minato: [
      [212,331,301,331], [213,330,302,331], [213,330,301,331], [213,330,301,330], [212,330,302,330], [209,330,302,330], [209,331,302,331], [209,330,303,330], [210,330,302,330], [209,330,303,330],
      [212,330,301,330], [212,330,300,330], [213,330,300,330], [213,330,300,330], [209,329,300,330], [211,330,301,330], [212,330,301,330], [209,330,301,330], [213,335,301,335], [206,328,300,328],
      [212,330,300,330], [211,330,302,330], [211,330,300,330], [211,330,300,330], [211,330,300,330], [212,330,300,330], [211,330,300,330], [212,330,301,330], [211,330,300,330], [211,330,301,330],
      [212,331,301,331], [211,330,301,331], [212,331,302,331], [212,331,301,331], [211,330,301,332], [210,330,303,330], [211,330,302,330], [210,330,302,330], [212,335,302,335], [209,330,302,330],
      [212,329,300,329], [212,329,301,330], [212,330,300,329], [211,329,300,330], [211,329,300,330], [211,330,301,330], [212,330,301,330], [215,335,301,335], [212,330,301,330], [211,330,303,329],
    ],
    Sumire: [
      [211,329,300,329], [211,329,300,329], [213,329,301,329], [212,329,301,329], [212,329,301,329], [212,330,301,330], [212,330,301,330], [211,330,302,330], [212,330,301,330], [212,330,301,330],
      [214,330,300,330], [214,330,300,330], [212,330,300,330], [214,330,300,330], [208,329,297,329], [209,330,302,330], [211,330,301,330], [210,330,302,330], [205,335,306,335], [208,331,302,330],
      [212,330,300,330], [211,329,301,329], [211,330,300,330], [211,330,301,330], [211,330,300,330], [212,330,301,330], [212,330,300,330], [212,330,301,330], [212,330,301,330], [211,330,301,330],
      [212,330,300,330], [211,330,300,330], [210,331,299,330], [212,330,300,330], [211,331,302,330], [212,330,300,330], [211,330,300,330], [213,330,300,330], [209,335,304,335], [211,330,300,330],
      [211,330,300,330], [211,330,300,330], [212,330,300,330], [212,330,300,330], [212,330,300,330], [212,330,301,331], [211,333,301,333], [208,335,305,335], [211,332,301,333], [210,331,305,330],
    ],
  });
  // 色付きのレンズごしに見える目は、レンズの色のまぶたにする。
  const LENS = {
    8: { side: "right", ink: "#631441", skin: "#f380cb" },
    20: { side: "both", ink: "#165815", skin: { Minato: "#97ea47", Sumire: "#c0f968" } },
    22: { side: "both", ink: "#5e230e", skin: "#ff8c32" },
    35: { side: "right", ink: "#114960", skin: "#73d9ed" },
    44: { side: "right", ink: "#114960", skin: "#73d9ed" },
    50: { side: "right", ink: "#631441", skin: "#f380cb" },
  };
  function eyesOf(person, level) {
    const eyes = Object.hasOwn(EYES, person) ? EYES[person][level - 1] : null;
    return eyes ? [{ x: eyes[0], y: eyes[1] }, { x: eyes[2], y: eyes[3] }] : null;
  }
  // ほおの色。目と目の間の1点から取る。
  function skinColor(image, eyes) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const g = canvas.getContext("2d");
    g.drawImage(image, -256, -(eyes[0].y + 14));
    return `rgb(${[...g.getImageData(0, 0, 1, 1).data].slice(0, 3).join(",")})`;
  }
  function line(g, path, color, width) {
    g.strokeStyle = color; g.lineWidth = width; g.lineCap = "round"; g.stroke(new Path2D(path));
  }
  function eyeRegion(person, level, right) {
    if (level !== 15) return new Path2D("M-42 6 Q-41 -22 -10 -27 Q12 -29 20 -17 L21 27 L-16 29 Q-35 27 -42 6Z");
    // レベル15は、めがねの枠を消さない形。
    const boy = person === "Minato", region = new Path2D();
    region.ellipse(boy ? (right ? -4 : -7) : (right ? 2 : -10), boy ? 3 : 6, 27, boy ? 24 : 26, 0, 0, 7);
    return region;
  }
  // blink は .5 が半目、1 が閉じた目。
  function draw(g, image, person, level, skin, blink) {
    g.clearRect(0, 0, WIDTH, HEIGHT);
    if (!blink) return;
    eyesOf(person, level).forEach(({ x, y }, index) => {
      const right = index === 1, found = LENS[level];
      const lens = found && (found.side === "both" || right) ? found : null;
      const ink = lens ? lens.ink : "#211317";
      g.save();
      g.translate(x, y); g.scale(right ? -1 : 1, 1);
      if (lens?.side === "right") g.clip(new Path2D("M-37 -21 H18 V24 H-37Z"));
      if (level === 22) g.clip(new Path2D("M-41 -26 H19 V10 L-6 21 H-41Z"));
      g.clip(eyeRegion(person, level, right));
      g.fillStyle = lens ? lens.skin[person] || lens.skin : skin;
      g.fillRect(-43, -29, 68, 60);
      if (lens) {
        const shade = g.createLinearGradient(-36, 0, 15, 0);
        shade.addColorStop(0, "#0004"); shade.addColorStop(.4, "#ffffff09"); shade.addColorStop(1, "#ffffff18");
        g.fillStyle = shade; g.fillRect(-42, -28, 66, 60);
      } else if (level !== 15) line(g, "M-2 -25 Q6 -28 10 -23", "#c37450", 1.6);
      if (blink < 1) {
        g.save();
        g.clip(new Path2D("M-36 1 Q-10 -3 14 0 V26 H-36Z"));
        g.scale(right ? -1 : 1, 1); g.drawImage(image, -x, -y);
        g.restore();
        line(g, "M-32 1 Q-9 -3 12 0", ink, 5);
      } else line(g, "M-32 2 Q-14 15 11 5", ink, 4.5);
      g.restore();
    });
  }
  // 絵を出している間だけ、ばらばらの間隔でまばたきさせる。start を呼ぶたびに、前の人物の動きは止まる。
  // まばたきは飾りなので、描けない時は止めるだけにし、絵と操作はそのまま使えるようにする。
  function createBlinker(canvas, { random = Math.random, wait = setTimeout, cancel = clearTimeout, visible, paint } = {}) {
    let timers = [];
    const isVisible = visible || (() => !document.hidden && canvas.getClientRects().length > 0
      && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    function stop() {
      timers.forEach(cancel); timers = [];
      canvas.width = 0; // まばたきの途中で止めても、前のまぶたを残さない
      canvas.hidden = true;
    }
    function start(image, person, level) {
      stop();
      const eyes = eyesOf(person, level);
      if (!eyes) return;
      canvas.hidden = false;
      let show = paint;
      const step = (blink) => {
        try {
          if (!show) {
            canvas.width = WIDTH; canvas.height = HEIGHT;
            const g = canvas.getContext("2d"), skin = skinColor(image, eyes);
            show = (value) => draw(g, image, person, level, skin, value);
          }
          show(blink);
        } catch { stop(); }
      };
      const next = () => {
        timers = [wait(() => {
          timers = [];
          if (isVisible()) for (const [at, blink] of STEPS) timers.push(wait(() => step(blink), at));
          timers.push(wait(next, 200));
        }, delay(random))];
      };
      next();
    }
    return Object.freeze({ start, stop });
  }
  return Object.freeze({ STEPS, delay, eyesOf, skinColor, draw, createBlinker });
});
