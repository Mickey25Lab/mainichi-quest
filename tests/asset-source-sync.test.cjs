'use strict';

// MQ-146: asset-source（正本）と dist/assets（配信）の画像が同じバイト列であることを確かめる。
// 根拠: docs/asset-pipeline/画像生成パイプライン.md 第8章
//   「asset-source から dist への配備でも全件 SHA-256 一致を必須とする」
//
// このテストが見るのは「両側に同じ名前の画像がある組」だけ。
// 正本がリポジトリに無い配信画像は別の課題なので、件数を表示するだけで失敗にしない。

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SOURCE_ROOT = 'asset-source';
const DIST_ROOT = 'dist/assets';
const IMAGE_EXTENSIONS = new Set(['.webp', '.png', '.svg', '.jpg', '.jpeg', '.gif']);

// 正本側だけにある「形式名のフォルダ」。配信側の住所では取り除く。
//   asset-source/collection/01_vehicle/webp/x.webp → dist/assets/collection/01_vehicle/x.webp
//   asset-source/ui/collection_tabs/png/x.png      → dist/assets/ui/collection_tabs/x.png
// 形式名のフォルダが無い場所（asset-source/ui/branding/ など）は、そのまま同じ住所に対応する。
const FORMAT_FOLDERS = new Set(['webp', 'png']);

// 上の規則に当てはまらない対応。実際の中身（20枚すべて SHA-256 一致）で確認したもの。
const FOLDER_OVERRIDES = {
  'collection/08_background/webp_q20': 'backgrounds/play',
};

// 現時点で一致していない組（2026-12-30 計測）。画像を直すまでの一時的な許可で、増やさない。
// 一致するようになった組、または無くなった組がここに残っているとテストは失敗する。
// 直したら、その行を消すこと。キーは配信側のパス。
const KNOWN_DRIFT = {
  // 絵柄そのものが違う。正本は PNG・WebP とも後輪2軸、配信は後輪1軸。
  // 第15章には「20/20 で SHA-256 一致」と記録されており、その後どちらかだけが差し替わった。
  'dist/assets/collection/01_vehicle/05_mail_van_vehicle.webp':
    'asset-source/collection/01_vehicle/webp/05_mail_van_vehicle.webp',
  // 絵柄そのものが違う。正本は顔が青、配信は顔が白。
  // 第19章の合計 1,183,386 B は正本側の20枚と一致する。
  'dist/assets/collection/03_super_robot/18_snowmobile_super_robot.webp':
    'asset-source/collection/03_super_robot/webp/18_snowmobile_super_robot.webp',
  // 画素は完全に同じで、PNG の圧縮だけが違う（正本 475,232 B、配信 460,136 B）。
  'dist/assets/ui/branding/app-icon-512.png': 'asset-source/ui/branding/app-icon-512.png',
  // ずれではなく別物。正本は 1254×1254 の元画像、配信はそれを 64×64 に縮小したもの。
  // 同じ名前のため組として拾われる。縮小前後で名前を分けたら、この行を消す。
  'dist/assets/ui/branding/favicon-mique-logo.png':
    'asset-source/ui/branding/favicon-mique-logo.png',
};

function listImages(rootRelative) {
  const found = [];
  const walk = (dirRelative) => {
    for (const entry of fs.readdirSync(path.join(ROOT, dirRelative), { withFileTypes: true })) {
      const childRelative = `${dirRelative}/${entry.name}`;
      if (entry.isDirectory()) walk(childRelative);
      else if (IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) found.push(childRelative);
    }
  };
  walk(rootRelative);
  return found.sort();
}

function distPathFor(sourcePath) {
  const relative = sourcePath.slice(SOURCE_ROOT.length + 1);
  const folder = path.posix.dirname(relative);
  const name = path.posix.basename(relative);
  if (FOLDER_OVERRIDES[folder]) return `${DIST_ROOT}/${FOLDER_OVERRIDES[folder]}/${name}`;
  const parts = folder.split('/');
  if (FORMAT_FOLDERS.has(parts[parts.length - 1])) parts.pop();
  return `${DIST_ROOT}/${parts.join('/')}/${name}`;
}

function sha256(relativePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, relativePath))).digest('hex');
}

function countByExtension(paths) {
  const counts = {};
  for (const p of paths) {
    const ext = path.extname(p).toLowerCase().slice(1);
    counts[ext] = (counts[ext] || 0) + 1;
  }
  return Object.keys(counts).sort().map((ext) => `${ext} ${counts[ext]}`).join(', ') || 'なし';
}

function measure() {
  const sourceImages = listImages(SOURCE_ROOT);
  const distImages = listImages(DIST_ROOT);
  const distSet = new Set(distImages);

  const pairs = [];
  const sourceOnly = [];
  const collisions = [];
  const sourceByDist = new Map();
  for (const sourcePath of sourceImages) {
    const distPath = distPathFor(sourcePath);
    if (sourceByDist.has(distPath)) {
      collisions.push(`${distPath} ← ${sourceByDist.get(distPath)} と ${sourcePath}`);
      continue;
    }
    sourceByDist.set(distPath, sourcePath);
    if (distSet.has(distPath)) pairs.push({ sourcePath, distPath });
    else sourceOnly.push(sourcePath);
  }
  const distOnly = distImages.filter((distPath) => !sourceByDist.has(distPath));

  const drifted = pairs.filter((pair) => sha256(pair.sourcePath) !== sha256(pair.distPath));
  return { pairs, drifted, sourceOnly, distOnly, collisions };
}

const result = measure();

test('asset-source と dist/assets で同じ名前の画像は、同じバイト列である', () => {
  const { pairs, drifted, sourceOnly, distOnly } = result;
  const unexpected = drifted.filter((pair) => KNOWN_DRIFT[pair.distPath] !== pair.sourcePath);

  console.log([
    `[asset-source-sync] 比較した組: ${pairs.length}`,
    `  一致: ${pairs.length - drifted.length}`,
    `  不一致: ${drifted.length}（うち許可リスト: ${drifted.length - unexpected.length}）`,
    `  配信側だけ（同名の正本なし・失敗にしない）: ${distOnly.length}（${countByExtension(distOnly)}）`,
    `  正本側だけ（同名の配信なし・失敗にしない）: ${sourceOnly.length}（${countByExtension(sourceOnly)}）`,
  ].join('\n'));

  assert.ok(pairs.length > 0, '比較できる組が1つもありません。フォルダの対応が壊れています。');
  assert.equal(
    unexpected.length,
    0,
    [
      `asset-source と dist/assets で中身が違う画像が ${unexpected.length} 件あります。`,
      '正本の WebP を再エンコードせず、同じファイルを dist へコピーしてください。',
      ...unexpected.map((pair) => `  ${pair.distPath}\n    正本: ${pair.sourcePath}`),
    ].join('\n'),
  );
});

test('1つの配信先に、複数の正本が対応していない', () => {
  assert.deepEqual(result.collisions, []);
});

test('許可リスト KNOWN_DRIFT に、直った組や無くなった組が残っていない', () => {
  const driftedNow = new Map(result.drifted.map((pair) => [pair.distPath, pair.sourcePath]));
  const stale = Object.entries(KNOWN_DRIFT)
    .filter(([distPath, sourcePath]) => driftedNow.get(distPath) !== sourcePath)
    .map(([distPath]) => distPath);
  assert.deepEqual(
    stale,
    [],
    `次の組はもう不一致ではありません。KNOWN_DRIFT から消してください。\n  ${stale.join('\n  ')}`,
  );
});
