import assert from "node:assert/strict";
import { test } from "node:test";
import { STATUS, ticketKeys, completedKeys, createJira, syncOpen, syncReleased, main } from "./sync-jira-status.mjs";

const repo = { full_name: "Mickey25Lab/mainichi-quest" };
const NOW = Date.parse("2027-01-10T00:00:00Z");
const release = { version: "0.3.200", commit: "a".repeat(40) };
const pr = (number, title, extra = {}) => ({ number, title, body: "", draft: false, head: { repo },
  html_url: `https://github.com/Mickey25Lab/mainichi-quest/pull/${number}`,
  merged_at: "2027-01-09T12:00:00Z", merge_commit_sha: "b".repeat(40), ...extra });

function fakes(statuses, { open = [], closed = [], contains = true } = {}) {
  const links = new Map(), comments = [], moves = [];
  return { statuses, links, comments, moves,
    github: { openPrs: async () => open, closedPrs: async () => closed, contains: async () => contains },
    jira: {
      status: async key => { if (!statuses[key]) throw new Error("HTTP 404"); return statuses[key]; },
      moveTo: async (key, id) => { moves.push([key, id]); statuses[key] = id; },
      linkTitle: async (key, id) => { if (!statuses[key]) throw new Error("HTTP 404"); return links.get(key + id) ?? null; },
      saveLink: async (key, id, url, title) => { links.set(key + id, title); },
      hasComment: async (key, marker) => comments.some(c => c.key === key && c.lines.includes(marker)),
      addComment: async (key, lines) => { comments.push({ key, lines }); }
    }, log: () => {} };
}

test("reads the ticket styles used in this repository", () => {
  assert.deepEqual(ticketKeys("MQ-31/35/36/37 バディ"), ["MQ-31", "MQ-35", "MQ-36", "MQ-37"]);
  assert.deepEqual(ticketKeys("MQ-2 / MQ-63 / MQ-124 演出"), ["MQ-2", "MQ-63", "MQ-124"]);
  assert.deepEqual(ticketKeys("引き継ぐ (MQ-105, MQ-106)"), ["MQ-105", "MQ-106"]);
  assert.deepEqual(ticketKeys("QA only: XMQ-1 mock"), []);
});

test("completion needs an explicit line and the ticket in the title", () => {
  assert.deepEqual(completedKeys(pr(1, "MQ-1 MQ-2 x", { body: "説明\r\nJira完了: MQ-1, MQ-9\r\n" })), ["MQ-1"]);
  assert.deepEqual(completedKeys(pr(1, "MQ-1 x", { body: "MQ-1を完了した" })), []);
  assert.deepEqual(completedKeys(pr(1, "MQ-1 x", { body: "<!-- 例\nJira完了: MQ-1\n-->" })), []);
});

test("draft moves To Do to in progress, ready moves to review", async () => {
  const draft = pr(5, "MQ-1 x", { draft: true });
  const f = fakes({ "MQ-1": STATUS.todo }, { open: [draft] });
  await syncOpen(f);
  assert.equal(f.statuses["MQ-1"], STATUS.doing);
  draft.draft = false;
  await syncOpen(f);
  assert.equal(f.statuses["MQ-1"], STATUS.review);
  // 再実行しても、人が戻したステータスを上書きしない。下書きに戻しても後戻りしない。
  f.statuses["MQ-1"] = STATUS.doing;
  await syncOpen(f);
  draft.draft = true;
  await syncOpen(f);
  assert.equal(f.moves.length, 2);
});

test("never reopens done tickets, moves unknown statuses, or trusts forks", async () => {
  const f = fakes({ "MQ-1": STATUS.done, "MQ-2": "99999", "MQ-3": STATUS.todo }, { open: [
    pr(5, "MQ-1 MQ-2 x"), pr(6, "MQ-3 x", { head: { repo: { full_name: "someone/fork" } } }),
    pr(7, "MQ-3 x", { head: { repo: null } })] });
  assert.equal(await syncOpen(f), 0);
  assert.deepEqual(f.moves, []);
});

test("one missing ticket does not stop the others", async () => {
  const f = fakes({ "MQ-1": STATUS.todo }, { open: [pr(5, "MQ-999 MQ-1 x")] });
  assert.equal(await syncOpen(f), 1);
  assert.equal(f.statuses["MQ-1"], STATUS.review);
});

test("merge without the explicit line only records version and SHA, once", async () => {
  const f = fakes({ "MQ-1": STATUS.review }, { closed: [pr(5, "MQ-1 x")] });
  await syncReleased({ ...f, release, now: NOW });
  await syncReleased({ ...f, release, now: NOW });
  assert.deepEqual(f.moves, []);
  assert.equal(f.comments.length, 1);
  assert.ok(f.comments[0].lines.some(l => l.includes("v0.3.200") && l.includes(release.commit)));
});

test("explicit line completes, unless another open PR uses the ticket", async () => {
  const closed = [pr(5, "MQ-1 MQ-2 x", { body: "Jira完了：MQ-1 MQ-2" })];
  const f = fakes({ "MQ-1": STATUS.review, "MQ-2": STATUS.review }, { closed, open: [pr(6, "MQ-2 続き")] });
  await syncReleased({ ...f, release, now: NOW });
  assert.deepEqual(f.moves, [["MQ-1", STATUS.done]]);
  assert.ok(f.comments.find(c => c.key === "MQ-2").lines.some(l => l.includes("#6")));
});

test("ignores unmerged, old, and not yet deployed PRs", async () => {
  const body = "Jira完了: MQ-1";
  const skipped = fakes({ "MQ-1": STATUS.review }, { closed: [
    pr(5, "MQ-1", { body, merged_at: null }), pr(6, "MQ-1", { body, merged_at: "2027-01-01T00:00:00Z" })] });
  const waiting = fakes({ "MQ-1": STATUS.review }, { closed: [pr(7, "MQ-1", { body })], contains: false });
  for (const f of [skipped, waiting]) {
    await syncReleased({ ...f, release, now: NOW });
    assert.deepEqual([f.moves, f.comments, f.links.size], [[], [], 0]);
  }
});

test("Jira client distinguishes a missing link from a missing ticket and picks transitions by status ID", async () => {
  const calls = [];
  const reply = (status, data) => ({ ok: status < 400, status, text: async () => data ? JSON.stringify(data) : "" });
  const jira = createJira({ email: "e", token: "secret-token", fetcher: async (url, opts) => {
    calls.push([opts.method, url, opts.body]);
    if (url.includes("MQ-404") || url.includes("/remotelink?")) return reply(404);
    if (url.endsWith("/transitions") && opts.method === "GET") {
      return reply(200, { transitions: [{ id: "31", to: { id: STATUS.review } }, { id: "41", to: { id: STATUS.done } }] });
    }
    return opts.method === "POST" ? reply(204) : reply(200, { fields: { status: { id: STATUS.todo } } });
  } });
  assert.equal(await jira.linkTitle("MQ-1", "g"), null);
  await assert.rejects(jira.linkTitle("MQ-404", "g"), error => /HTTP 404/.test(error.message) && !error.message.includes("secret"));
  await jira.moveTo("MQ-1", STATUS.review);
  assert.equal(calls.at(-1)[2], JSON.stringify({ transition: { id: "31" } }));
  await assert.rejects(jira.moveTo("MQ-1", STATUS.doing));
});

test("does nothing until the credentials are registered", async () => {
  await main("open", {});
});
