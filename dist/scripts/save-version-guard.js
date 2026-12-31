// MQ-168：保存が、この版より新しい版のアプリで書かれていたら、遊ばせずにアプリを新しくする。
// 古い版が新しい形の記録を読み違えて、保存し直して壊すのを防ぐ。子どもの記録は読まず、変えない。
// 判定は profile-storage.js の isNewerSave。ここは「いつ確かめるか」と表示だけを扱う。
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MQSaveVersionGuard = api.start ? api.start(root) : api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  // isNewer：保存が新しい版のものか。arrivedByReload：この画面が読み込み直しで開かれたか。
  // show(mode)：mode は "updating"（自動で読み込み直す）か "ask"（ボタンで読み込み直してもらう）。
  function createGuard({ isNewer, arrivedByReload, show, reload, defer = (run) => setTimeout(run, 1200) }) {
    let blocked = false;
    // check を通さずに呼ぶのは、クラウドから新しい版の記録が届いたとき（family-account.js）。
    function update({ atStartup = false } = {}) {
      if (blocked) return true;
      blocked = true;
      // 読み込み直しても古いままなら、繰り返さずに止まり、ボタンで試してもらう（通信できないときなど）。
      if (atStartup && arrivedByReload()) { show("ask"); return true; }
      show("updating");
      defer(reload);
      return true;
    }
    function check(options) {
      let newer = false;
      try { newer = isNewer(); } catch (_) { newer = false; }
      return newer ? update(options) : blocked;
    }
    return { check, update, isBlocked: () => blocked };
  }

  function start(win) {
    const doc = win.document;
    function show(mode) {
      let overlay = doc.getElementById("save-version-guard");
      if (!overlay) {
        overlay = doc.createElement("div");
        overlay.id = "save-version-guard";
        overlay.setAttribute("role", "alertdialog");
        overlay.setAttribute("aria-modal", "true");
        overlay.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:6vmin;background:#0b2a4a;color:#fff;"
          + "font-family:'Hiragino Maru Gothic ProN','Yu Gothic','Noto Sans JP',sans-serif;text-align:center;";
        (doc.body || doc.documentElement).append(overlay);
      }
      const box = doc.createElement("div");
      box.style.cssText = "width:min(88vw,980px);display:grid;gap:1.6em;justify-items:center;";
      const title = doc.createElement("p");
      title.style.cssText = "margin:0;font-size:clamp(26px,4.4vw,46px);font-weight:900;line-height:1.5;";
      const text = doc.createElement("p");
      text.style.cssText = "margin:0;font-size:clamp(18px,2.6vw,28px);font-weight:700;line-height:1.7;white-space:pre-line;";
      box.append(title, text);
      if (mode === "ask") {
        title.textContent = "アプリを あたらしくしてください";
        text.textContent = "おうちの人へ：このアプリが古いため、記録を守るために止めています。\nインターネットにつながる場所で、下のボタンを押してください。";
        const button = doc.createElement("button");
        button.type = "button";
        button.id = "save-version-guard-reload";
        button.textContent = "あたらしくする";
        button.style.cssText = "min-height:72px;padding:.5em 2em;border:0;border-radius:999px;background:#ffd84a;color:#0b2a4a;font:inherit;font-size:clamp(22px,3.2vw,34px);font-weight:900;";
        button.addEventListener("click", () => win.location.reload());
        box.append(button);
      } else {
        title.textContent = "アプリを あたらしくしています";
        text.textContent = "すこし まってね";
      }
      overlay.replaceChildren(box);
    }
    const guard = createGuard({
      isNewer: () => win.MQProfileStorage.isNewerSave(win.localStorage),
      arrivedByReload: () => win.performance?.getEntriesByType?.("navigation")?.[0]?.type === "reload",
      show,
      reload: () => win.location.reload()
    });
    const atStartup = () => (doc.body ? guard.check({ atStartup: true }) : doc.addEventListener("DOMContentLoaded", () => guard.check({ atStartup: true }), { once: true }));
    atStartup();
    // ほかの画面（タブ）で、新しい版のアプリが保存を書き換えたとき。
    win.addEventListener("storage", (event) => { if (event.key === null || event.key === win.MQProfileStorage.keys.profiles) guard.check(); });
    return guard;
  }

  return typeof window !== "undefined" ? { start, createGuard } : { createGuard };
});
