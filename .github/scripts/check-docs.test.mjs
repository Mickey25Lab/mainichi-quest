// 正式仕様（docs/master）とコードの食い違い、文書内の切れたリンクを見つける（MQ-5）。
// 失敗したら、仕様を変えたPRの中で文書かコードの正しい方に合わせる。チェックを外して通さない。
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (file) => readFileSync(path.join(root, file), "utf8");
const require = createRequire(import.meta.url);
const master = (file) => read(`docs/master/${file}`);
const app = read("dist/app.js");
const tracked = execFileSync("git", ["-c", "safe.directory=*", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
  { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean).filter((file) => existsSync(path.join(root, file)));
const docs = tracked.filter((file) => file.endsWith(".md"));

function between(source, start, end, label = start) {
  const from = source.indexOf(start);
  assert.ok(from >= 0, `「${label}」が見つからない。名前を変えたら、このチェックも直す`);
  const to = source.indexOf(end, from + start.length);
  assert.ok(to >= 0, `「${label}」の終わりが見つからない`);
  return source.slice(from + start.length, to);
}
const evaluate = (code, context = {}) => JSON.parse(JSON.stringify(vm.runInNewContext(code, context)));
const constant = (name, open, close) => evaluate(`(${open}${between(app, `const ${name} = Object.freeze(${open}`, `${close});`, name)}${close})`);
// 見出し行の列名で表を選び、各行をセルの配列で返す。
function table(source, ...columns) {
  const lines = source.split("\n");
  const cells = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
  const head = lines.findIndex((line) => line.startsWith("|") && columns.every((column) => cells(line).includes(column)));
  assert.ok(head >= 0, `列「${columns.join("・")}」の表が見つからない`);
  const rows = [];
  for (let i = head + 2; lines[i]?.startsWith("|"); i += 1) rows.push(cells(lines[i]));
  return rows;
}
const number = (text) => Number(text.match(/\d+/)?.[0]);

test("学習モード.md の一覧が、アプリのモードと同じ", () => {
  const modes = [...between(app, "const parentModeDefinitions = Object.freeze([", "]);", "parentModeDefinitions")
    .matchAll(/id:"([^"]+)", label:"[^"]*", detail:"([^"]*)"/g)].map(([, id, detail]) => ({ id, detail }));
  const rows = table(master("learning/学習モード.md"), "分類", "モード", "ID");
  const listed = rows.flatMap((row) => [...row[2].matchAll(/`([^`]+)`/g)].map((match) => match[1]));
  assert.ok(modes.length > 0);
  assert.deepEqual(listed.toSorted(), modes.map((mode) => mode.id).toSorted());
  const words = modes.flatMap((mode) => mode.detail.match(/(\d+) words/)?.[1] ?? []);
  const wordRow = rows.find((row) => row[2].includes("dolch-basic"));
  assert.deepEqual([...wordRow[3].matchAll(/(\d+)語/g)].map((match) => match[1]), words, "えいごのことばの語数");
});

test("進化に必要なエネルギーが、アプリと同じ", () => {
  const required = constant("energyRequirementsByStage", "{", "}");
  const expected = Object.values(required);
  assert.deepEqual(table(master("game/報酬体系.md"), "現在の形態", "必要エネルギー").map((row) => number(row[2])), expected);
  assert.deepEqual(table(master("game/コレクション・進化.md"), "段階", "必要エネルギー").map((row) => number(row[3])).filter(Number.isFinite), expected.slice(0, -1));
  const points = master("game/ポイント・レベル・称号.md");
  for (const [name, stage] of [["たまご", 7], ["バディ", 8], ["ビーストモード", 9]]) assert.ok(points.includes(`${name}は最大${required[stage]}`), `ポイントの「${name}は最大${required[stage]}」`);
});

test("車種とレア度と抽選の重みが、アプリと同じ", () => {
  const rarity = constant("rarityConfig", "{", "}");
  // 車種の正本は dist/scripts/vehicle-master.js（MQ-165）。
  const { vehicles, displayOrder: order } = require(path.join(root, "dist/scripts/vehicle-master.js"));
  const doc = master("game/車種マスタ.md");
  assert.deepEqual(table(doc, "内部キー", "表示名", "車種数").map((row) => [row[0].replaceAll("`", ""), row[1], row[2], ...row.slice(3).map(Number)]),
    Object.entries(rarity).map(([key, value]) => [key, value.label, value.stars, vehicles.filter((vehicle) => vehicle.rarity === key && !vehicle.resting).length, value.weight, value.fivePlusWeight]));
  assert.deepEqual(table(doc, "車種ID", "表示順", "日本語名").map((row) => row.slice(0, 7)),
    vehicles.map((vehicle, index) => {
      const { label, stars, weight, fivePlusWeight } = rarity[vehicle.rarity];
      return [vehicle.number, vehicle.resting ? "お休み" : String(order.indexOf(index) + 1), vehicle.nameEn, vehicle.nameJa, label, stars, `${weight}／${fivePlusWeight}`];
    }));
  assert.deepEqual(table(master("game/報酬体系.md"), "レアリティ", "車種数").map((row) => row.slice(2).map(Number)),
    Object.values(rarity).map((value) => [value.weight, value.fivePlusWeight]));
});

test("車種マスタ.md のスペシャル装備名と画像の名前が、アプリと同じ", () => {
  const { vehicles } = require(path.join(root, "dist/scripts/vehicle-master.js"));
  const doc = master("game/車種マスタ.md");
  // 装備名は、子どもに見せるキャラクター紹介の題名（dist/scripts/character-info.js）が動作上の正本。
  const info = {};
  vm.runInNewContext(read("dist/scripts/character-info.js"), { window: info, Object });
  assert.deepEqual(table(doc, "車種ID", "表示順", "日本語名").map((row) => row[7]),
    vehicles.map((vehicle) => info.MQCharacterInfo[`${vehicle.index}:equipment`].title));
  const title = (vehicle) => `${vehicle.number}_${vehicle.nameEn.replaceAll(" ", "_")}`;
  assert.deepEqual(table(doc, "ID", "slug", "Title basename").map((row) => row.map((cell) => cell.replaceAll("`", ""))),
    vehicles.map((vehicle) => [vehicle.number, vehicle.stem, title(vehicle)]));
});

test("レベルと称号が、アプリと同じ", () => {
  const levels = require(path.join(root, "dist/scripts/level-system.js"));
  const rows = table(master("game/ポイント・レベル・称号.md"), "Lv", "必要ポイント", "称号");
  const listed = rows.flatMap((row) => [row.slice(0, 3), row.slice(3, 6)]).toSorted((a, b) => a[0] - b[0]);
  assert.deepEqual(listed, Array.from({ length: 50 }, (_, i) => [String(i + 1), String(levels.requiredPoints(i + 1)), levels.title(i + 1)]));
});

test("ボーナスの量と時間が、アプリと同じ", () => {
  const rewards = master("game/報酬体系.md");
  const limits = evaluate(`(${between(app, "limitMsByAnswerDigits: Object.freeze(", ")", "limitMsByAnswerDigits")})`);
  assert.deepEqual(table(rewards, "答えの桁数", "制限時間").map((row) => [row[0], number(row[1]) * 1000]), Object.entries(limits));

  const source = `function phonicsGrowthAmounts() {${between(app, "function phonicsGrowthAmounts() {", "\n  }", "phonicsGrowthAmounts")}}; phonicsGrowthAmounts()`;
  const amounts = (questBonusSelecting, rewardAlmostZero, questRewardLevel = 1) =>
    evaluate(source, { questBonusSelecting, phonicsYoutube: { rewardAlmostZero }, dailyMissionState: () => ({ questRewardLevel }) });
  const normal = amounts(false, false), low = amounts(false, true), lv1 = amounts(true, false, 1), lv11 = amounts(true, false, 11);
  assert.ok(rewards.includes(`なかよし+${normal.friendship}／エネルギー+${normal.energy}`));
  assert.ok(rewards.includes(`なかよし+${low.friendship}／エネルギー+${low.energy}`));
  assert.ok(rewards.includes(`（Lv1で${lv1.energy}、Lv11で${lv11.energy}）`));
  const phonics = master("learning/フォニックス.md");
  for (const value of [normal, low]) assert.ok(phonics.includes(`「なかよし +${value.friendship}」または「エネルギー +${value.energy}」`), "フォニックス.md の成長量");

  const capsule = require(path.join(root, "dist/scripts/energy-capsule.js"));
  assert.deepEqual(table(master("game/アイテム.md"), "使った時のレベル", "たまるエネルギー").map((row) => row.map(number)), [1, 4, 5, 14, 30, 50].map((level) => [level, capsule.amount(level)]), "エネルギーカプセルの量");
});

test("インキュベーターの条件が、アプリと同じ", () => {
  const { slots } = require(path.join(root, "dist/scripts/incubator.js"));
  assert.deepEqual(table(master("game/インキュベーター.md"), "装置", "配分率").map((row) => [number(row[1]), number(row[2])]),
    slots.map((slot) => [slot.rate, slot.eggs]));
});

const linksOf = (file) => [...read(file).replace(/```[\s\S]*?```/g, "").matchAll(/\]\(<?([^)<>\s]+)>?\)/g)].map((match) => match[1])
  .filter((link) => !/^([a-z][a-z0-9+.-]*:|#)/i.test(link))
  .map((link) => ({ link, target: path.posix.normalize(path.posix.join(path.posix.dirname(file), decodeURIComponent(link.split("#")[0]))) }));

test("文書のリンク先がすべてある", () => {
  const broken = docs.flatMap((file) => linksOf(file).filter(({ target }) => !existsSync(path.join(root, target))).map(({ link }) => `${file} → ${link}`));
  assert.deepEqual(broken, []);
});

test("正式仕様に書いたファイルと関数の名前が、コードにある", () => {
  const generated = new Set(["dist/release-meta.json"]);
  const code = tracked.filter((file) => /\.(c?js|mjs|html|css|json|sql|ya?ml|toml|py)$/.test(file)).map(read).join("\n");
  const missing = [];
  for (const file of docs.filter((name) => name.startsWith("docs/master/"))) {
    for (const [, text] of read(file).matchAll(/`([^`\n]+)`/g)) {
      const isPath = /^(dist|docs|tests|scripts|server|admin|\.github)\/[^\s*<>＜＞]+\.\w+$/.test(text) && !/NN_|…/.test(text);
      if (isPath && !generated.has(text) && !existsSync(path.join(root, text))) missing.push(`${file}: ${text}`);
      const name = text.match(/^([a-z][A-Za-z0-9]*[A-Z][A-Za-z0-9]*)(\(.*\))?$/)?.[1];
      if (name && !code.includes(name)) missing.push(`${file}: ${name}`);
    }
  }
  assert.deepEqual(missing, []);
});

test("正式仕様の文書が、入口の README からたどれる", () => {
  const seen = new Set(["docs/master/README.md"]);
  for (const file of seen) for (const { target } of linksOf(file)) if (target.startsWith("docs/master/") && docs.includes(target)) seen.add(target);
  assert.deepEqual(docs.filter((file) => file.startsWith("docs/master/") && !seen.has(file)), []);
});
