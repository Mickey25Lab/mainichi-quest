/* MQ-132：お友達のお知らせ。「はると が きょうの クエスト おわったよ！」を、トップ画面の帯で出す。
   いつ通信するかと、もう見せたかは createFriendNews、見た目は createView が受け持つ。呼ぶのは family-account.js。
   問題を解いている間は出さない。まだ終わっていない子のことは、何も出さない。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MQFriendNews = api;
  if (root && root.document) api.startSample(root);
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const STATE_KEY = (typeof module === "object" && module.exports ? require("./storage-keys.js") : globalThis.MQStorageKeys).key.friendNews;
  const CHECK_EVERY = 60_000; // トップ画面にいる間、新しいお知らせを確かめる間隔
  const RETURN_AFTER = 10_000; // トップ画面に戻ったときは、前の確認からこれだけたっていれば、すぐに確かめる
  const SHOW_FOR = 10_000;
  const PER_PAGE = 4; // 1回に並べる人数。続きは、押すと出る
  const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

  // きょうの分ときのうの分は分け、4人ずつに区切る。
  const pagesOf = (news) => ["today", "yesterday"].flatMap((day) => {
    const people = news.filter((item) => item.day === day);
    return Array.from({ length: Math.ceil(people.length / PER_PAGE) }, (_, index) => ({ day, people: people.slice(index * PER_PAGE, (index + 1) * PER_PAGE) }));
  });

  function createFriendNews({ storage, api, questClearDay, view, recorder = null, now = Date.now }) {
    let current = null, checkedFor = null, checkedAt = -Infinity, checking = false, queue = [], hideAt = null, reporting = false;

    function readState() {
      try {
        const state = JSON.parse(storage.getItem(STATE_KEY));
        return state?.schemaVersion === 1 && isObject(state.users) ? state.users : {};
      } catch { return {}; }
    }
    const userState = (userId) => ({ sent: null, seen: [], ...readState()[userId] });
    // 保存できなくても遊べる。同じお知らせがもう一度出るか、もう一度送るだけ。
    function setUserState(userId, change) {
      const value = JSON.stringify({ schemaVersion: 1, users: { ...readState(), [userId]: { ...userState(userId), ...change } } });
      try { storage.setItem(STATE_KEY, value); } catch (error) {
        try { recorder?.recordSaveFailure?.({ operation: "setFriendNewsState", target: "friendNews", key: STATE_KEY, value, error, storage }); } catch (_) {}
      }
    }

    // きょうのクエストを終えた子がいれば知らせる。通信できなければ、次の機会にもう一度送る。
    async function report(userIds) {
      if (reporting) return;
      reporting = true;
      try {
        for (const userId of userIds) {
          const day = questClearDay(userId);
          if (!day || userState(userId).sent === day) continue;
          try {
            await api("POST", `users/${userId}/quest-clear`, { day });
          } catch (error) {
            if (error.code !== "invalid_day") continue;
          }
          setUserState(userId, { sent: day });
        }
      } finally { reporting = false; }
    }

    async function check(userId) {
      checking = true;
      checkedAt = now();
      try {
        const { news } = await api("GET", `users/${userId}/friend-news`);
        if (current !== userId) return;
        const { seen } = userState(userId);
        const keys = news.map((item) => item.key);
        if (seen.some((key) => !keys.includes(key))) setUserState(userId, { seen: seen.filter((key) => keys.includes(key)) });
        queue = pagesOf(news.filter((item) => !seen.includes(item.key)));
      } catch { /* 通信できなければ、次の機会に確かめる */ } finally { checking = false; }
    }

    function stop() {
      queue = [];
      hideAt = null;
      view.hide();
    }

    // 続きがあれば矢印を出し、押すと次の人たちに替わる。
    function showNext() {
      const page = queue.shift();
      hideAt = now() + SHOW_FOR;
      setUserState(current, { seen: [...new Set([...userState(current).seen, ...page.people.map((item) => item.key)])] });
      view.show(page, queue.length ? showNext : null);
    }

    // 1秒ごとに呼ぶ。userId は、トップ画面で待っている子。トップ画面でなければ null。
    function tick(userId) {
      const arrived = userId !== current;
      if (arrived) { stop(); current = userId; }
      if (!userId) return;
      if (checkedFor !== userId) { checkedFor = userId; checkedAt = -Infinity; } // 別の子に替わったら、すぐに確かめる
      if (hideAt !== null) {
        if (now() >= hideAt) stop(); // 押さなかった続きは、次に確かめたときにまた出す。
        return;
      }
      if (queue.length) { showNext(); return; }
      if (!checking && now() - checkedAt >= (arrived ? RETURN_AFTER : CHECK_EVERY)) void check(userId);
    }

    return { report, tick };
  }

  function createView(document) {
    let band = null;
    const add = (parent, tag, className) => {
      const element = document.createElement(tag);
      element.className = className;
      parent.append(element);
      return element;
    };
    // 太い英字の名前などが入りきらないときは、その名前だけ字を小さくする。
    function fitNames() {
      for (const name of band?.querySelectorAll(".friend-news-name") ?? []) {
        name.style.fontSize = "";
        const size = Number.parseFloat(getComputedStyle(name).fontSize);
        for (let scale = 0.95; name.scrollWidth > name.clientWidth && scale > 0.4; scale -= 0.05) name.style.fontSize = `${size * scale}px`;
      }
    }
    function show({ day, people }, onNext = null) {
      hide();
      band = document.createElement("div");
      band.className = "friend-news";
      add(band, "span", "friend-news-cover"); // 絵の中の文字の、帯からはみ出す所を隠す。
      const box = add(band, onNext ? "button" : "div", "friend-news-box");
      box.classList.toggle("is-many", people.length > 1);
      if (onNext) { box.type = "button"; box.addEventListener("click", onNext); } else box.setAttribute("role", "status");
      const list = add(box, "span", "friend-news-people");
      for (const { nickname, person } of people) {
        const item = add(list, "span", "friend-news-person");
        const image = add(add(item, "span", "friend-news-face"), "img", "");
        image.alt = "";
        image.src = globalThis.MQPlayerAvatar.frontPath(person, 1); // 服装でレベルが分からないように、みんな同じ姿にする。
        const name = add(item, "b", "friend-news-name");
        name.textContent = nickname;
        // 用意した書体に無い文字（漢字など）が1つでもあれば、名前全体を端末の書体にそろえる。
        name.classList.toggle("is-plain", !/^[ -~\u3000-\u30ff！]*$/.test(nickname));
      }
      add(box, "span", "friend-news-message").textContent = `${day === "today" ? "きょうの" : "きのうの"} クエスト おわったよ！`;
      document.querySelector("#start-screen .start-layer .top-player-avatar").before(band);
      fitNames();
      document.fonts?.load(`400 35px "Mique Friend News"`).then(fitNames, () => {}); // 書体が届くと幅が変わる。
    }
    function hide() { band?.remove(); band = null; }
    return { show, hide };
  }

  // Previewと手元だけ：URLに ?news=1 などを付けると、架空のお友達のお知らせを出す。通信も保存もしない。
  function startSample(root) {
    const { hostname, search } = root.location;
    const sample = new URLSearchParams(search).get("news");
    if (!sample || !(hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".mainichi-quest-63c.pages.dev"))) return;
    const day = sample === "yesterday" ? "yesterday" : "today";
    const people = ["はると", "ゆい", "そうた", "めい", "りく", "クリスティナ", "ひまり", "けんたろう", "あおい"]
      .slice(0, Number(sample) || 1).map((nickname, index) => ({ nickname, person: index % 2 ? "Sumire" : "Minato", day }));
    const pages = pagesOf(people);
    const view = createView(root.document);
    const timer = root.setInterval(() => {
      const top = root.document.querySelector("#start-screen.active");
      if (!top || !root.document.getElementById("startup-loader").hidden) return;
      root.clearInterval(timer);
      let hiding;
      const next = () => {
        root.clearTimeout(hiding);
        hiding = root.setTimeout(view.hide, SHOW_FOR);
        view.show(pages.shift(), pages.length ? next : null);
      };
      next();
    }, 500);
  }

  return Object.freeze({ createFriendNews, createView, pagesOf, startSample });
});
