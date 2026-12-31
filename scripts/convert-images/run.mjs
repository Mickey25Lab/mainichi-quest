// 正本PNG（asset-source）から、アプリ用のWebPを作る（MQ-177）。
//
//   node scripts/convert-images/run.mjs                  まだWebPがない正本だけを変換する
//   node scripts/convert-images/run.mjs --list           何を作るかだけを表示する（何も書かない）
//   node scripts/convert-images/run.mjs --replace 名前   名前を挙げた1枚だけを作り直す（複数回書ける）
//   node scripts/convert-images/run.mjs --verify         今ある画像を同じ条件で作り、配信中のものと比べる（何も書かない）
//
// 大きさや画質はここに書かない。docs/asset-pipeline/画像生成パイプライン.md 第27章の表を読んで使う。
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const DOCUMENT = "docs/asset-pipeline/画像生成パイプライン.md";
const IMAGE = /\.(png|webp|jpe?g|gif|avif|svg)$/i;

// ---- 設定（文書の表を読む） ----

export function readTable(markdown, ...columns) {
  const cells = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim().replaceAll("`", ""));
  const lines = markdown.split("\n");
  const head = lines.findIndex((line) => line.startsWith("|") && cells(line).join("|") === columns.join("|"));
  if (head < 0) throw new Error(`${DOCUMENT} に、列が「${columns.join("・")}」の表がありません`);
  const rows = [];
  for (let i = head + 2; lines[i]?.startsWith("|"); i += 1) {
    const row = cells(lines[i]);
    if (row.length !== columns.length) throw new Error(`${DOCUMENT} の表の列の数が合いません: ${lines[i]}`);
    rows.push(Object.fromEntries(columns.map((column, index) => [column, row[index]])));
  }
  return rows;
}

function parse(text, pattern, label) {
  const match = text.match(pattern);
  if (!match) throw new Error(`${DOCUMENT} 第27章の「${label}」の値「${text}」を読めません`);
  return match.slice(1);
}

export function readSettings(root) {
  const markdown = fs.readFileSync(path.join(root, DOCUMENT), "utf8");
  const common = Object.fromEntries(readTable(markdown, "共通の条件", "値").map((row) => [row["共通の条件"], row["値"]]));
  const versions = (name) => (common[name] ?? "").split("、").map((text) => parse(text, /^(\d+\.\d+\.\d+)$/, name)[0]);
  const quality = (text, label) => {
    const value = Number(parse(text, /^(\d{1,3})$/, label)[0]);
    if (value > 100) throw new Error(`${DOCUMENT} 第27章の「${label}」が100を超えています`);
    return value;
  };
  const kinds = readTable(markdown, "種類", "名前の形", "背景", "正本の大きさ", "WebPの大きさ", "RGB Quality", "Alpha Quality", "exact", "正式WebP", "配信先", "値の根拠", "記録").map((row) => {
    const label = `${row["種類"]} の`;
    const transparent = parse(row["背景"], /^(透明|不透明)$/, `${label}背景`)[0] === "透明";
    const size = (column) => parse(row[column], /^(\d+)×(\d+)$/, label + column).map(Number);
    return {
      name: row["種類"],
      ...namePattern(parse(row["名前の形"], /^(NN|[a-z]+)_名前((?:_[a-z]+)*)\.png$/, `${label}名前の形`)),
      transparent,
      sourceSize: size("正本の大きさ"),
      size: size("WebPの大きさ"),
      quality: quality(row["RGB Quality"], `${label}RGB Quality`),
      alphaQuality: transparent ? quality(row["Alpha Quality"], `${label}Alpha Quality`) : null,
      exact: transparent ? parse(row.exact, /^(True|False)$/, `${label}exact`)[0] === "True" : null,
      sourceFolder: `asset-source/collection/${row["種類"]}/png`,
      formalFolder: parse(row["正式WebP"], /^(asset-source\/[\w/]+)\/$/, `${label}正式WebP`)[0],
      distFolder: parse(row["配信先"], /^(dist\/assets\/[\w/]+)\/$/, `${label}配信先`)[0],
      basis: row["値の根拠"],
      record: row["記録"],
    };
  });
  return {
    encoder: {
      method: Number(parse(common.method ?? "", /^([0-6])$/, "method")[0]),
      resample: parse(common["縮小の方法"] ?? "", /^(LANCZOS)$/, "縮小の方法")[0],
    },
    versions: { pillow: versions("Pillow"), libwebp: versions("libwebp") },
    kinds,
    outside: readTable(markdown, "対象外の場所", "扱い", "理由").map((row) => ({ folder: row["対象外の場所"], handling: row["扱い"], reason: row["理由"] })),
    broken: new Map(readTable(markdown, "正本PNGから作り直せない画像", "違い").map((row) => [row["正本PNGから作り直せない画像"], row["違い"]])),
  };
}

// NN は車種番号の2けた。たまごのように番号がない種類は、決まった英語で始まる（egg_色）。
function namePattern([prefix, suffix]) { return { prefix, suffix }; }

// ---- 計画（何を作るか。画像の道具は使わない） ----

function listImages(root, folder) {
  return fs.readdirSync(path.join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const child = `${folder}/${entry.name}`;
    if (entry.isDirectory()) return listImages(root, child);
    return IMAGE.test(entry.name) ? [child] : [];
  }).sort();
}

function pngHeaderProblem(file, kind) {
  const head = Buffer.alloc(26);
  const handle = fs.openSync(file, "r");
  const length = fs.readSync(handle, head, 0, 26, 0);
  fs.closeSync(handle);
  if (length < 26 || head.toString("latin1", 0, 8) !== "\x89PNG\r\n\x1a\n") return "中身がPNGではありません。WebPやJPEGを元にした変換はできません";
  const [width, height] = [head.readUInt32BE(16), head.readUInt32BE(20)];
  const [wantWidth, wantHeight] = kind.sourceSize;
  if (width !== wantWidth || height !== wantHeight) return `大きさが ${width}×${height} です。この種類の正本は ${wantWidth}×${wantHeight} に決まっています`;
  const [depth, color] = [head[24], head[25]];
  if (depth !== 8 || (color !== 6 && (kind.transparent || color !== 2))) {
    return kind.transparent ? "透明な背景を持つPNG（8bit RGBA）ではありません" : "8bitのRGBまたはRGBAのPNGではありません";
  }
  return null;
}

function nameProblem(name, kind, kinds) {
  const start = kind.prefix === "NN" ? "(?!00)\\d\\d" : kind.prefix;
  if (!new RegExp(`^${start}_[a-z0-9]+(?:_[a-z0-9]+)*${kind.suffix}$`).test(name)) return `名前が「${kind.prefix === "NN" ? "番号2けた" : kind.prefix}_英小文字の名前${kind.suffix}.png」の形ではありません`;
  // 01_x_super_robot を 02_robot に置いた、のような置き間違いも見つける。
  const other = kinds.find((item) => item.suffix.length > kind.suffix.length && name.endsWith(item.suffix));
  return other ? `名前は ${other.name} の画像です。置き場所が違います` : null;
}

export function plan(root, settings) {
  const kindBySource = new Map(settings.kinds.map((kind) => [kind.sourceFolder, kind]));
  const formalFolders = new Set(settings.kinds.map((kind) => kind.formalFolder));
  const exists = (file) => fs.existsSync(path.join(root, file));
  const result = { make: [], done: [], outside: [], errors: [] };
  const fail = (source, message) => result.errors.push({ source, message });

  for (const source of listImages(root, "asset-source")) {
    const folder = path.posix.dirname(source);
    const extension = path.posix.extname(source);
    const name = path.posix.basename(source, extension);
    if ((formalFolders.has(folder) || path.posix.basename(folder) === "webp") && extension === ".webp") continue;

    const kind = kindBySource.get(folder);
    if (kind) {
      if (extension !== ".png") { fail(source, "正本は拡張子が .png（小文字）のPNGだけです。WebPやJPEGを元にした変換はできません"); continue; }
      const item = { kind, name, source, formal: `${kind.formalFolder}/${name}.webp`, dist: `${kind.distFolder}/${name}.webp` };
      const made = [item.formal, item.dist].filter(exists);
      if (made.length === 2) { result.done.push(item); continue; }
      const problem = nameProblem(name, kind, settings.kinds) ?? pngHeaderProblem(path.join(root, source), kind)
        ?? (made.length ? `WebPが片方（${made[0]}）にしかありません。中身を確かめてから --replace ${name} で両方を作り直してください` : null);
      if (problem) fail(source, problem);
      if (!problem || made.length) (problem ? result.done : result.make).push(item);
      continue;
    }

    const place = settings.outside.find((item) => folder === `asset-source/${item.folder}` || folder.startsWith(`asset-source/${item.folder}/`));
    if (!place) { fail(source, `この場所の変換の条件が決まっていません。置き場所が正しいか確かめてください。新しい種類なら、${DOCUMENT} 第5章 Step A〜C の比較をして、Kimiの承認を得た値を第27章の表に足してください`); continue; }
    const made = [`${path.posix.dirname(folder)}/webp/${name}.webp`, `dist/assets/${place.folder}/${name}.webp`].some(exists);
    if (place.handling === "別の手順" || made) result.outside.push({ source, place });
    else fail(source, `この種類（${place.folder}）は変換の条件が承認されていません。${place.reason}。${DOCUMENT} 第5章 Step A〜C の比較をして、Kimiの承認を得た値を第27章の表に足してください`);
  }
  return result;
}

export function planReplace(root, settings, names) {
  const { make, done, errors } = plan(root, settings);
  const items = [];
  for (const given of new Set(names.map((name) => path.basename(name).replace(/\.(png|webp)$/, "")))) {
    const item = done.find((candidate) => candidate.name === given);
    if (make.some((candidate) => candidate.name === given)) throw new Error(`${given} はまだ作られていません。--replace を付けずに実行してください`);
    if (!item) throw new Error(errors.find((error) => path.posix.basename(error.source, ".png") === given)?.message ?? `${given} という正本PNGが、変換できる種類の中にありません`);
    if (settings.broken.has(given)) throw new Error(`${given} は作り直せません。${settings.broken.get(given)}。理由を確かめてから、${DOCUMENT} 第27章の「正本PNGから作り直せない画像」の表の行を消してください`);
    const problem = nameProblem(given, item.kind, settings.kinds) ?? pngHeaderProblem(path.join(root, item.source), item.kind);
    if (problem) throw new Error(`${item.source}: ${problem}`);
    items.push(item);
  }
  return items;
}

// ---- 変換 ----

const python = (args, input) => spawnSync("python3", [path.join(here, "encode.py"), ...args], { input, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

export function toolProblem(settings, found) {
  const want = settings.versions;
  const install = `python3 -m pip install pillow==${want.pillow[0]} で入れられます`;
  if (!found) return `画像の道具（Python 3 の Pillow）がありません。${install}`;
  if (!want.pillow.includes(found.pillow) || !want.libwebp.includes(found.libwebp)) {
    return `画像の道具の版が、文書で確認済みのものと違います（今: Pillow ${found.pillow}・libwebp ${found.libwebp}、確認済み: Pillow ${want.pillow.join("か")}・libwebp ${want.libwebp.join("か")}）。同じ画像にならないおそれがあるため、変換しません。${install}`;
  }
  return null;
}

export function toolVersions() {
  const run = python(["--versions"]);
  return run.status === 0 ? JSON.parse(run.stdout) : null;
}

/** 正本を temp へ変換する。1件でも失敗したら、何も配置せずに終わる。 */
export function encode(settings, jobs) {
  const run = python([], JSON.stringify({ settings: settings.encoder, jobs }));
  if (run.status !== 0) throw new Error(`変換の道具が止まりました。\n${run.stderr || run.error}`);
  return JSON.parse(run.stdout);
}

/** 出来上がったファイルを一度に置く。replace でなければ、既にある名前には決して書かない。 */
export function place(root, files, replace) {
  const undo = [];
  try {
    for (const { from, to } of files) {
      const target = path.join(root, to);
      const temporary = path.join(path.dirname(target), `.${path.basename(target)}.${process.pid}.tmp`);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      try {
        fs.copyFileSync(from, temporary, fs.constants.COPYFILE_EXCL);
        const before = fs.existsSync(target) ? fs.readFileSync(target) : null;
        if (replace) fs.renameSync(temporary, target);
        else fs.linkSync(temporary, target); // 既にあれば失敗する
        undo.push(() => (before ? fs.writeFileSync(target, before) : fs.unlinkSync(target)));
      } finally { fs.rmSync(temporary, { force: true }); }
    }
  } catch (error) {
    for (const back of undo.reverse()) back();
    throw error.code === "EEXIST" ? new Error(`同じ名前のファイルが既にあります: ${error.dest ?? error.path}`) : error;
  }
}

const kilobytes = (file) => `${(fs.statSync(file).size / 1024).toFixed(1)}KB`;

function build(settings, root, items, temporary, compare) {
  const jobs = items.map((item, index) => ({
    png: path.join(root, item.source), webp: path.join(temporary, `${index}.webp`),
    transparent: item.kind.transparent, width: item.kind.size[0], height: item.kind.size[1],
    quality: item.kind.quality, alphaQuality: item.kind.alphaQuality, exact: item.kind.exact,
    compare: compare ? path.join(root, item.dist) : null,
  }));
  return encode(settings, jobs).map((result, index) => ({ ...result, item: items[index], webp: jobs[index].webp }));
}

function verify(settings, results, root, log) {
  let failed = false;
  for (const kind of settings.kinds) {
    const mine = results.filter((result) => result.item.kind === kind);
    const same = (result) => result.ok && fs.readFileSync(result.webp).equals(fs.readFileSync(path.join(root, result.item.dist)));
    const bytes = mine.filter(same);
    const pixels = mine.filter((result) => !same(result) && result.samePixels);
    const differs = mine.filter((result) => !same(result) && !result.samePixels);
    log(`${kind.name}: ${mine.length}枚中、ファイルが完全に同じ ${bytes.length}・見える画素が同じ ${pixels.length}・違う ${differs.length}`);
    for (const { item, error } of differs) {
      const known = !error && settings.broken.get(item.name);
      if (!known) failed = true;
      log(`  ${known ? "既知の違い" : "エラー"}: ${item.name} — ${known || error || "正本から作った画像が、配信中の画像と違います"}`);
    }
    for (const { item } of [...bytes, ...pixels].filter((result) => settings.broken.has(result.item.name))) {
      failed = true;
      log(`  エラー: ${item.name} は正本から作り直せるようになっています。文書の表の行を消してください`);
    }
  }
  return failed ? 1 : 0;
}

export function main(args, { root = path.resolve(here, "../.."), log = console.log } = {}) {
  const names = [];
  let mode = "make";
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--replace" && args[i + 1] && !args[i + 1].startsWith("--") && (mode === "make" || mode === "replace")) { mode = "replace"; names.push(args[i += 1]); }
    else if ((args[i] === "--list" || args[i] === "--verify") && args.length === 1) mode = args[i].slice(2);
    else { log("使い方: node scripts/convert-images/run.mjs [--list | --verify | --replace 名前 [--replace 名前 …]]"); return 2; }
  }
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "convert-images-"));
  try {
    const settings = readSettings(root);
    const planned = plan(root, settings);
    const items = mode === "replace" ? planReplace(root, settings, names) : mode === "verify" ? planned.done : planned.make;
    if (mode === "list" || mode === "make") {
      for (const { source, message } of planned.errors) log(`エラー: ${source}\n  ${message}`);
      log(`変換済みのため何もしない: ${planned.done.length}枚`);
      if (planned.outside.length) log(`このコマンドの対象外: ${planned.outside.length}枚（${[...new Set(planned.outside.map((item) => item.place.folder))].join("、")}）`);
      log(`これから作る: ${items.length}枚`);
      if (mode === "list") for (const { source, dist, kind } of items) log(`  ${source} → ${dist}（${kind.size.join("×")}・Q${kind.quality}）`);
      if (planned.errors.length) { log(`エラーが${planned.errors.length}件あるため、何も作っていません。`); return 1; }
      if (mode === "list" || !items.length) return 0;
    }
    const found = toolVersions();
    const problem = toolProblem(settings, found);
    if (problem) throw new Error(problem);
    log(`道具: Pillow ${found.pillow}・libwebp ${found.libwebp}`);
    const results = build(settings, root, items, temporary, mode === "verify");
    if (mode === "verify") return verify(settings, results, root, log);

    const failures = results.filter((result) => !result.ok);
    if (failures.length) {
      for (const { item, error } of failures) log(`エラー: ${item.source}\n  ${error}`);
      log("何も作っていません。");
      return 1;
    }
    place(root, results.flatMap(({ item, webp }) => [{ from: webp, to: item.formal }, { from: webp, to: item.dist }]), mode === "replace");
    for (const { item, webp, thinPixels } of results) {
      log(`${mode === "replace" ? "作り直した" : "作った"}: ${item.dist}（${item.kind.size.join("×")}、${kilobytes(path.join(root, item.source))} → ${kilobytes(webp)}）\n  正式WebP: ${item.formal}（同じファイル）`);
      if (thinPixels) log(`  注意: 正本に、ほとんど見えない薄い画素（alpha 1〜15）が${thinPixels}個あります。必要なら正本の側で取り除いてください（第4章 Phase 3）。ここでは手を加えていません`);
    }
    return 0;
  } catch (error) {
    log(`エラー: ${error.message}`);
    return 1;
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
