// コレクション上部のプレイヤー（プレート、アバター、見出し）と、プレートかアバターを押すと開くプレイヤー詳細（MQ-142）。
// 見た目の数値は styles.css、レベルとポイントの計算は level-system.js、姿の決め方は player-avatar.js が持つ。
(function (root) {
  "use strict";
  const GAP = 14;          // アバターの見える右端と、名前の間
  const MARGIN = 16;       // 中央の組と、左右のプレート・ボタンの間
  const DEFAULT_SIDES = Object.freeze({ left: 60 / 512, right: 448 / 512 }); // 絵を調べられない時の、体の左右

  // 文字を1行のまま、枠の幅に収まる時だけ横に縮める。隠れている間（幅0）は決めない。
  function fitWidth(slot, label) {
    const available = slot.clientWidth, width = label.offsetWidth;
    if (!available || !width) return;
    label.style.transform = `scaleX(${Math.min(1, available / width)})`;
  }
  // 絵の透明な余白を除いた左右の端（0〜1）。装備の幅がレベルごとに違うため、絵から調べる。
  function visibleSides(image) {
    try {
      const canvas = document.createElement("canvas"), width = 128, height = 181;
      canvas.width = width; canvas.height = height;
      const g = canvas.getContext("2d", { willReadFrequently: true });
      g.drawImage(image, 0, 0, width, height);
      const data = g.getImageData(0, 0, width, height).data;
      let left = width, right = -1;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 60) {
        const x = (i >> 2) % width;
        if (x < left) left = x;
        if (x > right) right = x;
      }
      return right < 0 ? DEFAULT_SIDES : { left: left / width, right: (right + 1) / width };
    } catch { return DEFAULT_SIDES; }
  }
  // アバターと見出しを一組にして中央に置く。左右の広い方を両側に空け、入らない時だけ見出しを横に縮める。
  function centerGroup({ stage, occupiedLeft, occupiedRight, avatar, title }) {
    const room = stage - 2 * (Math.max(occupiedLeft, occupiedRight) + MARGIN) - avatar - GAP;
    const scale = Math.min(1, Math.max(0, room) / Math.max(1, title));
    const left = (stage - avatar - GAP - title * scale) / 2;
    return { avatarLeft: left, titleLeft: left + avatar + GAP, scale };
  }

  function create({ stage, getPlayer, canOpen, createBlinker = root.MQAvatarBlink.createBlinker }) {
    const $ = (id) => document.getElementById(id);
    const levels = root.MiqueLevelSystem, avatars = root.MQPlayerAvatar;
    const header = stage.querySelector(".collection-header"), title = $("collection-header-title");
    const plate = $("collection-player-plate"), avatar = $("collection-player-avatar"), dialog = $("player-detail");
    const front = $("player-detail-front"), back = $("player-detail-back"), closeButton = $("player-detail-back-button");
    const blinker = createBlinker($("player-detail-blink"));
    const showHeader = avatars.createView(avatar), showFront = avatars.createView(front);
    const showBack = avatars.createView(back, null, undefined, avatars.backPath);
    const fits = [...stage.querySelectorAll("[data-fit-width]")].map((label) => [label.parentElement, label]);
    let sides = DEFAULT_SIDES, player = null;

    function placeHeader() {
      if (!header.classList.contains("has-player") || !title.offsetWidth || !plate.offsetWidth) return;
      const buttons = [...header.querySelectorAll(":scope > button:not(#collection-player-plate)")].filter((button) => button.offsetWidth);
      const width = avatar.offsetWidth;
      const place = centerGroup({
        stage: header.offsetWidth,
        occupiedLeft: plate.offsetLeft + plate.offsetWidth,
        occupiedRight: header.offsetWidth - Math.min(header.offsetWidth, ...buttons.map((button) => button.offsetLeft)),
        avatar: width * (sides.right - sides.left),
        title: title.offsetWidth
      });
      avatar.style.left = `${place.avatarLeft - width * sides.left}px`;
      title.style.setProperty("--collection-title-left", `${place.titleLeft}px`);
      title.style.setProperty("--collection-title-scale", String(place.scale));
    }
    function measure() {
      placeHeader();
      for (const [slot, label] of fits) fitWidth(slot, label);
    }
    function startBlink() {
      if (!dialog.hidden && player && !front.hidden && front.complete && front.naturalWidth) blinker.start(front, player.person, player.level);
    }
    // 名前・レベル・ポイント・姿は、いつも同じ選択中のプレイヤーから決める。
    function refresh() {
      const before = player;
      player = getPlayer();
      if (!player) { close(); return; }
      const { name, person, points } = player, state = levels.progress(points), { level, next } = state;
      player = { ...player, level };
      $("collection-player-level").textContent = $("player-detail-level").textContent = `Level ${level}`;
      $("collection-player-rank").textContent = levels.title(level);
      plate.setAttribute("aria-label", `Level ${level} ${levels.title(level)}。${name}の くわしい画面をひらく`);
      $("player-detail-rank").innerHTML = levels.titleHtml(level);
      $("player-detail-name").textContent = name;
      $("player-detail-points").textContent = points.toLocaleString("ja-JP");
      $("player-detail-progress").classList.toggle("is-complete", !next);
      $("player-detail-next").hidden = !next;
      if (next) {
        $("player-detail-remaining").textContent = next.remaining.toLocaleString("ja-JP");
        $("player-detail-next-level").textContent = `Level ${next.level}！`;
        $("player-detail-goal").textContent = next.goal.toLocaleString("ja-JP");
        $("player-detail-gauge").style.setProperty("--fill", String(next.ratio));
        $("player-detail-gauge").setAttribute("aria-valuenow", String(Math.floor(next.ratio * 100)));
      }
      if (before && (before.person !== person || before.level !== level)) blinker.stop();
      showHeader(person, level); showFront(person, level); showBack(person, level);
      measure();
    }
    // 報酬の乗り物選びなど、専用の見出しを出す時は false にする。
    function setHeader(visible) {
      header.classList.toggle("has-player", visible);
      if (visible) refresh(); else close();
    }
    function open() {
      if (!dialog.hidden || !header.classList.contains("has-player") || !canOpen()) return;
      refresh();
      if (!player) return;
      dialog.hidden = false;
      measure();
      startBlink();
      closeButton.focus({ preventScroll: true });
    }
    function close({ focus = false } = {}) {
      if (dialog.hidden) return;
      dialog.hidden = true;
      blinker.stop();
      if (focus) plate.focus({ preventScroll: true });
    }

    avatar.addEventListener("load", () => { sides = visibleSides(avatar); placeHeader(); });
    front.addEventListener("load", startBlink);
    plate.addEventListener("click", open);
    avatar.addEventListener("click", open); // 読み上げとキーボードには、同じ働きのプレートを使う
    closeButton.addEventListener("click", () => close({ focus: true }));
    dialog.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close({ focus: true }); }
      else if (event.key === "Tab") event.preventDefault(); // 押せるものは「もどる」だけ
    });
    // styles.css や書体は後から届くので、大きさが決まるたびに測り直す（iPadでは書体の合図に頼らない）。
    if (root.ResizeObserver) {
      const observer = new root.ResizeObserver(measure);
      for (const element of [title, ...header.querySelectorAll(":scope > button"), ...fits.flat()]) observer.observe(element);
    }
    document.fonts?.ready?.then(measure);
    return Object.freeze({ refresh, setHeader, open, close, isOpen: () => !dialog.hidden });
  }
  root.MQCollectionPlayer = Object.freeze({ fitWidth, visibleSides, centerGroup, create });
})(typeof window !== "undefined" ? window : globalThis);
