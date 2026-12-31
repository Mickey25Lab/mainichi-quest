// MQ-154：保存に失敗したことを、落ち着いた場面で子どもと保護者に知らせる。
// いつ出してよいか（画面・QA・ほかのダイアログ）は app.js が canShow で答える。ここは「出すべき失敗があるか」と表示だけを扱う。
// 保存のやり直しはしない。遊びも止めない。子どもの記録には触れない。
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MQSaveFailureNotice = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // 最後に知らせた日（日本の日付）と時刻。プロフィールの保存キーとは別にし、移行にもクラウド保存にも含めない。
  const SHOWN_KEY = (typeof module === "object" && module.exports ? require("./storage-keys.js") : globalThis.MQStorageKeys).key.saveFailureNoticeShown;
  // 子どもの進み具合にかかわる保存だけを知らせる（理由は docs/master/platform/プロファイル・保存・復元.md）。
  const TRIGGER_TARGETS = Object.freeze(["profiles", "activeProfileId", "dolchHistory", "wordLesson", "learningRecords", "vehicleRequest"]);

  // 記録には失敗の名前と短い説明しかない。保存領域がいっぱいのときの名前は、ブラウザによって
  // QuotaExceededError / NS_ERROR_DOM_QUOTA_REACHED（Firefox）/ QUOTA_EXCEEDED_ERR（古い Safari）と違うが、どれも quota を含む。
  function isQuotaFailure(entry) {
    return /quota/i.test(`${entry?.errorName ?? ""} ${entry?.errorMessage ?? ""}`);
  }
  function japanDate(ms) {
    return new Date(ms + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }
  // 知らせる失敗を選ぶ。sinceMs より新しく、対象の保存先のものだけ。
  function pendingFailures(records, sinceMs) {
    return (Array.isArray(records) ? records : []).filter((entry) => {
      if (!entry || !TRIGGER_TARGETS.includes(entry.target)) return false;
      const at = Date.parse(entry.ts);
      return Number.isFinite(at) && at > sinceMs;
    });
  }

  function createNotice({ overlay, storage, getRecords, canShow, now = () => Date.now(), defer = (run) => setTimeout(run, 0), doc = overlay.ownerDocument }) {
    const button = overlay.querySelector("button");
    let shownInMemory = null; // { date, at }：このページで知らせた記録。保存できなかったときの頼りにもなる。
    let shownSaved = true;
    let returnFocus = null;

    function readShown() {
      let stored = null;
      try {
        const parsed = JSON.parse(storage.getItem(SHOWN_KEY) || "null");
        if (parsed && typeof parsed.date === "string" && Number.isFinite(parsed.at)) stored = { date: parsed.date, at: parsed.at };
      } catch (_) {}
      if (!shownInMemory) return stored;
      return stored && stored.at > shownInMemory.at ? stored : shownInMemory;
    }
    function isOpen() { return overlay.hidden === false; }

    // 出すべき失敗があれば "quota" か "other"、なければ null。
    function pendingCause() {
      const current = now();
      // 「知らせた日」を保存できなかったページでは、日付が変わっても、このページの間はもう出さない。
      if (!shownSaved) return null;
      const shown = readShown();
      if (shown && shown.date === japanDate(current)) return null;
      let records = [];
      try { records = getRecords(); } catch (_) {}
      const failures = pendingFailures(records, shown ? shown.at : -Infinity);
      if (!failures.length) return null;
      return failures.some(isQuotaFailure) ? "quota" : "other";
    }

    function open(cause) {
      const current = now();
      shownInMemory = { date: japanDate(current), at: current };
      try { storage.setItem(SHOWN_KEY, JSON.stringify(shownInMemory)); shownSaved = true; } catch (_) { shownSaved = false; }
      overlay.querySelectorAll("[data-save-failure-cause]").forEach((node) => { node.hidden = node.dataset.saveFailureCause !== cause; });
      returnFocus = doc.activeElement || null;
      overlay.hidden = false;
      button.focus();
    }
    // 落ち着いた場面で呼ぶ。出したら true。
    function check() {
      if (isOpen()) return false;
      let allowed = false;
      try { allowed = canShow() === true; } catch (_) {}
      if (!allowed) return false;
      const cause = pendingCause();
      if (!cause) return false;
      open(cause);
      return true;
    }
    // 画面が変わった直後に続けて開くもの（のりもののリクエストなど）を先に通すため、少し後で確かめる。
    function request() { defer(check); }
    function hide() {
      if (!isOpen()) return false;
      overlay.hidden = true;
      return true;
    }
    function close() {
      if (!hide()) return;
      const target = returnFocus;
      returnFocus = null;
      try { if (target && target.isConnected !== false && typeof target.focus === "function") target.focus(); } catch (_) {}
    }

    button.addEventListener("click", close);
    doc.addEventListener("keydown", (event) => {
      if (!isOpen()) return;
      if (event.key === "Escape") close();
      else if (event.key === "Tab") { event.preventDefault(); button.focus(); }
    });

    return Object.freeze({ check, request, close, hide, isOpen, pendingCause });
  }

  return Object.freeze({ createNotice, isQuotaFailure, pendingFailures, japanDate, shownKey: SHOWN_KEY, triggerTargets: TRIGGER_TARGETS });
});
