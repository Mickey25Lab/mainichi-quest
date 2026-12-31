// MQ-154（第3歩）：保存に失敗したことを、落ち着いた場面で子どもと保護者に知らせる。
// dist/app.js の本物の画面切り替えと、本物の保存の部品・知らせる部品を、代わりのページの上で動かして確かめる。
const test = require("node:test");
const assert = require("node:assert/strict");
const { runApp, startupStatementsUsing } = require("./app-runtime-helper.cjs");

const NOTICE_PATH = require.resolve("../dist/scripts/save-failure-notice.js");
const STORAGE_PATH = require.resolve("../dist/scripts/profile-storage.js");
const noticeApi = require(NOTICE_PATH);
const { shownKey, triggerTargets, isQuotaFailure } = noticeApi;

class MemoryStorage {
  constructor(seed = {}) { this.values = new Map(Object.entries(seed)); this.fail = () => false; }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) {
    if (this.fail(key)) throw Object.assign(new Error(`Setting the value of '${key}' exceeded the quota.`), { name: "QuotaExceededError" });
    this.values.set(key, String(value));
  }
  removeItem(key) { this.values.delete(key); }
  dump() { return Object.fromEntries(this.values); }
}
const quota = () => Object.assign(new Error("The quota has been exceeded."), { name: "QuotaExceededError" });
const insecure = () => Object.assign(new Error("The operation is insecure."), { name: "SecurityError" });
const DAY = 24 * 60 * 60 * 1000;
// 日本時間 2026-12-30 10:00。
const MORNING = Date.UTC(2026, 11, 30, 1, 0, 0);

const clocks = new WeakSet();
const parts = ["$", "screens", "gameInitialized", "questStartTimer", "dailyBonusFlow", "startupScreenActive",
  "saveFailureCalmScreens", "saveFailureNoticeAllowed", "calmScreenShown", "saveFailureNotice", "showScreen"];

// アプリを開いた状態を作る。storage を渡すと、同じ端末でページを開き直したことになる（メモリの記録は消える）。
function openApp(t, { storage = new MemoryStorage(), at = MORNING } = {}) {
  if (clocks.has(t)) t.mock.timers.setTime(at);
  else { clocks.add(t); t.mock.timers.enable({ apis: ["Date"], now: at }); t.mock.method(console, "warn", () => {}); }
  delete require.cache[STORAGE_PATH];
  const storageApi = require(STORAGE_PATH);
  const profileStore = storageApi.createProfileStorage(storage, { randomUUID: () => "profile-1" });
  if (!profileStore.getActiveProfileId()) profileStore.createProfile("すみれ");
  const windowListeners = [];
  const pieces = (store, localStorage) => ({
    take: parts,
    startup: startupStatementsUsing("saveFailureNotice", "window"),
    globals: () => ({
      profileStore: store,
      windowProperties: {
        MQSaveFailureNotice: noticeApi, MQProfileStorage: storageApi, localStorage,
        addEventListener: (type, listener) => windowListeners.push([type, listener])
      }
    })
  });
  // 画面切り替えが呼ぶ、この確認に関係のない部品（BGM など）を、先に空の端末で洗い出しておく。
  const scratch = new MemoryStorage();
  const scratchStore = storageApi.createProfileStorage(scratch, { randomUUID: () => "scratch" });
  scratchStore.createProfile("ためし");
  // レッスンの画面は index.html になく、レッスンの部品が読み込み時にページへ足す。
  const addLessonScreens = (running) => ["phonics-words-screen", "word-lesson-screen", "dolch-test-screen", "english-talk-screen"].forEach((id) => {
    assert.equal(running.document.getElementById(id), null);
    const element = running.document.createElement("section");
    element.id = id; element.className = "screen";
    running.document.getElementById("app").append(element);
  });
  runApp(pieces(scratchStore, scratch), (warmUp) => {
    addLessonScreens(warmUp);
    warmUp.document.getElementById("startup-loader").hidden = true;
    warmUp.get("gameInitialized = true");
    for (const id of ["start-screen", "mode-select-screen", "play-screen", "result-screen"]) warmUp.get("showScreen")(id);
    warmUp.timers.forEach((timer) => timer.callback());
  });
  windowListeners.length = 0;
  const app = runApp(pieces(profileStore, storage));
  addLessonScreens(app);
  const $ = (id) => app.document.getElementById(id);
  const overlay = $("save-failure-notice");
  const runTimers = () => { const due = app.timers.splice(0); due.filter((timer) => !timer.cancelled).forEach((timer) => timer.callback()); };
  const api = {
    app, storage, storageApi, profileStore, overlay, $,
    // 起動の絵が終わり、トップ画面が出ている状態にする。
    finishStartup() {
      $("startup-loader").hidden = true;
      app.get("gameInitialized = true");
      app.get("showScreen")("start-screen");
      windowListeners.filter(([type]) => type === "mique-startup-finished").forEach(([, listener]) => listener());
      runTimers();
    },
    show(screenId) { app.get("showScreen")(screenId); runTimers(); },
    fail(target, error = quota(), operation = "saveSomething") { storageApi.recordSaveFailure({ operation, target, key: "k", value: "v", error, storage }); },
    isOpen: () => overlay.hidden === false,
    // 画面に見えている文（hidden の行を除く）。
    visibleText: () => overlay.querySelectorAll("[hidden]").reduce((text, hidden) => text.replace(hidden.textContent, ""), overlay.textContent).replace(/\n\s*/g, ""),
    close() { $("save-failure-notice-close").click(); },
    setClock(ms) { t.mock.timers.setTime(ms); }
  };
  return api;
}

test("保存に失敗しても問題の途中では出さず、ラウンドが終わってモード選択に戻ったときに出す", (t) => {
  const page = openApp(t);
  page.finishStartup();
  assert.equal(page.isOpen(), false, "失敗がなければ出さない");

  page.show("mode-select-screen");
  page.show("play-screen");
  // 本物の保存が失敗する（保存領域がいっぱい）。
  page.storage.fail = (key) => key === page.profileStore.keys.profiles;
  assert.throws(() => page.profileStore.setBestTime(1234), { name: "QuotaExceededError" });
  page.storage.fail = () => false;
  page.show("play-screen");
  assert.equal(page.isOpen(), false, "問題の画面では出さない");
  page.show("result-screen");
  assert.equal(page.isOpen(), false, "結果の画面でも出さない");

  page.show("mode-select-screen");
  assert.equal(page.isOpen(), true);
  const text = page.visibleText();
  assert.match(text, /ごめんね、きろくをほぞん できなかったよ。/);
  assert.match(text, /タブレットの なかが いっぱい みたい。/);
  assert.match(text, /つぎに マイクエを する まえに、おうちの ひとに この がめんを みせてね。/);
  assert.match(text, /保護者の方へ：端末の空き容量が足りず、学習の記録を保存できませんでした。写真や使っていないアプリを整理して、空きを増やしてください。/);
  assert.doesNotMatch(text, /のこせなかったみたい|プライベートブラウズ/);
  assert.equal(page.$("save-failure-notice-close").textContent, "わかった");
  assert.equal(page.app.callsTo("<button#save-failure-notice-close>.focus").length, 1, "ボタンにフォーカスを移す");

  // 閉じると元の画面のまま。記録は消さず、保存のやり直しもしない。
  const saved = page.storage.getItem(page.profileStore.keys.profiles);
  const records = page.storage.getItem(page.storageApi.saveFailureStorageKey);
  page.close();
  assert.equal(page.isOpen(), false);
  assert.equal(page.$("mode-select-screen").classList.contains("active"), true);
  assert.equal(page.storage.getItem(page.profileStore.keys.profiles), saved);
  assert.equal(page.storage.getItem(page.storageApi.saveFailureStorageKey), records);
  assert.equal(page.profileStore.getBestTime(), null, "失敗した保存をやり直さない");
});

test("1日（日本の日付）に1回まで。次の日は、新しい失敗があるときだけ出す", (t) => {
  const page = openApp(t);
  page.finishStartup();
  page.fail("dolchHistory");
  page.show("mode-select-screen");
  assert.equal(page.isOpen(), true);
  page.close();

  // 同じ日に、また失敗する。
  page.setClock(MORNING + 60 * 1000);
  page.fail("wordLesson");
  page.show("start-screen");
  page.show("mode-select-screen");
  assert.equal(page.isOpen(), false, "同じ日には、もう出さない");
  // 日本時間の 23:59 でも同じ日。
  page.setClock(Date.UTC(2026, 11, 30, 14, 59, 0));
  page.show("start-screen");
  assert.equal(page.isOpen(), false);

  // 日本時間で日付が変わると、前の日に知らせた後の失敗（wordLesson）を知らせる。
  page.setClock(Date.UTC(2026, 11, 30, 15, 1, 0));
  page.show("start-screen");
  assert.equal(page.isOpen(), true);
  page.close();

  // その次の日。新しい失敗がなければ出さない。
  page.setClock(Date.UTC(2026, 11, 30, 15, 1, 0) + DAY);
  page.show("start-screen");
  page.show("mode-select-screen");
  assert.equal(page.isOpen(), false, "知らせた後に失敗していなければ出さない");
});

test("子どもの進み具合にかかわる保存だけを知らせる", (t) => {
  assert.deepEqual([...triggerTargets], ["profiles", "activeProfileId", "dolchHistory", "wordLesson", "learningRecords", "vehicleRequest"]);
  const page = openApp(t);
  page.finishStartup();
  for (const target of ["qaState", "migration", "transfer", "familyAccount", "familySync", "avatar", "other"]) page.fail(target);
  page.show("mode-select-screen");
  page.show("start-screen");
  assert.equal(page.isOpen(), false, "対象でない保存の失敗では出さない");
  assert.equal(page.storage.getItem(shownKey), null, "出していないので、知らせた日も書かない");

  for (const [index, target] of triggerTargets.entries()) {
    const each = openApp(t, { at: MORNING + index });
    each.finishStartup();
    each.fail(target);
    each.show("mode-select-screen");
    assert.equal(each.isOpen(), true, `${target} の失敗は知らせる`);
  }
});

test("保存領域がいっぱいのときと、それ以外で、文を変える", (t) => {
  // ブラウザごとの名前の違い。記録にあるのは名前と短い説明だけ。
  for (const entry of [
    { errorName: "QuotaExceededError", errorMessage: "The quota has been exceeded." },
    { errorName: "NS_ERROR_DOM_QUOTA_REACHED", errorMessage: "Persistent storage maximum size reached" },
    { errorName: "QUOTA_EXCEEDED_ERR", errorMessage: "QUOTA_EXCEEDED_ERR: DOM Exception 22" },
    { errorName: "Error", errorMessage: "Failed to execute 'setItem' on 'Storage': Setting the value of '[key]' exceeded the quota." }
  ]) assert.equal(isQuotaFailure(entry), true, entry.errorName);
  for (const entry of [
    { errorName: "SecurityError", errorMessage: "The operation is insecure." },
    { errorName: "TypeError", errorMessage: "Cannot read properties of null (reading 'setItem')" },
    { errorName: "Error", errorMessage: "" }, {}, null
  ]) assert.equal(isQuotaFailure(entry), false, JSON.stringify(entry));

  const page = openApp(t);
  page.finishStartup();
  page.fail("profiles", insecure());
  page.show("mode-select-screen");
  assert.equal(page.isOpen(), true);
  const text = page.visibleText();
  assert.match(text, /ごめんね、きろくをほぞん できなかったよ。/);
  assert.match(text, /きろくが のこせなかったみたい。/);
  assert.match(text, /つぎに マイクエを する まえに、おうちの ひとに この がめんを みせてね。/);
  assert.match(text, /保護者の方へ：この端末の設定により、学習の記録を保存できませんでした。プライベートブラウズを使っている場合は解除し、ホーム画面のアイコンから開き直してください。/);
  assert.doesNotMatch(text, /いっぱい|空き容量/, "いっぱいではないのに「いっぱい」と言わない");

  // 両方の種類があれば、いっぱいのほうの文を出す。
  const both = openApp(t, { at: MORNING + DAY });
  both.finishStartup();
  both.fail("profiles", insecure());
  both.fail("dolchHistory", quota());
  both.show("start-screen");
  assert.match(both.visibleText(), /タブレットの なかが いっぱい みたい。/);
  assert.doesNotMatch(both.visibleText(), /のこせなかったみたい/);
});

test("前に開いたときの失敗（控え）は、次に開いて起動の絵が終わったトップ画面で知らせる", (t) => {
  const first = openApp(t);
  first.finishStartup();
  first.show("play-screen");
  first.fail("dolchHistory");
  assert.equal(first.isOpen(), false);
  const device = first.storage;
  assert.equal(JSON.parse(device.getItem(first.storageApi.saveFailureStorageKey)).length, 1, "控えが端末に残っている");

  // ページを開き直す。メモリの記録は消えている。
  const next = openApp(t, { storage: device, at: MORNING + 5 * 60 * 1000 });
  assert.deepEqual(next.storageApi.getSaveFailureDiagnostics(), []);
  // 起動の絵（車のアニメーション）の間は出さない。
  next.$("startup-loader").hidden = false;
  next.app.get("gameInitialized = true");
  next.show("start-screen");
  assert.equal(next.isOpen(), false, "起動の絵の途中では出さない");
  next.finishStartup();
  assert.equal(next.isOpen(), true);
  next.close();

  // さらに開き直しても、同じ日には出さない。次の日も、新しい失敗がなければ出さない。
  const again = openApp(t, { storage: device, at: MORNING + 10 * 60 * 1000 });
  again.finishStartup();
  assert.equal(again.isOpen(), false);
  const tomorrow = openApp(t, { storage: device, at: MORNING + DAY });
  tomorrow.finishStartup();
  assert.equal(tomorrow.isOpen(), false);
});

test("QA モードや、開発者ツールで記録を差し替えている間は出さない", (t) => {
  const page = openApp(t);
  page.finishStartup();
  page.profileStore.setActiveQaState({ qaEnabled: true });
  page.fail("profiles");
  page.show("mode-select-screen");
  page.show("start-screen");
  assert.equal(page.isOpen(), false);
  // QA は切ったが、差し替えた記録が残っている間（クラウド保存が止まるのと同じ条件）も出さない。
  page.profileStore.setActiveQaState({ garagePhoto: true });
  page.show("mode-select-screen");
  assert.equal(page.isOpen(), false);
  assert.equal(page.storage.getItem(shownKey), null);
  // 元に戻すと、次の落ち着いた場面で出す。
  page.profileStore.setActiveQaState({});
  page.show("start-screen");
  assert.equal(page.isOpen(), true);
});

test("ほかのダイアログが出ている間、モードを選んだ直後、ミッション達成の流れの途中では出さない", (t) => {
  const page = openApp(t);
  page.finishStartup();
  page.fail("profiles");
  page.$("level-up-overlay").hidden = false;
  page.show("start-screen");
  assert.equal(page.isOpen(), false, "レベルアップの表示と重ねない");
  page.$("level-up-overlay").hidden = true;

  page.app.get("dailyBonusFlow = true");
  page.show("mode-select-screen");
  assert.equal(page.isOpen(), false);
  page.app.get("dailyBonusFlow = false");

  page.app.get("questStartTimer = 1");
  page.app.get("saveFailureNotice").check();
  assert.equal(page.isOpen(), false);
  page.app.get("questStartTimer = null");

  page.show("mode-select-screen");
  assert.equal(page.isOpen(), true);
  // 出ている間に別の画面へ切り替わったら、画面に残さない。
  page.show("play-screen");
  assert.equal(page.isOpen(), false);
});

test("「知らせた日」を保存できないときは、そのページを開いている間に1回だけ出す", (t) => {
  const page = openApp(t);
  page.finishStartup();
  page.storage.fail = (key) => key === shownKey;
  page.fail("profiles");
  page.show("mode-select-screen");
  assert.equal(page.isOpen(), true);
  assert.equal(page.storage.getItem(shownKey), null);
  assert.deepEqual(page.storageApi.getSaveFailureDiagnostics().map((entry) => entry.target), ["profiles"], "知らせた日の保存の失敗は、失敗の記録に足さない");
  page.close();

  page.setClock(MORNING + 60 * 1000);
  page.fail("dolchHistory");
  page.show("start-screen");
  page.show("mode-select-screen");
  assert.equal(page.isOpen(), false, "同じ日には出さない");
  // 日付が変わっても、このページの間は出さない（保存できない端末で、何度も出さない）。
  page.setClock(MORNING + DAY);
  page.fail("wordLesson");
  page.show("start-screen");
  assert.equal(page.isOpen(), false);

  // ページを開き直すと、新しい失敗があれば、また1回出す。
  const next = openApp(t, { storage: page.storage, at: MORNING + DAY + 1000 });
  next.finishStartup();
  assert.equal(next.isOpen(), true);
});

test("Escape でも閉じ、閉じたら元の場所にフォーカスを戻す。出ていないときのキーは何もしない", () => {
  const listeners = {};
  const node = (extra = {}) => ({ hidden: true, focused: 0, focus() { this.focused += 1; doc.activeElement = this; }, ...extra });
  const button = node({ addEventListener: (type, listener) => { listeners.click = listener; } });
  const lines = [node({ dataset: { saveFailureCause: "quota" } }), node({ dataset: { saveFailureCause: "other" } })];
  const startButton = node({ isConnected: true });
  const doc = { activeElement: startButton, addEventListener: (type, listener) => { listeners[type] = listener; } };
  const overlay = { hidden: true, querySelector: () => button, querySelectorAll: () => lines };
  const storage = new MemoryStorage();
  let records = [{ ts: new Date(MORNING - 1000).toISOString(), target: "profiles", errorName: "SecurityError", errorMessage: "" }];
  let allowed = true;
  const notice = noticeApi.createNotice({ overlay, storage, getRecords: () => records, canShow: () => allowed, now: () => MORNING, defer: (run) => run(), doc });

  let prevented = 0;
  listeners.keydown({ key: "Escape", preventDefault() { prevented += 1; } });
  listeners.keydown({ key: "Tab", preventDefault() { prevented += 1; } });
  assert.equal(prevented, 0, "出ていないときは、キーに手を出さない");

  allowed = false;
  notice.request();
  assert.equal(overlay.hidden, true, "出してよい場面でなければ出さない");
  assert.equal(storage.getItem(shownKey), null);
  allowed = true;
  notice.request();
  assert.equal(overlay.hidden, false);
  assert.deepEqual(lines.map((line) => line.hidden), [true, false]);
  assert.equal(doc.activeElement, button);
  assert.deepEqual(JSON.parse(storage.getItem(shownKey)), { date: "2026-12-30", at: MORNING });
  listeners.keydown({ key: "Tab", preventDefault() { prevented += 1; } });
  assert.equal(prevented, 1, "出ている間は、フォーカスをボタンから外さない");
  assert.equal(doc.activeElement, button);

  listeners.keydown({ key: "Escape", preventDefault() {} });
  assert.equal(overlay.hidden, true);
  assert.equal(doc.activeElement, startButton, "元の場所にフォーカスが戻る");
  assert.equal(notice.check(), false);

  // 記録が壊れていても、例外を出さない。
  records = null;
  assert.equal(notice.pendingCause(), null);
  storage.setItem(shownKey, "{こわれた");
  records = [{ ts: "いつか", target: "profiles" }, { target: "profiles" }, null];
  assert.equal(notice.pendingCause(), null, "時刻の分からない記録では出さない");
});

test("「知らせた日」のキーは、プロフィールの保存キーと別で、端末間の移行にもクラウド保存にも入らない", async (t) => {
  assert.equal(shownKey, "mq-001:save-failure-notice-shown-v1");
  const page = openApp(t);
  page.finishStartup();
  const before = page.storage.dump();
  page.fail("dolchHistory");
  page.show("mode-select-screen");
  assert.equal(page.isOpen(), true);
  const after = page.storage.dump();
  // 増えたのは、失敗の控えと、知らせた日だけ。既存のキーと値は変わらない。
  assert.deepEqual(Object.keys(after).filter((key) => !(key in before)).sort(), [page.storageApi.saveFailureStorageKey, shownKey].sort());
  for (const key of Object.keys(before)) assert.equal(after[key], before[key], `${key} は変わらない`);
  // 端末間の移行は warizan-robot: で始まるキーだけを運ぶ。
  assert.equal(shownKey.startsWith("warizan-robot:"), false);
  assert.match(require("node:fs").readFileSync(require.resolve("../dist/scripts/profile-transfer.js"), "utf8"), /const PREFIX = "warizan-robot:";/);

  // クラウドへ送る1人分の記録に、知らせた日が入らない。
  const { createFamilySync } = require("../dist/scripts/family-sync.js");
  const sent = [];
  let cloudSave = null;
  const profileId = page.profileStore.getActiveProfileId();
  const links = {};
  const sync = createFamilySync({
    storage: page.storage, createStore: page.storageApi.createProfileStorage, readLinks: () => links, now: () => 1,
    api: async (method, path, body) => {
      sent.push({ method, path, body });
      if (method === "PUT") cloudSave = { version: 1, savedAt: 1, profile: JSON.parse(JSON.stringify(body.profile)) };
      return { save: cloudSave };
    }
  });
  await sync.adopt("user-1", profileId, (id) => { links["user-1"] = id; });
  assert.ok(sent.some((call) => call.method === "PUT"), "クラウドへ送る");
  const body = JSON.stringify(sent);
  assert.ok(body.includes(profileId), "送る内容に、その子の記録が入っている");
  for (const word of [shownKey, "save-failure"]) assert.ok(!body.includes(word), `クラウドへ送る内容に「${word}」を入れない`);
});
