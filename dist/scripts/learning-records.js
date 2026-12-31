/* MQ-109：学習の記録。算数と英語の全モードで、1つずつの答え（何を聞かれ、何と答え、正解だったか）と、1回ごとの成績・時間を残す。画面には何も出さない。
   苦手の分け方は決めず、式と答えをそのまま残す。分け方が決まったら、この記録から分類する。
   形と記号の意味は docs/master/learning/学習の記録.md。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MQLearningRecords = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const VERSION = 1;
  const keyOf = (typeof module === "object" && module.exports ? require("./storage-keys.js") : globalThis.MQStorageKeys).key.learningRecords;
  // 端末の保存領域（約5MB）とクラウドの1回の上限（1MB）を、ほかの記録と分け合うための上限。超えたら古い回から落とす。
  const MAX_CHARS = 300_000;
  const FLAGS = { hint: "h", corrected: "s", review: "r", replayed: "l", auto: "t" };
  const RESULT = /^#(\d+)\/(\d+),(\d+),(\d+)$/;
  const QUIT = /^!(\d+)$/;
  // 英語は大文字で書くので、結果の小文字（o・x・a・p）と混ざらない。
  const ANSWER = /^(.+?)(?:@(\d+))?=([^oxap]*)([oxap])(\d*)([a-z]*)$/;

  const isRecords = (value) => Boolean(value) && typeof value === "object" && value.version === VERSION && Array.isArray(value.rounds);
  function parse(raw) { try { return JSON.parse(raw); } catch { return undefined; } }

  // 1秒に満たない分は切り捨てる（結果画面の時間と同じ）。
  const wholeSeconds = (value) => Math.max(0, Math.floor(value));

  // 1つの記録を、いちばん新しい回に足す。mode と startedAt（秒）が同じなら、同じ回とみなす。
  function append(storage, profileId, mode, startedAt, entry) {
    if (!profileId) return false;
    const key = keyOf(profileId);
    const raw = storage.getItem(key);
    const data = raw === null ? { version: VERSION, rounds: [] } : parse(raw);
    // 読めない記録や、新しい版の記録は、上書きしない。
    if (!isRecords(data)) return false;
    const head = `${mode} ${startedAt}`;
    const last = data.rounds.length - 1;
    if (last >= 0 && data.rounds[last].startsWith(head + " ")) data.rounds[last] += " " + entry;
    else data.rounds.push(`${head} ${entry}`);
    let text = JSON.stringify(data);
    if (text.length > MAX_CHARS) {
      let excess = text.length - MAX_CHARS, drop = 0;
      while (excess > 0 && drop < data.rounds.length - 1) { excess -= data.rounds[drop].length + 3; drop += 1; }
      data.rounds.splice(0, drop);
      text = JSON.stringify(data);
    }
    try {
      storage.setItem(key, text);
    } catch (error) {
      // MQ-154：学習は止めず、失敗だけを記録する。
      try { globalThis.MQProfileStorage?.recordSaveFailure?.({ operation: "addLearningRecord", target: "learningRecords", key, value: text, error, storage }); } catch (_) {}
      return false;
    }
    return true;
  }

  // 答えを1つ残す。
  function add(storage, profileId, { mode, startedAt, problem, step = null, answer = "", outcome, seconds = null, ...flags }) {
    const letters = Object.keys(FLAGS).filter((name) => flags[name]).map((name) => FLAGS[name]).join("");
    return append(storage, profileId, mode, startedAt,
      `${problem}${step === null ? "" : "@" + step}=${answer}${outcome}${Number.isFinite(seconds) ? wholeSeconds(seconds) : ""}${letters}`);
  }

  // 最後まで終えた回の成績を残す。seconds は復習の前まで、totalSeconds は復習も含めた時間。
  function finish(storage, profileId, { mode, startedAt, correct, total, seconds, totalSeconds }) {
    return append(storage, profileId, mode, startedAt, `#${correct}/${total},${wholeSeconds(seconds)},${wholeSeconds(totalSeconds)}`);
  }

  // 途中でやめた回に、やめるまでの時間を残す。
  function quit(storage, profileId, { mode, startedAt, seconds }) {
    return append(storage, profileId, mode, startedAt, `!${wholeSeconds(seconds)}`);
  }

  // 英語の1回分。最初の mark で時計が始まり、それより前にやめた回は残さない。
  // note の秒数は、最後の mark から。pause の間（別のアプリ、「やめる」の確認、動画の一時停止）は数えない。
  // 失敗しても例外を出さない（学習を止めない）。
  function begin(storage, profileId, mode, now = Date.now) {
    const paused = new Set();
    let startedAt = null, elapsed = 0, since = 0, markedAt = 0, closed = false;
    const time = () => elapsed + (paused.size ? 0 : now() - since);
    const safely = (write) => { try { return write(); } catch (error) { console.error("Learning was not recorded", error); return false; } };
    const mark = () => {
      if (startedAt === null) { startedAt = Math.floor(now() / 1000); since = now(); }
      markedAt = time();
    };
    const close = (write) => {
      if (closed) return false;
      closed = true;
      return startedAt === null ? false : safely(() => write(time() / 1000));
    };
    return Object.freeze({
      mark,
      note(entry) {
        if (closed) return false;
        if (startedAt === null) mark();
        return safely(() => add(storage, profileId, { mode, startedAt, seconds: (time() - markedAt) / 1000, ...entry }));
      },
      pause(reason) { if (!paused.size && startedAt !== null) elapsed = time(); paused.add(reason); },
      resume(reason) { if (paused.delete(reason) && !paused.size) since = now(); },
      // テストのない回は、0問中0問とする。
      finish({ correct = 0, total = 0, seconds } = {}) {
        return close((whole) => finish(storage, profileId, { mode, startedAt, correct, total, seconds: seconds ?? whole, totalSeconds: whole }));
      },
      quit() { return close((seconds) => quit(storage, profileId, { mode, startedAt, seconds })); }
    });
  }

  // 記録を、項目に分けて読む。result は、途中でやめた回では null。quitSeconds は、やめた時に残した時間。
  function read(storage, profileId) {
    const data = parse(storage.getItem(keyOf(profileId)));
    if (!isRecords(data)) return [];
    return data.rounds.map((line) => {
      const [mode, startedAt, ...entries] = line.split(" ");
      const [correct, total, seconds, totalSeconds] = (entries.map((text) => RESULT.exec(text)).find(Boolean) ?? []).slice(1).map(Number);
      const result = total === undefined ? null : { correct, total, seconds, totalSeconds };
      const quitText = entries.map((text) => QUIT.exec(text)).find(Boolean)?.[1];
      return { mode, startedAt: Number(startedAt), result, quitSeconds: quitText === undefined ? null : Number(quitText), answers: entries.filter((text) => !/^[#!]/.test(text)).map((text) => {
        const [, problem, step, answer, outcome, seconds, flags] = ANSWER.exec(text) ?? [];
        return { problem, step: step === undefined ? null : Number(step), answer, outcome, seconds: seconds ? Number(seconds) : null,
          ...Object.fromEntries(Object.entries(FLAGS).map(([name, letter]) => [name, flags?.includes(letter) === true])) };
      }) };
    });
  }

  return { add, finish, quit, begin, read, keyOf, MAX_CHARS };
});
