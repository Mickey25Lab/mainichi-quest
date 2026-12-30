// 開発者モード（MQ-161）。本番では、開発者の家庭アカウントの端末にだけ ⚙️ とコミットを出す。
const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash, webcrypto } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { ACCESS_KEY, PRODUCTION_HOST, PIN_PREFIX, createDeveloperAccess } = require("../dist/scripts/developer-access.js");
const { runApp, spy } = require("./app-runtime-helper.cjs");

const dist = path.resolve(__dirname, "../dist");
const FAKE_PIN = "0000"; // 架空のPIN。本物のPINは、コードにもテストにも書かない。
const FAKE_HASH = createHash("sha256").update(PIN_PREFIX + FAKE_PIN).digest("hex");
const OWNER = { id: "acc_" + "1".repeat(32), users: [], developer: true };
const OTHER = { id: "acc_" + "2".repeat(32), users: [] };

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map, failWrites: false,
    getItem: (key) => map.has(key) ? map.get(key) : null,
    setItem(key, value) { if (this.failWrites) throw new Error("quota"); map.set(key, String(value)); },
    removeItem(key) { if (this.failWrites) throw new Error("quota"); map.delete(key); }
  };
}
function fakeDocument() {
  const ids = ["admin-pin-overlay", "admin-panel-overlay", "admin-points-overlay"];
  const elements = { tools: { hidden: true }, version: { hidden: false }, ...Object.fromEntries(ids.map((id) => [id, { hidden: true }])) };
  return { elements, querySelector: (selector) => selector === ".top-developer-tools" ? elements.tools : null, getElementById: (id) => elements[id] ?? null };
}
function device({ hostname = PRODUCTION_HOST, storage = fakeStorage() } = {}) {
  const document = fakeDocument();
  const access = createDeveloperAccess({ hostname, storage, document, subtle: webcrypto.subtle });
  access.apply(); // ページを開いたときに、スクリプトが1回呼ぶ
  return { access, storage, document, tools: document.elements.tools };
}

test("最初のHTMLでは隠してあり、スクリプトが開いてよいと分かったときだけ出す", () => {
  const html = fs.readFileSync(path.join(dist, "index.html"), "utf8");
  const tools = /<div class="top-footer-tools top-developer-tools"[^>]*>/.exec(html)[0];
  assert.match(tools, /\shidden>$/);
  const inside = html.slice(html.indexOf(tools), html.indexOf("</div>", html.indexOf(tools)));
  assert.match(inside, /id="app-commit"/);
  assert.match(inside, /id="admin-settings-button"/);
  assert.doesNotMatch(inside, /id="app-version"/, "バージョンは、だれにでも見せる枠に置く");
  assert.doesNotMatch(/<p[^>]*id="app-version"[^>]*>/.exec(html)[0], /hidden/);
  const css = fs.readFileSync(path.join(dist, "styles.css"), "utf8");
  assert.match(css, /\.start-screen \.top-developer-tools\[hidden\]\s*\{\s*display:none;?\s*\}/);
  assert.ok(html.indexOf("scripts/developer-access.js") < html.indexOf('src="./app.js"'), "app.js より先に読み込む");
});

test("本番でサーバーの答えがなければ、隠したまま", () => {
  const { access, tools, storage } = device();
  assert.equal(access.isProduction, true);
  assert.equal(access.allowed(), false);
  assert.equal(tools.hidden, true);
  access.update(OTHER);
  assert.equal(access.allowed(), false);
  assert.equal(tools.hidden, true);
  assert.equal(storage.map.size, 0);
});

test("本番でサーバーが開発者と答えたら出し、次に開いたときは通信の前から出す", () => {
  const first = device();
  first.access.update(OWNER);
  assert.equal(first.access.allowed(), true);
  assert.equal(first.tools.hidden, false);
  assert.deepEqual(JSON.parse(first.storage.map.get(ACCESS_KEY)), { schemaVersion: 1, developer: true, accountId: OWNER.id, pinHash: null });
  // 次に開いたとき。アカウントの通信が失敗しても（update が呼ばれなくても）出る。
  const again = device({ storage: first.storage });
  assert.equal(again.access.allowed(), true);
  assert.equal(again.tools.hidden, false);
});

test("サーバーが開発者ではないと答えたら、書き留めを消して隠し、開いていた開発者ツールも閉じる", () => {
  const { access, tools, storage, document } = device();
  access.update(OWNER);
  for (const id of ["admin-pin-overlay", "admin-panel-overlay", "admin-points-overlay"]) document.elements[id].hidden = false;
  access.update({ ...OWNER, developer: false });
  assert.equal(access.allowed(), false);
  assert.equal(tools.hidden, true);
  assert.equal(storage.map.has(ACCESS_KEY), false);
  for (const id of ["admin-pin-overlay", "admin-panel-overlay", "admin-points-overlay"]) assert.equal(document.elements[id].hidden, true, id);
  assert.equal(device({ storage }).access.allowed(), false);
});

test("ログアウトしたら、書き留めを消して隠す", () => {
  const { access, tools, storage } = device();
  access.update({ ...OWNER, developerPinHash: FAKE_HASH });
  assert.equal(tools.hidden, false);
  access.clear();
  assert.equal(access.allowed(), false);
  assert.equal(access.pinHash(), null);
  assert.equal(tools.hidden, true);
  assert.equal(storage.map.has(ACCESS_KEY), false);
});

test("developer が true そのものでなければ、開発者として扱わない", () => {
  for (const developer of [undefined, null, false, "true", 1, {}, []]) {
    const { access, tools } = device();
    access.update({ id: OWNER.id, developer });
    assert.equal(access.allowed(), false, String(developer));
    assert.equal(tools.hidden, true);
  }
  for (const account of [null, undefined, "x", { developer: true }, { id: 5, developer: true }]) {
    const { access } = device();
    access.update(account);
    assert.equal(access.allowed(), false);
  }
});

test("壊れた書き留めは、開発者ではないものとして扱う", () => {
  for (const raw of ["", "{", "null", "true", '{"developer":true}', JSON.stringify({ schemaVersion: 2, developer: true, accountId: OWNER.id }),
    JSON.stringify({ schemaVersion: 1, developer: "true", accountId: OWNER.id }), JSON.stringify({ schemaVersion: 1, developer: true })]) {
    const { access, tools } = device({ storage: fakeStorage({ [ACCESS_KEY]: raw }) });
    assert.equal(access.allowed(), false, raw);
    assert.equal(tools.hidden, true, raw);
  }
});

test("端末に書き留められなくても、開いている間はサーバーの答えを使う", () => {
  const storage = fakeStorage();
  storage.failWrites = true;
  const { access, tools } = device({ storage });
  access.update(OWNER);
  assert.equal(access.allowed(), true);
  assert.equal(tools.hidden, false);
  access.update(OTHER);
  assert.equal(access.allowed(), false);
  assert.equal(tools.hidden, true);
});

test("Previewとローカルでは、今までどおりいつも出し、端末には何も書かない", () => {
  for (const hostname of ["localhost", "127.0.0.1", "mq-161-developer-only-gear.mainichi-quest-63c.pages.dev", "mickey25lab.github.io"]) {
    const { access, tools, storage } = device({ hostname });
    assert.equal(access.isProduction, false, hostname);
    assert.equal(access.allowed(), true, hostname);
    assert.equal(tools.hidden, false, hostname);
    access.update(OTHER);
    access.clear();
    assert.equal(access.allowed(), true, hostname);
    assert.equal(tools.hidden, false, hostname);
    access.update({ ...OWNER, developerPinHash: FAKE_HASH });
    assert.equal(access.pinHash(), null, "Previewとローカルは、テスト用のPINのまま");
    assert.equal(storage.map.size, 0, hostname);
  }
});

test("本番のPINは、サーバーから受け取ったハッシュと照合する", async () => {
  const { access, storage } = device();
  access.update({ ...OWNER, developerPinHash: FAKE_HASH });
  assert.equal(access.pinHash(), FAKE_HASH);
  assert.equal(await access.checkPin(FAKE_PIN), true);
  for (const wrong of ["0001", "", "00000", " 0000", null, 0]) assert.equal(await access.checkPin(wrong), false, String(wrong));
  assert.equal(await device({ storage }).access.checkPin(FAKE_PIN), true, "通信できなくても、書き留めたハッシュで照合できる");
  assert.equal(storage.map.get(ACCESS_KEY).includes(FAKE_PIN + '"'), false);
  // ハッシュの形が違えば、PINなしとして扱う。
  const loose = device();
  loose.access.update({ ...OWNER, developerPinHash: "0000" });
  assert.equal(loose.access.pinHash(), null);
  assert.equal(await loose.access.checkPin("0000"), false);
});

test("書き留めのキーは、子どもの記録のキーと重ならず、コードに家庭のIDやハッシュを書いていない", () => {
  assert.equal(ACCESS_KEY, "mq-developer:access-v1");
  assert.equal(ACCESS_KEY.startsWith("warizan-robot:"), false);
  assert.equal(ACCESS_KEY.startsWith("mq-family:"), false);
  for (const file of ["app.js", "scripts/developer-access.js", "scripts/family-account.js", "index.html"]) {
    const text = fs.readFileSync(path.join(dist, file), "utf8");
    assert.doesNotMatch(text, /acc_[0-9a-f]{32}/, file);
    assert.doesNotMatch(text, /["'`][0-9a-f]{64}["'`]/, file);
  }
});

// --- app.js の入口 ---
function adminEntry(access) {
  return runApp({
    take: ["$", "adminPin", "openAdminPin", "submitAdminPin", "finishAdminPin", "appendAdminPinDigit", "openAdminPanel"],
    globals: () => ({ developerAccess: access, setProfileError: spy(), updateAdminQaToggle: spy(), updateAdminViewportDiagnosticsToggle: spy(), setAdminActionStatus: spy() })
  });
}
const hidden = (app, id) => app.document.getElementById(id).hidden;
const settle = () => new Promise((resolve) => setImmediate(resolve));
const fakeAccess = (values) => ({ isProduction: true, allowed: () => false, pinHash: () => null, checkPin: async () => false, ...values });

test("本番で開発者でなければ、入口の関数を呼んでも何も開かない", () => {
  const app = adminEntry(fakeAccess({}));
  app.get("openAdminPin")();
  assert.equal(hidden(app, "admin-pin-overlay"), true);
  assert.equal(hidden(app, "admin-panel-overlay"), true);
  app.get("openAdminPanel")();
  assert.equal(hidden(app, "admin-panel-overlay"), true);
});

test("本番の開発者で、PINが未設定なら、PINを聞かずに開く", () => {
  const app = adminEntry(fakeAccess({ allowed: () => true }));
  app.get("openAdminPin")();
  assert.equal(hidden(app, "admin-pin-overlay"), true);
  assert.equal(hidden(app, "admin-panel-overlay"), false);
});

test("本番の開発者で、PINが設定されていれば、サーバーのPINだけで開く（テスト用のPINでは開かない）", async () => {
  const checked = [];
  const access = fakeAccess({ allowed: () => true, pinHash: () => FAKE_HASH, checkPin: async (pin) => { checked.push(pin); return pin === FAKE_PIN; } });
  const app = adminEntry(access);
  app.get("openAdminPin")();
  assert.equal(hidden(app, "admin-pin-overlay"), false);
  assert.equal(hidden(app, "admin-panel-overlay"), true);
  for (const digit of app.get("adminPin")) app.get("appendAdminPinDigit")(digit);
  await settle();
  assert.deepEqual(checked, [app.get("adminPin")]);
  assert.equal(hidden(app, "admin-panel-overlay"), true, "テスト用のPINは、本番では通らない");
  assert.equal(app.document.getElementById("admin-pin-input").value, "");
  for (const digit of FAKE_PIN) app.get("appendAdminPinDigit")(digit);
  await settle();
  assert.equal(hidden(app, "admin-pin-overlay"), true);
  assert.equal(hidden(app, "admin-panel-overlay"), false);
});

test("本番で、照合に失敗（例外）したときも、照合を待つ間に閉じたときも開かない", async () => {
  const broken = adminEntry(fakeAccess({ allowed: () => true, pinHash: () => FAKE_HASH, checkPin: () => Promise.reject(new Error("no crypto")) }));
  broken.get("openAdminPin")();
  for (const digit of FAKE_PIN) broken.get("appendAdminPinDigit")(digit);
  await settle();
  assert.equal(hidden(broken, "admin-panel-overlay"), true);
  const closed = adminEntry(fakeAccess({ allowed: () => true, pinHash: () => FAKE_HASH, checkPin: async () => true }));
  closed.get("openAdminPin")();
  for (const digit of FAKE_PIN) closed.get("appendAdminPinDigit")(digit);
  closed.document.getElementById("admin-pin-overlay").hidden = true;
  await settle();
  assert.equal(hidden(closed, "admin-panel-overlay"), true);
});

test("Previewとローカルでは、今までどおりテスト用のPINで開く", () => {
  const app = adminEntry({ isProduction: false, allowed: () => true, pinHash: () => null, checkPin: () => assert.fail("本番のPINは使わない") });
  app.get("openAdminPin")();
  assert.equal(hidden(app, "admin-pin-overlay"), false);
  for (const digit of FAKE_PIN) app.get("appendAdminPinDigit")(digit);
  assert.equal(hidden(app, "admin-panel-overlay"), true);
  for (const digit of app.get("adminPin")) app.get("appendAdminPinDigit")(digit);
  assert.equal(hidden(app, "admin-pin-overlay"), true);
  assert.equal(hidden(app, "admin-panel-overlay"), false);
});
