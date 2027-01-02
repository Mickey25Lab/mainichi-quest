// MQ-71 おうちクエスト：決まりだけを計算する。保存は profile-storage.js、画面は home-quest-ui.js。
// 保存の形は docs/master/game/おうちクエスト.md。日付はすべて日本時間の "YYYY-MM-DD"。
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MQHomeQuest = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const LIMIT = 20;      // 有効なクエストの上限。停止中は数えない
  // 朝のごほうび（Kimi決定、2027-01-02）：できた割合で最大20、全部できたらコンプリートボーナス10。1つあたりは合わせて10まで。
  const SHARE_REWARD = 20, COMPLETE_BONUS = 10, QUEST_REWARD = 10;
  const TITLE_MAX = 20;
  const MEMO_MAX = 60;
  const ICONS = Object.freeze(["⭐", "🌅", "🌙", "🍚", "👕", "🪥", "🎒", "✏️", "🎹", "📖", "📝", "🔢", "🔤", "🧸", "🧹", "🛁", "⚽", "🐶", "🌱", "💪"]);
  // 見本。時刻や長さを決めるものは動詞で、ほかは名前だけにする（Kimi決定、2027-01-02）。
  const TEMPLATES = Object.freeze([
    ["🌅", "あさ7じまでに おきる"], ["🍚", "あさごはんを 15ふんで たべる"], ["🪥", "はみがき"], ["📝", "プリント"], ["🎹", "ピアノの れんしゅう"],
    ["👕", "きがえ"], ["📖", "どくしょ"], ["✏️", "しゅくだい"], ["🔢", "九九の れんしゅう"], ["🔤", "えいごの れんしゅう"],
    ["🧸", "おかたづけ"], ["🧹", "おてつだい"], ["🎒", "あしたの じゅんび"], ["🌙", "よる9じまでに ねる"]
  ].map(([icon, title]) => Object.freeze({ icon, title, memo: "" })));
  // まだ何も決めていない子には、見本の先頭の5つを登録ずみにしておく。使うかどうか（on）は、はじめはオフ。
  const defaultQuests = () => TEMPLATES.slice(0, 5).map((item, index) => ({ id: "d" + (index + 1), ...item, repeat: { type: "daily" }, startDate: "", enabled: true }));

  const copy = (value) => JSON.parse(JSON.stringify(value));
  const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
  const isDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z"));
  function addDays(date, days) {
    const day = new Date(date + "T00:00:00Z");
    day.setUTCDate(day.getUTCDate() + days);
    return day.toISOString().slice(0, 10);
  }
  const previousDate = (date) => addDays(date, -1);

  // 記録がない子・前の版の保存は「オフで、見本の5つが登録ずみ」と読む。知らない項目は残す。
  function normalize(value) {
    const state = isObject(value) ? copy(value) : {};
    state.on = state.on === true;
    state.approval = state.approval !== false;
    state.quests = Array.isArray(state.quests) ? state.quests.filter((quest) => isObject(quest) && typeof quest.id === "string" && quest.id) : defaultQuests();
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

  // その日のクエスト。オフの間は新しく出さない。今日は今の登録から、過ぎた日はその日の控え（due）から作る。
  // 記録があるものは、あとで停止・削除しても出す（がんばった分を消さないため）。
  const CONTENT = ["icon", "title", "memo"];
  const contentOn = (quest, date) => quest.history?.find((old) => date <= old.until) ?? quest; // 変える前の内容（until の日まで）
  function view(value, date, today) {
    const state = normalize(value), day = state.days[date] ?? {}, records = isObject(day.records) ? day.records : {};
    const due = date !== today && Array.isArray(day.due) ? new Set(day.due) : null;
    return state.quests.filter((quest) => records[quest.id] || (due ? due.has(quest.id) : state.on && isDue(quest, date))).map((quest) => {
      const record = records[quest.id] ?? null, content = contentOn(quest, date);
      return { id: quest.id, icon: content.icon || ICONS[0], title: record?.title ?? content.title, memo: content.memo || "", status: record?.status ?? "open", record };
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
    return { quest: { icon: ICONS.includes(input.icon) ? input.icon : ICONS[0], title, memo, repeat, startDate } };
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
      if (current) {
        const until = previousDate(today), history = current.history ?? [];
        // 同じ日の2回目からは、昨日までの内容がもう控えてある。
        if (CONTENT.some((key) => current[key] !== quest[key]) && history.at(-1)?.until !== until) {
          current.history = [...history, { until, ...Object.fromEntries(CONTENT.map((key) => [key, current[key]])) }];
        }
        Object.assign(current, quest);
        return null;
      }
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
  // to は、消したものを除いた並びの中での、新しい位置。
  const moveQuest = (value, id, to, today) => edit(value, today, (state) => {
    const shown = state.quests.filter((item) => !item.deleted), from = shown.findIndex((item) => item.id === id);
    if (from < 0 || !(to >= 0 && to < shown.length)) return null;
    shown.splice(to, 0, ...shown.splice(from, 1));
    state.quests = state.quests.map((item) => item.deleted ? item : shown.shift());
    return null;
  });
  // おうちクエストを使うか。オフにしても、登録と記録は消さない。
  const setOn = (value, on, today) => edit(value, today, (state) => {
    const yesterday = previousDate(today);
    // オフだった昨日の分を、あとから「まだ」と数えない。
    if (on && !state.on && !state.days[yesterday]) state.days[yesterday] = { due: [] };
    state.on = on === true;
    return null;
  });
  // 次の「できた！」から効く。済んだ記録は変えない。
  const setApproval = (value, approval) => ({ state: { ...normalize(value), approval: approval === true } });

  // 朝のごほうび。きのうまでに「できた！」になった分を、次の日にまとめて渡す。親の確認がまだでも数える。
  // 全部できた日の合計は、1つで 10、2つで 20、3つ以上で 30。対象外は、数にも割合にも入れない。
  function dayReward(items) {
    const counted = items.filter((item) => item.status !== "excluded"), done = counted.filter((item) => item.status !== "open");
    if (!counted.length) return { done, complete: false, amount: 0 };
    const complete = done.length === counted.length, share = Math.min(SHARE_REWARD, QUEST_REWARD * counted.length - COMPLETE_BONUS);
    return { done, complete, amount: Math.round(share * done.length / counted.length) + (complete ? COMPLETE_BONUS : 0) };
  }
  // まだ渡していない分。渡したあとに親がクリアを足した日は、増えた差だけを渡す。減っても取り上げない。
  function gift(value, today) {
    const state = normalize(value), days = [], items = [];
    for (const date of Object.keys(state.days).filter((day) => isDate(day) && day < today).sort()) {
      const { done, complete, amount } = dayReward(view(state, date, today)), given = state.days[date].given, before = given?.amount ?? 0;
      if (amount <= before) continue;
      const fresh = done.filter((item) => !given?.ids?.includes(item.id));
      days.push({ date, before, amount, bonus: complete ? Math.min(COMPLETE_BONUS, amount - before) : 0, all: complete && fresh.length === done.length, ids: done.map((item) => item.id) });
      items.push(...(fresh.length ? fresh : done).map(({ icon, title }) => ({ icon, title })));
    }
    if (!days.length) return null;
    // bonus は amount のうちのコンプリートボーナス。all は、見せる分が「ぜんぶ できた」か。
    return { days, items, all: days.every((day) => day.all), bonus: days.reduce((sum, day) => sum + day.bonus, 0), amount: days.reduce((sum, day) => sum + day.amount - day.before, 0) };
  }
  // 渡した印。別の画面で先に受け取っていたら null（二重に渡さない）。
  function give(value, { days }) {
    const state = normalize(value);
    for (const { date, before, amount, ids } of days) {
      if (!state.days[date] || (state.days[date].given?.amount ?? 0) !== before) return null;
      state.days[date] = { ...state.days[date], given: { amount, ids } };
    }
    return state;
  }
  // その日の候補の車。同じ日・同じ子なら、開き直しても同じ順になる（選び直しの引き直しをさせない）。
  function shuffled(indexes, seed) {
    const rank = (index) => { let hash = 2166136261; for (const letter of `${seed}|${index}|`) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619); hash ^= hash >>> 15; hash = Math.imul(hash, 2246822519); return (hash ^ (hash >>> 13)) >>> 0; };
    return [...indexes].sort((a, b) => rank(a) - rank(b) || a - b);
  }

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
    // 連続が切れた古い数とは比べない（新しい1個目を捨ててしまうため）。
    return next.lights >= rules.view(now, today).lights ? { state, lab: next, light: { from: light.from, to: light.to } } : { state, lab: null, light: null };
  }

  return { LIMIT, SHARE_REWARD, COMPLETE_BONUS, QUEST_REWARD, gift, give, shuffled, TITLE_MAX, MEMO_MAX, ICONS, TEMPLATES, previousDate, normalize, listQuests, activeCount, repeatsOn, view, allDone, report, decide, saveQuest, setEnabled, removeQuest, moveQuest, setOn, setApproval, claim, settle };
});
