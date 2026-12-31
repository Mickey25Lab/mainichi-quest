// エネルギーカプセルの量と、その説明の言葉（MQ-170）。いつ出すか、何に使うかは app.js が決める。
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.MQEnergyCapsule = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const powerUpLevel = 5, maxLevel = 50, baseAmount = 20;
  const keepHtml = "いますぐ つかわずに レベルが あがるまで<br>とっておくのも いいかもしれないよ！";
  // ヒントの文。左に電球を付けて、字を読む前にヒントだと分かるようにする。
  const tipHtml = (text) => `<i class="capsule-tip"><svg viewBox="0 0 64 64" aria-hidden="true"><path class="is-shine" d="M32 2v7M9.5 11.500l5 5M54.500 11.500l-5 5M1.500 33h7M55.500 33h7"/><path class="is-bulb" d="M32 13a18 18 0 0 0-11 32.300c2.200 1.800 3 3.700 3 5.700h16c0-2 .8-3.900 3-5.700A18 18 0 0 0 32 13z"/><path class="is-base" d="M25 55h14M28 60h8"/></svg>${text}</i>`;
  // 使った時のプレイヤーのレベルで決まる。レベル4までは20、レベル5からレベルの5倍。
  function amount(level) { return level >= powerUpLevel ? level * 5 : baseAmount; }
  // 「アイテム」の説明の2行目から。
  function ruleHtml(level) {
    if (level < powerUpLevel) return tipHtml(`レベル${powerUpLevel}に なると、カプセルが パワーアップするよ！`);
    const rule = `<span>きみの レベルの 5ばい<i class="is-next"></i><b>レベル ${level}</b> × 5 ＝ ${amount(level)}</span>`;
    return rule + (level < maxLevel
      ? tipHtml("レベルが あがると、もっと ふえるよ！<br>" + keepHtml)
      : "いちばん つよい カプセルだよ！");
  }
  // グラフに並べる4つのレベル。今、次、その次と、その先のきりのよい10ごとのレベル。レベル47からは最後の4つ。
  function chartLevels(level) {
    const first = Math.min(level, maxLevel - 3);
    return [first, first + 1, first + 2, Math.min(maxLevel, (Math.floor((first + 2) / 10) + 1) * 10)];
  }
  // お知らせのページ。1ページ目は前と今の量、2ページ目はレベルごとの量。
  // 一度に見せると目が追いつかないので、1つずつ出す（Kimi、2026-12-31）。at（ms）は出る時こく、buttonAt はボタンの出る時こく。
  // sounds は [時こく, 音の名前, 何番目か]。
  const barMs = 1000, barEveryMs = 1250, firstBarAt = 1200;
  const at = (ms) => `style="--at:${ms}ms"`;
  function newsPages(level) {
    const image = (ms) => `<img class="is-in" ${at(ms)} src="./assets/ui/items/energy-capsule.webp" width="160" height="160" alt="">`;
    const levels = chartLevels(level), low = amount(levels[0]), top = amount(levels[levels.length - 1]);
    const bar = (each, index) => {
      const start = firstBarAt + index * barEveryMs, height = ((amount(each) - low) / (top - low) * 6.6 + 6.2).toFixed(1);
      return `<div${each === level ? ' class="is-now"' : ""}>${each === level ? `<span class="is-in" ${at(start + barMs)}>いまの きみ</span>` : ""}<i style="height:${height}em;--at:${start}ms;--grow:${barMs}ms"><b class="is-in" ${at(start + barMs)}>+${amount(each)}</b></i><small>レベル ${each}</small></div>`;
    };
    const barsEnd = firstBarAt + (levels.length - 1) * barEveryMs + barMs;
    return [
      { button:"つぎへ", buttonAt:6800, sounds:[[1200, "pop"], [2600, "pop"], [3600, "power"]], html:`<h2 id="capsule-news-title">エネルギーカプセルが <b>パワーアップ！</b></h2><div class="capsule-news-panel">
        <div class="capsule-news-change"><div class="is-before">${image(600)}<small class="is-in" ${at(600)}>いままで</small><strong class="is-in" ${at(1200)}>+${baseAmount}</strong></div><svg class="is-in" ${at(2000)} viewBox="0 0 40 40" aria-hidden="true"><path d="M2 13h18V3l18 17-18 17V27H2z"/></svg><div class="is-after">${image(2600)}<small class="is-in" ${at(2600)}>いまの きみは</small><strong class="is-in is-power" ${at(3600)}>+${amount(level)}</strong></div></div>
        <p class="is-in" ${at(5000)}>レベル × 5（レベルの すうじの 5ばい）の<br>エネルギーが たまるよ！</p></div>` },
      { button:"わかった！", buttonAt:barsEnd + 2600, sounds:[...levels.map((_, index) => [firstBarAt + index * barEveryMs, "grow", index]), [barsEnd + 700, "hint"]], html:`<h2 id="capsule-news-title">レベルが あがると <b>カプセルも つよくなる！</b></h2><div class="capsule-news-panel">
        <p class="capsule-news-caption">カプセル 1こで たまる エネルギー</p><div class="capsule-news-chart">${levels.map(bar).join("")}</div>
        <p class="is-in" ${at(barsEnd + 700)}>${level < maxLevel ? tipHtml(keepHtml) : "きみの カプセルは<br>いちばん つよいよ！"}</p></div>` }
    ];
  }
  // お知らせが始まる前からレベル6以上だった子への、1度だけのプレゼント。音は app.js がファンファーレを鳴らす。
  const giftLevel = powerUpLevel + 1;
  const giftPage = { button:"やった！", buttonAt:1800, sounds:[], html:`<h2 id="capsule-news-title">エネルギーカプセル <b>ゲット！</b></h2><div class="capsule-news-panel is-gift">
        <img class="is-in" ${at(200)} src="./assets/ui/items/energy-capsule-large.webp" alt=""><p class="is-in" ${at(900)}>とくべつに 1こ プレゼント！</p></div>` };
  // 使った時の動き。全画面で約5秒（MQ-170）。
  // カプセルが下の箱（from）から真ん中へ飛んで大きくなり、光をためて（burstMs で）はじけ、乗り物に「+75」がたまり、
  // （endMs で）そのままガレージに切りかわる。gauge は、たまる前と後の割合（0〜1）。
  // 動かせない環境と、動きを減らす設定では null を返す。返した要素は、呼んだ側が消す。その間は画面をさわれない。
  const burstMs = 1900, endMs = 5000;
  // アイテムのアイコン（128ドット）と同じ絵の、大きい版。
  const largeArt = "./assets/ui/items/energy-capsule-large.webp";
  // 使う前に読みこんでおき、動きの最初から絵が出るようにする。
  function preload() { if (typeof Image === "function") new Image().src = largeArt; }
  // 1つの音。type の波を、at 秒後から length 秒、from から to の高さへ動かして鳴らす。
  function voices(ctx, output) {
    const now = ctx.currentTime + .02;
    return (type, from, to, at, length, volume, { attack = .03, open = [900, 900], pulse = null } = {}) => {
      const wave = ctx.createOscillator(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), start = now + at, end = start + length;
      wave.type = type;
      wave.frequency.setValueAtTime(from, start); wave.frequency.exponentialRampToValueAtTime(to, end);
      filter.type = "lowpass"; filter.Q.value = 3;
      filter.frequency.setValueAtTime(open[0], start); filter.frequency.exponentialRampToValueAtTime(open[1], end);
      gain.gain.setValueAtTime(attack > .1 ? volume * .25 : .001, start);
      gain.gain.linearRampToValueAtTime(volume, start + attack);
      gain.gain.exponentialRampToValueAtTime(.001, end);
      wave.connect(filter).connect(gain);
      let last = gain;
      if (pulse) {
        // ふるえ。0.55を中心に0.1〜1.0。
        const shake = ctx.createOscillator(), depth = ctx.createGain(), level = ctx.createGain();
        shake.frequency.setValueAtTime(pulse[0], start); shake.frequency.exponentialRampToValueAtTime(pulse[1], end);
        depth.gain.value = .45; level.gain.value = .55;
        shake.connect(depth).connect(level.gain); gain.connect(level); last = level;
        shake.start(start); shake.stop(end);
      }
      last.connect(output);
      wave.start(start); wave.stop(end);
    };
  }
  // お知らせの音。pop … 絵が出る、power … 今の量が出る、grow … 棒が1秒でのびる（後の棒ほど高い）、hint … ヒントが出る。
  function playNewsSound(ctx, output, kind, step = 0) {
    const voice = voices(ctx, output), clear = { attack:.01, open:[5000, 5000] };
    if (kind === "pop") { voice("sine", 440, 700, 0, .16, .2, clear); return; }
    if (kind === "hint") { voice("sine", 1047, 1047, 0, .25, .14, clear); voice("sine", 1568, 1568, .13, .5, .14, clear); return; }
    if (kind === "grow") {
      const base = 262 * Math.pow(2, step * 3 / 12), end = barMs / 1000;
      voice("triangle", base, base * 2, 0, end + .08, .2, { attack:.08, open:[1400, 4000] });
      voice("sine", base * 4, base * 4, end, .4, .16, clear);
      return;
    }
    voice("sine", 150, 42, 0, .8, .5, clear);
    voice("sawtooth", 196, 784, 0, .3, .16, { attack:.02, open:[600, 4000] });
    [523, 659, 784, 1047].forEach((hz, index) => voice("triangle", hz, hz, .2 + index * .06, 1.1, .13, clear));
  }
  // 音。低いうなりがだんだん高く、明るく、速くふるえて、たまっていく。はじけた後（burst）は、おなかにひびく低い音、
  // 数字と一緒にのぼる低い音、最後の低い和音。iPadの小さなスピーカーでも聞こえるよう、倍音のある波を使う。
  function playSound(ctx, output, burst) {
    const voice = voices(ctx, output);
    if (!burst) {
      const length = burstMs / 1000, attack = length * .85;
      voice("sawtooth", 55, 165, 0, length, .34, { attack, open:[180, 1500], pulse:[4, 18] });
      voice("sawtooth", 55.6, 166.5, 0, length, .26, { attack, open:[180, 1300], pulse:[4, 18] });
      voice("sine", 82, 247, 0, length, .3, { attack, open:[2000, 2000] });
      return;
    }
    voice("sine", 150, 38, 0, 1.2, .7, { attack:.01, open:[2000, 2000] });
    voice("sawtooth", 110, 41, 0, .9, .4, { attack:.01, open:[1600, 120] });
    voice("sawtooth", 82, 196, .3, 1.2, .24, { attack:1, open:[260, 1100], pulse:[9, 16] });
    [65.4, 130.8, 196, 261.6, 329.6].forEach((hz) => voice("sawtooth", hz, hz, 1.5, 1.5, .13, { attack:.02, open:[1800, 260] }));
  }
  function playCharge(from, { amount:gained, name, art, gauge }) {
    if (typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion:reduce)").matches) return null;
    const middleX = innerWidth / 2, middleY = innerHeight / 2;
    const effect = document.createElement("div");
    // 光の粒は、向き・距離・出る順をずらして並べる。
    const spread = (count, kind) => Array.from({ length:count }, (_, index) => `<i class="${kind}" style="--turn:${(360 / count * index + index * 47 % 13).toFixed(1)}deg;--far:${(.7 + index * 37 % 11 / 18).toFixed(2)};--wait:${index * 53 % 17 * 40}ms"></i>`).join("");
    effect.className = "capsule-charge";
    effect.setAttribute("aria-hidden", "true");
    effect.style.cssText = `--from-x:${from.left + from.width / 2 - middleX}px;--from-y:${from.top + from.height / 2 - middleY}px;--gauge-from:${gauge.from};--gauge-to:${gauge.to};--burst:${burstMs}ms;--end:${endMs}ms`;
    effect.innerHTML = `<div class="is-night"></div><div class="is-stage"><div class="is-shine-wheel"></div><div class="is-pillar"></div>${spread(28, "is-line")}${spread(26, "is-mote")}<i class="is-glow"></i><img class="is-capsule" src="${largeArt}" alt="">
      <i class="is-ring"></i><i class="is-ring is-second"></i><i class="is-ring is-third"></i>${spread(34, "is-spark")}<div class="is-hero"></div>${spread(22, "is-star")}
      <p></p><b>+0</b><div class="is-gauge"><i></i></div></div><div class="is-white"></div>`;
    // art は1枚か、うっすら見せるロボットと装備の2枚。
    effect.querySelector(".is-hero").append(...art.map((src, index) => {
      const image = document.createElement("img");
      image.alt = ""; image.src = src;
      if (art.length > 1) image.className = index ? "is-equipment" : "is-ghost";
      return image;
    }));
    effect.querySelector("p").textContent = `${name} に エネルギー チャージ！`;
    document.body.append(effect);
    // はじけた後、数字が0から増えていく。
    const number = effect.querySelector("b"), steps = 24;
    let step = 0;
    window.setTimeout(() => {
      const timer = window.setInterval(() => {
        step += 1;
        number.textContent = `+${Math.round(gained * step / steps)}`;
        if (step >= steps || !effect.isConnected) window.clearInterval(timer);
      }, 45);
    }, burstMs + 350);
    return effect;
  }
  // レベルアップの画面の言葉（MQ-184）。ふだんは1個なので数を書かない。
  function awardText(count) { return `エネルギーカプセル\n${count > 1 ? count + "こ " : ""}ゲット！`; }
  return Object.freeze({ powerUpLevel, burstMs, endMs, amount, ruleHtml, chartLevels, newsPages, giftLevel, giftPage, preload, playSound, playNewsSound, playCharge, awardText });
});
