// MQ-71 おうちクエスト：子どもの一覧（モード選択の下）と、保護者の画面（確認・登録）。決まりは home-quest.js。
(function () {
  "use strict";
  const rules = window.MQHomeQuest, WEEK = ["日", "月", "火", "水", "木", "金", "土"];
  // 文字はすべて textContent で入れる（登録された名前を HTML として読まないため）。
  function h(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
      if (name === "on") for (const [type, run] of Object.entries(value)) node.addEventListener(type, run);
      else if (name in node && name !== "list") node[name] = value;
      else node.setAttribute(name, value);
    }
    if (tag === "button") node.type = props.type || "button";
    node.append(...children.flat(2).filter((child) => child !== null && child !== undefined));
    return node;
  }
  const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const dayLabel = (date) => `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日（${WEEK[new Date(date + "T00:00:00Z").getUTCDay()]}）`;
  const timeLabel = (at) => new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", hour: "numeric", minute: "2-digit" }).format(at);
  function repeatLabel({ repeat }) {
    if (repeat.type === "weekly") return repeat.days.join() === "1,2,3,4,5" ? "平日" : "毎週 " + repeat.days.map((day) => WEEK[day]).join("・");
    if (repeat.type === "monthly") return repeat.day === "last" ? "毎月 末日" : `毎月 ${repeat.day}日`;
    return "毎日";
  }

  function create({ store, today, audioContext, playDone, isQa, isShown, openPin, refresh, showLight }) {
    const fusionRules = window.MQFusionLab;
    const list = document.getElementById("mode-select-list");
    const area = h("section", { className: "home-quest-area", hidden: true, "aria-label": "おうちクエスト" });
    list.append(area);
    let opened = false, drawn = "", failed = null, busy = false;

    // 1回の保存で、記録とクリスタルをまとめて変える。
    function change(profileId, dates, run) {
      return store.updateHomeQuests(profileId, (saved, lab) => {
        const result = run(saved);
        let light = null, nextLab = lab;
        for (const date of dates) { // 昨日、今日の順
          const settled = rules.settle(result.state, nextLab, date, today(), fusionRules);
          result.state = settled.state;
          if (settled.lab) { nextLab = settled.lab; light = light ? { from: light.from, to: settled.light.to } : settled.light; }
        }
        return { ...result, light, fusionLab: nextLab === lab ? null : nextLab };
      });
    }

    // ---- タイマー。おうえんの道具で、時間切れでも失敗にせず、終わっても自動でクリアにしない ----
    const timers = new Map(); // この画面を開いている間だけ覚える
    const timerKey = (id) => [store.getActiveProfileId(), today(), id].join("|");
    const secondsLeft = (timer) => timer.endsAt ? Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000)) : timer.left;
    function timerOf(item) {
      const key = timerKey(item.id);
      if (!timers.has(key) || timers.get(key).minutes !== item.timer) timers.set(key, { minutes: item.timer, left: item.timer * 60, endsAt: null, rang: false });
      return timers.get(key);
    }
    function ring() {
      try {
        const context = audioContext();
        if (context.state !== "running") return;
        [0, .22, .44, .9, 1.12, 1.34].forEach((at, index) => {
          const tone = context.createOscillator(), gain = context.createGain(), start = context.currentTime + at;
          tone.frequency.value = index % 3 === 2 ? 1175 : 880;
          gain.gain.setValueAtTime(0, start);
          gain.gain.linearRampToValueAtTime(.16, start + .02);
          gain.gain.exponentialRampToValueAtTime(.001, start + .4);
          tone.connect(gain).connect(context.mqOutput || context.destination);
          tone.start(start);
          tone.stop(start + .42);
        });
      } catch (_) { /* 音が出せなくても、画面の文字で伝わる */ }
    }
    function timerRow(item) {
      const timer = timerOf(item);
      const face = h("strong", { className: "home-quest-clock" }), play = h("button", { className: "home-quest-timer-button" });
      const draw = () => {
        const left = secondsLeft(timer);
        face.textContent = left ? clock(left) : "じかんだよ！";
        play.textContent = timer.endsAt ? "とめる" : left === timer.minutes * 60 ? "スタート" : "つづける";
        play.hidden = !left;
        row.classList.toggle("is-running", Boolean(timer.endsAt));
        row.classList.toggle("is-over", !left);
      };
      play.addEventListener("click", () => {
        audioContext().resume?.();
        if (timer.endsAt) { timer.left = secondsLeft(timer); timer.endsAt = null; } else timer.endsAt = Date.now() + timer.left * 1000;
        draw();
      });
      const reset = h("button", { className: "home-quest-timer-button is-reset", textContent: "もどす", on: { click() { Object.assign(timer, { left: timer.minutes * 60, endsAt: null, rang: false }); draw(); } } });
      const row = h("div", { className: "home-quest-timer" }, h("span", { textContent: "⏱", "aria-hidden": "true" }), face, play, reset);
      row.drawTimer = draw;
      draw();
      return row;
    }
    window.setInterval(() => {
      for (const timer of timers.values()) {
        if (!timer.endsAt || secondsLeft(timer)) continue;
        Object.assign(timer, { left: 0, endsAt: null });
        if (!timer.rang) { timer.rang = true; if (!document.hidden) ring(); }
      }
      if (!isShown() || area.hidden) return;
      if (drawn !== today()) { refresh(); return; } // 日付が変わった
      area.querySelectorAll(".home-quest-timer").forEach((row) => row.drawTimer());
    }, 500);

    // ---- 子どもの一覧 ----
    const words = { reported: "かくにんまち", cleared: "クリア！", excluded: "きょうは\nおやすみ" };
    function card(item) {
      const done = item.status === "open"
        ? h("button", { className: "home-quest-done", textContent: "できた！", "aria-label": item.title + "　できた！", on: { click: () => reportDone(item.id) } })
        : h("span", { className: "home-quest-state", textContent: words[item.status] });
      return h("article", { className: `home-quest-card is-${item.status}`, "data-home-quest": item.id },
        h("span", { className: "home-quest-icon", textContent: item.icon, "aria-hidden": "true" }),
        h("div", { className: "home-quest-text" }, h("b", { textContent: item.title }), item.memo ? h("small", { textContent: item.memo }) : null,
          failed === item.id ? h("small", { className: "home-quest-failed", role: "alert", textContent: "ほぞん できなかったよ。もういちど おしてね" }) : null),
        done, item.timer && item.status === "open" ? timerRow(item) : null);
    }
    function reportDone(id) {
      if (busy) return;
      const profileId = store.getActiveProfileId(), date = today();
      if (drawn !== date) { refresh(); return; } // 日付が変わる前の一覧だった。今日の一覧を出し直す
      busy = true;
      failed = null;
      try {
        const result = change(profileId, [date], (saved) => rules.report(saved, id, date, Date.now()));
        if (result.changed) playDone();
        if (rules.allDone(result.state, date, date)) opened = false;
        refresh();
        if (result.light) void showLight(result.light);
      } catch (error) {
        console.error("Home quest could not be saved", error);
        failed = id;
        refresh();
      } finally { busy = false; }
    }
    function render({ bannerShown }) {
      const date = today(), saved = isQa() ? null : store.getHomeQuests();
      const items = rules.view(saved, date, date), open = items.filter((item) => item.status === "open").length;
      if (!items.length) opened = false;
      drawn = date;
      area.hidden = !items.length;
      const waiting = Boolean(saved?.days?.[date]?.lab);
      area.replaceChildren(
        h("header", { className: "home-quest-header" }, h("h2", {}, "🏠 おうちクエスト"),
          h("span", { className: "home-quest-count", textContent: open ? `あと${open}こ` : "ぜんぶ できた！" }),
          h("button", { className: "home-quest-parent-button", textContent: "おうちの人の かくにん", on: { click: () => openPin(() => openParent({ tab: "check" })) } })),
        waiting ? h("p", { className: "home-quest-hint", textContent: "🌈 ぜんぶ できると、虹の クリスタルが ひかるよ！" }) : "",
        ...items.map(card),
        bannerShown && opened ? h("button", { className: "home-quest-back", textContent: "ミッションの がめんに もどる", on: { click() { opened = false; refresh(); } } }) : "");
      return { total: items.length, open };
    }

    // ---- 保護者の画面 ----
    let parent = null; // { profileId, tab, date/ids の選択, form, message, confirm }
    const body = h("div", { className: "home-quest-parent-body" });
    const card$ = h("section", { className: "profile-card parent-settings-card home-quest-parent" }, body);
    const overlay = h("div", { className: "profile-overlay parent-settings-overlay", id: "home-quest-parent-overlay", role: "dialog", "aria-modal": "true", "aria-label": "おうちクエストの登録と確認", hidden: true }, card$);
    document.body.append(overlay);
    overlay.addEventListener("click", (event) => { if (event.target === overlay && !parent?.form) closeParent(); });
    function openParent({ profileId = store.getActiveProfileId(), tab }) {
      parent = { profileId, tab, picked: null, form: null, message: "", confirm: null };
      overlay.hidden = false;
      drawParent();
      card$.scrollTop = 0;
      body.querySelector(".parent-settings-close").focus();
    }
    function closeParent() {
      overlay.hidden = true;
      parent = null;
      body.replaceChildren();
      refresh();
    }
    const go = (values, top = false) => { Object.assign(parent, { message: "", confirm: null }, values); drawParent(); if (top) card$.scrollTop = 0; };
    // 保存する操作は、すべてここを通す。失敗したら画面を変えずに伝える。
    function save(run, after = () => ({})) {
      try {
        const date = today(), result = change(parent.profileId, [rules.previousDate(date), date], run);
        if (result.error) { go({ message: result.error }); return; }
        go({ message: "", ...after(result) });
      } catch (error) {
        console.error("Home quest settings could not be saved", error);
        go({ message: "保存できませんでした。もう一度お試しください。" });
      }
    }
    const tabButton = (label, selected, click, className = "") => h("button", { className: `${className}${selected ? " selected" : ""}`, textContent: label, "aria-pressed": String(selected), on: { click } });
    function drawParent() {
      const saved = store.getHomeQuests(parent.profileId);
      const head = h("header", { className: "parent-settings-header" },
        h("div", {}, h("p", { className: "parent-settings-eyebrow", textContent: "おうちの人へ" }), h("h2", { textContent: "おうちクエスト" })),
        h("button", { className: "parent-settings-close", textContent: "×", "aria-label": "閉じる", on: { click: closeParent } }));
      const message = parent.message ? h("p", { className: "profile-error home-quest-message", role: "alert", textContent: parent.message }) : null;
      if (parent.form) { body.replaceChildren(head, ...form(), ...(message ? [message] : [])); return; }
      const players = h("div", { className: "parent-profile-section" }, h("span", { className: "parent-settings-label", textContent: "プレイヤー" }),
        h("div", { className: "parent-profile-tabs" }, store.listProfiles().map((profile) => tabButton(profile.displayName, profile.profileId === parent.profileId, () => go({ profileId: profile.profileId, picked: null })))));
      const tabs = h("div", { className: "home-quest-tabs" },
        tabButton("確認する", parent.tab === "check", () => go({ tab: "check", picked: null })), tabButton("登録する", parent.tab === "quests", () => go({ tab: "quests" })));
      body.replaceChildren(head, players, tabs, ...(message ? [message] : []), ...(parent.tab === "check" ? check(saved) : quests(saved)));
    }

    // 確認：今日と昨日。はじめは、報告がきているものを選んでおく。
    const parentWords = { open: "まだ", reported: "報告あり", cleared: "クリア", excluded: "対象外" };
    const actions = {
      clear: { label: "クリアにする", from: ["open", "reported"], text: (n) => `${n}件をクリアにします。クリアは、あとから取り消せません。` },
      exclude: { label: "対象外にする", from: ["open", "reported"], text: (n) => `${n}件を「きょうは おやすみ」にします。あとから取り消せます。` },
      sendBack: { label: "差し戻す", from: ["reported"], text: (n) => `${n}件の報告を取り消し、もう一度「できた！」を押せるようにします。` }
    };
    function check(saved) {
      const date = today(), yesterday = rules.previousDate(date);
      const days = [[date, "今日"], [yesterday, "昨日"]].map(([day, label]) => ({ day, label, items: rules.view(saved, day, date) }));
      const all = days.flatMap(({ day, items }) => items.map((item) => ({ ...item, day, key: day + "|" + item.id })));
      parent.picked ??= new Set(all.filter((item) => item.status === "reported").map((item) => item.key));
      if (!all.length) return [h("p", { className: "home-quest-empty", textContent: "今日と昨日のクエストはありません。「登録する」から追加できます。" })];
      const picked = all.filter((item) => parent.picked.has(item.key) && ["open", "reported"].includes(item.status));
      const act = (action, items) => save((state) => {
        let next = state;
        for (const day of [yesterday, date]) {
          next = rules.decide(next, { date: day, ids: items.filter((item) => item.day === day).map((item) => item.id), action, today: today(), now: Date.now() }).state;
        }
        return { state: next };
      }, () => ({ picked: null }));
      const row = (item) => {
        const choosable = ["open", "reported"].includes(item.status);
        const box = h("input", { type: "checkbox", checked: choosable && parent.picked.has(item.key), disabled: !choosable, on: { change() { if (box.checked) parent.picked.add(item.key); else parent.picked.delete(item.key); go({}); } } });
        const note = item.record?.reportedAt ? `${timeLabel(item.record.reportedAt)} に報告` : item.status === "cleared" ? "おうちの人がクリアにしました" : "";
        return h("div", { className: `home-quest-check-row is-${item.status}` },
          h("label", {}, box, h("span", { className: "home-quest-icon", textContent: item.icon, "aria-hidden": "true" }), h("span", { className: "home-quest-text" }, h("b", { textContent: item.title }), note ? h("small", { textContent: note }) : null)),
          item.status === "excluded" ? h("button", { className: "home-quest-small", textContent: "対象外を取り消す", on: { click: () => act("include", [item]) } }) : h("span", { className: "home-quest-chip", textContent: parentWords[item.status] }));
      };
      const sections = days.filter(({ items }) => items.length).map(({ day, label }) => h("div", { className: "home-quest-box" },
        h("h3", { textContent: `${label}　${dayLabel(day)}` }), all.filter((item) => item.day === day).map(row)));
      const footer = h("div", { className: "home-quest-footer" });
      if (parent.confirm) {
        const { action, items } = parent.confirm;
        footer.append(h("p", { textContent: actions[action].text(items.length) }), h("div", {},
          h("button", { className: "parent-settings-cancel", textContent: "やめる", on: { click: () => go({}) } }),
          h("button", { className: "parent-settings-save", textContent: "確定する", on: { click: () => act(action, items) } })));
      } else {
        footer.append(h("p", { textContent: picked.length ? `${picked.length}件を選んでいます` : "クエストを選んでください" }), h("div", {}, Object.entries(actions).map(([action, { label, from }]) => {
          const items = picked.filter((item) => from.includes(item.status));
          return h("button", { className: action === "clear" ? "parent-settings-save" : "parent-settings-cancel", textContent: label, disabled: !items.length, on: { click: () => go({ confirm: { action, items } }) } });
        })));
      }
      return [...sections, footer];
    }

    // 登録
    function quests(saved) {
      const state = rules.normalize(saved), items = rules.listQuests(saved), count = rules.activeCount(state), full = count >= rules.LIMIT;
      const approval = h("div", { className: "home-quest-box home-quest-approval" }, h("div", {}, h("b", { textContent: "おうちの人の確認" }),
        h("small", { textContent: state.approval ? "「できた！」のあと、おうちの人が確認するとクリアになります。" : "「できた！」を押すと、すぐにクリアになります。" })),
      h("button", { className: "admin-qa-toggle", role: "switch", "aria-label": "おうちの人の確認", "aria-checked": String(state.approval), on: { click: () => save((value) => rules.setApproval(value, !state.approval)) } }, h("span", { textContent: state.approval ? "あり" : "なし" })));
      const add = h("div", { className: "home-quest-add" },
        h("button", { className: "parent-settings-save", textContent: "＋ 新しく作る", disabled: full, on: { click: () => go({ form: blank() }, true) } }),
        h("button", { className: "parent-settings-cancel", textContent: "見本から選ぶ", disabled: full, on: { click: () => go({ form: { templates: true } }, true) } }));
      const rows = items.map((quest, index) => h("div", { className: `home-quest-row${quest.enabled === false ? " is-off" : ""}` },
        h("div", { className: "home-quest-order" },
          h("button", { textContent: "▲", "aria-label": quest.title + "を上へ", disabled: !index, on: { click: () => save((value) => rules.moveQuest(value, quest.id, -1, today())) } }),
          h("button", { textContent: "▼", "aria-label": quest.title + "を下へ", disabled: index === items.length - 1, on: { click: () => save((value) => rules.moveQuest(value, quest.id, 1, today())) } })),
        h("span", { className: "home-quest-icon", textContent: quest.icon, "aria-hidden": "true" }),
        h("div", { className: "home-quest-text" }, h("b", { textContent: quest.title }),
          h("small", { textContent: [repeatLabel(quest), quest.timer ? `タイマー${quest.timer}分` : "", quest.startDate > today() ? `${dayLabel(quest.startDate)}から` : ""].filter(Boolean).join("　") })),
        h("button", { className: "home-quest-small", textContent: "編集", "aria-label": quest.title + "を編集", on: { click: () => go({ form: { ...JSON.parse(JSON.stringify(quest)) } }, true) } }),
        h("button", { className: "home-quest-small is-toggle", textContent: quest.enabled === false ? "停止中" : "使用中", role: "switch", "aria-checked": String(quest.enabled !== false), "aria-label": quest.title + "を使う", on: { click: () => save((value) => rules.setEnabled(value, quest.id, quest.enabled === false, today())) } })));
      return [approval, add, h("div", { className: "home-quest-box" }, h("h3", { textContent: `登録したクエスト　${count}／${rules.LIMIT}` }), rows.length ? rows : h("p", { className: "home-quest-empty", textContent: "まだありません。見本から選ぶと、かんたんに始められます。" }))];
    }
    const blank = (values = {}) => ({ icon: rules.ICONS[0], title: "", memo: "", timer: null, repeat: { type: "daily" }, startDate: today(), ...values });
    function form() {
      const draft = parent.form;
      const back = h("button", { className: "parent-settings-cancel", textContent: "もどる", on: { click: () => go({ form: null }, true) } });
      if (draft.templates) return [h("h3", { textContent: "見本から選ぶ" }), h("p", { className: "home-quest-lead", textContent: "選んだあとで、名前やメモを変えられます。" }),
        h("div", { className: "home-quest-templates" }, rules.TEMPLATES.map((item) => h("button", { on: { click: () => go({ form: blank(item) }, true) } }, h("span", { textContent: item.icon, "aria-hidden": "true" }), item.title))),
        h("div", { className: "parent-settings-actions" }, back)];
      const choice = (label, selected, pick) => tabButton(label, selected, () => { pick(); go({}); }, "home-quest-choice");
      const field = (label, ...nodes) => h("div", { className: "home-quest-field" }, h("span", { className: "parent-settings-label", textContent: label }), h("div", {}, nodes));
      const pair = (...nodes) => h("div", { className: "home-quest-pair" }, nodes); // 横に並べ、iPadの横向きでは1画面に収める
      const input = (name, props) => h("input", { value: draft[name] ?? "", ...props, on: { input(event) { draft[name] = event.target.value; } } });
      const { repeat } = draft, setDays = (days) => { repeat.days = days; };
      const fields = [
        h("h3", { textContent: draft.id ? "クエストを編集" : "新しいクエスト" }),
        pair(field("名前", input("title", { type: "text", maxLength: rules.TITLE_MAX, "aria-label": "名前", placeholder: "例：ピアノの れんしゅう" })),
          field("メモ（なくてもよい）", input("memo", { type: "text", maxLength: rules.MEMO_MAX, "aria-label": "メモ", placeholder: "例：算数2枚、国語3枚" }))),
        field("マーク", h("div", { className: "home-quest-icons" }, rules.ICONS.map((icon) => choice(icon, draft.icon === icon, () => { draft.icon = icon; })))),
        pair(field("くり返し",
          choice("毎日", repeat.type === "daily", () => { draft.repeat = { type: "daily" }; }),
          choice("毎週", repeat.type === "weekly", () => { draft.repeat = { type: "weekly", days: [1, 2, 3, 4, 5] }; }),
          choice("毎月", repeat.type === "monthly", () => { draft.repeat = { type: "monthly", day: 1 }; })),
          field("始める日", input("startDate", { type: "date", "aria-label": "始める日" })))
      ];
      if (repeat.type === "weekly") fields.push(field("曜日", WEEK.map((label, day) => choice(label, repeat.days.includes(day), () => setDays(repeat.days.includes(day) ? repeat.days.filter((item) => item !== day) : [...repeat.days, day].sort())))));
      if (repeat.type === "monthly") {
        const select = h("select", { "aria-label": "日にち", on: { change() { repeat.day = select.value === "last" ? "last" : Number(select.value); } } },
          Array.from({ length: 31 }, (_, index) => h("option", { value: String(index + 1), textContent: `${index + 1}日` })), h("option", { value: "last", textContent: "末日" }));
        select.value = String(repeat.day);
        fields.push(field("日にち", select, h("small", { textContent: "その日がない月は、末日になります。" })));
      }
      fields.push(field("タイマー", ...[null, 5, 10, 15, 20, 30, 60].map((minutes) => choice(minutes ? `${minutes}分` : "なし", draft.timer === minutes, () => { draft.timer = minutes; }))));
      if (draft.id) fields.push(parent.confirm === "delete"
        ? h("div", { className: "home-quest-delete" }, h("p", { textContent: "このクエストを消しますか？　これまでの記録は残ります。" }), h("button", { className: "home-quest-small", textContent: "やめる", on: { click: () => go({}) } }), h("button", { className: "home-quest-small is-danger", textContent: "消す", on: { click: () => save((value) => rules.removeQuest(value, draft.id, today()), () => ({ form: null })) } }))
        : h("button", { className: "home-quest-small is-danger", textContent: "このクエストを消す", on: { click: () => go({ confirm: "delete" }) } }));
      // 保存は、長い入力欄の途中でも見えるように下へ固定する
      fields.push(h("div", { className: "home-quest-footer is-form" }, h("div", {}, back, h("button", { className: "parent-settings-save", textContent: "保存する", on: { click: submit } }))));
      return fields;
    }
    function submit() {
      save((value) => rules.saveQuest(value, parent.form, today(), "q" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)), () => ({ form: null }));
    }

    return { render, openParent, listOpen: () => opened, openList() { opened = true; list.scrollTop = 0; window.requestAnimationFrame(() => area.scrollIntoView({ block: "start" })); }, closeList() { opened = false; } };
  }
  window.MQHomeQuestUi = { create };
})();
