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
  const japanDay = (time) => new Date(time + 9 * 3_600_000).toISOString().slice(0, 10);
  const PER_PAGE = 4; // 1回に並べる人数。続きは、押すと出る
  const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

  // きょうの分ときのうの分は分け、4人ずつに区切る。
  const pagesOf = (news) => ["today", "yesterday"].flatMap((day) => {
    const people = news.filter((item) => item.day === day);
    return Array.from({ length: Math.ceil(people.length / PER_PAGE) }, (_, index) => ({ day, people: people.slice(index * PER_PAGE, (index + 1) * PER_PAGE) }));
  });

  function createFriendNews({ storage, api, questClearDay, view, recorder = null, now = Date.now }) {
    let current = null, checkedFor = null, checkedAt = -Infinity, checking = false, queue = [], shown = null, reporting = false;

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
        if (shown && queue.length) render(); // 出している間に次の子が終わったら、矢印を足す。
      } catch { /* 通信できなければ、次の機会に確かめる */ } finally { checking = false; }
    }

    function stop() {
      queue = [];
      shown = null;
      view.hide();
    }
    const markSeen = (people) => setUserState(current, { seen: [...new Set([...userState(current).seen, ...people.map((item) => item.key)])] });
    // shown.pages は、もう見せたページ。queue は、まだ見せていないページ。
    // 矢印は、前や続きのページがあるときだけ。×を押したら、続きの人の分も見たことにする。
    const render = () => view.show(shown.pages[shown.index], {
      onPrevious: shown.index > 0 ? () => { shown.index -= 1; render(); } : null,
      onNext: queue.length || shown.index < shown.pages.length - 1 ? showNext : null,
      onClose: () => { markSeen(queue.flatMap((page) => page.people)); stop(); }
    });
    function showNext() {
      shown ??= { pages: [], index: -1, day: japanDay(now()) };
      shown.index += 1;
      if (shown.index === shown.pages.length) {
        shown.pages.push(queue.shift());
        markSeen(shown.pages[shown.index].people);
      }
      render();
    }

    // 1秒ごとに呼ぶ。userId は、トップ画面で待っている子。トップ画面でなければ null。
    // トップ画面にいる間は出したままにし、離れたら消す。まだ見ていない続きは、次にトップ画面へ来たときに出す。
    function tick(userId) {
      const arrived = userId !== current;
      if (arrived) { stop(); current = userId; }
      if (!userId) return;
      if (checkedFor !== userId) { checkedFor = userId; checkedAt = -Infinity; } // 別の子に替わったら、すぐに確かめる
      if (shown && shown.day !== japanDay(now())) stop(); // 日付が変わったら「きょう」ではない。
      if (!shown && queue.length) showNext();
      if (!checking && now() - checkedAt >= (arrived ? RETURN_AFTER : CHECK_EVERY)) void check(userId);
    }

    return { report, tick };
  }

  function createView(document) {
    let band = null, latest = 0;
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
    function peopleList(people) {
      const list = document.createElement("span");
      list.className = "friend-news-people";
      list.dataset.count = people.length;
      for (const { nickname, person } of people) {
        const item = add(list, "span", "friend-news-person");
        const image = add(add(item, "span", "friend-news-face"), "img", "");
        image.alt = "";
        image.decoding = "sync";
        image.src = globalThis.MQPlayerAvatar.frontPath(person, 1); // 服装でレベルが分からないように、みんな同じ姿にする。
        const name = add(item, "b", "friend-news-name");
        name.textContent = nickname;
        // 用意した書体に無い文字（漢字など）が1つでもあれば、名前全体を端末の書体にそろえる。
        name.classList.toggle("is-plain", !/^[ -~\u3000-\u30ff！]*$/.test(nickname));
      }
      return list;
    }
    function createBand() {
      const root = document.createElement("div");
      root.className = "friend-news";
      add(root, "img", "friend-news-cover").alt = ""; // 絵の中の文字の、帯からはみ出す所を隠す。
      root.firstChild.src = "./assets/ui/top/top_key_visual_v4_text_ends.webp";
      const box = add(root, "div", "friend-news-box");
      box.setAttribute("role", "status");
      box.append(peopleList([]));
      add(box, "span", "friend-news-message");
      for (const [name, label] of [["previous", "まえの おともだち"], ["next", "つぎの おともだち"], ["close", "おしらせを とじる"]]) {
        const button = add(root, "button", `friend-news-${name}`);
        button.type = "button";
        button.setAttribute("aria-label", label);
      }
      return root;
    }
    // 枠は出したまま、中身だけを替える。絵と書体がそろうまでは前のページを見せ、そろったら一度に替える。
    async function show({ day, people }, { onPrevious = null, onNext = null, onClose }) {
      const turn = ++latest, next = band ?? createBand(), list = peopleList(people);
      // 替わるのを待つ間は、矢印を効かせない。×はいつでも効く。
      next.querySelector(".friend-news-close").onclick = onClose;
      for (const name of ["previous", "next"]) next.querySelector(`.friend-news-${name}`).onclick = null;
      const images = [...list.querySelectorAll("img"), ...(band ? [] : [next.firstChild])];
      const ready = Promise.allSettled([...images.map((image) => image.decode()), document.fonts?.load(`400 35px "Mique Friend News"`)]);
      // 絵が届かなくても、お知らせは出す。
      await Promise.race([ready, new Promise((resolve) => { setTimeout(resolve, 5_000); })]);
      if (turn !== latest) return; // 待つ間に、閉じたか、別のページになった。
      next.querySelector(".friend-news-people").replaceWith(list);
      next.querySelector(".friend-news-message").textContent = `${day === "today" ? "きょうの" : "きのうの"} クエスト おわったよ！`;
      for (const [name, action] of [["previous", onPrevious], ["next", onNext]]) {
        const button = next.querySelector(`.friend-news-${name}`);
        button.hidden = !action;
        button.onclick = action;
      }
      next.classList.toggle("is-both", Boolean(onPrevious && onNext));
      if (!band) document.querySelector("#start-screen .start-layer .top-player-avatar").before(next);
      band = next;
      fitNames();
    }
    function hide() { latest += 1; band?.remove(); band = null; }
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
    let started = false;
    const timer = root.setInterval(() => {
      const top = root.document.querySelector("#start-screen.active");
      if (started && !top) { root.clearInterval(timer); view.hide(); } // 本物と同じく、トップ画面を離れたら消す。
      if (started || !top || !root.document.getElementById("startup-loader").hidden) return;
      started = true;
      const show = (index) => view.show(pages[index], { onPrevious: index ? () => show(index - 1) : null, onNext: index < pages.length - 1 ? () => show(index + 1) : null, onClose: view.hide });
      show(0);
    }, 500);
  }

  return Object.freeze({ createFriendNews, createView, pagesOf, startSample });
});
