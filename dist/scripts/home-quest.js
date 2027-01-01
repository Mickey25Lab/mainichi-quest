// MQ-71 おうちクエスト：決まりだけを計算する。保存は profile-storage.js、画面は home-quest-ui.js。
// 保存の形は docs/master/game/おうちクエスト.md。日付はすべて日本時間の "YYYY-MM-DD"。
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MQHomeQuest = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const LIMIT = 20;      // 有効なクエストの上限。停止中は数えない
  const TITLE_MAX = 20;
  const MEMO_MAX = 60;
  const TIMER_MAX = 180; // 分
  const ICONS = Object.freeze(["⭐", "🌅", "🌙", "🍚", "👕", "🪥", "🎒", "✏️", "🎹", "📖", "📝", "🔢", "🔤", "🧸", "🧹", "🛁", "⚽", "🐶", "🌱", "💪"]);
  const TEMPLATES = Object.freeze([
    ["🌅", "あさ じぶんで おきる"], ["🍚", "あさごはんを たべる", "", 15], ["👕", "きがえる"], ["🪥", "はみがき"],
    ["✏️", "くもん"], ["🎹", "ピアノの れんしゅう"], ["📖", "ほんを よむ"], ["📝", "しゅくだい"],
    ["🔢", "九九の れんしゅう"], ["🔤", "えいごの れんしゅう"], ["🧸", "おかたづけ"], ["🧹", "おてつだい"],
    ["🎒", "あしたの じゅんび"], ["🌙", "きめた じかんに ねる"]
  ].map(([icon, title, memo = "", timer = null]) => Object.freeze({ icon, title, memo, timer })));

  const copy = (value) => JSON.parse(JSON.stringify(value));
  const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
  const isDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z"));
  function addDays(date, days) {
    const day = new Date(date + "T00:00:00Z");
    day.setUTCDate(day.getUTCDate() + days);
    return day.toISOString().slice(0, 10);
  }
  const previousDate = (date) => addDays(date, -1);

  // 記録がない子・前の版の保存は「クエストなし」と読む。知らない項目は残す。
  function normalize(value) {
    const state = isObject(value) ? copy(value) : {};
    state.approval = state.approval !== false;
    state.quests = Array.isArray(state.quests) ? state.quests.filter((quest) => isObject(quest) && typeof quest.id === "string" && quest.id) : [];
    state.days = isObject(state.days) ? state.days : {};
    return state;
  }

  function repeatsOn(repeat, date) {
    const day = new Date(date + "T00:00:00Z");
    if (repeat?.type === "weekly") return Array.isArray(repeat.days) && repeat.days.includes(day.getUTCDay());
    if (repeat?.type === "monthly") {
      const last = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate();
      // 31日などがない月は、その月の末日にする。
      return day.getUTCDate() === (repeat.day === "last" ? last : Math.min(repeat.day, last));
    }
    return true;
  }
  const isDue = (quest, date) => !quest.deleted && quest.enabled !== false && quest.startDate <= date && repeatsOn(quest.repeat, date);
  const activeCount = (state) => state.quests.filter((quest) => !quest.deleted && quest.enabled !== false).length;
  const listQuests = (value) => normalize(value).quests.filter((quest) => !quest.deleted);

  // その日のクエスト。今日は今の登録から、過ぎた日はその日の控え（due）から作る。
  // 記録があるものは、あとで停止・削除しても出す（がんばった分を消さないため）。
  function view(value, date, today) {
    const state = normalize(value), day = state.days[date] ?? {}, records = isObject(day.records) ? day.records : {};
    const due = date !== today && Array.isArray(day.due) ? new Set(day.due) : null;
    return state.quests.filter((quest) => records[quest.id] || (due ? due.has(quest.id) : isDue(quest, date))).map((quest) => {
      const record = records[quest.id] ?? null;
      return { id: quest.id, icon: quest.icon || ICONS[0], title: record?.title ?? quest.title, memo: quest.memo || "", timer: quest.timer ?? null, status: record?.status ?? "open", record };
    });
  }
  const allDone = (value, date, today) => view(value, date, today).every((item) => item.status !== "open");

  // 過ぎた日の一覧が、あとの編集で変わらないように控える。
  function keepDue(state, date, today) {
    const due = view(state, date, today).map((item) => item.id);
    if (!due.length && !state.days[date]) return;
    state.days[date] = { ...state.days[date], due };
  }

  // 子どもの「できた！」。changed は、記録が変わったか。
  function report(value, id, today, now) {
    const state = normalize(value), item = view(state, today, today).find((entry) => entry.id === id);
    if (!item || item.status !== "open") return { state, changed: false };
    const record = { title: item.title, reportedAt: now, approval: state.approval, status: "reported" };
    if (!state.approval) Object.assign(record, { status: "cleared", clearedAt: now, by: "self" });
    putRecord(state, today, id, record, today);
    return { state, changed: true };
  }
  function putRecord(state, date, id, record, today) {
    const records = { ...state.days[date]?.records };
    if (record) records[id] = record; else delete records[id];
    state.days[date] = { ...state.days[date], records };
    keepDue(state, date, today);
  }

  // 保護者の操作。今日と昨日だけ。できない操作は、その1件だけ飛ばす。
  //   clear … クリア（報告がなくてもよい。取り消せない）  exclude … 対象外  include … 対象外の取り消し  sendBack … 差し戻し
  function decide(value, { date, ids, action, today, now }) {
    const state = normalize(value);
    let count = 0;
    if (date !== today && date !== previousDate(today)) return { state, count };
    for (const id of new Set(ids)) {
      const item = view(state, date, today).find((entry) => entry.id === id);
      if (!item) continue;
      const { status, record } = item;
      let next;
      if (action === "clear" && (status === "open" || status === "reported")) {
        next = { ...record, title: item.title, status: "cleared", clearedAt: now, by: "parent" };
      } else if (action === "exclude" && (status === "open" || status === "reported")) next = { ...record, title: item.title, status: "excluded", excludedAt: now };
      else if (action === "include" && status === "excluded") {
        const { excludedAt: _, ...before } = record;
        next = before.reportedAt ? { ...before, status: "reported" } : null;
      } else if (action === "sendBack" && status === "reported") next = null;
      else continue;
      putRecord(state, date, id, next, today);
      count += 1;
    }
    return { state, count };
  }

  // 登録の内容を確かめて整える。直してほしい所があれば error に文を入れる。
  function checkQuest(input, today) {
    const title = String(input.title ?? "").trim(), memo = String(input.memo ?? "").trim();
    const fail = (error) => ({ error });
    if (!title) return fail("クエストの名前を入れてください。");
    if ([...title].length > TITLE_MAX) return fail(`名前は${TITLE_MAX}文字までにしてください。`);
    if ([...memo].length > MEMO_MAX) return fail(`メモは${MEMO_MAX}文字までにしてください。`);
    const type = input.repeat?.type;
    let repeat = { type: "daily" };
    if (type === "weekly") {
      const days = [...new Set(input.repeat.days)].filter((day) => Number.isInteger(day) && day >= 0 && day <= 6).sort();
      if (!days.length) return fail("曜日を1つ以上選んでください。");
      repeat = { type, days };
    } else if (type === "monthly") {
      const day = input.repeat.day;
      if (day !== "last" && !(Number.isInteger(day) && day >= 1 && day <= 31)) return fail("日にちを選んでください。");
      repeat = { type, day };
    }
    const startDate = input.startDate || today;
    if (!isDate(startDate)) return fail("開始日を選んでください。");
    const timer = input.timer === null || input.timer === undefined || input.timer === "" ? null : Number(input.timer);
    if (timer !== null && !(Number.isInteger(timer) && timer >= 1 && timer <= TIMER_MAX)) return fail(`タイマーは1〜${TIMER_MAX}分で入れてください。`);
    return { quest: { icon: ICONS.includes(input.icon) ? input.icon : ICONS[0], title, memo, repeat, startDate, timer } };
  }
  // 登録を変える前に昨日の一覧を、変えた後に今日の一覧を控える。
  function edit(value, today, change) {
    const state = normalize(value), yesterday = previousDate(today);
    if (!Array.isArray(state.days[yesterday]?.due)) keepDue(state, yesterday, today);
    const error = change(state);
    if (error) return { state: normalize(value), error };
    if (state.days[today]) keepDue(state, today, today);
    return { state };
  }
  const full = `使えるクエストは${LIMIT}件までです。ほかのクエストを停止してから、もう一度お試しください。`;
  function saveQuest(value, input, today, newId) {
    const { quest, error } = checkQuest(input, today);
    if (error) return { state: normalize(value), error };
    return edit(value, today, (state) => {
      const current = state.quests.find((item) => item.id === input.id && !item.deleted);
      if (input.id && !current) return "このクエストは、もうありません。";
      if (current) { Object.assign(current, quest); return null; }
      if (activeCount(state) >= LIMIT) return full;
      state.quests.push({ id: newId, ...quest, enabled: true });
      return null;
    });
  }
  function setEnabled(value, id, enabled, today) {
    return edit(value, today, (state) => {
      const quest = state.quests.find((item) => item.id === id && !item.deleted);
      if (!quest) return "このクエストは、もうありません。";
      if (enabled && quest.enabled === false && activeCount(state) >= LIMIT) return full;
      quest.enabled = enabled;
      return null;
    });
  }
  // 過去の記録を読めるように、消した印だけを付けて残す。
  const removeQuest = (value, id, today) => edit(value, today, (state) => {
    const quest = state.quests.find((item) => item.id === id);
    if (quest) quest.deleted = true;
    return null;
  });
  const moveQuest = (value, id, step, today) => edit(value, today, (state) => {
    const shown = state.quests.filter((item) => !item.deleted), from = shown.findIndex((item) => item.id === id), other = shown[from + step];
    if (from < 0 || !other) return null;
    const a = state.quests.indexOf(shown[from]), b = state.quests.indexOf(other);
    [state.quests[a], state.quests[b]] = [state.quests[b], state.quests[a]];
    return null;
  });
  // 次の「できた！」から効く。済んだ記録は変えない。
  const setApproval = (value, approval) => ({ state: { ...normalize(value), approval: approval === true } });

  // 虹のクリスタル。学習のボーナスを受け取った日に、おうちクエストも全部「報告ずみ・クリア・対象外」なら光る。
  // まだのときは、その時のクリスタルを控え（lab）、全部そろった時に光らせる。rules は fusion-lab.js。
  function claim(value, lab, date, rules) {
    const state = normalize(value);
    if (!state.quests.length || allDone(state, date, date)) return { state: null, light: rules.light(lab, date) };
    if (!rules.light(lab, date)) return { state: null, light: null };
    keepDue(state, date, date);
    state.days[date].lab = rules.normalize(lab);
    return { state, light: null };
  }
  // 翌日に昨日の分がそろったときは、今日の光も数え直す。親の確認が遅れても、連続が切れないようにするため。
  function settle(value, lab, date, today, rules) {
    const state = normalize(value), before = state.days[date]?.lab, now = rules.normalize(lab);
    if (!before || !allDone(state, date, today)) return { state, lab: null, light: null };
    delete state.days[date].lab;
    const light = rules.light(before, date);
    if (!light) return { state, lab: null, light: null };
    let next = light.state;
    if (date !== today) {
      if (state.days[today]?.lab) state.days[today].lab = next;
      else if (now.lastLightDate === today) next = rules.light(next, today)?.state ?? next;
    }
    return next.lights >= now.lights ? { state, lab: next, light: { from: light.from, to: light.to } } : { state, lab: null, light: null };
  }

  return { LIMIT, TITLE_MAX, MEMO_MAX, TIMER_MAX, ICONS, TEMPLATES, previousDate, normalize, listQuests, activeCount, repeatsOn, view, allDone, report, decide, saveQuest, setEnabled, removeQuest, moveQuest, setApproval, claim, settle };
});
