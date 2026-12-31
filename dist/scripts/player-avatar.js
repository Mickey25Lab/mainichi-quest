// プレイヤーのアバター（MQ-51）。人物とレベルから絵の場所を決め、いつも最後に頼まれた1枚だけを出す。
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.MQPlayerAvatar = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const GENDERS_KEY = (typeof module === "object" && module.exports ? require("./storage-keys.js") : globalThis.MQStorageKeys).key.familyGenders;
  const people = Object.freeze(["Minato", "Sumire"]);
  const isPerson = (value) => people.includes(value);

  // おうちのアカウントで登録した性別の、端末内の写し。通信できない時も同じ姿を出すために使う。
  function readGenders(storage) {
    try {
      const data = JSON.parse(storage.getItem(GENDERS_KEY));
      return data?.schemaVersion === 1 && data.genders && typeof data.genders === "object" ? data.genders : {};
    } catch { return {}; }
  }
  // 変わった時だけ書き、書いたかどうかを返す。genders は { プロフィールID: 性別 }。
  function rememberGenders(storage, genders) {
    const before = readGenders(storage);
    if (Object.entries(genders).every(([id, gender]) => before[id] === gender)) return false;
    const value = JSON.stringify({ schemaVersion: 1, genders: { ...before, ...genders } });
    try {
      storage.setItem(GENDERS_KEY, value);
    } catch (error) {
      // MQ-154：保存の失敗を記録し、同じ失敗をそのまま呼び出し元に伝える。記録の部品がなくても動く。
      try { globalThis.MQProfileStorage?.recordSaveFailure?.({ operation: "rememberGenders", target: "avatar", key: GENDERS_KEY, value, error, storage }); } catch (_) {}
      throw error;
    }
    return true;
  }
  // 女の子はすみれ。男の子、「回答しない」、未登録はミナト（Kimi決定 2026-12-30）。
  function personOf(profile, storage) {
    const genders = readGenders(storage);
    if (Object.hasOwn(genders, profile.profileId)) return genders[profile.profileId] === "girl" ? "Sumire" : "Minato";
    // 性別を登録する前からある、すみれさんの記録のための決まり。記録の引き継ぎが終わったら外す。
    return /^(すみれ|スミレ|sumire)(さん|ちゃん)?$/i.test(profile.displayName.trim()) ? "Sumire" : "Minato";
  }
  function avatarPath(side, person, level) {
    if (!isPerson(person) || !Number.isInteger(level) || level < 1 || level > 50) return null;
    return `./assets/avatar/${side}/${person}/${person}-Lv${String(level).padStart(2, "0")}-${side}.webp`;
  }
  const frontPath = (person, level) => avatarPath("front", person, level);
  const backPath = (person, level) => avatarPath("back", person, level);
  // 前の子の絵を残さないよう、先に隠してから読み込む。読めなければ、隠したまま操作を続けられる。
  function createView(image, blinker = null, createImage = () => new Image(), pathOf = frontPath) {
    let current = null;
    return function show(person, level) {
      const path = pathOf(person, level);
      if (path === current) return;
      current = path;
      blinker?.stop();
      image.hidden = true;
      image.removeAttribute("src");
      if (!path) return;
      const loader = createImage();
      loader.onload = () => {
        if (current !== path) return;
        image.src = path;
        image.hidden = false;
        blinker?.start(loader, person, level);
      };
      // 次に表示した時に、もう一度読み込めるようにする。
      loader.onerror = () => { if (current === path) current = null; };
      loader.src = path;
    };
  }
  return Object.freeze({ GENDERS_KEY, people, rememberGenders, personOf, frontPath, backPath, createView });
});
