// /api/* だけをサーバーで処理する。データベース（DB）がつながっていない環境では、必ず 503 を返す。
import { handleApi } from "../../server/src/api.mjs";

export const onRequest = ({ request, env }) => handleApi(request, env);
