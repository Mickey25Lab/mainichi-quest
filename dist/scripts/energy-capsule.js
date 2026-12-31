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
  // 使った時の動き。カプセルが下の箱（from）から乗り物のカードへ飛び、光がはじけて「+70」が出る。
  // 動かせない環境と、動きを減らす設定では null を返す。返した要素は、呼んだ側が消す。その間は画面をさわれない。
  const flightMs = 900;
  function playCharge(card, from, amount) {
    if (!card?.animate || typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion:reduce)").matches) return null;
    const box = card.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
    const effect = document.createElement("div"), spread = (count, name) => Array.from({ length:count }, (_, index) => `<i class="${name}" style="--turn:${360 / count * index}deg;--index:${index}"></i>`).join("");
    effect.className = "capsule-charge";
    effect.setAttribute("aria-hidden", "true");
    effect.style.cssText = `--x:${x}px;--y:${y}px;--u:${box.width / 100}px;--from-x:${from.left + from.width / 2 - x}px;--from-y:${from.top + from.height / 2 - y}px;--flight:${flightMs}ms`;
    effect.innerHTML = `<div class="capsule-charge-dim"></div><div class="capsule-charge-spot">${spread(9, "is-trail")}${spread(16, "is-ray")}<i class="is-ring"></i><i class="is-ring is-second"></i><i class="is-flash"></i>${spread(14, "is-spark")}<img src="./assets/ui/items/energy-capsule.webp" alt=""><b>+${amount}</b></div>`;
    document.body.append(effect);
    return effect;
  }
  return Object.freeze({ powerUpLevel, flightMs, amount, ruleHtml, chartLevels, newsPages, playCharge });
});
