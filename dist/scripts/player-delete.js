/* MQ-160：プレイヤーを、この端末とクラウドの両方から消す。消したら戻せない。
   入口は、開発者ツールの「プレイヤーを消す」だけ。名前を入力し、最後の確認でもう一度「本当に消す」を押した後にだけ消す。
   順番：先にクラウドの記録を消し、成功してから端末の記録を消す。通信できないときは、何も消さない。
   端末の記録は、消す子の分だけを消す。途中で失敗したら、消す前の状態に戻す。
   子どもの名前・IDを、記録（コンソール）にも通信にも残さない（通信で使うのは、URLに入る子どものIDだけ）。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MQPlayerDelete = api;
  if (root && root.document) api.mount(root);
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const PREFIX = "warizan-robot:";
  const PROFILES_KEY = PREFIX + "profiles-v1";
  const ACTIVE_KEY = PREFIX + "active-profile-id-v1";
  const MIGRATION_KEY = PREFIX + "profile-migration-v1";
  const QA_KEY = PREFIX + "profile-qa-state-v1";
  // プレイヤー機能ができる前の形式の記録。引き継いだプレイヤーを消すときは、この写しも消す（残すと、次に作るプレイヤーに引き継がれて戻ってしまう）。
  const LEGACY_KEYS = ["best-time-ms", "vehicle-collection-v1", "recent-vehicles-v1", "history", "ranking", "top-collection-last-used-jst", "reward-progress-phase1-v1"].map((name) => PREFIX + name);
  const DOLCH_PARTS = ["", ".part2", ".part3"];
  const dolchKey = (profileId, part) => `mq.dolch-test.v1.${encodeURIComponent(profileId)}${part}`;
  const learningKey = (profileId) => `${PREFIX}learning-records-v1:${encodeURIComponent(profileId)}`;
  const VEHICLE_REQUESTS_KEY = "maique:vehicle-requests-v1";
  const GENDERS_KEY = "mq-family:genders-v1";
  const LINKS_KEY = "mq-family:links-v1";
  const ADOPTING_KEY = "mq-family:adopting-v1";
  const SYNC_KEY = "mq-family:sync-v1";
  const BACKUP_PREFIX = "mq-family:backup-v1:";
  const ADOPT_BACKUP_PREFIX = "mq-family:adopt-backup-v1:";
  const SIGNED_OUT = ["signed_out", "unauthenticated"];

  const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
  function parse(raw) { try { return JSON.parse(raw); } catch { return undefined; } }
  const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const without = (object, drop) => Object.fromEntries(Object.entries(object).filter(([key]) => !drop(key)));
  const sameName = (typed, displayName) => typeof typed === "string" && typed.trim() !== "" && typed.trim() === String(displayName).trim();

  function createPlayerDelete({ storage, api, recorder = typeof globalThis !== "undefined" ? globalThis.MQProfileStorage : null }) {
    if (!storage) throw new Error("storage is required");
    const allKeys = () => Array.from({ length: storage.length }, (_, index) => storage.key(index));

    // プロフィールの一覧は、壊れていたら何もしない（空とみなして消し進めない）。
    function readProfiles() {
      const data = parse(storage.getItem(PROFILES_KEY));
      if (!isObject(data) || !Array.isArray(data.profiles)) return null;
      return data;
    }
    const findProfile = (data, profileId) => data?.profiles.find((item) => isObject(item) && item.profileId === profileId) ?? null;

    // この端末のプレイヤーに対応する、クラウドの子ども。引き継ぎの途中で止まった子も含める。
    function linkedUsers(profileId) {
      const raw = storage.getItem(LINKS_KEY);
      const links = raw === null ? {} : parse(raw)?.links;
      if (!isObject(links)) throw Object.assign(new Error("family links are broken"), { code: "broken" });
      const ids = Object.keys(links).filter((userId) => links[userId] === profileId);
      const adopting = parse(storage.getItem(ADOPTING_KEY));
      if (isObject(adopting) && typeof adopting[profileId] === "string" && !ids.includes(adopting[profileId])) ids.push(adopting[profileId]);
      return ids;
    }

    // 開発者ツールで記録を一時的に差し替えている間は、消さない（family-sync.js の isPaused と同じ見分け方）。
    function isPaused(profileId) {
      const qa = parse(storage.getItem(QA_KEY))?.[profileId];
      return isObject(qa) && Object.keys(qa).length > 0;
    }

    function describe(profileId) {
      const data = readProfiles();
      const profile = findProfile(data, profileId);
      if (!profile) return null;
      return {
        profileId, displayName: String(profile.displayName ?? ""),
        linked: linkedUsers(profileId).length > 0, paused: isPaused(profileId), last: data.profiles.length === 1
      };
    }

    function listPlayers() {
      const data = readProfiles();
      return (data?.profiles ?? []).filter((item) => isObject(item) && typeof item.profileId === "string")
        .map((item) => ({ profileId: item.profileId, displayName: String(item.displayName ?? "") }));
    }

    // 消す子の分だけを書き換える一覧を作る。値が null のキーは、キーごと消す。ここでは何も書き換えない。
    function plan(profileId, userIds) {
      const changes = new Map();
      const data = readProfiles();
      const remaining = data.profiles.filter((item) => !(isObject(item) && item.profileId === profileId));
      const migration = parse(storage.getItem(MIGRATION_KEY));
      const migratedHere = isObject(migration) && migration.profileId === profileId;
      const keys = allKeys();

      if (remaining.length === 0) {
        // 最後の1人：アプリの保存を空に戻す（以前のデータを読み込む機能が、空の端末にだけ書き込めるため）。
        // 別の記録である「引き継いでいない古い形式の記録」は残す。
        const keep = migratedHere ? [] : [MIGRATION_KEY, ...LEGACY_KEYS];
        for (const key of keys) if (key.startsWith(PREFIX) && !keep.includes(key)) changes.set(key, null);
      } else {
        changes.set(PROFILES_KEY, JSON.stringify({ ...data, profiles: remaining }));
        if (storage.getItem(ACTIVE_KEY) === profileId) changes.set(ACTIVE_KEY, remaining.find((item) => isObject(item) && typeof item.profileId === "string")?.profileId ?? null);
        const qa = parse(storage.getItem(QA_KEY));
        if (isObject(qa) && has(qa, profileId)) changes.set(QA_KEY, JSON.stringify(without(qa, (key) => key === profileId)));
        if (migratedHere) for (const key of [MIGRATION_KEY, ...LEGACY_KEYS]) if (storage.getItem(key) !== null) changes.set(key, null);
      }

      // 英単語テストの履歴（ことばのレッスンの記録も同じ場所）。
      for (const part of DOLCH_PARTS) if (storage.getItem(dolchKey(profileId, part)) !== null) changes.set(dolchKey(profileId, part), null);

      // 学習の記録（MQ-109）。
      if (storage.getItem(learningKey(profileId)) !== null) changes.set(learningKey(profileId), null);

      // みんなで1つの保存に入っている記録は、この子の分だけを抜く。
      const requests = parse(storage.getItem(VEHICLE_REQUESTS_KEY));
      if (Array.isArray(requests) && requests.some((row) => row?.profileId === profileId)) {
        changes.set(VEHICLE_REQUESTS_KEY, JSON.stringify(requests.filter((row) => row?.profileId !== profileId)));
      }
      const genders = parse(storage.getItem(GENDERS_KEY));
      if (isObject(genders?.genders) && has(genders.genders, profileId)) {
        changes.set(GENDERS_KEY, JSON.stringify({ ...genders, genders: without(genders.genders, (key) => key === profileId) }));
      }
      const links = parse(storage.getItem(LINKS_KEY));
      if (isObject(links?.links) && Object.values(links.links).includes(profileId)) {
        changes.set(LINKS_KEY, JSON.stringify({ ...links, links: without(links.links, (key) => links.links[key] === profileId) }));
      }
      const adopting = parse(storage.getItem(ADOPTING_KEY));
      if (isObject(adopting) && has(adopting, profileId)) changes.set(ADOPTING_KEY, JSON.stringify(without(adopting, (key) => key === profileId)));
      const sync = parse(storage.getItem(SYNC_KEY));
      if (isObject(sync?.users) && userIds.some((userId) => has(sync.users, userId))) {
        changes.set(SYNC_KEY, JSON.stringify({ ...sync, users: without(sync.users, (key) => userIds.includes(key)) }));
      }

      // 控え（バックアップ）。この子のものだけ。
      if (storage.getItem(ADOPT_BACKUP_PREFIX + profileId) !== null) changes.set(ADOPT_BACKUP_PREFIX + profileId, null);
      for (const key of keys) {
        if (!key.startsWith(BACKUP_PREFIX)) continue;
        const owner = key.slice(BACKUP_PREFIX.length);
        if (userIds.includes(owner) || parse(storage.getItem(key))?.profile?.profileId === profileId) changes.set(key, null);
      }
      return changes;
    }

    // まとめて書き換える。1つでも失敗したら、書き換えた分をすべて元に戻す。
    function apply(changes) {
      const before = new Map([...changes.keys()].map((key) => [key, storage.getItem(key)]));
      // MQ-154：書き込みに失敗したら記録し、同じ失敗をそのまま伝える。元に戻す処理の邪魔をしないよう、記録はメモリにだけ残す。
      const put = (key, value, operation = "deletePlayer") => {
        if (value === null) { storage.removeItem(key); return; }
        try {
          storage.setItem(key, value);
        } catch (error) {
          try { recorder?.recordSaveFailure?.({ operation, target: "playerDelete", key, value, error }); } catch (_) {}
          throw error;
        }
      };
      const touched = [];
      try {
        for (const [key, value] of changes) { touched.push(key); put(key, value); }
        for (const [key, value] of changes) if (storage.getItem(key) !== value) throw new Error("verify failed");
      } catch (cause) {
        let restored = true;
        for (const key of touched.reverse()) {
          if (storage.getItem(key) === before.get(key)) continue; // 書き換わっていないキーには触れない
          try { put(key, before.get(key), "deletePlayerRollback"); if (storage.getItem(key) !== before.get(key)) restored = false; } catch { restored = false; }
        }
        throw Object.assign(new Error("device delete failed"), { code: restored ? "device_failed" : "device_broken", cause });
      }
    }

    // クラウドの記録を消す。消せたら true。別の端末で遊んでいる・ログインしていない、などは理由を返す。
    async function removeFromCloud(userIds) {
      for (const userId of userIds) {
        try {
          await api("DELETE", `users/${userId}/save`);
        } catch (error) {
          if (error?.code === "moved") return "moved";
          if (SIGNED_OUT.includes(error?.code)) return "signed_out";
          if (error?.code === "user_suspended") return "suspended";
          if (error?.code === "user_not_found") return "other_account";
          return "offline";
        }
      }
      return null;
    }

    // 「この端末の記録だけ消す」を選んだとき、本当にクラウドを消せない状況のままかを確かめ直す。
    async function confirmDeviceOnly(userIds) {
      let account;
      try {
        ({ account } = await api("GET", "account"));
      } catch (error) {
        return SIGNED_OUT.includes(error?.code) ? null : "offline";
      }
      const users = Array.isArray(account?.users) ? account.users : [];
      return userIds.every((userId) => users.find((user) => user.id === userId)?.device === "other") ? null : "changed";
    }

    let running = false;
    /* 消す。typedName は、保護者が入力した名前。プレイヤーの名前と同じでなければ、何もしない。
       deviceOnly は、クラウドを消せないと分かった後で、保護者が「この端末の記録だけ消す」を選んだときだけ true。
       返り値の status：
         deleted … 消した（cloud が true なら、クラウドも消した）
         name_mismatch / not_found / paused / busy … 何もしていない
         moved / signed_out … クラウドを消せないので、何も消していない（保護者に選んでもらう）
         offline / suspended / other_account / changed / broken … 何も消していない
         device_failed … クラウドは消したが、端末の記録を消せず、元に戻した（もう一度消せる）
         device_broken … 端末の記録を元に戻しきれなかった */
    async function remove({ profileId, typedName, deviceOnly = false } = {}) {
      if (running) return { status: "busy" };
      running = true;
      try {
        let info;
        try { info = describe(profileId); } catch (error) { return { status: error.code === "broken" ? "broken" : "not_found" }; }
        if (!info) return { status: "not_found" };
        if (!sameName(typedName, info.displayName)) return { status: "name_mismatch" };
        if (info.paused) return { status: "paused" };
        const userIds = linkedUsers(profileId);
        let cloud = false;
        if (userIds.length) {
          if (typeof api !== "function") return { status: "offline" };
          const stopped = deviceOnly ? await confirmDeviceOnly(userIds) : await removeFromCloud(userIds);
          if (stopped) return { status: stopped };
          cloud = !deviceOnly;
        }
        // 通信している間に端末の記録が変わっていないかを確かめ直してから、一気に消す。
        const latest = describe(profileId);
        if (!latest || !sameName(typedName, latest.displayName) || latest.paused
          || JSON.stringify(linkedUsers(profileId)) !== JSON.stringify(userIds)) return { status: cloud ? "device_failed" : "changed", cloud };
        try {
          apply(plan(profileId, userIds));
        } catch (error) {
          return { status: error.code, cloud };
        }
        return { status: "deleted", cloud };
      } finally {
        running = false;
      }
    }

    return { listPlayers, describe, remove };
  }

  // ---- 画面 ----
  const TEXT = {
    name_mismatch: "入力した名前が、プレイヤーの名前とちがいます。",
    not_found: "このプレイヤーは、もうありません。",
    busy: "消している途中です。",
    paused: "QAモードで記録を差し替えている間は、消せません。QAモードをOFFにしてから、もう一度お試しください。",
    offline: "通信できなかったので、何も消していません。\nクラウドの記録も一緒に消すため、インターネットにつないでから、もう一度お試しください。",
    suspended: "このお子さまは、いま利用できません。何も消していません。お問い合わせください。",
    other_account: "このプレイヤーが登録されているアカウントを確認できませんでした。何も消していません。お問い合わせください。",
    changed: "確認している間に、状況が変わりました。何も消していません。もう一度、最初からお試しください。",
    broken: "この端末の記録を確認できませんでした。何も消していません。お問い合わせください。",
    device_failed: "クラウドの記録は消しましたが、この端末の記録を消せませんでした（端末の記録は元のままです）。\nもう一度「消す」を押してください。",
    device_broken: "この端末の記録を消している途中で失敗しました。アプリを閉じずに、お問い合わせください。"
  };
  const DEVICE_ONLY = {
    moved: "このプレイヤーは、いま別の端末で遊んでいます。\nクラウドの記録と、その端末の記録は消えません。\nこの端末に残っている記録だけを消しますか？",
    signed_out: "この端末はログインしていないため、クラウドに保存した記録は消せません。\nクラウドの記録も消すときは、「やめる」を押し、「おうちのアカウント」でログインしてからやり直してください。\nこの端末の記録だけを消しますか？"
  };

  function mount(root) {
    const { document } = root;
    async function api(method, path) {
      let response, data;
      try {
        response = await root.fetch(`/api/v1/${path}`, { method, cache: "no-store", credentials: "same-origin", signal: AbortSignal.timeout(15_000) });
        data = await response.json();
      } catch {
        throw Object.assign(new Error("offline"), { code: "offline" });
      }
      if (!response.ok) throw Object.assign(new Error("refused"), { code: data?.error });
      return data;
    }
    const start = () => {
      const anchor = document.getElementById("admin-panel-close"); // 開発者ツールの「もどる」のすぐ上に置く
      if (!anchor || document.getElementById("player-delete-open")) return;
      const deleter = createPlayerDelete({ storage: root.localStorage, api });
      const h = (tag, props = {}, ...children) => {
        const element = Object.assign(document.createElement(tag), props);
        element.append(...children);
        return element;
      };
      const open = h("button", { type: "button", id: "player-delete-open", className: "admin-reset-button", textContent: "プレイヤーを消す" });
      anchor.before(open);

      const select = h("select", { id: "player-delete-select" });
      const lead = h("p", { id: "player-delete-lead" });
      const list = h("ul", { id: "player-delete-list" });
      const warning = h("p", { id: "player-delete-warning" }, h("strong", { textContent: "消すと、もとに戻せません。" }));
      const label = h("label", { htmlFor: "player-delete-name" });
      const input = h("input", { id: "player-delete-name", autocomplete: "off", maxLength: 24, spellcheck: false });
      input.setAttribute("autocapitalize", "none");
      const error = h("p", { id: "player-delete-error", className: "profile-error" });
      error.setAttribute("role", "alert");
      const confirm = h("button", { type: "submit", id: "player-delete-confirm", textContent: "消す", disabled: true });
      const cancel = h("button", { type: "button", id: "player-delete-cancel", textContent: "やめる" });
      const selectRow = h("div", { id: "player-delete-select-row" }, h("label", { htmlFor: "player-delete-select", textContent: "消すプレイヤー" }), select);
      const entry = h("div", { id: "player-delete-entry" }, h("h2", { id: "player-delete-title", textContent: "プレイヤーを消す" }), selectRow, lead, list, warning, label, input, error,
        h("div", { className: "admin-confirm-actions" }, confirm, cancel));
      // 最後の確認。「消す」を続けて2回押しても消えないよう、同じ場所には「やめる」を置く。
      const finalTitle = h("h2", { id: "player-delete-final-title" });
      const finalLead = h("p", { id: "player-delete-final-lead" });
      const finalCancel = h("button", { type: "button", id: "player-delete-final-cancel", textContent: "やめる" });
      const finalConfirm = h("button", { type: "button", id: "player-delete-final-confirm" });
      const final = h("div", { id: "player-delete-final", hidden: true }, finalTitle, finalLead,
        h("p", { id: "player-delete-final-warning" }, h("strong", { textContent: "消すと、もとに戻せません。" })),
        h("div", { className: "admin-confirm-actions" }, finalCancel, finalConfirm));
      const card = h("form", { className: "profile-card admin-card player-delete-card", noValidate: true }, entry, final);
      const overlay = h("div", { className: "profile-overlay", id: "player-delete-overlay", hidden: true }, card);
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-labelledby", "player-delete-title");
      document.body.append(overlay);

      let target = null; // 画面に出しているプレイヤー
      let deviceOnly = false; // クラウドを消せないと分かり、「この端末の記録だけ」を確かめている間だけ true
      let busy = false;
      const matches = () => Boolean(target) && sameName(input.value, target.displayName);
      const refresh = () => { confirm.disabled = busy || !matches(); cancel.disabled = busy; select.disabled = busy; input.disabled = busy;
        finalConfirm.disabled = busy; finalCancel.disabled = busy; };
      function showFinal(visible) {
        final.hidden = !visible;
        entry.hidden = visible;
        overlay.setAttribute("aria-labelledby", visible ? "player-delete-final-title" : "player-delete-title");
      }
      function render() {
        showFinal(false);
        error.textContent = "";
        try { target = deleter.describe(select.value); } catch { target = null; error.textContent = TEXT.broken; }
        const name = target?.displayName ?? "";
        lead.textContent = deviceOnly ? DEVICE_ONLY[deviceOnly] : `「${name}」の記録を、すべて消します。`;
        const items = [
          "レベル・ポイント・集めたのりもの・リクエスト",
          "すべての学習モードの記録（算数・英語など）と設定",
          "この端末にある控え（バックアップ）"
        ];
        if (target?.linked && !deviceOnly) items.push("クラウド（おうちのアカウント）に保存した記録");
        list.replaceChildren(...items.map((text) => h("li", { textContent: text })));
        list.hidden = Boolean(deviceOnly);
        label.textContent = `確認のため、プレイヤーの名前「${name}」を入力してください`;
        confirm.textContent = deviceOnly ? "この端末の記録だけ消す" : "消す";
        refresh();
      }
      function show() {
        const players = deleter.listPlayers();
        const active = root.localStorage.getItem(ACTIVE_KEY);
        select.replaceChildren(...players.map((player) => h("option", { value: player.profileId, textContent: player.displayName })));
        if (players.some((player) => player.profileId === active)) select.value = active;
        selectRow.hidden = players.length < 2;
        deviceOnly = false;
        input.value = "";
        overlay.hidden = false;
        render();
        input.focus();
      }
      function close() {
        if (busy) return;
        overlay.hidden = true;
        input.value = "";
        target = null;
        open.focus();
      }
      open.addEventListener("click", show);
      cancel.addEventListener("click", close);
      finalCancel.addEventListener("click", close);
      overlay.addEventListener("click", (event) => { if (event.target === overlay) close(); });
      select.addEventListener("change", () => { deviceOnly = false; input.value = ""; render(); });
      input.addEventListener("input", () => { error.textContent = ""; refresh(); });
      // 1回目の「消す」では、何も消さずに最後の確認を出す。
      card.addEventListener("submit", (event) => {
        event.preventDefault();
        if (busy || entry.hidden || !matches()) return;
        finalTitle.textContent = `本当に「${target.displayName}」を消しますか？`;
        finalLead.textContent = deviceOnly ? "この端末にある記録が、すべて消えます。" : "これまでの学習の記録と、集めたのりものが、\nすべて消えます。";
        finalConfirm.textContent = "本当に消す";
        showFinal(true);
        finalCancel.focus();
      });
      finalConfirm.addEventListener("click", async () => {
        if (busy || final.hidden || !matches()) return;
        busy = true;
        finalConfirm.textContent = "消しています…";
        refresh();
        let result;
        try {
          result = await deleter.remove({ profileId: target.profileId, typedName: input.value, deviceOnly: Boolean(deviceOnly) });
        } catch {
          result = { status: "broken" };
        }
        if (result.status === "deleted") {
          finalLead.textContent = "消しました。";
          root.location.reload();
          return;
        }
        busy = false;
        if (has(DEVICE_ONLY, result.status)) { deviceOnly = result.status; render(); return; }
        if (result.status === "changed") deviceOnly = false;
        render();
        error.textContent = TEXT[result.status] ?? TEXT.offline;
      });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true }); else start();
  }

  return { createPlayerDelete, mount };
});
