/* MQ-109：算数の1答えごとの記録（どの問題に、何と答え、正解だったか）と、1回ごとの成績（何問中何問・何秒）。画面には何も出さない。
   苦手の分け方は決めず、式と答えをそのまま残す。分け方が決まったら、この記録から分類する。
   形と記号の意味は docs/master/learning/算数の記録.md。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MQMathRecords = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const VERSION = 1;
  const PREFIX = "warizan-robot:math-records-v1:";
  // 端末の保存領域（約5MB）とクラウドの1回の上限（1MB）を、ほかの記録と分け合うための上限。超えたら古い回から落とす。
  const MAX_CHARS = 300_000;
  const FLAGS = { hint: "h", corrected: "s", review: "r" };
  const RESULT = /^#(\d+)\/(\d+),(\d+),(\d+)$/;
  const ANSWER = /^(.+?)(?:@(\d+))?=([^oxa]*)([oxa])(\d*)([hsr]*)$/;

  const keyOf = (profileId) => PREFIX + encodeURIComponent(profileId);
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
      try { globalThis.MQProfileStorage?.recordSaveFailure?.({ operation: "addMathRecord", target: "mathRecords", key, value: text, error, storage }); } catch (_) {}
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

  // 記録を、項目に分けて読む。result は、途中でやめた回では null。
  function read(storage, profileId) {
    const data = parse(storage.getItem(keyOf(profileId)));
    if (!isRecords(data)) return [];
    return data.rounds.map((line) => {
      const [mode, startedAt, ...entries] = line.split(" ");
      const [correct, total, seconds, totalSeconds] = (entries.map((text) => RESULT.exec(text)).find(Boolean) ?? []).slice(1).map(Number);
      const result = total === undefined ? null : { correct, total, seconds, totalSeconds };
      return { mode, startedAt: Number(startedAt), result, answers: entries.filter((text) => !text.startsWith("#")).map((text) => {
        const [, problem, step, answer, outcome, seconds, flags] = ANSWER.exec(text) ?? [];
        return { problem, step: step === undefined ? null : Number(step), answer, outcome, seconds: seconds ? Number(seconds) : null,
          hint: flags?.includes("h") === true, corrected: flags?.includes("s") === true, review: flags?.includes("r") === true };
      }) };
    });
  }

  return { add, finish, read, keyOf, MAX_CHARS };
});
