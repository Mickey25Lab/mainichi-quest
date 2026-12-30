// トップ画面の「あと○ポイントで レベルアップ！」（MQ-51）。いつ出すかは level-system.js が決める。
(function (root) {
  "use strict";
  // 1行目は折り返さない。長い時だけ、吹き出しの中に収まるまで文字を小さくする。
  function fit(notice) {
    const line = notice.querySelector(".level-up-notice-points");
    line.style.fontSize = "";
    const available = line.parentElement.clientWidth, width = line.offsetWidth;
    if (available > 0 && width > available) line.style.fontSize = `${parseFloat(getComputedStyle(line).fontSize) * available / width}px`;
  }
  // remaining が null の時は出さない。
  function render(notice, remaining) {
    notice.hidden = remaining === null;
    notice.querySelector("b").textContent = remaining === null ? "" : remaining.toLocaleString("ja-JP");
    if (remaining !== null) fit(notice);
  }
  // 三角の先を、今のアバターの頭のてっぺんに合わせる。頭の高さは装備で変わるため、絵から調べる。
  function place(notice, image) {
    try {
      const canvas = document.createElement("canvas"), left = 214, width = 84, height = 240;
      canvas.width = width; canvas.height = height;
      const g = canvas.getContext("2d");
      g.drawImage(image, -left, 0);
      const data = g.getImageData(0, 0, width, height).data;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 40) {
        notice.style.setProperty("--head-top", `${Math.floor((i >> 2) / width) / image.naturalHeight * 100}%`);
        return;
      }
    } catch { /* 調べられない時は、styles.css の標準の高さのまま出す。 */ }
  }
  root.MQLevelUpNotice = Object.freeze({ render, fit, place });
})(window);
