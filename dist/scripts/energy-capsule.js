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
    const rule = `<span>きみの レベル ${level}の 5ばい　${level} × 5 ＝ ${amount(level)}</span>`;
    return rule + (level < maxLevel
      ? tipHtml("レベルが あがると、もっと ふえるよ！<br>" + keepHtml)
      : "いちばん つよい カプセルだよ！");
  }
  // グラフに並べる4つのレベル。今、次、その次と、その先のきりのよい10ごとのレベル。レベル47からは最後の4つ。
  function chartLevels(level) {
    const first = Math.min(level, maxLevel - 3);
    return [first, first + 1, first + 2, Math.min(maxLevel, (Math.floor((first + 2) / 10) + 1) * 10)];
  }
  // お知らせの2ページ。1ページ目は前と今の量、2ページ目はレベルごとの量。
  function newsPages(level) {
    const image = '<img src="./assets/ui/items/energy-capsule.webp" width="160" height="160" alt="">';
    const levels = chartLevels(level), low = amount(levels[0]), top = amount(levels[levels.length - 1]);
    return [
      { button:"つぎへ", html:`<h2 id="capsule-news-title">エネルギーカプセルが <b>パワーアップ！</b></h2><div class="capsule-news-panel">
        <div class="capsule-news-change"><div class="is-before">${image}<small>いままで</small><strong>${baseAmount}</strong></div><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M2 13h18V3l18 17-18 17V27H2z"/></svg><div class="is-after">${image}<small>いまの きみは</small><strong>${amount(level)}</strong></div></div>
        <p>レベル × 5（レベルの すうじの 5ばい）の<br>エネルギーが たまるよ！</p></div>` },
      { button:"わかった！", html:`<h2 id="capsule-news-title">レベルが あがると <b>カプセルも つよくなる！</b></h2><div class="capsule-news-panel">
        <p class="capsule-news-caption">カプセル 1こで たまる エネルギー</p><div class="capsule-news-chart">${levels.map((each) => `<div${each === level ? ' class="is-now"' : ""}>${each === level ? "<span>いまの きみ</span>" : ""}<i style="height:${((amount(each) - low) / (top - low) * 6.6 + 6.2).toFixed(1)}em"><b>${amount(each)}</b></i><small>レベル ${each}</small></div>`).join("")}</div>
        <p>${level < maxLevel ? tipHtml(keepHtml) : "きみの カプセルは<br>いちばん つよいよ！"}</p></div>` }
    ];
  }
  // 使った時の動き。全画面で約5秒（MQ-170）。
  // カプセルが下の箱（from）から真ん中へ飛んで大きくなり、光をためて（burstMs で）はじけ、乗り物に「+75」がたまり、
  // 最後に（landMs で）乗り物がカードへ戻る。gauge は、たまる前と後の割合（0〜1）。
  // 動かせない環境と、動きを減らす設定では null を返す。返した要素は、呼んだ側が消す。その間は画面をさわれない。
  const burstMs = 1900, landMs = 4400, endMs = 5200;
  // アイコンの絵は128ドットで、大きくするとぼやけるため、同じ形を線で描く。
  const bigCapsule = `<svg class="is-capsule" viewBox="0 0 200 360" aria-hidden="true"><defs>
    <linearGradient id="capsule-metal"><stop offset="0" stop-color="#8fa3c4"/><stop offset=".28" stop-color="#fff"/><stop offset=".62" stop-color="#e3ebf8"/><stop offset="1" stop-color="#6d80a6"/></linearGradient>
    <linearGradient id="capsule-steel"><stop offset="0" stop-color="#0d1c40"/><stop offset=".35" stop-color="#4a669c"/><stop offset="1" stop-color="#0a1633"/></linearGradient>
    <radialGradient id="capsule-core"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#b9fbff"/><stop offset=".65" stop-color="#25c8ff"/><stop offset="1" stop-color="#0668d8"/></radialGradient></defs>
    <rect x="38" y="82" width="124" height="196" rx="16" fill="url(#capsule-core)" stroke="#d6fbff" stroke-width="5"/>
    <g fill="none" stroke="#fff" stroke-linecap="round" opacity=".9"><path stroke-width="7" d="M100 180c0-14 22-14 24 2 2 22-30 32-46 14-20-24 2-62 38-56"/><path stroke-width="4" d="M52 238c30 24 78 12 96-22M52 124c22-24 70-22 92 0"/></g>
    <rect x="50" y="94" width="14" height="172" rx="7" fill="#fff" opacity=".55"/>
    <g id="capsule-cap"><path fill="url(#capsule-steel)" d="M30 72h140v24H30z"/><path fill="url(#capsule-metal)" stroke="#33466f" stroke-width="4" d="M44 22h112l22 24v32H22V46z"/><path fill="url(#capsule-steel)" d="M66 6h68l10 16H56zM84 40h32l8 18-8 20H84l-8-20z"/><circle cx="100" cy="58" r="10" fill="#4ff0ff"/><path fill="#4ff0ff" d="M36 54h26v8H36zM138 54h26v8h-26z"/></g>
    <use href="#capsule-cap" transform="rotate(180 100 180)"/></svg>`;
  function playCharge(card, from, { amount:gained, name, art, gauge }) {
    if (!card?.animate || typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion:reduce)").matches) return null;
    const box = card.getBoundingClientRect(), middleX = innerWidth / 2, middleY = innerHeight / 2;
    const effect = document.createElement("div");
    // 光の粒は、向き・距離・出る順をずらして並べる。
    const spread = (count, kind) => Array.from({ length:count }, (_, index) => `<i class="${kind}" style="--turn:${(360 / count * index + index * 47 % 13).toFixed(1)}deg;--far:${(.7 + index * 37 % 11 / 18).toFixed(2)};--wait:${index * 53 % 17 * 40}ms"></i>`).join("");
    effect.className = "capsule-charge";
    effect.setAttribute("aria-hidden", "true");
    effect.style.cssText = `--card-x:${box.left + box.width / 2 - middleX}px;--card-y:${box.top + box.height / 2 - middleY}px;--from-x:${from.left + from.width / 2 - middleX}px;--from-y:${from.top + from.height / 2 - middleY}px;--gauge-from:${gauge.from};--gauge-to:${gauge.to};--burst:${burstMs}ms;--land:${landMs}ms`;
    effect.innerHTML = `<div class="is-night"></div><div class="is-stage"><div class="is-shine-wheel"></div><div class="is-pillar"></div>${spread(28, "is-line")}${spread(26, "is-mote")}<i class="is-glow"></i>${bigCapsule}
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
  return Object.freeze({ powerUpLevel, burstMs, landMs, endMs, amount, ruleHtml, chartLevels, newsPages, playCharge });
});
