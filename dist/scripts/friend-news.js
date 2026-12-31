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
  const NAME_SIZES = [46, 42, 38, 34]; // 名前の文字の大きさ。収まる一番大きいものを使う
  const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

  // 名前を count 人まで並べ、残りは人数で伝える。
  function namesOf(people, count) {
    const rest = people.length - count;
    return { names: people.slice(0, count).map((person) => person.nickname).join("・"), rest: rest > 0 ? ` と ほか${rest}にん が` : " が" };
  }
  // きょうの分ときのうの分は、分けて出す。
  const groupsOf = (news) => ["today", "yesterday"].map((day) => ({ day, people: news.filter((item) => item.day === day) })).filter((group) => group.people.length);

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
        queue = groupsOf(news.filter((item) => !seen.includes(item.key)));
      } catch { /* 通信できなければ、次の機会に確かめる */ } finally { checking = false; }
    }

    function stop() {
      queue = [];
      hideAt = null;
      view.hide();
    }

    // 1秒ごとに呼ぶ。userId は、トップ画面で待っている子。トップ画面でなければ null。
    function tick(userId) {
      const arrived = userId !== current;
      if (arrived) { stop(); current = userId; }
      if (!userId) return;
      if (checkedFor !== userId) { checkedFor = userId; checkedAt = -Infinity; } // 別の子に替わったら、すぐに確かめる
      if (hideAt !== null) {
        if (now() < hideAt) return;
        hideAt = null;
        view.hide();
      }
      const group = queue.shift();
      if (group) {
        view.show(group);
        hideAt = now() + SHOW_FOR;
        setUserState(userId, { seen: [...new Set([...userState(userId).seen, ...group.people.map((item) => item.key)])] });
        return;
      }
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
    function show({ day, people }) {
      hide();
      band = document.createElement("div");
      band.className = "friend-news";
      band.setAttribute("role", "status");
      band.classList.toggle("is-many", people.length > 1);
      const faces = add(band, "span", "friend-news-faces");
      for (const { person } of people.slice(0, 3)) {
        const image = add(add(faces, "span", "friend-news-face"), "img", "");
        image.alt = "";
        image.src = globalThis.MQPlayerAvatar.frontPath(person, 1); // 服装でレベルが分からないように、みんな同じ姿にする。
      }
      const text = add(band, "p", "friend-news-text");
      const line = add(text, "span", "friend-news-line");
      const names = add(line, "b", "friend-news-names");
      // 用意した書体に無い文字（漢字など）が1つでもあれば、名前全体を端末の書体にそろえる。
      names.classList.toggle("is-plain", people.some((person) => !/^[ -~\u3000-\u30ff！]*$/.test(person.nickname)));
      const restText = add(line, "span", "friend-news-rest");
      add(text, "span", "friend-news-message").textContent = `${day === "today" ? "きょうの" : "きのうの"} クエスト おわったよ！`;
      // アバターは帯の手前に立つ。
      document.querySelector("#start-screen .start-layer .top-player-avatar").before(band);
      // 名前は3人まで。入りきらなければ少し小さくし、それでも入らなければ「ほか○にん」にまとめる。1人でも入らない長さなら、CSS が末尾を … にする。
      for (let count = Math.min(people.length, 3); count > 0; count -= 1) {
        const { names: value, rest } = namesOf(people, count);
        names.textContent = value;
        restText.textContent = rest;
        for (const size of NAME_SIZES) {
          names.style.fontSize = `${size}px`;
          if (names.scrollWidth <= names.clientWidth) return;
        }
      }
    }
    function hide() { band?.remove(); band = null; }
    return { show, hide };
  }

  // Previewと手元だけ：URLに ?news=1 などを付けると、架空のお友達のお知らせを出す。通信も保存もしない。
  function startSample(root) {
    const { hostname, search } = root.location;
    const sample = new URLSearchParams(search).get("news");
    if (!sample || !(hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".mainichi-quest-63c.pages.dev"))) return;
    const all = ["はると", "ゆい", "そうた", "めい", "りく"].map((nickname, index) => ({ nickname, person: index % 2 ? "Sumire" : "Minato", day: "today", key: String(index) }));
    const group = sample === "yesterday" ? { day: "yesterday", people: all.slice(0, 1) } : { day: "today", people: all.slice(0, Number(sample) || 1) };
    const view = createView(root.document);
    const timer = root.setInterval(() => {
      const top = root.document.querySelector("#start-screen.active");
      if (!top || !root.document.getElementById("startup-loader").hidden) return;
      root.clearInterval(timer);
      view.show(group);
      root.setTimeout(view.hide, SHOW_FOR);
    }, 500);
  }

  return Object.freeze({ createFriendNews, createView, namesOf, groupsOf, startSample });
});
