// 保護者向けAPIと運営者の画面で共通の、応答と入力の読み取り。
import { ServiceError } from "./errors.mjs";

const MAX_BODY_BYTES = 10_000;

export function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...headers
    }
  });
}

// Previewは本番と「同じサイト」扱いになり、SameSiteだけでは防げない。Originの完全一致を必須にする。
export function requireSameOrigin(request, url) {
  if (request.headers.get("origin") !== url.origin) throw new ServiceError(403, "bad_origin");
}

export async function readJson(request, limit = MAX_BODY_BYTES) {
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) throw new ServiceError(415, "json_required");
  if (Number(request.headers.get("content-length")) > limit) throw new ServiceError(413, "body_too_large");
  const text = await request.text();
  if (new TextEncoder().encode(text).length > limit) throw new ServiceError(413, "body_too_large");
  let body;
  try { body = JSON.parse(text); } catch { throw new ServiceError(400, "invalid_json"); }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ServiceError(400, "invalid_json");
  return body;
}

export async function respond(run) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ServiceError) return json(error.status, { error: error.code, ...error.details });
    console.error("api error", error?.name); // 入力値や個人情報を記録しない
    return json(500, { error: "internal_error" });
  }
}
