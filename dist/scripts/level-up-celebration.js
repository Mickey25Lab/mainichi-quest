// レベルアップ画面（MQ-142）。前の姿が光に包まれ、新しい姿に変わる。動きはすべて styles.css が持つ。
(function () {
  "use strict";
  const PIECES = 60; // 紙吹雪の数
  const WAIT = 1500; // 絵と文字を待つ時間の上限。届かなくても、画面を先へ進める
  const COLORS = ["#ffe066", "#7fe9ff", "#fff", "#ff9ecb"];

  function create({ $, title, createImage = () => new Image() }) {
    const avatars = window.MQPlayerAvatar, overlay = $("level-up-overlay"), before = $("level-up-old-avatar"), after = $("level-up-new-avatar");
    const showBefore = avatars.createView(before);
    const showAfter = avatars.createView(after, window.MQAvatarBlink.createBlinker($("level-up-new-blink")));
    let ready = Promise.resolve(), run = 0;

    $("level-up-confetti").replaceChildren(...Array.from({ length: PIECES }, (_, index) => {
      const piece = document.createElement("i"), wide = 7 + index * 5 % 11;
      piece.style.cssText = `left:${index * 75.5 % 100}%;width:${wide}px;height:${index % 3 ? wide : wide * 1.8}px;background:${COLORS[index % COLORS.length]};`
        + `border-radius:${index % 4 ? 2 : 50}${index % 4 ? "px" : "%"};--time:${4.2 + index * 7 % 10 * .35}s;--wait:${index * 57 % 100 / 100 * 3.2}s;--drift:${index * 37 % 120 - 60}px`;
      return piece;
    }));

    const load = (path) => new Promise((resolve) => {
      if (!path) { resolve(); return; }
      const image = createImage();
      image.onload = image.onerror = resolve;
      image.src = path;
    });
    // 画面を開く前に、文字と2人の絵を用意する。
    function prepare({ previous, current, person }) {
      $("level-up-from").textContent = `Level ${previous}`;
      $("level-up-to").textContent = String(current);
      $("level-up-old-title").innerHTML = title(previous);
      $("level-up-new-title").innerHTML = title(current);
      showBefore(person, previous);
      showAfter(person, current);
      const fonts = ['900 20px "Mique Level Up Text"', '800 20px "Mique Level Up Number"'].map((font) => document.fonts?.load(font, "0"));
      ready = Promise.allSettled([...fonts, load(avatars.frontPath(person, previous)), load(avatars.frontPath(person, current))]);
    }
    function open() {
      const id = ++run;
      overlay.classList.remove("is-playing");
      overlay.hidden = false;
      Promise.race([ready, new Promise((resolve) => setTimeout(resolve, WAIT))]).then(() => { if (id === run) overlay.classList.add("is-playing"); });
    }
    function close() {
      run += 1;
      overlay.hidden = true;
      overlay.classList.remove("is-playing");
      showBefore(null);
      showAfter(null);
    }
    return Object.freeze({ prepare, open, close });
  }
  window.MQLevelUpCelebration = Object.freeze({ create });
})();
