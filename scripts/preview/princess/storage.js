// プリンセスワールドの試作（MQ-201）。記録を、ロボットワールドと完全に別の入れ物へ入れる。
// 通信に失敗しても抜けないよう、2つのページの先頭に中身ごと埋め込む（build.mjs）。アプリから見える localStorage は、名前の先頭に "princess-trial:" が付いた分だけになる。
(function (root) {
  "use strict";
  const PREFIX = "princess-trial:";
  function scoped(real) {
    const names = () => Array.from({ length:real.length }, (_, index) => real.key(index)).filter((name) => name.startsWith(PREFIX));
    return Object.freeze({
      get length() { return names().length; },
      key: (index) => names()[index]?.slice(PREFIX.length) ?? null,
      getItem: (name) => real.getItem(PREFIX + name),
      setItem: (name, value) => real.setItem(PREFIX + name, value),
      removeItem: (name) => real.removeItem(PREFIX + name),
      clear: () => names().forEach((name) => real.removeItem(name))
    });
  }
  // クラウド保存の通信は、家庭のログイン（Cookie）を使うので、入れ物を分けても子どもの記録に届きうる。試作からは一切送らない。
  function offline(fetch) {
    return (input, options) => /(^|\/\/[^/]+)\/api\//.test(String(input?.url ?? input)) ? Promise.reject(new TypeError("プリンセスワールドの試作は、クラウドと通信しません")) : fetch(input, options);
  }
  if (typeof module === "object" && module.exports) { module.exports = { PREFIX, offline, scoped }; return; }
  const local = scoped(root.localStorage);
  try { Object.defineProperty(root, "localStorage", { configurable:true, get:() => local }); } catch (_) {}
  if (root.localStorage !== local) { // 分けられない時は、ページの残りを読ませない（ほかのスクリプトを1つも動かさない）。
    root.stop();
    throw Error("記録の入れ物を分けられませんでした");
  }
  root.PrincessTrial = local; // 分けられた目印。記録を消す側と app.js は、これを確かめてから動く。
  root.fetch = offline(root.fetch.bind(root));
})(typeof window === "undefined" ? globalThis : window);
