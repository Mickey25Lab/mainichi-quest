/* 開発者モード（MQ-161）。トップ画面の ⚙️ とコミットを、だれに見せるかを決める。
   本番では、開発者の家庭アカウントでログインした端末にだけ見せる。開発者かどうかはサーバーが答える。
   Previewとローカルでは、確認とテストに使うので、今までどおりいつも見せる。
   サーバーの答えは、通信できないときのために端末に書き留める。子どもの記録ではないので、控えにも引っ越しにも含めない。
   端末の中の書き留めは、その端末を触れる人なら書き換えられる。ここは「見せない」ための仕組みで、守りの境界ではない。
   ⚙️ の先でできるのは、その端末の中の記録の操作だけである。 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root?.document) {
    root.MQDeveloperAccess = api.createDeveloperAccess({
      hostname: root.location.hostname, storage: root.localStorage, document: root.document, subtle: root.crypto?.subtle
    });
    root.MQDeveloperAccess.apply();
  }
})(typeof window === "object" ? window : null, () => {
  "use strict";
  const ACCESS_KEY = "mq-developer:access-v1";
  const PRODUCTION_HOST = "mainichi-quest-63c.pages.dev";
  const PIN_PREFIX = "mq-developer-pin-v1:";
  const isHash = (value) => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);

  function createDeveloperAccess({ hostname, storage, document, subtle }) {
    const isProduction = hostname === PRODUCTION_HOST;

    function readStored() {
      try {
        const data = JSON.parse(storage.getItem(ACCESS_KEY));
        if (data?.schemaVersion !== 1 || data.developer !== true || typeof data.accountId !== "string") return null;
        return { accountId: data.accountId, pinHash: isHash(data.pinHash) ? data.pinHash : null };
      } catch { return null; }
    }
    // 保存できない端末でも、開いている間は使えるように、メモリにも持つ。
    let current = isProduction ? readStored() : null;

    const allowed = () => !isProduction || current !== null;
    const pinHash = () => current?.pinHash ?? null;

    function apply() {
      const tools = document.querySelector(".top-developer-tools");
      if (tools) tools.hidden = !allowed();
      if (allowed()) return;
      // 開発者でなくなったら、開いていた開発者ツールも閉じる。
      for (const id of ["admin-pin-overlay", "admin-panel-overlay", "admin-points-overlay"]) {
        const overlay = document.getElementById(id);
        if (overlay) overlay.hidden = true;
      }
    }

    // サーバーの答え（GET /api/v1/account の account）を受け取る。開発者でなければ、書き留めを消す。
    function update(account) {
      if (!isProduction) return;
      current = account?.developer === true && typeof account.id === "string"
        ? { accountId: account.id, pinHash: isHash(account.developerPinHash) ? account.developerPinHash : null }
        : null;
      try {
        if (current) storage.setItem(ACCESS_KEY, JSON.stringify({ schemaVersion: 1, developer: true, ...current }));
        else storage.removeItem(ACCESS_KEY);
      } catch { /* 書き留められなくても、開いている間は今の答えを使う。 */ }
      apply();
    }
    // ログアウトしたとき。
    const clear = () => update(null);

    async function checkPin(pin) {
      const expected = pinHash();
      if (!expected || !subtle || typeof pin !== "string") return false;
      const bytes = new Uint8Array(await subtle.digest("SHA-256", new TextEncoder().encode(PIN_PREFIX + pin)));
      return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("") === expected;
    }

    return Object.freeze({ isProduction, allowed, pinHash, apply, update, clear, checkPin });
  }
  return Object.freeze({ ACCESS_KEY, PRODUCTION_HOST, PIN_PREFIX, createDeveloperAccess });
});
