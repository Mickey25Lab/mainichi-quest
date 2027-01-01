/* 家庭アカウントの登録画面と「おうちのアカウント」画面。
   本番では常に動く。Previewとローカルでは、URLに ?family=1 を付けたときだけ動く。
   記録のある端末では、保護者が「おうちのアカウント」を開くまで、何も表示せず、通信もしない。
   今ある保存キーは変更しない。子どもと端末内プロフィールの対応だけを専用キーに保存する。 */
(() => {
  "use strict";
  const { hostname, search } = window.location;
  const isTestHost = hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".mainichi-quest-63c.pages.dev");
  const isEnabled = hostname === "mainichi-quest-63c.pages.dev" || (isTestHost && new URLSearchParams(search).get("family") === "1");
  if (!isEnabled) return;

  const { familyLinks: LINKS_KEY, familyAdopting: ADOPTING_KEY } = window.MQStorageKeys.key;
  const GENDERS = [["boy", "男の子"], ["girl", "女の子"], ["no_answer", "回答しない"]];
  const MESSAGES = {
    invalid_code: "コードを確認できませんでした。\n入力をもう一度お確かめください。何度も続くときは、お問い合わせください。",
    account_suspended: "このアカウントは、いま利用できません。お問い合わせください。",
    invalid_nickname: "ニックネームは、全角6文字（半角なら12文字）までで入力してください。",
    invalid_gender: "性別を選んでください。",
    invalid_birth: "生まれた年と月を選んでください。",
    user_limit_reached: "登録できる人数がいっぱいです。",
    user_suspended: "このお子さまは、いま利用できません。お問い合わせください。",
    not_configured: "この環境では、まだ使えません。",
    paused: "開発者ツールで記録を差し替えている間は、引き継げません。",
    adopt_mismatch: "保存した記録が、この端末の記録と一致しませんでした。お問い合わせください。"
  };
  const OFFLINE = "通信できませんでした。\nインターネットの接続を確かめて、もう一度お試しください。";
  const profileStore = window.MQProfileStorage.createProfileStorage(window.localStorage);
  const CLOSED_ACCOUNT = ["account_suspended", "unauthenticated"];
  let account = null;
  let signedOut = false;
  let blocking = null; // 「遊べません」の画面を出している子と、その理由。
  let needsReload = false; // 名前や人数が変わったら、閉じるときにアプリを読み直す。

  function h(tag, props = {}, ...children) {
    const element = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === "class") element.className = value;
      else if (key === "onclick") element.addEventListener("click", value);
      else if (key in element) element[key] = value;
      else element.setAttribute(key, value);
    }
    element.append(...children.filter((child) => child !== null));
    return element;
  }

  const overlay = h("div", { class: "profile-overlay", id: "family-overlay", role: "dialog", "aria-modal": "true", "aria-labelledby": "family-title" });
  overlay.hidden = true;

  async function api(method, path, body) {
    let response;
    let data;
    try {
      response = await fetch(`/api/v1/${path}`, {
        method, cache: "no-store", credentials: "same-origin", signal: AbortSignal.timeout(15_000),
        ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {})
      });
      data = await response.json();
    } catch {
      throw Object.assign(new Error("offline"), { code: "offline" });
    }
    if (!response.ok) {
      if (response.status === 401) setSignedOut(true);
      if (data.error === "signed_out") linkedUserIds().forEach((userId) => sync.setMoved(userId, true));
      // MQ-197：利用停止、家庭のデータの削除、ログイン切れ。通信できないときやサーバーの不調では、ここに来ない。
      // コードの入力（POST session）への返事は、入れたコードの家庭のことなので数えない。
      if (CLOSED_ACCOUNT.includes(data.error) && !(method === "POST" && path === "session")) {
        linkedUserIds().forEach((userId) => sync.setClosed(userId, true));
        refreshBlock();
      }
      throw Object.assign(new Error(data.error), { code: data.error });
    }
    setSignedOut(false);
    return data;
  }
  function setSignedOut(value) { signedOut = value; showAttention(); }

  // 画面を1枚出す。ボタンの処理中は二重に押せないようにし、失敗は同じ画面に表示する。
  function show(title, build) {
    blocking = null;
    const error = h("p", { class: "family-error", role: "alert" });
    const card = h("form", { class: "profile-card family-card", noValidate: true });
    let busy = false;
    const run = (action) => async () => {
      if (busy) return;
      busy = true;
      error.textContent = "";
      const buttons = [...card.querySelectorAll("button")].filter((button) => !button.disabled);
      buttons.forEach((button) => { button.disabled = true; });
      try {
        await action();
      } catch (cause) {
        if (cause.code === "signed_out") { account = null; welcome("この端末はログアウトされました。もう一度コードを入力してください。"); return; }
        if (cause.code === "unauthenticated") { account = null; welcome("ログインの期限が切れました。もう一度コードを入力してください。"); return; }
        error.textContent = MESSAGES[cause.code] ?? OFFLINE;
        error.scrollIntoView({ block: "nearest" });
      } finally {
        busy = false;
        buttons.forEach((button) => { button.disabled = false; });
      }
    };
    const button = (kind, text, action) => h("button", { type: "button", class: `family-${kind}`, onclick: run(action) }, text);
    const submit = (text, action) => {
      const start = run(action);
      card.addEventListener("submit", (event) => { event.preventDefault(); start(); });
      return h("button", { type: "submit", class: "family-main" }, text);
    };
    card.append(h("h2", { id: "family-title", tabIndex: -1 }, title));
    card.append(...build({ button, submit, error }).filter((node) => node !== null));
    overlay.replaceChildren(card);
    overlay.hidden = false;
    overlay.scrollTop = 0;
    card.querySelector("h2").focus({ preventScroll: true });
  }

  const lead = (text) => h("p", { class: "family-lead" }, text);
  const hint = (text) => h("p", { class: "family-hint" }, text);
  const field = (id, label, input) => { input.id = id; return [h("label", { htmlFor: id }, label), input]; };
  const codeInput = (props) => h("input", { class: "family-code-input", autocomplete: "off", spellcheck: false, maxLength: 40, ...props });

  // --- 端末内プロフィールとの対応 ---
  function readLinks() {
    const raw = window.localStorage.getItem(LINKS_KEY);
    if (raw === null) return {};
    const data = JSON.parse(raw); // 壊れていたら止める。空とみなすと、同じ子を二重に作ってしまう。
    if (data?.schemaVersion !== 1 || !data.links || typeof data.links !== "object") throw new Error("family links are broken");
    return data.links;
  }
  // MQ-154：保存に失敗したら記録し、同じ失敗をそのまま呼び出し元に伝える。
  function setLocalItem(operation, key, value) {
    let storage = null;
    try {
      storage = window.localStorage;
      storage.setItem(key, value);
    } catch (error) {
      try { window.MQProfileStorage?.recordSaveFailure?.({ operation, target: "familyAccount", key, value, error, storage }); } catch (_) {}
      throw error;
    }
  }
  const saveLinks = (links) => {
    setLocalItem("saveLinks", LINKS_KEY, JSON.stringify({ schemaVersion: 1, links }));
    rememberGenders();
  };
  // トップのアバターを決めるため、この端末で遊ぶ子の性別を書き留める。
  function rememberGenders() {
    const links = readLinks();
    const linked = (account?.users ?? []).filter((user) => Object.hasOwn(links, user.id));
    const genders = Object.fromEntries(linked.map((user) => [links[user.id], user.gender]));
    if (window.MQPlayerAvatar.rememberGenders(window.localStorage, genders)) window.MQRefreshTopPlayer();
  }
  const linkedProfile = (userId) => {
    const profileId = Object.hasOwn(readLinks(), userId) ? readLinks()[userId] : null;
    return profileStore.listProfiles().find((profile) => profile.profileId === profileId) ?? null;
  };
  // プレイヤー機能ができる前の古い形式の記録のうち、まだこの端末のどのプレイヤーにも入っていないものがあるか。
  // プレイヤーへ引き継ぎ済みの記録は、復旧用の写しとして残してあるだけなので、数えない（MQ-144）。
  function hasUnclaimedLegacyRecords() {
    if (!profileStore.hasLegacyChildData()) return false;
    const migration = profileStore.getMigrationState();
    return !(migration?.migrationCompleted === true
      && profileStore.listProfiles().some((profile) => profile.profileId === migration.profileId));
  }
  // 別の家庭の記録があるか。あれば混ざらないように、新しい登録を進めない。
  function hasOtherRecords() {
    const known = new Set((account?.users ?? []).map((user) => user.id));
    const linked = linkedUserIds();
    // きょうだいの登録が残っていれば同じ家庭。1人だけ登録がなくなった子は、loadAccount がその子だけを止める（MQ-197）。
    return hasUnclaimedLegacyRecords() || linked.length > 0 && !linked.some((userId) => known.has(userId));
  }
  // 家庭アカウントができる前からの、まだどの子どもとも対応していない記録。
  function unlinkedProfiles() {
    const linked = new Set(Object.values(readLinks()));
    return profileStore.listProfiles().filter((profile) => !linked.has(profile.profileId));
  }

  const sync = window.MQFamilySync.createFamilySync({
    storage: window.localStorage, createStore: window.MQProfileStorage.createProfileStorage, readLinks, api,
    // MQ-168：クラウドの記録が新しい版のものなら、受け取らずに、アプリを新しくする。
    onNewerSave: () => window.MQSaveVersionGuard?.update()
  });
  const linkedUserIds = () => Object.keys(readLinks()).filter((userId) => linkedProfile(userId));

  // MQ-132：お友達のお知らせ。
  const friendNews = window.MQFriendNews.createFriendNews({
    storage: window.localStorage, api, questClearDay: sync.questClearDay, view: window.MQFriendNews.createView(document),
    recorder: window.MQProfileStorage
  });

  // ログアウトされて控えが止まっているときだけ、「おうちの人へ」に印を付ける。
  // 記録の食い違いは、おうちの人に聞かずに「多い方」で自動で再開するので、印を付けない（MQ-167）。
  function showAttention() {
    const needed = linkedUserIds().length > 0 && signedOut;
    document.getElementById("parent-settings-button").classList.toggle("family-attention", needed);
  }

  async function loadAccount() {
    ({ account } = await api("GET", "account"));
    for (const user of account.users) if (linkedProfile(user.id) && user.device !== "here") sync.setMoved(user.id, true);
    // MQ-197：止められた子と、登録がなくなった子は遊べない。再開された子は、また遊べるようにする。
    const active = new Set(account.users.filter((user) => user.status === "active").map((user) => user.id));
    linkedUserIds().forEach((userId) => sync.setClosed(userId, !active.has(userId)));
    refreshBlock();
    rememberGenders();
  }
  const canPlayHere = (user) => user.status === "active" && user.device === "here";
  const canMoveHere = (user) => user.status === "active" && user.device !== "here";

  // --- 画面 ---
  function welcome(message = "") {
    if (hasUnclaimedLegacyRecords()) { otherRecords(); return; }
    show("マイクエへ ようこそ", ({ button, submit, error }) => {
      const code = codeInput({ autocapitalize: "characters" });
      const passphrase = codeInput({ autocapitalize: "none" });
      error.textContent = message;
      return [
        lead("おうちの方が入力してください。\nお渡しした「招待コード」と「合言葉」を使います。"),
        ...field("family-code", "招待コード", code),
        ...field("family-passphrase", "合言葉", passphrase),
        hint("大文字・小文字の区別や、ハイフンは気にしなくて大丈夫です。"),
        error,
        submit("次へ", () => redeem({ code: code.value, passphrase: passphrase.value })),
        button("sub", "ほかのコードを使う（復旧・買い替え）", () => otherCode()),
        closable() ? button("sub family-back", "もどる", close) : null
      ];
    });
  }

  function otherCode() {
    show("ほかのコードを使う", ({ button, submit, error }) => {
      const code = codeInput({ autocapitalize: "characters" });
      return [
        lead("保管していた「復旧コード」か、\n今まで使っていた端末で出したコードを入力してください。"),
        ...field("family-code", "コード", code),
        hint("復旧コードを使うと、ほかの端末はログアウトします。"),
        error,
        submit("次へ", () => redeem({ code: code.value })),
        button("sub", "もどる", () => welcome())
      ];
    });
  }

  async function redeem(input) {
    const { recoveryCode } = await api("POST", "session", input);
    const next = async () => { await loadAccount(); afterLogin(); };
    if (recoveryCode) recovery(recoveryCode, next);
    else await next();
  }

  function copyButton(button, text) {
    const copy = button("copy", "コピー", async () => {
      try { await navigator.clipboard.writeText(text); copy.textContent = "コピーしました"; }
      catch { copy.textContent = "できませんでした"; }
    });
    return copy;
  }

  // 長いコードは2行に分けて見せる。コピーは1行で渡す。
  const codeBox = (button, id, code) => h("div", { class: "family-code" },
    copyButton(button, code), h("span", { id }, code.replace(/^(.{9})-/, "$1\n")));

  function recovery(code, next) {
    show("復旧コードをメモしてください", ({ button, submit, error }) => [
      lead("端末の故障や紛失のときに、\n学習の記録を取り戻すためのコードです。"),
      codeBox(button, "family-recovery-code", code),
      hint("写真を撮るか、紙に書くか、コピーして保管してください。ほかの人には見せないでください。"),
      error,
      submit("次へ", next)
    ]);
  }

  function afterLogin() {
    if (hasOtherRecords()) otherRecords();
    else if (unlinkedProfiles().length) adoptList();
    else if (account.users.some(canMoveHere)) chooseChildren();
    else if (account.users.length) registered();
    else childForm(null, registered);
  }

  function otherRecords() {
    show("この端末には学習の記録があります", ({ button, error }) => [
      lead("前からの記録と混ざらないように、ここでは登録を進めません。\n記録はそのまま残っています。お問い合わせください。"),
      error,
      account ? button("sub", "この端末をログアウト", async () => { await api("DELETE", "session"); account = null; close(); }) : null,
      closable() ? button("sub family-back", "もどる", close) : null
    ]);
  }

  // --- 前からの記録の引き継ぎ（MinatoとSumireの記録を1回だけ移すためのもの。終わったら、sync.adopt と一緒に外す） ---
  // 登録した後に通信が切れても、同じ子を二重に登録しないように、引き継ぐ途中の組み合わせを書き留める。
  const readAdopting = () => JSON.parse(window.localStorage.getItem(ADOPTING_KEY) ?? "{}");
  const saveAdopting = (value) => setLocalItem("saveAdopting", ADOPTING_KEY, JSON.stringify(value));

  function adoptList(done = false) {
    const waiting = unlinkedProfiles();
    const level = (profile) => window.MiqueLevelSystem.levelAt(profile.pointLedger?.total);
    const count = (profile) => (profile.progress.rewardProgressPhase1 ?? []).filter((item) => item?.discovered).length;
    show(done ? "引き継ぎました" : "この端末の記録を引き継ぐ", ({ button, submit, error }) => [
      lead(done ? "この端末の記録と、保存した記録が\n同じことを確かめました。" : "この端末に、これまでの記録があります。\n消さずに、そのまま続きから遊べます。"),
      ...profileStore.listProfiles().map((profile) => h("div", { class: "family-row family-row-wide" },
        h("span", {}, profile.displayName, h("small", {}, `レベル ${level(profile)} ・ のりもの ${count(profile)}台`)),
        waiting.some((item) => item.profileId === profile.profileId)
          ? button("action", "引き継ぐ", () => {
            const user = account.users.find((item) => item.id === readAdopting()[profile.profileId]);
            return user ? adopt(user, profile) : childForm(null, () => adoptList(), profile);
          })
          : h("span", { class: "family-done" }, "✓ 引き継ぎ済み"))),
      waiting.length ? hint("使っていない記録は、引き継がなくて大丈夫です。この端末にそのまま残ります。") : null,
      error,
      linkedUserIds().length ? submit("マイクエをはじめる", startPlaying) : button("sub family-back", "あとで", close)
    ]);
  }

  async function adopt(user, profile) {
    try {
      await sync.adopt(user.id, profile.profileId, (profileId) => saveLinks({ ...readLinks(), [user.id]: profileId }));
    } catch (cause) {
      if (["signed_out", "unauthenticated"].includes(cause.code)) throw cause;
      show("まだ引き継げていません", ({ button, submit, error }) => [
        lead(`${MESSAGES[cause.code] ?? OFFLINE}\nこの端末の記録は、そのまま残っています。`),
        error,
        submit("もう一度ためす", () => adopt(user, profile)),
        button("sub family-back", "あとで", close)
      ]);
      return;
    }
    const { [profile.profileId]: finished, ...rest } = readAdopting();
    saveAdopting(rest);
    profileStore.setDisplayName(profile.profileId, user.nickname);
    needsReload = true;
    await loadAccount().catch(() => {});
    adoptList(true);
  }

  // adopting は、引き継ぐ記録。登録した後、そのまま引き継ぎに進む。
  function childForm(user, done, adopting = null) {
    show(adopting ? `${adopting.displayName}さんの登録` : user ? "お子さまの情報を変更" : "お子さまの登録", ({ button, submit, error }) => {
      const nickname = h("input", { autocomplete: "off", maxLength: 24, value: (adopting?.displayName ?? user?.nickname) || "" });
      let gender = user?.gender ?? null; // 最初は選ばず、保護者に選んでもらう。
      const choices = GENDERS.map(([value, text]) => h("button", {
        type: "button", "aria-pressed": String(value === gender),
        onclick: () => {
          gender = value;
          choices.forEach((choice, index) => choice.setAttribute("aria-pressed", String(GENDERS[index][0] === gender)));
        }
      }, text));
      const thisYear = new Date().getFullYear();
      const options = (values, unit, selected) => ["", ...values].map((value) =>
        h("option", { value: String(value), selected: value === selected }, value === "" ? "選ぶ" : `${value}${unit}`));
      const year = h("select", { "aria-label": "生まれた年" }, ...options(Array.from({ length: 21 }, (_, index) => thisYear - index), "年", user?.birthYear ?? ""));
      const month = h("select", { "aria-label": "生まれた月" }, ...options(Array.from({ length: 12 }, (_, index) => index + 1), "月", user?.birthMonth ?? ""));
      return [
        ...field("family-nickname", "ニックネーム", nickname),
        hint("全角6文字（半角なら12文字）まで。1人目のお子さまのニックネームは、マイクエのお友達の画面にも出ます。本名のフルネームは入れないでください。"),
        h("div", { class: "family-label" }, "性別"),
        h("div", { class: "family-choices", role: "group", "aria-label": "性別" }, ...choices),
        hint("選んだ性別に合わせてお子さまのアバターが決まります。「回答しない」は、男の子のアバターになります。"),
        h("div", { class: "family-label" }, "生まれた年と月"),
        h("div", { class: "family-pair" }, year, month),
        hint("日にち・住所・電話番号・学校名・写真などの登録は不要です。"),
        error,
        submit(adopting ? "登録して引き継ぐ" : user ? "保存する" : "登録する", async () => {
          const input = { nickname: nickname.value, gender, birthYear: Number(year.value), birthMonth: Number(month.value) };
          const { user: saved } = await api(user ? "PATCH" : "POST", user ? `users/${user.id}` : "users", input);
          if (adopting) {
            saveAdopting({ ...readAdopting(), [adopting.profileId]: saved.id });
            await loadAccount().catch(() => {});
            await adopt(saved, adopting);
            return;
          }
          await loadAccount();
          const profile = user && linkedProfile(user.id);
          if (profile) { profileStore.setDisplayName(profile.profileId, input.nickname); needsReload = true; }
          done();
        }),
        adopting || user || account.users.length ? button("sub", "もどる", done) : null
      ];
    });
  }

  // 遊ぶ子を選ぶ。選んだ子は、今までの端末では遊べなくなる。
  function chooseChildren(back = null) {
    const users = account.users.filter(canMoveHere);
    const chosen = new Set(users.length === 1 ? [users[0].id] : []);
    show("この端末で遊ぶお子さま", ({ button, submit, error }) => [
      lead(users.length === 1 ? "これまでの続きから始めます。" : "選んだお子さまの、これまでの続きから始めます。"),
      ...users.map((user) => h("button", {
        type: "button", class: "family-child", "aria-pressed": String(chosen.has(user.id)),
        onclick: (event) => {
          error.textContent = "";
          if (!chosen.delete(user.id)) chosen.add(user.id);
          event.currentTarget.setAttribute("aria-pressed", String(chosen.has(user.id)));
        }
      }, user.nickname)),
      hint("今まで使っていた端末では、遊べなくなります。"),
      error,
      submit("この端末で遊ぶ", async () => {
        if (!chosen.size) { error.textContent = "お子さまを選んでください。"; return; }
        if (await preparePlayers(chosen) !== null) window.location.reload();
      }),
      back ? button("sub family-back", "もどる", back) : null
    ]);
  }

  function childList(button, detail, edit) {
    const left = Math.max(0, account.userLimit - account.userCount);
    return [
      h("div", { class: "family-label" }, "お子さま", h("span", { class: "family-count" }, `${account.userLimit}人まで登録できます（あと${left}人）`)),
      ...account.users.map((user) => h("div", { class: "family-row" },
        h("span", {}, user.nickname, h("small", {}, user.status === "active" ? detail(user) : "利用停止中")),
        edit && user.status === "active" ? button("edit", "変更する", () => childForm(user, manage)) : null)),
      left > 0 ? button("sub", account.users.length ? "＋ もう1人登録する" : "＋ お子さまを登録する", () => childForm(null, edit ? manage : registered)) : null
    ];
  }

  function registered() {
    show("登録できました", ({ button, submit, error }) => [
      ...childList(button, (user) => `${user.birthYear}年${user.birthMonth}月生まれ`, false),
      error,
      account.users.some(canPlayHere) ? submit("マイクエをはじめる", startPlaying) : null
    ]);
  }

  // この端末で遊ぶ子に、端末内プロフィールを1つだけ用意する。クラウドに記録があれば、その続きから始める。
  async function preparePlayers(chosen = new Set()) {
    if (hasOtherRecords()) { otherRecords(); return null; }
    const adopting = Object.values(readAdopting()); // 引き継ぐ途中の子には、新しい記録を作らない。
    const users = account.users.filter((user) => !adopting.includes(user.id)).filter((user) => chosen.has(user.id)
      || canPlayHere(user) && (!linkedProfile(user.id) || sync.status(user.id).moved));
    const activeBefore = profileStore.getActiveProfileId();
    for (const user of users) {
      await sync.moveHere(user.id, user.nickname, window.MQCreatePlayer, (profileId) => saveLinks({ ...readLinks(), [user.id]: profileId }));
    }
    if (users.length) profileStore.setActiveProfile(chosen.size || !activeBefore ? linkedProfile(users[0].id).profileId : activeBefore);
    return users.length > 0;
  }

  async function startPlaying() {
    if (await preparePlayers() !== null) window.location.reload();
  }

  async function openManager() {
    show("おうちのアカウント", () => [lead("読み込んでいます…")]);
    try {
      await loadAccount();
    } catch (cause) {
      if (["unauthenticated", "signed_out"].includes(cause.code)) welcome();
      else failed(cause, openManager);
      return;
    }
    if (hasOtherRecords()) { otherRecords(); return; }
    if (unlinkedProfiles().length && !linkedUserIds().length) { adoptList(); return; }
    await saveAll();
    manage();
  }

  function whenText(time) {
    const date = new Date(time);
    const clock = date.toLocaleTimeString("ja-JP", { hour: "numeric", minute: "2-digit" });
    return date.toDateString() === new Date().toDateString() ? `今日 ${clock}` : `${date.getMonth() + 1}月${date.getDate()}日 ${clock}`;
  }
  function saveText(user) {
    if (user.device === "other") return "別の端末で使っています";
    if (user.device !== "here" || !linkedProfile(user.id)) return "この端末では使っていません";
    const { savedAt, stopped } = sync.status(user.id);
    if (stopped) return "クラウドの記録に切り替えます";
    return savedAt ? `最後の保存：${whenText(savedAt)}` : "まだ保存していません";
  }

  // 新しい端末に移った子の画面。記録は消さず、遊べないことだけを伝える。
  // 利用停止などで使えない子（closed）も、同じように止める（MQ-197）。
  const isClosed = (userId) => sync.status(userId).closed;
  const isBlocked = (userId) => sync.status(userId).moved || isClosed(userId);
  function blockPlay() {
    const links = readLinks();
    const active = profileStore.getActiveProfileId();
    const userId = linkedUserIds().find((id) => links[id] === active);
    if (!userId || !isBlocked(userId)) return;
    const others = linkedUserIds().filter((id) => !isBlocked(id)).map(linkedProfile);
    const { displayName } = linkedProfile(userId);
    const closed = isClosed(userId);
    show(`${displayName}さんは、${closed ? "いま遊べません" : "この端末では遊べません"}`, ({ button, error }) => [
      lead(closed
        ? "利用が止まっているか、ログインの期限が切れています。\n続けて使うときは、復旧コードを入力するか、\nお問い合わせください。\nこれまでの記録は、この端末に残っています。"
        : "新しい端末に移ったか、ログアウトしたためです。\nこれまでの記録は、この端末にも残っています。"),
      ...others.map((profile) => button("main", `${profile.displayName}さんで遊ぶ`, () => {
        profileStore.setActiveProfile(profile.profileId);
        window.location.reload();
      })),
      error,
      others.length ? null : button("sub", "コードを入れて、この端末で遊ぶ", () => otherCode())
    ]);
    blocking = { userId, closed };
  }
  // 遊べるようになったら画面を閉じ、理由が変わったら文を出し直す。
  function refreshBlock() {
    if (!blocking) return;
    if (!isBlocked(blocking.userId)) close();
    else if (isClosed(blocking.userId) !== blocking.closed) blockPlay();
  }

  function manage() {
    show("おうちのアカウント", ({ button, error }) => {
      const row = (title, note, text, action) => h("div", { class: "family-row family-row-wide" }, h("span", {}, title, h("small", {}, note)), button("action", text, action));
      return [
        h("div", { class: "family-row family-number" },
          h("span", {}, "おうち番号　", h("b", {}, account.number), h("small", {}, "お問い合わせのときに、この番号をお知らせください")), copyButton(button, account.number)),
        ...childList(button, (user) => `番号 ${user.number} ・ ${saveText(user)}`, true),
        unlinkedProfiles().length ? button("sub", "この端末の前からの記録を引き継ぐ", () => adoptList()) : null,
        account.users.some(canMoveHere) ? button("sub", "この端末で遊ぶお子さまを選ぶ", () => chooseChildren(manage)) : null,
        h("div", { class: "family-label" }, "端末と復旧"),
        row("端末の買い替え・変更", "新しい端末で、続きから遊べます", "コードを出す", async () => deviceCode(await api("POST", "device-codes"))),
        row("復旧コードを作り直す", "なくしたとき、人に知られたときに使います", "作り直す", () => confirm(
          "復旧コードを作り直しますか？", "作り直すと、前の復旧コードは使えなくなります。", "作り直す",
          async () => recovery((await api("POST", "recovery-codes")).code, manage))),
        row("ほかの端末をログアウト", "なくした端末があるときに使います", "ログアウト", () => confirm(
          "ほかの端末をログアウトしますか？", "この端末だけ、ログインしたままになります。", "ログアウトする",
          async () => { await api("DELETE", "sessions/others"); notice("ログアウトしました", "ほかの端末をログアウトしました。"); })),
        error,
        button("main family-back", "もどる", async () => { if (await preparePlayers() || needsReload) window.location.reload(); else if (overlay.querySelector(".family-number")) close(); })
      ];
    });
  }

  function confirm(title, text, action, run) {
    show(title, ({ button, submit, error }) => [lead(text), error, submit(action, run), button("sub", "やめる", manage)]);
  }

  function notice(title, text) {
    show(title, ({ submit }) => [lead(text), submit("もどる", manage)]);
  }

  function deviceCode({ code, expiresAt }) {
    const until = new Date(expiresAt).toLocaleTimeString("ja-JP", { hour: "numeric", minute: "2-digit" });
    show("新しい端末で使うコード", ({ button, submit }) => [
      lead("新しい端末でマイクエを開き、\n「ほかのコードを使う」でこのコードを入力してください。"),
      codeBox(button, "family-device-code", code),
      hint(`${until}まで、1回だけ使えます。新しい端末で始めると、この端末では遊べなくなります。`),
      submit("もどる", manage)
    ]);
  }

  function failed(cause, retry) {
    show("つながりませんでした", ({ button, submit }) => [
      lead(MESSAGES[cause.code] ?? OFFLINE),
      submit("もう一度ためす", retry),
      closable() ? button("sub family-back", "もどる", close) : null
    ]);
  }

  const closable = () => profileStore.listProfiles().length > 0;
  function close() {
    if (!closable()) { welcome(); return; }
    overlay.hidden = true;
    overlay.replaceChildren();
  }

  // --- 自動の控え ---
  const atTop = () => overlay.hidden && Boolean(document.querySelector("#start-screen.active"))
    && [...document.querySelectorAll(".profile-overlay, #level-up-overlay")].every((element) => element.hidden);

  // お知らせを出すのは、読み込みが終わったトップ画面で、選んでいる子が遊べるときだけ。
  function showFriendNews() {
    const profileId = profileStore.getActiveProfileId();
    const userId = linkedUserIds().find((id) => readLinks()[id] === profileId);
    if (document.visibilityState !== "visible") return; // 画面が消えている間は、そのまま待つ。
    const visible = atTop() && document.getElementById("startup-loader").hidden;
    friendNews.tick(visible && !signedOut && userId && !isBlocked(userId) ? userId : null);
  }

  async function saveAll() {
    for (const userId of linkedUserIds()) {
      try { await sync.save(userId); }
      catch (error) { if (!error.code) console.error("Family save failed", error.name); }
    }
    showAttention();
  }

  // MQ-167：クラウドのほうが多くて止まっている子の記録を、クラウドの記録に入れ替える。
  // 遊んでいる途中では入れ替えない。トップ画面にいるときだけ入れ替え、画面を読み込み直す。
  let takingCloud = false, lastTakeCloud = 0;
  async function takeCloudRecords() {
    const waiting = linkedUserIds().filter((userId) => sync.status(userId).stopped && !isBlocked(userId));
    if (takingCloud || signedOut || !waiting.length || Date.now() - lastTakeCloud < 60_000) return;
    takingCloud = true;
    lastTakeCloud = Date.now();
    try {
      let replaced = false;
      for (const userId of waiting) {
        if (!atTop()) break;
        try { if (await sync.takeCloud(userId)) replaced = true; }
        catch (error) { if (!error.code) console.error("Family take cloud failed", error.name); } // 通信できないときは、次の機会にやり直す。
      }
      if (replaced) window.location.reload();
    } finally { takingCloud = false; }
  }

  async function resume() {
    if (!linkedUserIds().length) return;
    let lastSent = 0;
    const saveChanges = async () => {
      if (signedOut || !linkedUserIds().some(sync.hasChanges)) return;
      lastSent = Date.now();
      await saveAll();
    };
    window.setInterval(() => { if (Date.now() - lastSent >= 60_000) saveChanges(); if (!signedOut) friendNews.report(linkedUserIds()); }, 15_000);
    // 遊んでいる途中では止めず、トップ画面に戻ったときに伝える。
    window.setInterval(() => { if (atTop()) { blockPlay(); takeCloudRecords(); } showFriendNews(); }, 1_000);
    window.addEventListener("online", saveChanges);
    document.addEventListener("visibilitychange", async () => {
      if (document.visibilityState === "visible") friendNews.wake();
      if (!signedOut) friendNews.report(linkedUserIds());
      await saveChanges();
      if (document.visibilityState === "visible" && !signedOut) loadAccount().catch(() => {});
    });
    if (atTop()) blockPlay();
    try {
      await loadAccount();
    } catch { return; } // 通信できなくても、そのまま遊べる。
    if (hasOtherRecords()) return;
    for (const user of account.users) {
      const profile = linkedProfile(user.id);
      if (profile && profile.displayName !== user.nickname) profileStore.setDisplayName(profile.profileId, user.nickname);
    }
    await saveAll();
    if (atTop()) await takeCloudRecords();
    // 前回、途中で終わった準備を済ませる。
    try { if (atTop() && await preparePlayers()) window.location.reload(); } catch { /* 次に開いたときにやり直す */ }
  }

  async function start() {
    document.head.append(h("link", { rel: "stylesheet", href: "./scripts/family-account.css" }));
    document.body.append(overlay);
    document.querySelector("#parent-settings-overlay .parent-settings-actions")
      .before(h("button", { type: "button", id: "family-account-button", class: "parent-all-modes-off", onclick: openManager }, "おうちのアカウント"));
    if (Object.keys(readLinks()).length) document.getElementById("profile-add-form").hidden = true;
    if (closable()) { await resume(); return; } // 記録のある端末では、登録画面を自動で出さない。
    document.getElementById("profile-setup-overlay").hidden = true;
    show("マイクエ", () => [lead("読み込んでいます…")]);
    try {
      await loadAccount();
      afterLogin();
    } catch (cause) {
      if (["unauthenticated", "signed_out"].includes(cause.code)) welcome();
      else if (cause.code === "not_configured") { // データベースを外したときは、アカウントのない今までの始め方に戻る。
        overlay.hidden = true;
        document.getElementById("profile-setup-overlay").hidden = false;
      } else failed(cause, () => window.location.reload());
    }
  }
  start();
})();
