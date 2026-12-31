// エネルギーカプセルの量と、その説明の言葉（MQ-170）。いつ出すか、何に使うかは app.js が決める。
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.MQEnergyCapsule = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const powerUpLevel = 5, maxLevel = 50, baseAmount = 20;
  const keepHtml = "いますぐ つかわずに レベルが あがるまで<br>とっておくのも いいかもしれないよ！";
  // 使った時のプレイヤーのレベルで決まる。レベル4までは20、レベル5からレベルの5倍。
  function amount(level) { return level >= powerUpLevel ? level * 5 : baseAmount; }
  // 「アイテム」の説明の2行目から。
  function ruleHtml(level) {
    if (level < powerUpLevel) return `レベル${powerUpLevel}に なると、カプセルが パワーアップするよ！`;
    const rule = `<span>きみの レベル ${level}の 5ばい　${level} × 5 ＝ ${amount(level)}</span>`;
    return rule + (level < maxLevel
      ? "レベルが あがると、もっと ふえるよ！<br>" + keepHtml
      : "いちばん つよい カプセルだよ！");
  }
  // グラフに並べる4つのレベル。今のレベルと、これから届く10ごとのレベル。上が足りない分は、下から足す。
  function chartLevels(level) {
    const tens = [10, 20, 30, 40, 50].filter((ten) => ten !== level);
    const above = tens.filter((ten) => ten > level).slice(0, 3);
    const below = tens.filter((ten) => ten < level).slice(above.length - 3);
    return [...(above.length < 3 ? below : []), level, ...above];
  }
  // お知らせの2ページ。1ページ目は前と今の量、2ページ目はレベルごとの量。
  function newsPages(level) {
    const image = '<img src="./assets/ui/items/energy-capsule.webp" width="160" height="160" alt="">';
    const levels = chartLevels(level), top = amount(levels[levels.length - 1]);
    return [
      { button:"つぎへ", html:`<h2 id="capsule-news-title">エネルギーカプセルが <b>パワーアップ！</b></h2><div class="capsule-news-panel">
        <div class="capsule-news-change"><div class="is-before">${image}<small>いままで</small><strong>${baseAmount}</strong></div><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M2 13h18V3l18 17-18 17V27H2z"/></svg><div class="is-after">${image}<small>いまの きみは</small><strong>${amount(level)}</strong></div></div>
        <p>レベル × 5（レベルの すうじの 5ばい）の<br>エネルギーが たまるよ！</p></div>` },
      { button:"わかった！", html:`<h2 id="capsule-news-title">レベルが あがると <b>カプセルも つよくなる！</b></h2><div class="capsule-news-panel">
        <div class="capsule-news-chart">${levels.map((each) => `<div${each === level ? ' class="is-now"' : ""}>${each === level ? "<span>いまの きみ</span>" : ""}<i style="height:${(amount(each) / top * 11.8 + 4.6).toFixed(1)}em"><b>${amount(each)}</b></i><small>レベル ${each}</small></div>`).join("")}</div>
        <p>${level < maxLevel ? keepHtml : "きみの カプセルは<br>いちばん つよいよ！"}</p></div>` }
    ];
  }
  return Object.freeze({ powerUpLevel, amount, ruleHtml, chartLevels, newsPages });
});
