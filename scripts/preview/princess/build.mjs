import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { characterInfo, titles, words } from "./words.mjs";

// プリンセスワールドの試作（MQ-201）。Preview の時だけ、今のアプリの写しの絵と言葉を差し替えて、
// 別のページ（dist/princess-play.html）を作る。本番のアプリ（dist の元のファイル）は1文字も変えない。
// 差し替える相手が見つからない時は、古い絵や言葉が残らないよう、失敗にする。
const here = dirname(fileURLToPath(import.meta.url));
const read = (path) => readFileSync(path, "utf8");

function swap(text, file, pairs) {
  for (const [from, to] of pairs) {
    const next = text.replaceAll(from, () => to);
    if (next === text) throw Error(`プリンセスワールドの試作：${file} に「${String(from).slice(0, 90)}」が見つかりません`);
    text = next;
  }
  return text;
}
const say = (text) => words.reduce((result, [from, to]) => result.replaceAll(from, to), text);

// 絵と音の置き場所。プリンセス用に同じ名前のファイルがあるものだけを向け直し、ないもの（モード選択の部品など）は今のものを使う。
function art(text) {
  return text.replaceAll(/assets\/[\w./-]+\.(?:webp|png|mp4|mp3|wav)/g, (path) => existsSync(join(here, path)) ? path.replace("assets/", "assets/princess/") : path);
}

// 青と水色の枠や地の色を、むらさきからピンクに移す。コレクションの部分だけに使う。
export function pinker(css) {
  const scope = /collection|detail|category|garage|guide|card-|vehicle-area|mode-select|mission|result|reward|capsule|player|summon|dissolve|vehicle-progress|level-up/;
  const turn = (r, g, b) => {
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (!d || d / max < .12) return null;
    const hue = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
    if (hue < 170 || hue > 250) return null;
    // 紺のような暗い色は、少し明るくする。暗いままだと、夜のような重い紫になる。
    const next = (hue + 100) % 360, top = max < 150 ? 62 + max * .72 : max, depth = d / max * (max < 150 ? .72 : .85) * top;
    const f = (n) => { const k = (n + next / 60) % 6; return Math.round(top - depth * Math.max(0, Math.min(k, 4 - k, 1))); };
    return [f(5), f(3), f(1)];
  };
  return css.replace(/([^{}]+)\{([^{}]*)\}/g, (whole, selector, body) => !scope.test(selector) ? whole : `${selector}{${body
    .replace(/#([0-9a-f]{6}|[0-9a-f]{3})([0-9a-f]{2})?\b/gi, (color, hex, alpha = "") => {
      const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex, next = turn(...[0, 2, 4].map((n) => parseInt(full.slice(n, n + 2), 16)));
      return next ? "#" + next.map((n) => n.toString(16).padStart(2, "0")).join("") + alpha : color;
    })
    .replace(/(rgba?\()\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/g, (color, head, r, g, b) => { const next = turn(+r, +g, +b); return next ? head + next.join(",") : color; })}}`);
}

export function buildPrincess(dist = "dist") {
  const out = join(dist, "princess");
  rmSync(out, { recursive:true, force:true });
  mkdirSync(out, { recursive:true });
  cpSync(join(here, "assets"), join(dist, "assets/princess"), { recursive:true });
  const made = {};
  const write = (name, text) => { writeFileSync(join(out, name), text); made[name] = createHash("sha256").update(text).digest("hex").slice(0, 12); };

  const guard = read(join(here, "storage.js"));
  write("flowers.js", read(join(here, "flowers.js")));
  write("acquisition-movie.js", read(join(here, "acquisition-movie.js")));
  write("character-info.js", `window.MQCharacterInfo = Object.freeze(${JSON.stringify(characterInfo)});\n`);
  write("styles.css", pinker(art(swap(read(join(dist, "styles.css")), "styles.css", [["url(\"./assets/", "url(\"../assets/"]]))) + "\n" + read(join(here, "princess.css")));
  write("level-system.js", read(join(dist, "scripts/level-system.js")).replace(/const titles=Object\.freeze\(\[[^\]]*\]\)/, () => `const titles=Object.freeze(${JSON.stringify(titles)})`));
  write("rarity-badge.js", swap(read(join(dist, "scripts/rarity-badge.js")), "rarity-badge.js", [["rgba(4,22,61,.87)", "rgba(110,24,86,.88)"], ["#7fdcff", "#ffc4e4"]]));
  write("energy-capsule.js", say(art(read(join(dist, "scripts/energy-capsule.js")))));
  write("garage-entry-sound.js", art(read(join(dist, "scripts/garage-entry-sound.js"))));
  // アバターはまだ1種類だけ。どのレベルでも同じ絵を出し、後ろ姿と まばたき は出さない。
  write("player-avatar.js", swap(read(join(dist, "scripts/player-avatar.js")), "player-avatar.js", [
    ["return `./assets/avatar/${side}/${person}/${person}-Lv${String(level).padStart(2, \"0\")}-${side}.webp`;", "return side === \"front\" ? \"./assets/princess/ui/avatar.webp\" : null;"]
  ]));
  write("avatar-blink.js", read(join(dist, "scripts/avatar-blink.js")) + "\nwindow.MQAvatarBlink = Object.freeze({ ...window.MQAvatarBlink, createBlinker:() => Object.freeze({ start() {}, stop() {} }) });\n");

  let app = swap(art(read(join(dist, "app.js"))), "app.js", [
    // さくらの絵。ファイル名の前半が花ごとに決まるので、置き場所だけを向け直す。
    ["./assets/backgrounds/play/${stem}", "./assets/princess/backgrounds/play/01_cherry_blossom"],
    ["assets/collection/0", "assets/princess/collection/0"],
    ["./assets/ui/speech_bubble/${", "./assets/princess/ui/speech_bubble/${"],
    ["\"./scripts/character-info.js\"", "\"./princess/character-info.js\""],
    // 出会えるのは さくら だけ。続けて同じ子に会えるようにする。
    ["vehicles.filter(({ index }) => !isRestingVehicle(index));", "vehicles.filter(({ index }) => index === 0);"],
    ["&& !excluded.has(vehicle.index)", ""],
    ["&& (!excludeCurrent || vehicle.index !== state.currentVehicleIndex));", ");"],
    // チャームで育成は終わり。卵から先は、この試作にない。
    ["return isFused(progress) && progress.beastEnergy >= 1000;", "return Boolean(progress.masterMedal);"],
    ["{ completeStage = true, source = \"normal\" } = {}) {", "{ completeStage = true, source = \"normal\" } = {}) {\n    if (progress.masterMedal) return { required:requiredEnergyForProgress(progress), appliedEnergy:progress.energy, reward:null };"],
    ["return progress.discovered && progress.friendly;\n    });\n  }\n\n  // Incubator", "return progress.discovered && progress.friendly && !progress.masterMedal;\n    });\n  }\n\n  // Incubator"],
    ["energy.hidden = !progress.discovered || showHearts;", "energy.hidden = !progress.discovered || showHearts || (progress.masterMedal && !frozen);"],
    ["holder.hidden = !progress.discovered;\n    if (!progress.discovered) return;", "holder.hidden = !progress.discovered || progress.masterMedal;\n    if (holder.hidden) return;"],
    // 説明の絵も さくら にする。
    ["vehicleArtworkPath(1)", "vehicleArtworkPath(0)"], ["vehicleArtworkPath(2)", "vehicleArtworkPath(0)"],
    ["document.createTextNode(\"秘密基地\")", "document.createTextNode(\"花園\")"], ["ひみつきち", "はなぞの"], ["robotArtworkPath(1)", "robotArtworkPath(0)"],
    // ロボットワールドだけのもの：合体研究所の招待、新しい車のお知らせ、のりものリクエスト。
    ["if (!window.MQFusionLab.canInvite(savedFusionLab(), fusionLabLevel())) return null;", "return null;"],
    ["async function showVehicleNews({ sample = false } = {}) {", "async function showVehicleNews({ sample = false } = {}) {\n    return;"],
    ["window.MQVehicleRequest.markPending(localStorage, vehicleRequestHandoff);", ""],
    ["openVehicleRequest(request.qa)", "void 0"],
    // レベルアップの曲は元のファイルが小さいので、400Hzより上の大きさがロボットワールドとそろうように上げる。
    ["source.buffer = buffer; gain.gain.value = 0.32;", "source.buffer = buffer; gain.gain.value = 1.57;"],
    // とびらは、色を変えずにそのまま出す。
    ["const garageEntryFilter = \"hue-rotate(22deg) saturate(1.7) contrast(1.1)\";", "const garageEntryFilter = \"none\";"],
    ["background:rgba(0,19,48,.84)", "background:rgba(58,10,52,.84)"]
  ]);
  // 曲。つなぎ目の秒数は scripts/encode-loop-bgm.sh の出力、音量は、iPadのスピーカーでよく聞こえる400Hzより上の大きさを、今の3曲にそろえた値。全体の音量（LUFS）だけでそろえると、低い音の多いこの曲は小さく聞こえる（Kimi 2027-01-02）。
  const tracks = /tracks: Object\.freeze\(\{[^]*?\n    \}\),/;
  if (!tracks.test(app)) throw Error("プリンセスワールドの試作：app.js の曲の設定が見つかりません");
  const track = (name, volume, seconds) => `Object.freeze({ filePath:"./assets/princess/audio/bgm_${name}.mp3", normalVolume:${volume}, loop:Object.freeze({ startSeconds:0.5, durationSeconds:${seconds} }) })`;
  app = app.replace(tracks, `tracks: Object.freeze({ game:${track("game", .69, 43.2)}, heroic:${track("top", .085, 62.068958)}, collection:${track("collection", .2, 60)} }),`);
  const news = /const vehicleNewsPages = \(\(\) => \{[^]*?\n  \}\)\(\);/;
  if (!news.test(app)) throw Error("プリンセスワールドの試作：app.js のお知らせが見つかりません");
  write("app.js", "if (!window.PrincessTrial || window.localStorage !== window.PrincessTrial) throw Error(\"記録の入れ物が分かれていません\");\n" + say(app.replace(news, "const vehicleNewsPages = [];")));

  let html = swap(art(read(join(dist, "index.html"))), "index.html", [
    ["<html ", "<html data-preview-skip-startup-show "],
    ["<script src=\"./scripts/storage-keys.js", "<script>" + guard + "</script>\n  <script src=\"./scripts/storage-keys.js"],
    ["\"./styles.css\"", "\"./princess/styles.css\""], ["\"./app.js\"", "\"./princess/app.js\""],
    ["./scripts/vehicle-master.js", "./princess/flowers.js"],
    ...["level-system", "energy-capsule", "player-avatar", "avatar-blink", "rarity-badge", "garage-entry-sound", "acquisition-movie"].map((name) => [`./scripts/${name}.js`, `./princess/${name}.js`]),
    ...["01_patrol_car", "02_fire_engine", "03_ambulance"].map((name) => [`./assets/collection/01_vehicle/${name}_vehicle.webp`, "./assets/princess/collection/01_vehicle/01_cherry_blossom_vehicle.webp"]),
    ["</body>", "<a id=\"princess-menu\" href=\"./princess.html\">試作メニュー</a>\n<script>if (!localStorage.length) location.replace(\"./princess.html\");</script>\n</body>"]
  ]);
  html = html.replace("<span>のりもの</span>", "<span>つぼみ</span>").replace("秘密基地<rt>ひみつきち", "花園<rt>はなぞの");
  html = html.replace(/<link rel="manifest"[^>]*>/, "");
  html = say(html).replace(/"\.\/princess\/([\w-]+\.(?:js|css))"/g, (whole, name) => made[name] ? `"./princess/${name}?v=${made[name]}"` : whole);
  html = html.replace(/<title>[^<]*<\/title>/, "<title>プリンセスワールド（試作）</title>");
  writeFileSync(join(dist, "princess-play.html"), html);
  writeFileSync(join(dist, "princess.html"), swap(read(join(here, "menu.html")), "menu.html", [["<script src=\"./princess/storage.js\"></script>", "<script>" + guard + "</script>"]]));
  return Object.keys(made).length + 2;
}
