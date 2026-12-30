// 管理画面のWorker。中身は server/src/admin.mjs と page.html。
import page from "./page.html";
import { handleAdmin } from "../server/src/admin.mjs";

export default { fetch: (request, env) => handleAdmin(request, env, page) };
