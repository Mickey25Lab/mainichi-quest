/* 子どもの記録をクラウドに控え、新しい端末に引き継ぐ。画面は family-account.js が担当する。
   子ども1人につき、使える端末は1台。端末の保存を主とする。
   端末とクラウドが食い違ったら、だれにも聞かずに「ポイントが多い方」の記録にする（MQ-167）。負けた方も消さずに控える。
   2つのワールドで遊んでいる子は、ワールドごとに多い方を残す（MQ-220）。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MQFamilySync = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const { WORD_PARTS, key: storageKey } = typeof module === "object" && module.exports ? require("./storage-keys.js") : globalThis.MQStorageKeys;
  const STOPS = ["save_conflict", "save_decreased"];
  const CLOSED_USER = ["user_suspended", "user_not_found"]; // その子が止められた、または登録がなくなった。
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

  // MQ-167：どちらの記録を残すかを決める数字。サーバー（saves.mjs の readProfile）と、1ワールド分の数え方を同じにする。
  // ポイントは累計で、増える一方。同じなら獲得の件数、それも同じなら育成状況の件数で比べる。
  const count = (value) => (Array.isArray(value) ? value.length : 0);
  function amounts(profile) {
    const total = profile?.pointLedger?.total;
    return [
      Number.isSafeInteger(total) && total > 0 ? total : 0,
      count(profile?.acquisitionHistory),
      count(profile?.progress?.rewardProgressPhase1) + count(profile?.collection?.stages)
    ];
  }
  // 端末のほうが多ければ正、クラウドのほうが多ければ負、全部同じなら0。
  function compare(mine, theirs) {
    const index = mine.findIndex((value, i) => value !== theirs[i]);
    return index < 0 ? 0 : mine[index] - theirs[index];
  }
  // MQ-220：ロボットワールドの記録はプロフィールの直下、ほかのワールドは worlds[名前] にある。
  const worldsOf = (profile) => (isObject(profile?.worlds) ? profile.worlds : {});
  // ワールドごとに、端末を残すなら true。同じ数のワールドは、全部のワールドの合計が多い方。合計も同じなら、クラウドを残す。
  // ワールドが1つの子では、MQ-167 と同じ答えになる。
  function keepDevice(device, cloud) {
    const names = [...new Set([...Object.keys(worldsOf(device)), ...Object.keys(worldsOf(cloud))])];
    const results = [[null, compare(amounts(device), amounts(cloud))], ...names.map((name) => [name, compare(amounts(worldsOf(device)[name]), amounts(worldsOf(cloud)[name]))])];
    const sum = (profile) => [profile, ...names.map((name) => worldsOf(profile)[name])].map(amounts).reduce((a, b) => a.map((value, i) => value + b[i]));
    const total = compare(sum(device), sum(cloud));
    return new Map(results.map(([name, result]) => [name, (result || total) > 0]));
  }
  // 端末の記録をそのまま残してよいとき（どのワールドも端末のほうが多い）だけ true。
  const deviceHasMore = (device, cloud) => [...keepDevice(device, cloud).values()].every(Boolean);
  // ワールドごとに、多い方を集めた記録。共通の記録（学習など）は、ロボットワールドと同じ側のものにする。
  function mergeWorlds(device, cloud) {
    const keep = keepDevice(device, cloud);
    const worlds = {};
    for (const [name, mine] of keep) {
      if (name === null) continue;
      const record = worldsOf(mine ? device : cloud)[name] ?? worldsOf(mine ? cloud : device)[name];
      if (record !== undefined) worlds[name] = record;
    }
    const base = keep.get(null) ? device : cloud;
    return Object.keys(worlds).length ? { ...base, worlds } : base;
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

  function createFamilySync({ storage, createStore, readLinks, api: request, now = Date.now, onNewerSave = () => {} }) {
    const store = createStore(storage);
    let running = null;

    // MQ-168：クラウドの記録が、この版より新しい版のアプリで書かれていたら、受け取らず、上書きもしない。
    // 新しい版は、保存の形を変えたときから deviceRecords.schemaVersion に番号を入れて送る（番号がなければ今の形）。
    async function api(method, path, body) {
      const result = await request(method, path, body);
      const version = result?.save?.profile?.deviceRecords?.schemaVersion;
      if (Number.isSafeInteger(version) && version > store.schemaVersion) {
        onNewerSave();
        throw Object.assign(new Error("cloud save was written by a newer app"), { code: "newer_save" });
      }
      return result;
    }

    function readState() {
      const state = parse(storage.getItem(storageKey.familySync));
      return state?.schemaVersion === 1 && isObject(state.users) ? state.users : {};
    }
    const userState = (userId) => ({ version: 0, core: null, mission: null, sent: [], savedAt: null, stopped: null, moved: false, closed: false, ...readState()[userId] });
    function setUserState(userId, value) {
      setItem(storage, "setUserState", storageKey.familySync, JSON.stringify({ schemaVersion: 1, users: { ...readState(), [userId]: value } }));
    }

    // 1人分の記録。プロフィールの外に保存されている記録（英単語テスト、学習の記録、のりものの希望）も含める。
    function snapshot(userId, from = storage, fromStore = store, profileId = readLinks()[userId]) {
      const profile = fromStore.listProfiles().find((item) => item.profileId === profileId);
      if (!profile) return null;
      delete profile.displayName;
      const dolch = {};
      for (const part of WORD_PARTS) {
        const history = parse(from.getItem(storageKey.wordHistory(profileId, part)));
        if (isObject(history)) dolch[part || "part1"] = history;
      }
      // 記録がないうちは項目を作らない（前から控えてある内容を、変わったとみなさないため）。
      const learningRecords = parse(from.getItem(storageKey.learningRecords(profileId)));
      const requests = parse(from.getItem(storageKey.vehicleRequests));
      const vehicleRequests = Array.isArray(requests) ? requests.filter((row) => row?.profileId === profileId) : [];
      // 今の形（1）では番号を送らない。送る内容を変えず、前から控えてある内容を「変わった」とみなさないため。
      const version = store.schemaVersion > 1 ? { schemaVersion: store.schemaVersion } : {};
      return { ...profile, deviceRecords: { dolch, vehicleRequests, ...(isObject(learningRecords) ? { learningRecords } : {}), ...version } };
    }

    function restore(profile, to, toStore, displayName) {
      const { deviceRecords, ...rest } = profile;
      for (const part of WORD_PARTS) {
        const history = deviceRecords?.dolch?.[part || "part1"];
        if (isObject(history)) setItem(to, "restoreDolch", storageKey.wordHistory(profile.profileId, part), JSON.stringify(history));
      }
      if (isObject(deviceRecords?.learningRecords)) setItem(to, "restoreLearningRecords", storageKey.learningRecords(profile.profileId), JSON.stringify(deviceRecords.learningRecords));
      if (Array.isArray(deviceRecords?.vehicleRequests)) {
        const rows = parse(to.getItem(storageKey.vehicleRequests)) ?? [];
        const others = rows.filter((row) => row?.profileId !== profile.profileId);
        setItem(to, "restoreVehicleRequests", storageKey.vehicleRequests, JSON.stringify([...others, ...deviceRecords.vehicleRequests]));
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
      delete copy.progress.vehicleNewsShownJst;
      for (const own of Object.values(worldsOf(copy))) {
        delete own?.levelAcknowledged;
        delete own?.energyCapsuleAwardedLevel;
        delete own?.progress?.recentVehicles;
      }
      return { core: digest(JSON.stringify(copy)), mission };
    }
    // 日付が変わって「今日のクエスト」が空に戻っただけなら、変わっていない。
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

    // over は、クラウドの今の版（over.version）に、端末の記録を重ねて保存するときに渡す。
    async function send(userId, over = null) {
      const profile = snapshot(userId);
      const current = marks(profile);
      const state = userState(userId);
      // 応答が届かなくても、次に「自分が送った版」だと分かるように、送る前に書き留める。
      setUserState(userId, { ...state, sent: [...state.sent, current].slice(-10) });
      const { save } = await api("PUT", `users/${userId}/save`, over
        ? { baseVersion: over.version, acceptDecrease: true, profile }
        : { baseVersion: state.version, profile });
      accept(userId, save, current);
      return "saved";
    }

    // サーバーが保存を止めた（code）あと。端末とクラウドを比べ、多い方の記録にする。
    async function settle(userId, code) {
      const { save } = await api("GET", `users/${userId}/save`);
      const latest = userState(userId);
      const profile = snapshot(userId);
      const mine = marks(profile);
      if (save) {
        const cloud = marksOfSave(userId, save);
        if (sameMarks(cloud, mine)) { accept(userId, save, mine); return "saved"; }
        if (code === "save_conflict" && latest.sent.some((item) => sameMarks(item, cloud))) {
          setUserState(userId, { ...latest, ...cloud, version: save.version, savedAt: save.savedAt, sent: [] });
          return send(userId);
        }
        // クラウドのほうが多い（ワールドが2つなら、どちらか1つでも）。遊んでいる途中では入れ替えない。トップ画面で takeCloud が入れ替えるまで待つ。
        if (!deviceHasMore(profile, save.profile)) {
          if (latest.stopped !== code) setUserState(userId, { ...latest, stopped: code });
          return "stopped";
        }
      }
      // 端末のほうが多い。クラウドの今の版は履歴に残したまま、端末の記録を新しい版として保存する。
      try {
        return await send(userId, { version: save?.version ?? 0 });
      } catch (error) {
        if (!STOPS.includes(error.code)) throw error;
        // 比べてから保存するまでの間にクラウドが変わった。次の機会に比べ直す。
        setUserState(userId, { ...userState(userId), stopped: error.code });
        return "stopped";
      }
    }

    async function saveUser(userId) {
      const profile = snapshot(userId);
      if (!profile || isPaused(profile.profileId)) return "skipped";
      const state = userState(userId);
      if (state.moved) return "moved";
      if (state.closed) return "closed";
      try {
        // 止まっている間は送らずに比べ直す（遊んで端末のほうが多くなっていれば、ここで再開する）。
        if (state.stopped) return await settle(userId, state.stopped);
        if (!isDirty(marks(profile), state)) return "current";
        try {
          return await send(userId);
        } catch (error) {
          if (!STOPS.includes(error.code)) throw error;
          return await settle(userId, error.code);
        }
      } catch (error) {
        if (error.code === "moved") { setMoved(userId, true); return "moved"; }
        if (CLOSED_USER.includes(error.code)) { setClosed(userId, true); return "closed"; }
        throw error;
      }
    }

    // 止まっていて、クラウドのほうが多い子の記録を、クラウドの記録に入れ替える。入れ替えたら true。
    // 端末のほうが多いワールドがあれば、そのワールドは端末の記録を残し、次の保存でクラウドに送る（MQ-220）。
    // 画面が古い記録を持ったままにならないよう、呼ぶ側はトップ画面でだけ呼び、true なら読み込み直す。
    async function takeCloudRecord(userId) {
      if (!userState(userId).stopped || userState(userId).moved || userState(userId).closed) return false;
      const before = snapshot(userId);
      if (!before || isPaused(before.profileId)) return false;
      const { displayName } = store.listProfiles().find((item) => item.profileId === before.profileId);
      const { save } = await api("GET", `users/${userId}/save`);
      // クラウドに記録がない、または端末のほうが多くなった。入れ替えず、次の保存で端末の記録を送る。
      if (!save || deviceHasMore(before, save.profile)) return false;
      // 端末の記録は、入れ替える前に控える。控えられなければ、入れ替えない。
      setItem(storage, "takeCloudBackup", storageKey.familyBackup(userId), JSON.stringify({ savedAt: now(), profile: before }));
      const merged = mergeWorlds(before, save.profile);
      restore(merged, storage, store, displayName);
      // 端末から残した分があれば、印はクラウドの記録のものにしておく。「変わった」とみなされ、次の保存で送られる。
      const mixed = [...keepDevice(before, save.profile).values()].some(Boolean);
      accept(userId, save, mixed ? marksOfSave(userId, save) : marks(snapshot(userId)));
      return true;
    }

    function setMoved(userId, moved) {
      const state = userState(userId);
      if (state.moved !== moved) setUserState(userId, { ...state, moved });
    }

    // MQ-197：利用停止、データの削除、ログイン切れで、いま使えない子。記録は消さず、使えると分かれば元に戻す。
    function setClosed(userId, closed) {
      const state = userState(userId);
      if (state.closed !== closed) setUserState(userId, { ...state, closed });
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
      const backupKey = storageKey.familyAdoptBackup(profileId);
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
      takeCloud: (userId) => exclusive(() => takeCloudRecord(userId)),
      setMoved,
      setClosed,
      status(userId) {
        const { savedAt, stopped, moved, closed } = userState(userId);
        return { savedAt, stopped, moved, closed };
      },
      // きょうのクエストを全部終えていれば、その日付。最後の1回を終えたときに、ごほうびのレベル（questRewardLevel）が決まる。
      questClearDay(userId) {
        const profileId = readLinks()[userId];
        const mission = store.listProfiles().find((item) => item.profileId === profileId)?.progress.dailyMission;
        const state = userState(userId);
        return mission?.questRewardLevel && !isPaused(profileId) && !state.moved && !state.closed ? mission.date : null;
      },
      hasChanges(userId) {
        const profile = snapshot(userId);
        const state = userState(userId);
        // 止まっている間も「することがある」と答える（比べ直して、多い方で再開するため）。
        return Boolean(profile) && !isPaused(profile.profileId) && !state.moved && !state.closed && (Boolean(state.stopped) || isDirty(marks(profile), state));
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
        if (before) setItem(storage, "moveHereBackup", storageKey.familyBackup(userId), JSON.stringify({ savedAt: now(), profile: before }));
        restore(save.profile, storage, store, nickname);
        link(save.profile.profileId);
        accept(userId, save, marks(snapshot(userId)));
      })
    };
  }

  return { createFamilySync };
});
