import { pathToFileURL } from "node:url";

export function validateProductionRelease(meta, mainSha) {
  const errors = [];
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return ["Release metadata is not a JSON object"];
  if (meta.schemaVersion !== 1) errors.push("Unexpected metadata schemaVersion");
  if (meta.environment !== "production") errors.push("Cloudflare is not serving production metadata");
  if (meta.branch !== "main") errors.push("Deployment branch is not main");
  if (!/^\d+\.\d+\.\d+$/.test(String(meta.version ?? ""))) errors.push("Invalid numeric version");
  if (!/^[a-f0-9]{40}$/.test(String(meta.commit ?? ""))) errors.push("Invalid deployment commit SHA");
  if (meta.commit !== mainSha) errors.push(`Production commit ${meta.commit ?? "missing"} differs from main ${mainSha}`);
  if (meta.releaseCommit !== meta.commit) errors.push("Production releaseCommit differs from deployment commit");
  return errors;
}

// 家庭アカウントのAPI（/api/v1/health）の応答を確かめる。返るのは { ok, schema: { required, applied } } だけ。
// fatal を付けた誤りは、待っても直らないので再試行しない。
export function validateHealth(status, body) {
  if (status === 503 && body?.error === "not_configured") {
    return { message: "本番のAPIにデータベース（DB）がつながっていません（503 not_configured）。クラウド保存とログインが使えません。Pagesの「プロダクション」の設定を確認してください" };
  }
  if (status !== 200) return { message: `本番のAPIが応答しません（/api/v1/health が HTTP ${status}）。クラウド保存とログインが使えない可能性があります` };
  const { required, applied } = body?.schema ?? {};
  if (typeof body?.ok !== "boolean" || !Number.isInteger(required) || !Number.isInteger(applied)) {
    return { message: "本番のAPIの応答が想定と違います（/api/v1/health に ok と schema がありません）" };
  }
  if (applied < required) {
    return { fatal: true, message: `本番のデータベースが、公開中のコードより遅れています（必要：${required}番まで、反映済み：${applied}番まで）。server/migrations/ の未反映分を本番用のデータベースへ反映してください。反映するまで、クラウド保存とログインが失敗します` };
  }
  if (!body.ok) return { message: "本番のAPIが正常ではないと応答しました（/api/v1/health の ok が false）" };
  return null;
}

export async function checkHealth(fetcher = fetch) {
  const url = "https://mainichi-quest-63c.pages.dev/api/v1/health";
  let response;
  try {
    response = await fetcher(url + "?check=" + Date.now(), { headers: { "Accept": "application/json", "Cache-Control": "no-cache" }, cache: "no-store", signal: AbortSignal.timeout(10000) });
  } catch (error) {
    throw Error(`本番のAPIに接続できません（/api/v1/health：${error.message}）`);
  }
  const body = await response.json().catch(() => null);
  const problem = validateHealth(response.status, body);
  if (problem) throw Object.assign(Error(problem.message), { fatal: problem.fatal === true });
  return body.schema.required;
}

export async function checkProduction(fetcher = fetch, { token = process.env.GH_TOKEN } = {}) {
  const production = "https://mainichi-quest-63c.pages.dev/release-meta.json";
  const mainUrl = "https://api.github.com/repos/Mickey25Lab/mainichi-quest/branches/main";
  const headers = { "Accept": "application/json", "Cache-Control": "no-cache" };
  const [releaseResponse, mainResponse] = await Promise.all([
    fetcher(production + "?check=" + Date.now(), { headers, cache: "no-store", signal: AbortSignal.timeout(10000) }),
    fetcher(mainUrl, { headers: { ...headers, "User-Agent": "mainichi-quest-release-monitor", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, cache: "no-store", signal: AbortSignal.timeout(10000) })
  ]);
  if (!releaseResponse.ok || !mainResponse.ok) {
    throw new Error(`Release HTTP ${releaseResponse.status}; GitHub HTTP ${mainResponse.status}`);
  }
  const [release, main] = await Promise.all([releaseResponse.json(), mainResponse.json()]);
  const mainSha = main?.commit?.sha;
  if (!/^[a-f0-9]{40}$/.test(String(mainSha ?? ""))) throw Error("Invalid GitHub main SHA");
  const errors = validateProductionRelease(release, mainSha);
  if (errors.length) throw Error(errors.join("; "));
  // 公開中のコードが最新のmainだと確かめた後にだけ、APIを確かめる。
  // 古いコードには /api/v1/health がないため、先に確かめると、反映待ちの間に誤って失敗する。
  const schema = await checkHealth(fetcher);
  return { version: release.version, commit: release.commit, environment: release.environment, schema };
}

// Cloudflare builds asynchronously after main changes. Re-read main on each
// attempt so rapid consecutive merges do not report an older release as current.
export async function verifyWithRetry({
  check = checkProduction,
  attempts = 20,
  delayMs = 20000,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  log = console.log
} = {}) {
  if (!Number.isInteger(attempts) || attempts < 1) throw Error("Invalid attempt count");
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await check();
    } catch (error) {
      log(`Production verification attempt ${attempt}/${attempts}: ${error.message}`);
      if (attempt === attempts || error.fatal) throw error;
      await sleep(delayMs);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  verifyWithRetry().then(result => {
    console.log("Cloudflare production release verified", JSON.stringify(result));
  }).catch(error => {
    console.error("::error::Cloudflare production verification failed:", error.message);
    process.exitCode = 1;
  });
}
