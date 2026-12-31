// レベルアップ画面（MQ-142）。前の姿が光に包まれ、新しい姿に変わる。動きはすべて styles.css が持つ。
(function () {
  "use strict";
  const PIECES = 60; // 紙吹雪の数
  const SPARKS = 36; // 新しい姿に集まり、はじける光の数
  const WAIT = 1500; // 絵と文字を待つ時間の上限。届かなくても、画面を先へ進める
  const CAPSULE_AT = 10600; // カプセルが出る時刻。styles.css の .level-up-capsule-award と同じ
  const COLORS = ["#ffe066", "#7fe9ff", "#fff", "#ff9ecb"];

  // 称号。字の数を styles.css に渡し、長い称号だけ小さくして、前と今の姿の間に収める。
  function showTitle(element, html) {
    element.innerHTML = html;
    element.style.setProperty("--letters", String(html.replace(/<rt>.*?<\/rt>/g, "").replace(/<[^>]*>/g, "").length));
  }
  function create({ $, title, createImage = () => new Image() }) {
    const avatars = window.MQPlayerAvatar, overlay = $("level-up-overlay"), before = $("level-up-old-avatar"), after = $("level-up-new-avatar");
    const showBefore = avatars.createView(before);
    const showAfter = avatars.createView(after, window.MQAvatarBlink.createBlinker($("level-up-new-blink")));
    let ready = Promise.resolve(), run = 0;

    $("level-up-confetti").replaceChildren(...Array.from({ length: PIECES }, (_, index) => {
      const piece = document.createElement("i"), wide = 9 + index * 5 % 11 * 1.3;
      piece.style.cssText = `left:${index * 75.5 % 100}%;width:calc(var(--u) * ${wide});height:calc(var(--u) * ${index % 3 ? wide : wide * 1.8});background:${COLORS[index % COLORS.length]};`
        + `border-radius:${index % 4 ? 2 : 50}${index % 4 ? "px" : "%"};--time:${4.2 + index * 7 % 10 * .35}s;--wait:${index * 57 % 100 / 100 * 3.2}s;--drift:${index * 37 % 120 - 60}`;
      return piece;
    }));

    $("level-up-sparks").replaceChildren(...Array.from({ length: SPARKS }, (_, index) => {
      const spark = document.createElement("i");
      spark.style.cssText = `--turn:${360 / SPARKS * index + index * 47 % 9}deg;--far:${330 + index * 71 % 9 * 38};--size:${14 + index * 5 % 7 * 5};--wait:${index * 53 % 12 * 70}ms`;
      return spark;
    }));

    const load = (path) => new Promise((resolve) => {
      if (!path) { resolve(); return; }
      const image = createImage();
      image.onload = image.onerror = resolve;
      image.src = path;
    });
    // 画面を開く前に、文字、2人の絵、音（sound）を用意する。
    function prepare({ previous, current, person, points, sound }) {
      $("level-up-reason").innerHTML = `<b>${Number(points)}</b>ポイント たまった！`;
      $("level-up-from").textContent = `Level ${previous}`;
      $("level-up-to").textContent = String(current);
      $("level-up-to").style.setProperty("--letters", String(String(current).length));
      showTitle($("level-up-old-title"), title(previous));
      showTitle($("level-up-new-title"), title(current));
      showBefore(person, previous);
      showAfter(person, current);
      const fonts = ['900 20px "Mique Level Up Text"', '800 20px "Mique Level Up Number"'].map((font) => document.fonts?.load(font, "0"));
      ready = Promise.allSettled([sound, ...fonts, load(avatars.frontPath(person, previous)), load(avatars.frontPath(person, current))]);
    }
    // 動きが始まった時に終わる約束を返す。音をそこに合わせる。
    function open() {
      const id = ++run;
      overlay.classList.remove("is-playing");
      overlay.hidden = false;
      return Promise.race([ready, new Promise((resolve) => setTimeout(resolve, WAIT))]).then(() => { if (id === run) overlay.classList.add("is-playing"); });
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
  window.MQLevelUpCelebration = Object.freeze({ create, showTitle, capsuleAt: CAPSULE_AT });
})();
