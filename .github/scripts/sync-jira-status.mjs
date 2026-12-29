// PRの状態に合わせてJira（MQ）を更新する。AIは使わない。
//   node sync-jira-status.mjs open      公開中のPR → 進行中 / レビュー中
//   node sync-jira-status.mjs released  本番に反映済みのPR → 版数とSHAを記録、明記があれば完了
// 変更するのはステータス・Webリンク・コメントだけ。優先度や重要度には触れない。
import { pathToFileURL } from "node:url";
import { checkProduction } from "./verify-cloudflare-production.mjs";

const REPO = "Mickey25Lab/mainichi-quest";
const CLOUD_ID = "7e5303b3-7d46-4ffc-9af2-adfeb0aee6de";
// 表示名は利用者の言語で変わるため、IDで判定する。
export const STATUS = { todo: "10000", doing: "3", review: "10002", done: "10001" };
const ORDER = [STATUS.todo, STATUS.doing, STATUS.review, STATUS.done];
const STAGES = ["作業中", "確認待ち", "本番反映済み"];
// 導入前にマージしたPRには、さかのぼって書き込まない。
const TRACK_MERGED_FROM = Date.parse("2026-12-29T07:30:00Z");
const RELEASE_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

// 「MQ-1 MQ-2」「MQ-31/35/36」の両方の書き方を読む。
export function ticketKeys(text) {
  const keys = new Set();
  for (const match of String(text ?? "").matchAll(/(?<![A-Za-z0-9])MQ-(\d+(?:\/\d+)*)(?![0-9])/g)) {
    for (const number of match[1].split("/")) keys.add(`MQ-${Number(number)}`);
  }
  return [...keys];
}

// 完了にするのは、タイトルにあり、本文の独立行「Jira完了: MQ-1」にも書かれたものだけ。
export function completedKeys(pr) {
  const body = String(pr.body ?? "").replace(/<!--[\s\S]*?-->/g, "");
  const declared = new Set();
  for (const match of body.matchAll(/^[ \t]*Jira完了[ \t]*[:：][ \t]*(.+)$/gm)) {
    for (const key of ticketKeys(match[1])) declared.add(key);
  }
  return ticketKeys(pr.title).filter(key => declared.has(key));
}

export function stageOf(linkTitle) {
  const label = String(linkTitle ?? "").match(/^PR #\d+（([^）]*)）/)?.[1] ?? "";
  return STAGES.findIndex(name => label.startsWith(name));
}

const isOwnPr = pr => pr.head?.repo?.full_name === REPO;

export function createJira({ email, token, fetcher = fetch }) {
  const base = `https://api.atlassian.com/ex/jira/${CLOUD_ID}/rest/api/3`;
  const authorization = `Basic ${Buffer.from(`${email}:${token}`).toString("base64")}`;
  async function call(method, path, body) {
    const response = await fetcher(base + path, {
      method,
      headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: authorization },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) {
      const error = new Error(`Jira ${method} ${path.split("?")[0]}: HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }
  return {
    async status(key) {
      return (await call("GET", `/issue/${key}?fields=status`)).fields.status.id;
    },
    async moveTo(key, statusId) {
      const { transitions } = await call("GET", `/issue/${key}/transitions`);
      const transition = transitions.find(item => item.to.id === statusId);
      if (!transition) throw new Error(`${key}: ステータス ${statusId} へ変更できません`);
      await call("POST", `/issue/${key}/transitions`, { transition: { id: transition.id } });
    },
    async linkTitle(key, globalId) {
      try {
        const link = await call("GET", `/issue/${key}/remotelink?globalId=${encodeURIComponent(globalId)}`);
        return (Array.isArray(link) ? link[0] : link)?.object?.title ?? null;
      } catch (error) {
        if (error.status !== 404) throw error;
        await call("GET", `/issue/${key}?fields=status`); // チケット自体がない場合はここで404になる
        return null;
      }
    },
    saveLink: (key, globalId, url, title) =>
      call("POST", `/issue/${key}/remotelink`, { globalId, object: { url, title } }),
    async hasComment(key, marker) {
      const { comments } = await call("GET", `/issue/${key}/comment?orderBy=-created&maxResults=100`);
      return comments.some(comment => JSON.stringify(comment.body).includes(marker));
    },
    addComment: (key, lines) => call("POST", `/issue/${key}/comment`, {
      body: { type: "doc", version: 1,
        content: lines.map(text => ({ type: "paragraph", content: [{ type: "text", text }] })) }
    })
  };
}

export function createGitHub({ token, fetcher = fetch }) {
  async function get(path) {
    const response = await fetcher(`https://api.github.com/repos/${REPO}${path}`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "mainichi-quest-jira-sync",
        Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error(`GitHub ${path.split("?")[0]}: HTTP ${response.status}`);
    return response.json();
  }
  return {
    openPrs: () => get("/pulls?state=open&per_page=100"),
    closedPrs: () => get("/pulls?state=closed&base=main&sort=updated&direction=desc&per_page=50"),
    async contains(commit, mergeSha) {
      return ["ahead", "identical"].includes((await get(`/compare/${mergeSha}...${commit}?per_page=1`)).status);
    }
  };
}

const globalIdOf = pr => `mainichi-quest-pr-${pr.number}`;
const linkTitleOf = (pr, stage, extra = "") => `PR #${pr.number}（${STAGES[stage]}${extra}）${pr.title}`.slice(0, 250);

// 1件の失敗で残りを止めない。
async function eachTicket(prs, log, work) {
  let failures = 0;
  for (const pr of prs) {
    for (const key of ticketKeys(pr.title)) {
      try {
        await work(pr, key);
      } catch (error) {
        failures++;
        log(`::warning::PR #${pr.number} ${key}: ${error.message}`);
      }
    }
  }
  return failures;
}

// 同じPRの同じ段階は1回だけ処理する。人が後からステータスを戻しても上書きしない。
export async function syncOpen({ github, jira, log = console.log }) {
  const prs = (await github.openPrs()).filter(isOwnPr);
  return eachTicket(prs, log, async (pr, key) => {
    const stage = pr.draft ? 0 : 1;
    if (stageOf(await jira.linkTitle(key, globalIdOf(pr))) >= stage) return;
    const target = pr.draft ? STATUS.doing : STATUS.review;
    const current = await jira.status(key);
    // 前の段階からだけ進める。完了や、想定外のステータスは動かさない。
    if (ORDER.includes(current) && ORDER.indexOf(current) < ORDER.indexOf(target)) await jira.moveTo(key, target);
    await jira.saveLink(key, globalIdOf(pr), pr.html_url, linkTitleOf(pr, stage));
    log(`PR #${pr.number} ${key}: ${STAGES[stage]}`);
  });
}

export async function syncReleased({ github, jira, release, now = Date.now(), log = console.log }) {
  const recent = (await github.closedPrs()).filter(pr => isOwnPr(pr) && pr.merged_at &&
    Date.parse(pr.merged_at) >= Math.max(TRACK_MERGED_FROM, now - RELEASE_WINDOW_MS));
  if (!recent.length) return 0;
  const openPrs = (await github.openPrs()).filter(isOwnPr);
  const inProduction = new Map();
  return eachTicket(recent, log, async (pr, key) => {
    if (stageOf(await jira.linkTitle(key, globalIdOf(pr))) >= 2) return;
    if (!inProduction.has(pr.number)) {
      inProduction.set(pr.number, await github.contains(release.commit, pr.merge_commit_sha));
    }
    if (!inProduction.get(pr.number)) return;

    const lines = [`PR #${pr.number} を本番に反映しました。`,
      `本番：v${release.version} / ${release.commit}`, pr.html_url];
    const others = openPrs.filter(other => ticketKeys(other.title).includes(key)).map(other => `#${other.number}`);
    if (!completedKeys(pr).includes(key)) {
      lines.push("PRに完了の明記がないため、ステータスは変えていません。");
    } else if (others.length) {
      lines.push(`同じチケットの公開中のPR（${others.join("、")}）があるため、完了にしていません。`);
    } else {
      if (await jira.status(key) !== STATUS.done) await jira.moveTo(key, STATUS.done);
      lines.push("PRの明記に従い、完了にしました。");
    }
    if (!await jira.hasComment(key, lines[0])) await jira.addComment(key, lines);
    await jira.saveLink(key, globalIdOf(pr), pr.html_url, linkTitleOf(pr, 2, ` v${release.version}`));
    log(`PR #${pr.number} ${key}: ${lines.at(-1)}`);
  });
}

export async function main(mode, env = process.env) {
  if (!["open", "released"].includes(mode)) throw new Error("open または released を指定してください");
  if (!env.JIRA_EMAIL || !env.JIRA_API_TOKEN) {
    console.log("::notice::Jiraの鍵が未登録のため、Jiraの更新をしませんでした。");
    return;
  }
  const jira = createJira({ email: env.JIRA_EMAIL, token: env.JIRA_API_TOKEN });
  const github = createGitHub({ token: env.GH_TOKEN });
  const failures = mode === "open"
    ? await syncOpen({ github, jira })
    : await syncReleased({ github, jira, release: await checkProduction() });
  if (failures) throw new Error(`${failures}件のJira更新に失敗しました。鍵の期限切れなら作り直してください。`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2]).catch(error => {
    console.error(`::error::Jiraの更新に失敗: ${error.message}`);
    process.exitCode = 1;
  });
}
