(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MQProfileStorage = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const { key: storageKey } = typeof module === "object" && module.exports ? require("./storage-keys.js") : globalThis.MQStorageKeys;
  const SCHEMA_VERSION = 1;
  const MIGRATION_VERSION = 1;
  const keys = Object.freeze({
    profiles: storageKey.profiles,
    activeProfileId: storageKey.activeProfileId,
    migration: storageKey.migration,
    qaState: storageKey.qaState
  });
  const legacyKeys = Object.freeze({
    bestTime: storageKey.legacyBestTime,
    collection: storageKey.legacyCollection,
    recentVehicles: storageKey.legacyRecentVehicles,
    history: storageKey.legacyHistory,
    ranking: storageKey.legacyRanking,
    topCollectionLastUsedJst: storageKey.legacyTopCollectionLastUsedJst,
    rewardProgressPhase1: storageKey.legacyRewardProgressPhase1
  });

  // MQ-154：保存の失敗を記録する。画面には何も出さず、子どもの名前・学習の内容は書かない。
  const SAVE_FAILURE_STORAGE_KEY = storageKey.saveFailures;
  const SAVE_FAILURE_LIMIT = 20;
  let saveFailureDiagnostics = [];
  function keepLastSaveFailures(list) {
    return list.length > SAVE_FAILURE_LIMIT ? list.slice(-SAVE_FAILURE_LIMIT) : list;
  }
  function saveFailureEntry(operation, target, value, error, now, hiddenKey) {
    let ts = "";
    try { ts = isoNow(now); } catch (_) { try { ts = new Date().toISOString(); } catch (_) {} }
    let errorName = "Error";
    let errorMessage = "";
    try { errorName = String((error && error.name) || "Error").slice(0, 60); } catch (_) {}
    try {
      errorMessage = String((error && error.message) || "");
      if (typeof hiddenKey === "string" && hiddenKey) errorMessage = errorMessage.split(hiddenKey).join("[key]");
      errorMessage = errorMessage.slice(0, 160);
    } catch (_) { errorMessage = ""; }
    return { ts, operation: String(operation || "unknown"), target, errorName, errorMessage, bytes: typeof value === "string" ? value.length : 0 };
  }
  function readStoredSaveFailures(storage) {
    try {
      const stored = JSON.parse(storage.getItem(SAVE_FAILURE_STORAGE_KEY) || "[]");
      return Array.isArray(stored) ? stored.filter((entry) => entry && typeof entry === "object").slice(-SAVE_FAILURE_LIMIT) : [];
    } catch (_) { return []; }
  }
  function getSaveFailureDiagnostics() {
    return saveFailureDiagnostics.map((entry) => ({ ...entry }));
  }
  // 記録を一覧に足し、警告を1回出す。storage があれば、控えも保存する（失敗しても何もしない）。
  function keepSaveFailure(entry, storage) {
    saveFailureDiagnostics = keepLastSaveFailures([...saveFailureDiagnostics, entry]);
    try { console.warn("[MQ] save failed", entry); } catch (_) {}
    if (!storage) return;
    try { storage.setItem(SAVE_FAILURE_STORAGE_KEY, JSON.stringify(keepLastSaveFailures([...readStoredSaveFailures(storage), entry]))); } catch (_) {}
  }
  // MQ-154：このファイルを通らない保存（英単語テストの履歴、のりもののリクエストなど）の失敗を、同じ一覧に記録する。
  // 呼び出し元の動きは変えない。保存キーにはプロフィールIDが入ることがあるので、target には決まった名前だけを受け取り、
  // ブラウザの説明文に入ったキーも消す。storage を渡さなければ、控えは保存しない。例外は投げない。
  const isSaveFailureName = (value) => typeof value === "string" && /^[A-Za-z][A-Za-z0-9]{0,39}$/.test(value);
  function recordSaveFailure(detail) {
    try {
      const { operation, target, key, value, error, storage } = detail || {};
      const entry = saveFailureEntry(isSaveFailureName(operation) ? operation : "", isSaveFailureName(target) ? target : "other", value, error, null, key);
      keepSaveFailure(entry, storage);
    } catch (_) {}
  }

  function clone(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  }

  function parseJson(value, fallback = null) {
    if (value === null || value === undefined) return fallback;
    try { return JSON.parse(value); } catch (_) { return fallback; }
  }

  function isoNow(now) {
    return (now ? now() : new Date()).toISOString();
  }

  function stableId(randomUUID) {
    if (typeof randomUUID === "function") return randomUUID();
    return `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }

  function normalizeDisplayName(value) {
    return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, 24);
  }

  // 乗り物は一覧の末尾に追加され、並び順がそのまま保存上の番号になる。
  // 台数は app.js が決めるため、ここでは台数を固定せず、形と上限だけを確かめる。
  // 200台まで増やす計画より十分大きい値。壊れたデータを受け付けないための上限で、台数の決まりではない。
  const MAX_VEHICLE_SLOTS = 1000;
  function emptyVehicleProgress() {
    return { discovered: false, friendship: 0, friendly: false, stage: 1, energy: 0, masterMedal: false };
  }
  function isVehicleList(value) {
    return Array.isArray(value) && value.length > 0 && value.length <= MAX_VEHICLE_SLOTS;
  }
  // 保存済みのほうが長いのは、乗り物が増えた新しい版で保存したデータを古い版で開いたとき。
  // この版が知らない末尾は、読まず、変えず、そのまま保存し直す。
  function keepSavedTail(saved, next) {
    if (!Array.isArray(saved) || !Array.isArray(next) || saved.length <= next.length) return next;
    return next.concat(clone(saved.slice(next.length)));
  }
  // 保存済みを、この版の台数にそろえて見る。足りない末尾は「まだ出会っていない」として扱う。
  function vehicleListView(saved, length, empty) {
    return Array.from({ length }, (_, index) => (index < saved.length ? saved[index] : empty()));
  }

  function rewardProgressFromCollectionStages(value) {
    if (!Array.isArray(value)) return null;
    return value.map((rawStage) => {
      const collectionStage = Math.max(0, Math.min(5, Number(rawStage) || 0));
      if (collectionStage === 0) {
        return emptyVehicleProgress();
      }
      return {
        discovered: true,
        friendship: collectionStage >= 2 ? 5 : 0,
        friendly: collectionStage >= 2,
        stage: Math.min(5, collectionStage + 1),
        energy: 0,
        masterMedal: collectionStage === 5
      };
    });
  }

  // この版が知らない項目は、読まず、変えず、そのまま保存し直す（MQ-151）。
  // 新しい版が増やした項目を、端末に残っている古い版が保存し直して消してしまうのを防ぐ。
  // 知っている項目の確かめ方は変えない。JSON で表せない値と、危険な名前の項目は写さない。
  const UNSAFE_FIELD_NAMES = new Set(["__proto__", "constructor", "prototype"]);
  function copyUnknownValue(value) {
    try {
      const text = JSON.stringify(value);
      if (text === undefined) return undefined;
      return JSON.parse(text, (key, item) => (UNSAFE_FIELD_NAMES.has(key) ? undefined : item));
    } catch (_) { return undefined; }
  }
  // knownNames：確かめて落とした「知っている項目」を、知らない項目として写し直さないための名前。
  function keepUnknownFields(saved, known, knownNames = []) {
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return known;
    for (const key of Object.keys(saved)) {
      if (UNSAFE_FIELD_NAMES.has(key) || Object.prototype.hasOwnProperty.call(known, key) || knownNames.includes(key)) continue;
      const copy = copyUnknownValue(saved[key]);
      if (copy !== undefined) known[key] = copy;
    }
    return known;
  }
  // 配列の1件を、項目の並びを変えずに写す。知っている項目はそのまま、知らない項目は安全な値だけを写す。
  function copyItemKeepingUnknownFields(item, knownNames) {
    const copy = {};
    for (const key of Object.keys(item)) {
      if (UNSAFE_FIELD_NAMES.has(key)) continue;
      if (knownNames.includes(key)) { copy[key] = item[key]; continue; }
      const value = copyUnknownValue(item[key]);
      if (value !== undefined) copy[key] = value;
    }
    return copy;
  }
  const DAILY_MISSION_FIELD_NAMES = ["date", "completedCounts", "questRewardLevel"];
  const TIME_ENERGY_COMPLETED_FIELD_NAMES = ["id", "amount", "vehicleIndex"];
  function normalizeDailyMission(value) {
    return keepUnknownFields(value, {
      date: typeof value?.date === "string" ? value.date : null,
      completedCounts: value?.completedCounts && typeof value.completedCounts === "object" ? clone(value.completedCounts) : {},
      ...(Number.isInteger(value?.questRewardLevel) && value.questRewardLevel >= 1 ? { questRewardLevel:value.questRewardLevel } : {})
    }, DAILY_MISSION_FIELD_NAMES);
  }

  function normalizeTimeEnergy(value) {
    const raw = value && typeof value === "object" ? value : {};
    const balance = Number.isSafeInteger(raw.balance) && raw.balance >= 0 ? raw.balance : 0;
    const allocation = raw.allocation && typeof raw.allocation === "object"
      && typeof raw.allocation.id === "string" && Number.isSafeInteger(raw.allocation.amount)
      && raw.allocation.amount > 0 && Number.isFinite(raw.allocation.deadline)
      ? keepUnknownFields(raw.allocation, { id:raw.allocation.id, amount:raw.allocation.amount, deadline:raw.allocation.deadline,
        vehicleIndex:Number.isInteger(raw.allocation.vehicleIndex) ? raw.allocation.vehicleIndex : null }) : null;
    const completed = Array.isArray(raw.completed) ? raw.completed.filter((item) =>
      item && typeof item.id === "string" && Number.isInteger(item.vehicleIndex)
      && Number.isSafeInteger(item.amount) && item.amount > 0).slice(-100)
      .map((item) => copyItemKeepingUnknownFields(item, TIME_ENERGY_COMPLETED_FIELD_NAMES)) : [];
    return keepUnknownFields(raw, { balance, allocation, completed });
  }

  function emptyProfile(displayName, profileId, timestamp) {
    return {
      profileId,
      displayName,
      createdAt: timestamp,
      updatedAt: timestamp,
      collection: { stages: null },
      progress: {
        rewardProgressPhase1: null,
        recentVehicles: [],
        topCollectionLastUsedJst: null,
        openingMovieLastPlayedJst: null,
        collectionGuideLastShownJst: null,
        capsulePowerUpShownJst: null,
        // MQ-62：のりものの入れ替えのお知らせ。これから始める子には、はじめから20台なので見せない。
        vehicleNewsShownJst: String(timestamp).slice(0, 10),
        dailyMission: { date: null, completedCounts: {} },
        questBonusClaimDate: null,
        timeEnergy: { balance: 0, allocation: null, completed: [] },
        collectionSceneOrder: normalizeCollectionSceneOrder(),
        collectionManualOrder: {},
        collectionCategorySeen: [],
        legacyHistory: null,
        legacyRanking: null
      },
      bestRecords: { bestTimeMs: null },
      // This starts empty even for migrated profiles.  It is deliberately not
      // inferred from collection/progress, because those states do not retain
      // the real acquisition order needed by a future opening movie.
      acquisitionHistory: [],
      pointLedger: null,
      levelAcknowledged: null,
      energyCapsuleCount: 0,
      energyCapsuleAwardedLevel: null,
      enabledModes: {},
      energyMultipliers: {},
      dailyTargetCounts: {},
      freePlayEnabled: false,
      freePlayEnergyMode: "normal"
    };
  }

  function normalizeAcquisitionHistory(value) {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    return value.reduce((history, raw) => {
      if (!raw || typeof raw !== "object") return history;
      const vehicleId = typeof raw.vehicleId === "string" ? raw.vehicleId : "";
      const acquisitionType = typeof raw.acquisitionType === "string" ? raw.acquisitionType : "";
      const mode = typeof raw.mode === "string" ? raw.mode : "";
      const eventKey = typeof raw.eventKey === "string" ? raw.eventKey : `${vehicleId}:${acquisitionType}`;
      if (!vehicleId || !acquisitionType || !mode || !eventKey || seen.has(eventKey)) return history;
      seen.add(eventKey);
      const displayStage = Number(raw.displayStage);
      history.push(keepUnknownFields(raw, {
        eventKey,
        sequence: history.length + 1,
        timestamp: typeof raw.timestamp === "string" ? raw.timestamp : new Date(0).toISOString(),
        mode,
        source: typeof raw.source === "string" ? raw.source : "normal",
        vehicleId,
        acquisitionType,
        displayForm: typeof raw.displayForm === "string" ? raw.displayForm : null,
        displayStage: Number.isInteger(displayStage) && displayStage >= 1 && displayStage <= 5 ? displayStage : null
      }));
      return history;
    }, []);
  }

  const collectionCategoryKeys = ["vehicle", "robot", "super-robot", "equipment", "medal", "buddy", "beast"];
  // Data saved before a category existed simply gets an empty order for it.
  function normalizeCollectionSceneOrder(value) {
    return Object.fromEntries(collectionCategoryKeys.map((key) => [key, Array.isArray(value?.[key]) ? value[key].filter((id) => Number.isInteger(id) && id >= 0 && id < MAX_VEHICLE_SLOTS) : []]));
  }
  function normalizeCollectionManualOrder(value) {
    const result = {};
    for (const key of collectionCategoryKeys) {
      const entry = value?.[key];
      if (!Array.isArray(entry?.order) || !Number.isSafeInteger(entry.sequence) || entry.sequence < 0) continue;
      result[key] = { order: [...new Set(entry.order.filter(id => Number.isInteger(id) && id >= 0 && id < MAX_VEHICLE_SLOTS))], sequence: entry.sequence };
    }
    return result;
  }
  function normalizeProfile(value) {
    if (!value || typeof value !== "object" || !value.profileId) return null;
    const profile = emptyProfile(
      normalizeDisplayName(value.displayName) || "プレイヤー",
      String(value.profileId),
      value.createdAt || new Date(0).toISOString()
    );
    profile.updatedAt = value.updatedAt || profile.createdAt;
    profile.collection.stages = Array.isArray(value.collection?.stages) ? clone(value.collection.stages) : null;
    profile.progress.rewardProgressPhase1 = Array.isArray(value.progress?.rewardProgressPhase1) ? clone(value.progress.rewardProgressPhase1) : null;
    profile.progress.recentVehicles = Array.isArray(value.progress?.recentVehicles) ? clone(value.progress.recentVehicles) : [];
    profile.progress.topCollectionLastUsedJst = typeof value.progress?.topCollectionLastUsedJst === "string" ? value.progress.topCollectionLastUsedJst : null;
    profile.progress.openingMovieLastPlayedJst = typeof value.progress?.openingMovieLastPlayedJst === "string" ? value.progress.openingMovieLastPlayedJst : null;
    profile.progress.collectionGuideLastShownJst = typeof value.progress?.collectionGuideLastShownJst === "string" ? value.progress.collectionGuideLastShownJst : null;
    profile.progress.capsulePowerUpShownJst = typeof value.progress?.capsulePowerUpShownJst === "string" ? value.progress.capsulePowerUpShownJst : null;
    profile.progress.vehicleNewsShownJst = typeof value.progress?.vehicleNewsShownJst === "string" ? value.progress.vehicleNewsShownJst : null;
    profile.progress.questBonusClaimDate = typeof value.progress?.questBonusClaimDate === "string" ? value.progress.questBonusClaimDate : null;
    profile.progress.timeEnergy = normalizeTimeEnergy(value.progress?.timeEnergy);
    profile.progress.incubator = value.progress?.incubator && typeof value.progress.incubator === "object" ? clone(value.progress.incubator) : null;
    profile.progress.fusionLab = value.progress?.fusionLab && typeof value.progress.fusionLab === "object" ? clone(value.progress.fusionLab) : null;
    // MQ-71：使っていない子の保存は変えないよう、あるときだけ写す。中身は home-quest.js が読む。
    if (value.progress?.homeQuests && typeof value.progress.homeQuests === "object") profile.progress.homeQuests = clone(value.progress.homeQuests);
    profile.progress.dailyMission = normalizeDailyMission(value.progress?.dailyMission);
    profile.progress.collectionSceneOrder = normalizeCollectionSceneOrder(value.progress?.collectionSceneOrder);
    profile.progress.collectionManualOrder = normalizeCollectionManualOrder(value.progress?.collectionManualOrder);
    const collectionCategorySeen = value.progress?.collectionCategorySeen;
    profile.progress.collectionCategorySeen = Array.isArray(collectionCategorySeen)
      ? [...new Set(collectionCategorySeen.filter((item) => collectionCategoryKeys.includes(item)))]
      : null;
    profile.progress.legacyHistory = value.progress?.legacyHistory ?? null;
    profile.progress.legacyRanking = value.progress?.legacyRanking ?? null;
    profile.acquisitionHistory = normalizeAcquisitionHistory(value.acquisitionHistory);
    profile.levelAcknowledged = Number.isInteger(value.levelAcknowledged) && value.levelAcknowledged >= 1 && value.levelAcknowledged <= 50 ? value.levelAcknowledged : null;
    profile.energyCapsuleCount = Number.isInteger(value.energyCapsuleCount) ? Math.max(0, Math.min(99, value.energyCapsuleCount)) : 0;
    profile.energyCapsuleAwardedLevel = Number.isInteger(value.energyCapsuleAwardedLevel) && value.energyCapsuleAwardedLevel >= 1 && value.energyCapsuleAwardedLevel <= 50 ? value.energyCapsuleAwardedLevel : null;
    profile.pointLedger = value.pointLedger && Number.isSafeInteger(value.pointLedger.total) && value.pointLedger.total >= 0 && Array.isArray(value.pointLedger.observedProgress)
      ? clone(value.pointLedger) : null;
    const best = Number(value.bestRecords?.bestTimeMs);
    profile.bestRecords.bestTimeMs = Number.isFinite(best) && best > 0 ? best : null;
    profile.enabledModes = value.enabledModes && typeof value.enabledModes === "object" ? clone(value.enabledModes) : {};
    profile.energyMultipliers = value.energyMultipliers && typeof value.energyMultipliers === "object" ? clone(value.energyMultipliers) : {};
    profile.dailyTargetCounts = value.dailyTargetCounts && typeof value.dailyTargetCounts === "object" ? clone(value.dailyTargetCounts) : {};
    profile.freePlayEnabled = value.freePlayEnabled === true;
    profile.freePlayEnergyMode = value.freePlayEnergyMode === "almost-zero" ? "almost-zero" : "normal";
    keepUnknownFields(value.collection, profile.collection);
    keepUnknownFields(value.progress, profile.progress);
    keepUnknownFields(value.bestRecords, profile.bestRecords);
    return keepUnknownFields(value, profile);
  }

  // MQ-220：育成の記録は、ワールドごとに分ける。ロボットワールドの記録は、前からの場所（プロフィールの直下と progress）のまま。
  // ほかのワールドの記録は worlds[名前] に、同じ形で入れる。下の2つの一覧にある項目だけがワールドごとで、
  // ほかはすべて共通（学習、今日のクエスト、おうちクエスト、虹のクリスタルの光など）。
  // 育成の項目を増やすときは、ここに足す。足さない項目は共通になる（tests/world-records.test.cjs が、決め忘れを知らせる）。
  const ROBOT_WORLD = "robot";
  const WORLDS = Object.freeze([ROBOT_WORLD, "princess"]);
  const WORLD_FIELDS = Object.freeze(["collection", "acquisitionHistory", "pointLedger", "levelAcknowledged", "energyCapsuleCount", "energyCapsuleAwardedLevel"]);
  const WORLD_PROGRESS_FIELDS = Object.freeze(["rewardProgressPhase1", "recentVehicles", "timeEnergy", "incubator", "collectionSceneOrder", "collectionManualOrder", "collectionCategorySeen"]);
  const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
  function putField(target, name, value) { if (value === undefined) delete target[name]; else target[name] = value; }
  // 合体研究所は、クリスタルの光が共通で、合体の記録（fusions）だけがワールドごと。
  function withFusions(fusionLab, fusions) {
    if (fusions === undefined && fusionLab?.fusions === undefined) return fusionLab;
    const next = { ...fusionLab };
    putField(next, "fusions", fusions);
    return next;
  }
  // そのワールドで遊ぶときに見えるプロフィール。形はどのワールドも同じなので、使う側は今までどおり読み書きする。
  function profileInWorld(profile, world) {
    if (world === ROBOT_WORLD || !profile) return profile;
    const own = isObject(profile.worlds?.[world]) ? profile.worlds[world] : {};
    const fresh = emptyProfile(profile.displayName, profile.profileId, profile.createdAt);
    const view = { ...profile, progress: { ...profile.progress } };
    for (const name of WORLD_FIELDS) view[name] = own[name] ?? fresh[name];
    for (const name of WORLD_PROGRESS_FIELDS) view.progress[name] = own.progress?.[name] ?? fresh.progress[name];
    view.progress.fusionLab = withFusions(profile.progress.fusionLab, own.progress?.fusionLab?.fusions);
    return normalizeProfile(view);
  }
  // そのワールドで変えた内容を、もとのプロフィールに戻す。ほかのワールドの記録には触れない。
  function profileFromWorld(stored, view, world) {
    if (world === ROBOT_WORLD) return view;
    const take = (from, before) => {
      const own = { ...before, progress: { ...before?.progress } };
      for (const name of WORLD_FIELDS) putField(own, name, from[name]);
      for (const name of WORLD_PROGRESS_FIELDS) putField(own.progress, name, from.progress[name]);
      const fusions = from.progress.fusionLab?.fusions;
      if (fusions !== undefined) own.progress.fusionLab = { ...before?.progress?.fusionLab, fusions };
      return own;
    };
    const next = { ...view, progress: { ...view.progress } };
    for (const name of WORLD_FIELDS) putField(next, name, stored[name]);
    for (const name of WORLD_PROGRESS_FIELDS) putField(next.progress, name, stored.progress[name]);
    next.progress.fusionLab = withFusions(view.progress.fusionLab, stored.progress.fusionLab?.fusions);
    // まだ何もしていないワールドの入れ物は作らない（今までの子の保存を変えないため）。
    const before = stored.worlds?.[world], own = take(view, before);
    if (before !== undefined || JSON.stringify(own) !== JSON.stringify(take(profileInWorld({ ...stored, worlds: undefined }, world)))) {
      next.worlds = { ...stored.worlds, [world]: own };
    }
    return next;
  }

  // MQ-168：保存が、この版より新しい版のアプリで書かれたものかどうか。
  // 新しい版が保存の形を変えたあと、端末に残っていた古い版が読み違えたまま保存し直して、記録を壊すのを防ぐ。
  // 新しければ、この版は保存に書き込まない。番号のない保存・今の番号の保存・壊れた保存は、これまでどおり扱う。
  function isNewerSave(storage) {
    const version = parseJson(storage.getItem(keys.profiles), {})?.schemaVersion;
    return Number.isSafeInteger(version) && version > SCHEMA_VERSION;
  }

  function createProfileStorage(storage, options = {}) {
    if (!storage) throw new Error("storage is required");
    const now = options.now;
    const randomUUID = options.randomUUID || (globalThis.crypto && globalThis.crypto.randomUUID ? () => globalThis.crypto.randomUUID() : null);

    function readRegistry() {
      const parsed = parseJson(storage.getItem(keys.profiles), {});
      const profiles = Array.isArray(parsed.profiles) ? parsed.profiles.map(normalizeProfile).filter(Boolean) : [];
      return keepUnknownFields(parsed, { schemaVersion: SCHEMA_VERSION, profiles });
    }

    // MQ-154：このファイルの保存はすべてここを通る。失敗したら記録だけ残し、同じ例外をそのまま投げ直す。
    let saveOperation = "";
    let instanceSaveFailures = [];
    function recordSaveFailure(key, value, error) {
      try {
        const entry = saveFailureEntry(saveOperation, Object.keys(keys).find((name) => keys[name] === key) || "other", value, error, now);
        instanceSaveFailures = keepLastSaveFailures([...instanceSaveFailures, entry]);
        keepSaveFailure(entry, storage);
      } catch (_) {}
    }
    function setStoredItem(key, value) {
      try {
        storage.setItem(key, value);
      } catch (error) {
        recordSaveFailure(key, value, error);
        throw error;
      }
    }
    function withSaveOperationNames(api) {
      Object.keys(api).forEach((name) => {
        const original = api[name];
        if (typeof original !== "function") return;
        api[name] = function (...args) {
          const outer = saveOperation;
          if (!outer) saveOperation = name;
          try { return original.apply(this, args); } finally { saveOperation = outer; }
        };
      });
      return api;
    }
    function getSaveFailureDiagnosticsForStorage() {
      return instanceSaveFailures.map((entry) => ({ ...entry }));
    }
    function getStoredSaveFailureDiagnostics() {
      return readStoredSaveFailures(storage);
    }

    function writeRegistry(registry) {
      // MQ-168：新しい版の保存には書き込まない（失敗の記録にも残さない。保存領域の問題ではないため）。
      if (isNewerSave(storage)) throw Object.assign(new Error("save was written by a newer app"), { code: "newer_save" });
      setStoredItem(keys.profiles, JSON.stringify(keepUnknownFields(registry, { schemaVersion: SCHEMA_VERSION, profiles: registry.profiles })));
    }

    function listProfiles() {
      return clone(readRegistry().profiles);
    }

    // MQ-186：この画面（タブ・ウィンドウ）で遊んでいるプレイヤー。決めた後は、別の画面がプレイヤーを
    // 切り替えても、この部品の「選択中」は変わらない。画面が覚えている記録を、別の子に保存しないため。
    let boundProfileId = null;
    function bindActiveProfile() {
      boundProfileId = null;
      boundProfileId = ensureActiveProfile();
      return boundProfileId;
    }
    // 端末で選ばれているプレイヤーが、この画面のプレイヤーのままか。別の画面で切り替えた・消したときは false。
    function isBoundProfileSelected() {
      return boundProfileId === null || storage.getItem(keys.activeProfileId) === boundProfileId;
    }

    function getActiveProfileId() {
      const id = boundProfileId ?? storage.getItem(keys.activeProfileId);
      return id && readRegistry().profiles.some((profile) => profile.profileId === id) ? id : null;
    }

    function ensureActiveProfile() {
      const existing = getActiveProfileId();
      if (existing || boundProfileId) return existing;
      const first = readRegistry().profiles[0];
      if (!first) return null;
      setStoredItem(keys.activeProfileId, first.profileId);
      return first.profileId;
    }

    // MQ-220：この部品が読み書きするワールド。決めるまでは、今までどおりロボットワールド。保存はしない。
    // listProfiles と putProfile は、どのワールドでも保存されている形のまま扱う（クラウド保存が全部を運ぶため）。
    let world = ROBOT_WORLD;
    function getWorld() { return world; }
    function setWorld(name) {
      if (!WORLDS.includes(name)) throw new Error("unknown world");
      world = name;
    }

    function getActiveProfile() {
      const id = ensureActiveProfile();
      if (!id) return null;
      return clone(profileInWorld(readRegistry().profiles.find((profile) => profile.profileId === id) || null, world));
    }

    function setActiveProfile(profileId) {
      const id = String(profileId || "");
      if (!readRegistry().profiles.some((profile) => profile.profileId === id)) throw new Error("profile not found");
      setStoredItem(keys.activeProfileId, id);
      return id;
    }

    function mutateProfile(profileId, mutator) {
      const registry = readRegistry();
      const id = String(profileId || "");
      const index = registry.profiles.findIndex((profile) => profile.profileId === id);
      if (index < 0) throw new Error("profile not found");
      const stored = registry.profiles[index], profile = profileInWorld(stored, world);
      mutator(profile);
      profile.updatedAt = isoNow(now);
      registry.profiles[index] = normalizeProfile(profileFromWorld(stored, normalizeProfile(profile), world));
      writeRegistry(registry);
      return clone(profileInWorld(registry.profiles[index], world));
    }

    function setDisplayName(profileId, displayName) {
      const name = normalizeDisplayName(displayName);
      if (!name) throw new Error("display name is required");
      return mutateProfile(profileId, (profile) => { profile.displayName = name; });
    }

    // クラウドから受け取った1人分の記録を、同じIDのプロフィールとして入れる。ほかの子の記録は変えない。
    function putProfile(value) {
      const profile = normalizeProfile(value);
      if (!profile) throw new Error("invalid profile");
      const registry = readRegistry();
      const index = registry.profiles.findIndex((item) => item.profileId === profile.profileId);
      if (index < 0) registry.profiles.push(profile); else registry.profiles[index] = profile;
      writeRegistry(registry);
      return clone(profile);
    }

    function mutateActiveProfile(mutator) {
      const id = ensureActiveProfile();
      if (!id) throw new Error("active profile is missing");
      return mutateProfile(id, mutator);
    }

    function legacySnapshot() {
      const raw = {};
      Object.entries(legacyKeys).forEach(([name, key]) => { raw[name] = storage.getItem(key); });
      return raw;
    }

    function hasLegacyChildData() {
      return Object.values(legacySnapshot()).some((value) => value !== null);
    }

    function applyLegacySnapshot(profile, raw) {
      profile.progress.vehicleNewsShownJst = null; // 前からいる子
      const collection = parseJson(raw.collection);
      const rewardProgress = parseJson(raw.rewardProgressPhase1);
      const recentVehicles = parseJson(raw.recentVehicles);
      const history = parseJson(raw.history, raw.history);
      const ranking = parseJson(raw.ranking, raw.ranking);
      const bestTime = Number(raw.bestTime);
      profile.collection.stages = Array.isArray(collection) ? collection : null;
      profile.progress.rewardProgressPhase1 = Array.isArray(rewardProgress) ? rewardProgress : null;
      profile.progress.recentVehicles = Array.isArray(recentVehicles) ? recentVehicles : [];
      profile.progress.topCollectionLastUsedJst = raw.topCollectionLastUsedJst || null;
      profile.progress.legacyHistory = history;
      profile.progress.legacyRanking = ranking;
      profile.bestRecords.bestTimeMs = Number.isFinite(bestTime) && bestTime > 0 ? bestTime : null;
      return profile;
    }

    function createProfile(displayName, createOptions = {}) {
      const name = normalizeDisplayName(displayName);
      if (!name) throw new Error("display name is required");
      const timestamp = isoNow(now);
      const profile = emptyProfile(name, stableId(randomUUID), timestamp);
      if (createOptions.legacySnapshot) applyLegacySnapshot(profile, createOptions.legacySnapshot);
      else if (Array.isArray(createOptions.initialModeIds)) {
        for (const modeId of createOptions.initialModeIds) {
          if (typeof modeId !== "string" || !modeId) continue;
          profile.enabledModes[modeId] = true;
          profile.dailyTargetCounts[modeId] = 1;
        }
      }
      const registry = readRegistry();
      registry.profiles.push(profile);
      writeRegistry(registry);
      setStoredItem(keys.activeProfileId, profile.profileId);
      return clone(profile);
    }

    function migrateLegacyProfile(displayName) {
      const rawBefore = {
        profiles: storage.getItem(keys.profiles),
        activeProfileId: storage.getItem(keys.activeProfileId),
        migration: storage.getItem(keys.migration)
      };
      const copiedLegacy = legacySnapshot();
      try {
        const profile = createProfile(displayName, { legacySnapshot: copiedLegacy });
        const verified = getActiveProfile();
        if (!verified || JSON.stringify(verified) !== JSON.stringify(normalizeProfile(profile))) throw new Error("profile verification failed");
        const copiedKeys = Object.entries(copiedLegacy).filter(([, value]) => value !== null).map(([name]) => legacyKeys[name]);
        const migration = {
          migrationVersion: MIGRATION_VERSION,
          migrationCompleted: true,
          profileId: profile.profileId,
          migratedAt: isoNow(now),
          copiedKeys
        };
        setStoredItem(keys.migration, JSON.stringify(migration));
        const migrationCheck = parseJson(storage.getItem(keys.migration));
        if (!migrationCheck?.migrationCompleted || migrationCheck.profileId !== profile.profileId) throw new Error("migration verification failed");
        return { profile: verified, migration: migrationCheck };
      } catch (error) {
        Object.entries(rawBefore).forEach(([name, value]) => {
          const key = keys[name];
          if (value === null) storage.removeItem(key); else setStoredItem(key, value);
        });
        throw error;
      }
    }

    function getMigrationState() {
      return clone(parseJson(storage.getItem(keys.migration)));
    }

    function getCollectionStages() { return clone(getActiveProfile()?.collection.stages ?? null); }
    function setCollectionStages(value) { return mutateActiveProfile((profile) => { profile.collection.stages = Array.isArray(value) ? keepSavedTail(profile.collection.stages, clone(value)) : null; }); }

    // Points are a permanent, profile-owned record. The first snapshot is valued
    // once at migration; later changes credit only the positive difference between
    // the previous and current vehicle state under the CURRENT ruleset.
    // Repricing past progress therefore never changes the stored total.
    function vehiclePointValue(raw) {
      if (!raw?.discovered) return 0;
      const stage = Math.max(2, Math.min(5, Math.floor(Number(raw.stage) || 2)));
      const medal = raw.masterMedal === true;
      const friendly = raw.friendly === true || stage > 2 || medal;
      const hearts = friendly ? 5 : Math.max(0, Math.min(5, Math.floor(Number(raw.friendship) || 0)));
      let points = 5 + hearts * 2 + (friendly ? 10 : 0);
      const thresholds = [30, 50, 100, 200];
      const bonuses = [30, 50, 100, 200];
      const completed = medal ? 4 : stage - 2;
      for (let i = 0; i < completed; i += 1) points += thresholds[i] + bonuses[i];
      if (medal && raw.egg === true) points += 500;
      if (medal && raw.egg === true && raw.hatched === true && Number(raw.energy) >= 200) {
        points += Math.max(0, Math.min(300, Math.floor(Number(raw.fusionEnergy) || 0)));
        if (Number(raw.fusionEnergy) >= 300) points += Math.max(0, Math.min(1000, Math.floor(Number(raw.beastEnergy) || 0)));
      }
      if (friendly) points += Math.max(0, Math.min(medal ? (raw.egg === true ? 200 : 500) : thresholds[completed], Math.floor(Number(raw.energy) || 0)));
      return points;
    }
    function getLevelAcknowledged() { return getActiveProfile()?.levelAcknowledged ?? null; }
    function setLevelAcknowledged(level) { if (!Number.isInteger(level) || level < 1 || level > 50) throw new RangeError("invalid level"); return mutateActiveProfile((profile) => { profile.levelAcknowledged = level; }); }
    function getEnergyCapsuleCount() { return getActiveProfile()?.energyCapsuleCount ?? 0; }
    // Existing players begin at their last acknowledged level; pending level-ups
    // are granted once, and an existing inventory is never retroactively inflated.
    function awardEnergyCapsulesThroughLevel(level) {
      if (!Number.isInteger(level) || level < 1 || level > 50) throw new RangeError("invalid level");
      let added = 0;
      mutateActiveProfile((profile) => {
        const previous = profile.energyCapsuleAwardedLevel ?? (profile.levelAcknowledged ?? level);
        if (level <= previous) { profile.energyCapsuleAwardedLevel = previous; return; }
        added = Math.min(99 - profile.energyCapsuleCount, level - previous);
        profile.energyCapsuleCount += added;
        profile.energyCapsuleAwardedLevel = level;
      });
      return added;
    }
    function consumeEnergyCapsule() {
      if (!getEnergyCapsuleCount()) return false;
      mutateActiveProfile((profile) => {
        if (profile.energyCapsuleCount < 1) throw new Error("no energy capsule");
        profile.energyCapsuleCount -= 1;
      });
      return true;
    }
    function getPointLedger() { return clone(getActiveProfile()?.pointLedger ?? null); }
    function initializePointLedger(progress) {
      if (!Array.isArray(progress)) throw new Error("point migration requires collection progress");
      return mutateActiveProfile((profile) => {
        if (profile.pointLedger) return;
        const observedProgress = keepSavedTail(profile.progress.rewardProgressPhase1, clone(progress));
        const total = observedProgress.reduce((sum, item) => sum + vehiclePointValue(item), 0);
        profile.pointLedger = { schemaVersion: 1, total, initialPoints: total, observedProgress, nextSequence: 1,
          recentEvents: [{ id: "migration-v1", type: "initial-migration", points: total }] };
      }).pointLedger;
    }
    function commitRewardProgressWithPoints(progress, { consumeEnergyCapsule = false, questBonusClaimDate = null, incubator = undefined, fusionLab = undefined, homeQuests = undefined } = {}) {
      if (!Array.isArray(progress)) throw new Error("reward progress array required");
      return mutateActiveProfile((profile) => {
        if (questBonusClaimDate) {
          if (profile.progress.questBonusClaimDate === questBonusClaimDate) throw new Error("quest bonus already claimed today");
          profile.progress.questBonusClaimDate = questBonusClaimDate;
          // Reopen the single daily browse slot, without accumulating rights.
          if (profile.progress.topCollectionLastUsedJst === questBonusClaimDate) profile.progress.topCollectionLastUsedJst = null;
        }
        if (consumeEnergyCapsule) {
          if (profile.energyCapsuleCount < 1) throw new Error("no energy capsule to use");
          profile.energyCapsuleCount -= 1;
        }
        if (!profile.pointLedger) {
          // Never silently create a zero-point ledger if initialization was skipped.
          // Recover the previous saved state as the migration baseline.
          const baseline = Array.isArray(profile.progress.rewardProgressPhase1) ? profile.progress.rewardProgressPhase1 : [];
          const total = baseline.reduce((sum, item) => sum + vehiclePointValue(item), 0);
          profile.pointLedger = { schemaVersion: 1, total, initialPoints: total,
            observedProgress: clone(baseline), nextSequence: 1,
            recentEvents: [{ id: "migration-v1", type: "initial-migration", points: total }] };
        }
        const ledger = profile.pointLedger;
        const old = ledger.observedProgress;
        for (let i = 0; i < progress.length; i += 1) {
          const delta = Math.max(0, vehiclePointValue(progress[i]) - vehiclePointValue(old[i]));
          if (!delta) continue;
          ledger.total += delta;
          ledger.recentEvents.push({ id: "earned-" + ledger.nextSequence++, type: "progress", vehicleIndex: i, points: delta });
        }
        // Events are an inspection log; lifetime totals never depend on truncation.
        if (ledger.recentEvents.length > 500) ledger.recentEvents = ledger.recentEvents.slice(-500);
        ledger.observedProgress = keepSavedTail(old, clone(progress));
        profile.progress.rewardProgressPhase1 = keepSavedTail(profile.progress.rewardProgressPhase1, clone(progress));
        if (incubator !== undefined) profile.progress.incubator = clone(incubator);
        if (fusionLab !== undefined) profile.progress.fusionLab = clone(fusionLab);
        if (homeQuests !== undefined) profile.progress.homeQuests = clone(homeQuests);
      }).pointLedger;
    }

    // Profile-scoped time energy. All commits update balance and vehicle progress
    // in one registry write. QA uses its separate storage key, never production progress.
    function getTimeEnergy() {
      const qa = getActiveQaState();
      return normalizeTimeEnergy(qa.qaEnabled ? qa.timeEnergy : getActiveProfile()?.progress.timeEnergy);
    }
    function mutateTimeEnergy(mutator) {
      const qa = getActiveQaState();
      if (qa.qaEnabled) {
        const state = normalizeTimeEnergy(qa.timeEnergy);
        const result = mutator(state, null);
        setActiveQaState({ ...qa, timeEnergy: state });
        return result;
      }
      let result;
      mutateActiveProfile((profile) => {
        profile.progress.timeEnergy = normalizeTimeEnergy(profile.progress.timeEnergy);
        result = mutator(profile.progress.timeEnergy, profile);
      });
      return result;
    }
    function creditTimeEnergy(amount, eventId) {
      if (!Number.isSafeInteger(amount) || amount <= 0 || typeof eventId !== "string" || !eventId) throw new Error("invalid time energy credit");
      return mutateTimeEnergy((state) => {
        if (state.completed.some((item) => item.id === "credit:" + eventId)) return false;
        if (!Number.isSafeInteger(state.balance + amount)) throw new Error("time energy overflow");
        state.balance += amount;
        state.completed.push({ id:"credit:" + eventId, amount, vehicleIndex:-1 });
        state.completed = state.completed.slice(-100);
        return true;
      });
    }
    function beginTimeEnergyAllocation(eventId, deadline) {
      if (typeof eventId !== "string" || !eventId || !Number.isFinite(deadline)) throw new Error("invalid allocation");
      return mutateTimeEnergy((state) => {
        if (state.allocation) return clone(state.allocation);
        if (!state.balance) return null;
        if (state.completed.some((item) => item.id === eventId)) return null;
        state.allocation = { id:eventId, amount:state.balance, deadline, vehicleIndex:null };
        return clone(state.allocation);
      });
    }
    function lockTimeEnergyVehicle(eventId, vehicleIndex) {
      if (!Number.isInteger(vehicleIndex) || vehicleIndex < 0 || vehicleIndex >= MAX_VEHICLE_SLOTS) throw new Error("invalid vehicle");
      return mutateTimeEnergy((state) => {
        const allocation = state.allocation;
        if (!allocation || allocation.id !== eventId) return null;
        if (allocation.vehicleIndex === null) allocation.vehicleIndex = vehicleIndex;
        return clone(allocation);
      });
    }
    function commitTimeEnergyAllocation(eventId, nextProgress, expectedPrevious = null, { incubator = undefined } = {}) {
      if (!isVehicleList(nextProgress) || nextProgress.some((item) => !item || typeof item !== "object")) throw new Error("invalid progress");
      const qa = getActiveQaState();
      if (qa.qaEnabled) {
        const state = normalizeTimeEnergy(qa.timeEnergy);
        if (state.completed.some((item) => item.id === eventId)) return false;
        const allocation = state.allocation;
        if (!allocation || allocation.id !== eventId || allocation.vehicleIndex === null) return false;
        if (state.balance < allocation.amount) throw new Error("insufficient time energy");
        const before = Array.isArray(qa.timeEnergyRewardProgress) ? qa.timeEnergyRewardProgress : getRewardProgress();
        if (expectedPrevious && Array.isArray(before) && JSON.stringify(before[allocation.vehicleIndex]) !== JSON.stringify(expectedPrevious)) throw new Error("stale QA vehicle progress");
        state.balance -= allocation.amount;
        state.completed.push({ id:eventId, amount:allocation.amount, vehicleIndex:allocation.vehicleIndex });
        state.completed = state.completed.slice(-100);
        state.allocation = null;
        // The QA ledger and its vehicle state must be saved in the SAME QA-key write.
        setActiveQaState({ ...qa, timeEnergy:state, timeEnergyRewardProgress:clone(nextProgress), ...(incubator !== undefined ? { incubator:clone(incubator) } : {}) });
        return true;
      }
      return mutateTimeEnergy((state, profile) => {
        if (state.completed.some((item) => item.id === eventId)) return false;
        const allocation = state.allocation;
        if (!allocation || allocation.id !== eventId || allocation.vehicleIndex === null) return false;
        if (state.balance < allocation.amount) throw new Error("insufficient time energy");
        const saved = profile.progress.rewardProgressPhase1;
        if (!isVehicleList(saved)) throw new Error("missing vehicle progress");
        const index = allocation.vehicleIndex;
        if (index >= nextProgress.length) throw new Error("invalid vehicle");
        // 台数が違っても、この版が知っている範囲だけを比べる。
        const before = vehicleListView(saved, nextProgress.length, emptyVehicleProgress);
        if (expectedPrevious && JSON.stringify(before[index]) !== JSON.stringify(expectedPrevious)) throw new Error("stale vehicle progress");
        if (JSON.stringify(before.filter((_, i) => i !== index)) !== JSON.stringify(nextProgress.filter((_, i) => i !== index))) throw new Error("unrelated vehicle progress changed");
        state.balance -= allocation.amount;
        state.completed.push({ id:eventId, amount:allocation.amount, vehicleIndex:index });
        state.completed = state.completed.slice(-100);
        state.allocation = null;
        // Shares the point-ledger semantics of commitRewardProgressWithPoints.
        if (!profile.pointLedger) {
          const baseline = saved;
          const total = baseline.reduce((sum, item) => sum + vehiclePointValue(item), 0);
          profile.pointLedger = { schemaVersion:1, total, initialPoints:total, observedProgress:clone(baseline), nextSequence:1, recentEvents:[] };
        }
        const ledger = profile.pointLedger;
        if (!Array.isArray(ledger.observedProgress)) throw new Error("invalid point ledger");
        const delta = Math.max(0, vehiclePointValue(nextProgress[index]) - vehiclePointValue(ledger.observedProgress[index]));
        if (delta) {
          ledger.total += delta;
          ledger.recentEvents.push({ id:"earned-" + ledger.nextSequence++, type:"progress", vehicleIndex:index, points:delta });
          if (ledger.recentEvents.length > 500) ledger.recentEvents = ledger.recentEvents.slice(-500);
        }
        ledger.observedProgress = keepSavedTail(ledger.observedProgress, clone(nextProgress));
        profile.progress.rewardProgressPhase1 = keepSavedTail(saved, clone(nextProgress));
        if (incubator !== undefined) profile.progress.incubator = clone(incubator);
        // The collection stages are refreshed by the existing collection sync path.
        return true;
      });
    }
    function getIncubator() { return clone(getActiveProfile()?.progress.incubator ?? null); }
    function setIncubator(value) { return mutateActiveProfile(profile => { profile.progress.incubator = clone(value); }); }
    function getFusionLab() { return clone(getActiveProfile()?.progress.fusionLab ?? null); }
    function setFusionLab(value) { return mutateActiveProfile(profile => { profile.progress.fusionLab = clone(value); }); }
    // QAモードの間は、登録も記録もQA用の控え（子どもごと）だけを読み書きし、本当の記録に触れない。
    function getHomeQuests(profileId = ensureActiveProfile()) {
      const qa = getActiveQaState();
      if (qa.qaEnabled) return qa.homeQuests?.[profileId] ?? null;
      return clone(readRegistry().profiles.find((profile) => profile.profileId === profileId)?.progress.homeQuests ?? null);
    }
    // change(おうちクエスト) が { state } を返す。途中で失敗したら何も変わらず、やり直しても二重にならない（MQ-71）。
    function updateHomeQuests(profileId, change) {
      const qa = getActiveQaState();
      if (qa.qaEnabled) {
        const result = change(clone(qa.homeQuests?.[profileId] ?? null));
        setActiveQaState({ ...qa, homeQuests: { ...qa.homeQuests, [profileId]: clone(result.state) } });
        return result;
      }
      let result = null;
      mutateProfile(profileId, (profile) => {
        result = change(clone(profile.progress.homeQuests ?? null));
        profile.progress.homeQuests = clone(result.state);
      });
      return result;
    }
    function getRewardProgress() { return clone(getActiveProfile()?.progress.rewardProgressPhase1 ?? null); }
    function setRewardProgress(value) { return mutateActiveProfile((profile) => { profile.progress.rewardProgressPhase1 = Array.isArray(value) ? keepSavedTail(profile.progress.rewardProgressPhase1, clone(value)) : null; }); }
    function getProgressSnapshot() {
      return { rewardProgress: getRewardProgress(), collection: getCollectionStages() };
    }
    function restoreProgressSnapshot(snapshot) {
      if (!snapshot || typeof snapshot !== "object") throw new Error("progress snapshot is required");
      return mutateActiveProfile((profile) => {
        profile.progress.rewardProgressPhase1 = Array.isArray(snapshot.rewardProgress) ? clone(snapshot.rewardProgress) : null;
        profile.collection.stages = Array.isArray(snapshot.collection) ? clone(snapshot.collection) : null;
      });
    }
    function getRecentVehicles() { return clone(getActiveProfile()?.progress.recentVehicles ?? []); }
    function setRecentVehicles(value) { return mutateActiveProfile((profile) => { profile.progress.recentVehicles = Array.isArray(value) ? clone(value) : []; }); }
    function getBestTime() { return getActiveProfile()?.bestRecords.bestTimeMs ?? null; }
    function setBestTime(value) { return mutateActiveProfile((profile) => { const n = Number(value); profile.bestRecords.bestTimeMs = Number.isFinite(n) && n > 0 ? n : null; }); }
    function getTopCollectionLastUsedJst() { return getActiveProfile()?.progress.topCollectionLastUsedJst ?? null; }
    function setTopCollectionLastUsedJst(value, profileId = getActiveProfile()?.profileId) { return mutateProfile(profileId, (profile) => { profile.progress.topCollectionLastUsedJst = value ? String(value) : null; }); }
    function getOpeningMovieLastPlayedJst() { return getActiveProfile()?.progress.openingMovieLastPlayedJst ?? null; }
    function setOpeningMovieLastPlayedJst(value) { return mutateActiveProfile((profile) => { profile.progress.openingMovieLastPlayedJst = value ? String(value) : null; }); }
    function getCollectionGuideLastShownJst() { return getActiveProfile()?.progress.collectionGuideLastShownJst ?? null; }
    function setCollectionGuideLastShownJst(value) { return mutateActiveProfile((profile) => { profile.progress.collectionGuideLastShownJst = value ? String(value) : null; }); }
    function getCapsulePowerUpShownJst() { return getActiveProfile()?.progress.capsulePowerUpShownJst ?? null; }
    // お知らせを見た印と、プレゼントのカプセルを、いっしょに1回だけ保存する。ふえた数を返す。
    function finishCapsulePowerUp(date, gift) {
      let added = 0;
      mutateActiveProfile((profile) => {
        if (profile.progress.capsulePowerUpShownJst) return;
        profile.progress.capsulePowerUpShownJst = String(date);
        added = Math.min(99 - profile.energyCapsuleCount, gift);
        profile.energyCapsuleCount += added;
      });
      return added;
    }
    function setCapsulePowerUpShownJst(value) { return mutateActiveProfile((profile) => { profile.progress.capsulePowerUpShownJst = value ? String(value) : null; }); }
    function getVehicleNewsShownJst() { return getActiveProfile()?.progress.vehicleNewsShownJst ?? null; }
    function setVehicleNewsShownJst(value) { return mutateActiveProfile((profile) => { profile.progress.vehicleNewsShownJst = value ? String(value) : null; }); }
    function getQuestBonusClaimDate() { return getActiveProfile()?.progress.questBonusClaimDate ?? null; }
    function getDailyMission() {
      const mission = getActiveProfile()?.progress.dailyMission;
      return clone(mission && typeof mission === "object" ? mission : { date:null, completedCounts:{} });
    }
    function setDailyMission(value) {
      const mission = value && typeof value === "object" ? value : {};
      return mutateActiveProfile((profile) => {
        // 呼び出し元が渡した知らない項目を優先する。保存済みの知らない項目は、同じ日付の記録を
        // 書き直すときだけ引き継ぐ。日付が変わった記録には、前の日の項目を持ち越さない（MQ-151）。
        const stored = profile.progress.dailyMission;
        const next = normalizeDailyMission(mission);
        if (next.date !== null && stored && typeof stored === "object" && stored.date === next.date) keepUnknownFields(stored, next, DAILY_MISSION_FIELD_NAMES);
        profile.progress.dailyMission = next;
      });
    }
    function getProfileLearningSettings(profileId) {
      const id = String(profileId || "");
      const profile = readRegistry().profiles.find((item) => item.profileId === id);
      if (!profile) throw new Error("profile not found");
      return clone({
        enabledModes: profile.enabledModes || {},
        energyMultipliers: profile.energyMultipliers || {},
        dailyTargetCounts: profile.dailyTargetCounts || {},
        freePlayEnabled: profile.freePlayEnabled === true,
        freePlayEnergyMode: profile.freePlayEnergyMode === "almost-zero" ? "almost-zero" : "normal"
      });
    }
    function setProfileLearningSettings(profileId, value) {
      const settings = value && typeof value === "object" ? value : {};
      return mutateProfile(profileId, (profile) => {
        profile.enabledModes = settings.enabledModes && typeof settings.enabledModes === "object" ? clone(settings.enabledModes) : {};
        profile.energyMultipliers = settings.energyMultipliers && typeof settings.energyMultipliers === "object" ? clone(settings.energyMultipliers) : {};
        profile.dailyTargetCounts = settings.dailyTargetCounts && typeof settings.dailyTargetCounts === "object" ? clone(settings.dailyTargetCounts) : {};
        profile.freePlayEnabled = settings.freePlayEnabled === true;
        profile.freePlayEnergyMode = settings.freePlayEnergyMode === "almost-zero" ? "almost-zero" : "normal";
      });
    }

    function getCollectionSceneOrder() {
      return normalizeCollectionSceneOrder(getActiveProfile()?.progress?.collectionSceneOrder);
    }
    function setCollectionSceneOrder(value) {
      return mutateActiveProfile((profile) => {
        profile.progress.collectionSceneOrder = normalizeCollectionSceneOrder(value);
      });
    }

    function getCollectionManualOrder() {
      return normalizeCollectionManualOrder(getActiveProfile()?.progress?.collectionManualOrder);
    }
    function setCollectionManualOrder(kind, entry) {
      const normalized = normalizeCollectionManualOrder({ [kind]: entry });
      if (!normalized[kind]) throw new Error("invalid collection manual order");
      return mutateActiveProfile(profile => {
        profile.progress.collectionManualOrder = { ...normalizeCollectionManualOrder(profile.progress.collectionManualOrder), ...normalized };
      });
    }
    function getCollectionCategorySeen() {
      const value = getActiveProfile()?.progress?.collectionCategorySeen;
      return Array.isArray(value) ? clone(value) : null;
    }
    function setCollectionCategorySeen(value) {
      const next = Array.isArray(value) ? [...new Set(value.filter((item) => collectionCategoryKeys.includes(item)))] : [];
      return mutateActiveProfile((profile) => {
        profile.progress.collectionCategorySeen = next;
      });
    }

    function getAcquisitionHistory() { return clone(getActiveProfile()?.acquisitionHistory ?? []); }
    function appendAcquisitionHistory(entry) {
      if (!entry || typeof entry !== "object") throw new Error("acquisition entry is required");
      const vehicleId = typeof entry.vehicleId === "string" ? entry.vehicleId : "";
      const acquisitionType = typeof entry.acquisitionType === "string" ? entry.acquisitionType : "";
      const mode = typeof entry.mode === "string" ? entry.mode : "";
      const source = typeof entry.source === "string" ? entry.source : "normal";
      const eventKey = typeof entry.eventKey === "string" ? entry.eventKey : `${vehicleId}:${acquisitionType}`;
      const displayStage = Number(entry.displayStage);
      if (!vehicleId || !acquisitionType || !mode || !eventKey) throw new Error("acquisition entry is incomplete");
      let added = false;
      let record = null;
      mutateActiveProfile((profile) => {
        const history = normalizeAcquisitionHistory(profile.acquisitionHistory);
        const duplicate = history.find((item) => item.eventKey === eventKey);
        if (duplicate) { record = duplicate; profile.acquisitionHistory = history; return; }
        record = {
          eventKey,
          sequence: history.length + 1,
          timestamp: isoNow(now),
          mode,
          source,
          vehicleId,
          acquisitionType,
          displayForm: typeof entry.displayForm === "string" ? entry.displayForm : null,
          displayStage: Number.isInteger(displayStage) && displayStage >= 1 && displayStage <= 5 ? displayStage : null
        };
        history.push(record);
        profile.acquisitionHistory = history;
        added = true;
      });
      return { added, record: clone(record) };
    }

    function resetActiveProfileData() {
      return mutateActiveProfile((profile) => {
        profile.collection = { stages: null };
        profile.progress = { timeEnergy: { balance:0, allocation:null, completed:[] }, rewardProgressPhase1: null, recentVehicles: [], topCollectionLastUsedJst: null, openingMovieLastPlayedJst: null, collectionGuideLastShownJst: null, capsulePowerUpShownJst: null, vehicleNewsShownJst: isoNow(now).slice(0, 10), dailyMission: { date:null, completedCounts:{} }, questBonusClaimDate: null, collectionSceneOrder: normalizeCollectionSceneOrder(), collectionManualOrder: {}, collectionCategorySeen: [], legacyHistory: null, legacyRanking: null };
        profile.bestRecords = { bestTimeMs: null };
        profile.acquisitionHistory = [];
        profile.pointLedger = null;
        profile.levelAcknowledged = null;
        profile.energyCapsuleCount = 0;
        profile.energyCapsuleAwardedLevel = null;
      });
    }

    function readQaState() {
      const parsed = parseJson(storage.getItem(keys.qaState), {});
      return parsed && typeof parsed === "object" ? parsed : {};
    }

    function getActiveQaState() {
      const id = getActiveProfileId();
      return id ? clone(readQaState()[id] || {}) : {};
    }

    function setActiveQaState(value) {
      const id = getActiveProfileId();
      if (!id) throw new Error("active profile is missing");
      const all = readQaState();
      all[id] = clone(value || {});
      setStoredItem(keys.qaState, JSON.stringify(all));
    }

    const api = withSaveOperationNames({
      keys, legacyKeys, schemaVersion: SCHEMA_VERSION, migrationVersion: MIGRATION_VERSION, isNewerSave: () => isNewerSave(storage),
      listProfiles, getActiveProfileId, ensureActiveProfile, bindActiveProfile, isBoundProfileSelected, getWorld, setWorld, getActiveProfile, setActiveProfile, setDisplayName, putProfile,
      hasLegacyChildData, legacySnapshot, createProfile, migrateLegacyProfile, getMigrationState,
      getCollectionStages, setCollectionStages, getRewardProgress, setRewardProgress, getIncubator, setIncubator, getFusionLab, setFusionLab, getHomeQuests, updateHomeQuests,
      getTimeEnergy, creditTimeEnergy, beginTimeEnergyAllocation, lockTimeEnergyVehicle, commitTimeEnergyAllocation,
      getPointLedger, initializePointLedger, commitRewardProgressWithPoints,
      getLevelAcknowledged, setLevelAcknowledged,
      getEnergyCapsuleCount, awardEnergyCapsulesThroughLevel, consumeEnergyCapsule,
      calculateVehiclePointValue: vehiclePointValue,
      getProgressSnapshot, restoreProgressSnapshot,
      getRecentVehicles, setRecentVehicles, getBestTime, setBestTime,
      getTopCollectionLastUsedJst, setTopCollectionLastUsedJst, getCollectionGuideLastShownJst, setCollectionGuideLastShownJst,
      getCapsulePowerUpShownJst, setCapsulePowerUpShownJst, finishCapsulePowerUp, getVehicleNewsShownJst, setVehicleNewsShownJst,
      getOpeningMovieLastPlayedJst, setOpeningMovieLastPlayedJst,
      getDailyMission, setDailyMission, getQuestBonusClaimDate,
      getProfileLearningSettings, setProfileLearningSettings,
      getCollectionSceneOrder, setCollectionSceneOrder, getCollectionManualOrder, setCollectionManualOrder,
      getCollectionCategorySeen, setCollectionCategorySeen,
      getAcquisitionHistory, appendAcquisitionHistory,
      resetActiveProfileData, getActiveQaState, setActiveQaState
    });
    api.getSaveFailureDiagnostics = getSaveFailureDiagnosticsForStorage;
    api.getStoredSaveFailureDiagnostics = getStoredSaveFailureDiagnostics;
    return api;
  }

  return { createProfileStorage, isNewerSave, rewardProgressFromCollectionStages, keys, legacyKeys, SCHEMA_VERSION, MIGRATION_VERSION, WORLDS, WORLD_FIELDS, WORLD_PROGRESS_FIELDS, getSaveFailureDiagnostics, recordSaveFailure, saveFailureStorageKey: SAVE_FAILURE_STORAGE_KEY };
});
