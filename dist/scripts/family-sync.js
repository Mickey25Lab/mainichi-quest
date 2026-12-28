/* 子どもの記録をクラウドに控え、別の端末と受け渡す。画面は family-account.js が担当する。
   端末の保存を主とし、食い違ったときはどちらも消さずに保護者が選ぶ。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MQFamilySync = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const STATE_KEY = "mq-family:sync-v1";
  const BACKUP_PREFIX = "mq-family:backup-v1:";
  const DOLCH_PARTS = ["", ".part2", ".part3"];
  const VEHICLE_REQUESTS_KEY = "maique:vehicle-requests-v1";
  const CONFLICTS = ["save_conflict", "save_decreased"];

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
    const userState = (userId) => ({ version: 0, core: null, mission: null, sent: [], savedAt: null, conflict: null, ...readState()[userId] });
    function setUserState(userId, value) {
      storage.setItem(STATE_KEY, JSON.stringify({ schemaVersion: 1, users: { ...readState(), [userId]: value } }));
    }

    // 1人分の記録。プロフィールの外に保存されている記録（英単語テスト、のりものの希望）も含める。
    function snapshot(userId, from = storage, fromStore = store) {
      const profileId = readLinks()[userId];
      const profile = fromStore.listProfiles().find((item) => item.profileId === profileId);
      if (!profile) return null;
      delete profile.displayName;
      const dolch = {};
      for (const part of DOLCH_PARTS) {
        const history = parse(from.getItem(dolchKey(profileId, part)));
        if (isObject(history)) dolch[part || "part1"] = history;
      }
      const requests = parse(from.getItem(VEHICLE_REQUESTS_KEY));
      const vehicleRequests = Array.isArray(requests) ? requests.filter((row) => row?.profileId === profileId) : [];
      return { ...profile, deviceRecords: { dolch, vehicleRequests } };
    }

    function restore(profile, to, toStore, displayName) {
      const { deviceRecords, ...rest } = profile;
      for (const part of DOLCH_PARTS) {
        const history = deviceRecords?.dolch?.[part || "part1"];
        if (isObject(history)) to.setItem(dolchKey(profile.profileId, part), JSON.stringify(history));
      }
      if (Array.isArray(deviceRecords?.vehicleRequests)) {
        const rows = parse(to.getItem(VEHICLE_REQUESTS_KEY)) ?? [];
        const others = rows.filter((row) => row?.profileId !== profile.profileId);
        to.setItem(VEHICLE_REQUESTS_KEY, JSON.stringify([...others, ...deviceRecords.vehicleRequests]));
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
      setUserState(userId, { ...current, version: saved.version, savedAt: saved.savedAt, sent: [], conflict: null });
    }

    function receive(userId, save) {
      const profileId = readLinks()[userId];
      if (save.profile?.profileId !== profileId) throw new Error("profile mismatch");
      const displayName = store.listProfiles().find((item) => item.profileId === profileId)?.displayName;
      restore(save.profile, storage, store, displayName);
      accept(userId, save, marks(snapshot(userId)));
    }

    const counts = (profile) => ({ points: profile.pointLedger?.total ?? 0, acquisitions: profile.acquisitionHistory?.length ?? 0 });

    async function send(userId, options = {}) {
      const profile = snapshot(userId);
      if (isPaused(profile.profileId)) throw new Error("paused");
      const current = marks(profile);
      const state = userState(userId);
      // 応答が届かなくても、次に「自分が送った版」だと分かるように、送る前に書き留める。
      if (!options.acceptDecrease) setUserState(userId, { ...state, sent: [...state.sent, current].slice(-10) });
      const { save } = await api("PUT", `users/${userId}/save`, { baseVersion: options.baseVersion ?? state.version, acceptDecrease: options.acceptDecrease === true, profile });
      accept(userId, save, current);
      return "saved";
    }

    async function syncUser(userId, { canReceive = false } = {}) {
      const profile = snapshot(userId);
      if (!profile || isPaused(profile.profileId)) return "skipped";
      const state = userState(userId);
      if (state.conflict) return "conflict";
      if (!isDirty(marks(profile), state)) {
        if (!canReceive) return "current";
        const { save } = await api("GET", `users/${userId}/save`);
        if (!save || save.version <= state.version) return "current";
        // 待っている間に遊び始めていたら、置き換えない。
        if (!canReceive() || isPaused(profile.profileId) || isDirty(marks(snapshot(userId)), state)) return "later";
        receive(userId, save);
        return "received";
      }
      try {
        return await send(userId);
      } catch (error) {
        if (!CONFLICTS.includes(error.code)) throw error;
        const { save } = await api("GET", `users/${userId}/save`);
        const cloud = marksOfSave(userId, save);
        const latest = userState(userId);
        const mine = marks(snapshot(userId));
        if (sameMarks(cloud, mine)) { accept(userId, save, mine); return "saved"; }
        if (error.code === "save_conflict" && latest.sent.some((item) => sameMarks(item, cloud))) {
          setUserState(userId, { ...latest, ...cloud, version: save.version, savedAt: save.savedAt, sent: [] });
          return send(userId);
        }
        setUserState(userId, { ...latest, conflict: { reason: error.code, version: save.version, savedAt: save.savedAt, points: save.points, acquisitions: save.acquisitions } });
        return "conflict";
      }
    }

    // 同時に2つ動かさない。動いている間の呼び出しは、終わってから実行する。
    function exclusive(task) {
      const next = (running ?? Promise.resolve()).catch(() => {}).then(task);
      running = next;
      return next;
    }

    return {
      sync: (userId, options) => exclusive(() => syncUser(userId, options)),

      status(userId) {
        const profile = snapshot(userId);
        const { savedAt, conflict, ...state } = userState(userId);
        return { savedAt, conflict, waiting: Boolean(profile) && isDirty(marks(profile), state), local: profile && { ...counts(profile), updatedAt: Date.parse(profile.updatedAt) } };
      },
      hasChanges: (userId) => {
        const profile = snapshot(userId);
        return Boolean(profile) && !isPaused(profile.profileId) && !userState(userId).conflict && isDirty(marks(profile), userState(userId));
      },

      // 新しい端末で使い始める。クラウドに記録があれば受け取り、なければ作ったものを先に控える。
      join: (userId, nickname, createPlayer, link) => exclusive(async () => {
        let { save } = await api("GET", `users/${userId}/save`);
        if (!save) {
          const memory = memoryStorage();
          const { displayName, ...profile } = createPlayer(nickname, createStore(memory));
          try {
            await api("PUT", `users/${userId}/save`, { baseVersion: 0, profile: { ...profile, deviceRecords: { dolch: {}, vehicleRequests: [] } } });
          } catch (error) {
            // 別の端末が一瞬早く作った。そちらを受け取る。
            if (!["profile_mismatch", ...CONFLICTS].includes(error.code)) throw error;
          }
          ({ save } = await api("GET", `users/${userId}/save`));
        }
        restore(save.profile, storage, store, nickname);
        link(save.profile.profileId);
        accept(userId, save, marks(snapshot(userId)));
      }),

      keepLocal: (userId) => exclusive(async () => {
        const { save } = await api("GET", `users/${userId}/save`);
        await send(userId, { baseVersion: save.version, acceptDecrease: true });
      }),

      // 端末の記録をサーバーに預け、端末にも控えてから、クラウドの記録に置き換える。
      keepCloud: (userId) => exclusive(async () => {
        const profile = snapshot(userId);
        if (isPaused(profile.profileId)) throw new Error("paused");
        try {
          await api("PUT", `users/${userId}/save`, { baseVersion: userState(userId).version, profile });
        } catch (error) {
          if (!CONFLICTS.includes(error.code)) throw error;
        }
        const { save } = await api("GET", `users/${userId}/save`);
        storage.setItem(BACKUP_PREFIX + userId, JSON.stringify({ savedAt: now(), profile }));
        receive(userId, save);
      })
    };
  }

  return { createFamilySync };
});
