/* 子どもの記録をクラウドに控え、新しい端末に引き継ぐ。画面は family-account.js が担当する。
   子ども1人につき、使える端末は1台。端末の保存を主とし、おかしいときは消さずに止める。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MQFamilySync = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const STATE_KEY = "mq-family:sync-v1";
  const BACKUP_PREFIX = "mq-family:backup-v1:";
  const ADOPT_BACKUP_PREFIX = "mq-family:adopt-backup-v1:";
  const DOLCH_PARTS = ["", ".part2", ".part3"];
  const learningKey = (profileId) => `warizan-robot:learning-records-v1:${encodeURIComponent(profileId)}`;
  const VEHICLE_REQUESTS_KEY = "maique:vehicle-requests-v1";
  const STOPS = ["save_conflict", "save_decreased"];

  const dolchKey = (profileId, part) => `mq.dolch-test.v1.${encodeURIComponent(profileId)}${part}`;
  const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
  function parse(raw) { try { return JSON.parse(raw); } catch { return null; } }

  // 同じ内容かを見分けるための短い目印（cyrb53）。秘密を守る用途には使わない。
  function digest(text) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < text.length; i += 1) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }

  // MQ-154：保存に失敗したら記録し、同じ失敗をそのまま呼び出し元に伝える。記録の部品がなくても動く。
  function setItem(to, operation, key, value) {
    try {
      to.setItem(key, value);
    } catch (error) {
      try { globalThis.MQProfileStorage?.recordSaveFailure?.({ operation, target: "familySync", key, value, error, storage: to }); } catch (_) {}
      throw error;
    }
  }

  function memoryStorage() {
    const map = new Map();
    return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
  }

  function createFamilySync({ storage, createStore, readLinks, api, now = Date.now }) {
    const store = createStore(storage);
    let running = null;

    function readState() {
      const state = parse(storage.getItem(STATE_KEY));
      return state?.schemaVersion === 1 && isObject(state.users) ? state.users : {};
    }
    const userState = (userId) => ({ version: 0, core: null, mission: null, sent: [], savedAt: null, stopped: null, moved: false, ...readState()[userId] });
    function setUserState(userId, value) {
      setItem(storage, "setUserState", STATE_KEY, JSON.stringify({ schemaVersion: 1, users: { ...readState(), [userId]: value } }));
    }

    // 1人分の記録。プロフィールの外に保存されている記録（英単語テスト、学習の記録、のりものの希望）も含める。
    function snapshot(userId, from = storage, fromStore = store, profileId = readLinks()[userId]) {
      const profile = fromStore.listProfiles().find((item) => item.profileId === profileId);
      if (!profile) return null;
      delete profile.displayName;
      const dolch = {};
      for (const part of DOLCH_PARTS) {
        const history = parse(from.getItem(dolchKey(profileId, part)));
        if (isObject(history)) dolch[part || "part1"] = history;
      }
      // 記録がないうちは項目を作らない（前から控えてある内容を、変わったとみなさないため）。
      const learningRecords = parse(from.getItem(learningKey(profileId)));
      const requests = parse(from.getItem(VEHICLE_REQUESTS_KEY));
      const vehicleRequests = Array.isArray(requests) ? requests.filter((row) => row?.profileId === profileId) : [];
      return { ...profile, deviceRecords: { dolch, vehicleRequests, ...(isObject(learningRecords) ? { learningRecords } : {}) } };
    }

    function restore(profile, to, toStore, displayName) {
      const { deviceRecords, ...rest } = profile;
      for (const part of DOLCH_PARTS) {
        const history = deviceRecords?.dolch?.[part || "part1"];
        if (isObject(history)) setItem(to, "restoreDolch", dolchKey(profile.profileId, part), JSON.stringify(history));
      }
      if (isObject(deviceRecords?.learningRecords)) setItem(to, "restoreLearningRecords", learningKey(profile.profileId), JSON.stringify(deviceRecords.learningRecords));
      if (Array.isArray(deviceRecords?.vehicleRequests)) {
        const rows = parse(to.getItem(VEHICLE_REQUESTS_KEY)) ?? [];
        const others = rows.filter((row) => row?.profileId !== profile.profileId);
        setItem(to, "restoreVehicleRequests", VEHICLE_REQUESTS_KEY, JSON.stringify([...others, ...deviceRecords.vehicleRequests]));
      }
      toStore.putProfile({ ...rest, displayName });
    }

    // アプリを開くだけで変わる項目は、「遊んで変わった」とみなさない。
    function marks(profile) {
      const copy = JSON.parse(JSON.stringify(profile));
      const { completedCounts = {}, questRewardLevel } = copy.progress.dailyMission ?? {};
      const played = Object.values(completedCounts).some((count) => count > 0) || questRewardLevel !== undefined;
      const mission = played ? digest(JSON.stringify(copy.progress.dailyMission)) : null;
      delete copy.updatedAt;
      delete copy.levelAcknowledged;
      delete copy.energyCapsuleAwardedLevel;
      delete copy.progress.dailyMission;
      delete copy.progress.recentVehicles;
      delete copy.progress.openingMovieLastPlayedJst;
      delete copy.progress.collectionGuideLastShownJst;
      delete copy.progress.capsulePowerUpShownJst;
      return { core: digest(JSON.stringify(copy)), mission };
    }
    // 日付が変わって「今日のミッション」が空に戻っただけなら、変わっていない。
    const isDirty = (current, saved) => current.core !== saved.core || (current.mission !== null && current.mission !== saved.mission);
    const sameMarks = (a, b) => a.core === b.core && a.mission === b.mission;

    function marksOfSave(userId, save) {
      const memory = memoryStorage();
      const memoryStore = createStore(memory);
      restore(save.profile, memory, memoryStore, "-");
      return marks(snapshot(userId, memory, memoryStore));
    }

    // 開発者ツールで記録を一時的に差し替えている間は、送らず、受け取らない。
    function isPaused(profileId) {
      const qa = parse(storage.getItem(store.keys.qaState))?.[profileId];
      return isObject(qa) && Object.keys(qa).length > 0;
    }

    function accept(userId, saved, current) {
      setUserState(userId, { ...current, version: saved.version, savedAt: saved.savedAt, sent: [], stopped: null, moved: false });
    }

    async function send(userId) {
      const profile = snapshot(userId);
      const current = marks(profile);
      const state = userState(userId);
      // 応答が届かなくても、次に「自分が送った版」だと分かるように、送る前に書き留める。
      setUserState(userId, { ...state, sent: [...state.sent, current].slice(-10) });
      const { save } = await api("PUT", `users/${userId}/save`, { baseVersion: state.version, profile });
      accept(userId, save, current);
      return "saved";
    }

    async function saveUser(userId) {
      const profile = snapshot(userId);
      if (!profile || isPaused(profile.profileId)) return "skipped";
      const state = userState(userId);
      if (state.moved) return "moved";
      if (state.stopped) return "stopped";
      if (!isDirty(marks(profile), state)) return "current";
      try {
        return await send(userId);
      } catch (error) {
        if (error.code === "moved") { setMoved(userId, true); return "moved"; }
        if (!STOPS.includes(error.code)) throw error;
        const { save } = await api("GET", `users/${userId}/save`);
        const cloud = marksOfSave(userId, save);
        const latest = userState(userId);
        const mine = marks(snapshot(userId));
        if (sameMarks(cloud, mine)) { accept(userId, save, mine); return "saved"; }
        if (error.code === "save_conflict" && latest.sent.some((item) => sameMarks(item, cloud))) {
          setUserState(userId, { ...latest, ...cloud, version: save.version, savedAt: save.savedAt, sent: [] });
          return send(userId);
        }
        // 記録が減った、など。どちらの記録も変えずに止め、問い合わせてもらう。
        setUserState(userId, { ...latest, stopped: error.code });
        return "stopped";
      }
    }

    function setMoved(userId, moved) {
      const state = userState(userId);
      if (state.moved !== moved) setUserState(userId, { ...state, moved });
    }

    // 同時に2つ動かさない。動いている間の呼び出しは、終わってから実行する。
    function exclusive(task) {
      const next = (running ?? Promise.resolve()).catch(() => {}).then(task);
      running = next;
      return next;
    }

    // 前からこの端末にある記録を、その子の記録としてクラウドに写す。端末の記録は変えない。
    // クラウドから読み直し、別の端末でも同じ記録に戻せると確かめてから、子どもと対応させる。
    async function adoptProfile(userId, profileId, link) {
      const profile = snapshot(userId, storage, store, profileId);
      if (!profile) throw new Error("profile not found");
      if (isPaused(profileId)) throw Object.assign(new Error("paused"), { code: "paused" });
      const backupKey = ADOPT_BACKUP_PREFIX + profileId;
      if (storage.getItem(backupKey) === null) {
        const stored = parse(storage.getItem(store.keys.profiles)).profiles.find((item) => item?.profileId === profileId);
        setItem(storage, "adoptBackup", backupKey, JSON.stringify({ savedAt: now(), profile: { ...stored, deviceRecords: profile.deviceRecords } }));
      }
      const { save: existing } = await api("POST", `users/${userId}/device`, {});
      await api("PUT", `users/${userId}/save`, { baseVersion: existing?.version ?? 0, profile });
      const { save } = await api("GET", `users/${userId}/save`);
      const memory = memoryStorage();
      const memoryStore = createStore(memory);
      restore(save.profile, memory, memoryStore, "-");
      const expected = JSON.stringify(profile);
      if (JSON.stringify(save.profile) !== expected || JSON.stringify(snapshot(userId, memory, memoryStore, profileId)) !== expected) {
        throw Object.assign(new Error("adopted record differs"), { code: "adopt_mismatch" });
      }
      link(profileId);
      accept(userId, save, marks(profile));
    }

    return {
      adopt: (userId, profileId, link) => exclusive(() => adoptProfile(userId, profileId, link)),
      save: (userId) => exclusive(() => saveUser(userId)),
      setMoved,
      status(userId) {
        const { savedAt, stopped, moved } = userState(userId);
        return { savedAt, stopped, moved };
      },
      hasChanges(userId) {
        const profile = snapshot(userId);
        const state = userState(userId);
        return Boolean(profile) && !isPaused(profile.profileId) && !state.stopped && !state.moved && isDirty(marks(profile), state);
      },

      // この端末で遊ぶようにする。クラウドに記録があればその続きから、なければ新しい記録を先に控えてから始める。
      moveHere: (userId, nickname, createPlayer, link) => exclusive(async () => {
        const before = snapshot(userId);
        if (before && isPaused(before.profileId)) throw new Error("paused");
        let { save } = await api("POST", `users/${userId}/device`, {});
        if (!save) {
          const { displayName, ...profile } = createPlayer(nickname, createStore(memoryStorage()));
          await api("PUT", `users/${userId}/save`, { baseVersion: 0, profile: { ...profile, deviceRecords: { dolch: {}, vehicleRequests: [] } } });
          ({ save } = await api("GET", `users/${userId}/save`));
        }
        const state = userState(userId);
        const cloud = before && marksOfSave(userId, save);
        // この端末の記録のほうが新しい（クラウドは、この端末が最後に送ったまま）なら、置き換えずに続きを送る。
        if (before && !state.stopped && (save.version === state.version || state.sent.some((item) => sameMarks(item, cloud)))) {
          setMoved(userId, false);
          return;
        }
        // 前にこの端末で遊んでいた記録は、置き換える前に控える。
        if (before) setItem(storage, "moveHereBackup", BACKUP_PREFIX + userId, JSON.stringify({ savedAt: now(), profile: before }));
        restore(save.profile, storage, store, nickname);
        link(save.profile.profileId);
        accept(userId, save, marks(snapshot(userId)));
      })
    };
  }

  return { createFamilySync };
});
