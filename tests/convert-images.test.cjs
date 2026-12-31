'use strict';

// MQ-177: 正本PNGからアプリ用WebPを作るコマンド（scripts/convert-images/run.mjs）を確かめる。
// 実際に変換するテストは、Python 3 と確認済みの版の Pillow がある所だけで動く。
// ない所では「スキップ」と理由が表示される（成功とは数えない）。それ以外は Node.js だけで動く。

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

const ROOT = path.resolve(__dirname, '..');
const command = import('../scripts/convert-images/run.mjs');
const settingsOf = async (root = ROOT) => (await command).readSettings(root);

// ---- 道具 ----

function crc(buffer) {
  let value = ~0;
  for (const byte of buffer) { value ^= byte; for (let i = 0; i < 8; i += 1) value = (value >>> 1) ^ (0xedb88320 & -(value & 1)); }
  return ~value >>> 0;
}
/** pixel(x, y) が返す [r, g, b, a] でPNGを作る。 */
function png(width, height, pixel) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) raw.set(pixel(x, y), y * (width * 4 + 1) + 1 + x * 4);
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const ball = (x, y) => ((x - 320) ** 2 + (y - 320) ** 2 < 200 ** 2 ? [x % 256, y % 256, 120, 255] : [0, 0, 0, 0]);
const petPng = (pixel = ball, width = 640) => png(width, 640, pixel);

/** WebPの大きさ・透過・形式を、ファイルの先頭から読む。 */
function webpInfo(file) {
  const data = fs.readFileSync(file);
  assert.equal(data.toString('latin1', 0, 4) + data.toString('latin1', 8, 12), 'RIFFWEBP', `${file} はWebPではない`);
  const chunks = new Map();
  for (let i = 12; i + 8 <= data.length;) { const size = data.readUInt32LE(i + 4); chunks.set(data.toString('latin1', i, i + 4), i + 8); i += 8 + size + (size % 2); }
  const frame = chunks.get('VP8 ');
  return {
    lossy: frame !== undefined, alpha: chunks.has('ALPH'),
    metadata: ['ICCP', 'EXIF', 'XMP '].filter((name) => chunks.has(name)),
    size: frame === undefined ? null : [data.readUInt16LE(frame + 6) & 0x3fff, data.readUInt16LE(frame + 8) & 0x3fff],
  };
}

const DOC = 'docs/asset-pipeline/画像生成パイプライン.md';
/** 本物の文書と、渡したファイルだけがある仮のリポジトリ。 */
function sandbox(t, files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'convert-images-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'asset-source'));
  for (const [name, data] of Object.entries({ [DOC]: fs.readFileSync(path.join(ROOT, DOC)), ...files })) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), data);
  }
  return root;
}
async function run(root, ...args) {
  const lines = [];
  const code = (await command).main(args, { root, log: (line) => lines.push(line) });
  return { code, text: lines.join('\n') };
}
function snapshot(root) {
  return Object.fromEntries(fs.readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name)).sort().map((file) => [path.relative(root, file), fs.readFileSync(file).toString('base64')]));
}
const SOURCE = 'asset-source/collection/11_beast_pet/png/21_owl.png';
const FORMAL = 'asset-source/collection/11_beast_pet/webp/21_owl.webp';
const DIST = 'dist/assets/collection/11_beast_pet/21_owl.webp';

// ---- 文書・設定・今ある画像の一致 ----

test('設定表の値が、文書の記録と同じ', async () => {
  const markdown = fs.readFileSync(path.join(ROOT, DOC), 'utf8');
  const { kinds } = await settingsOf();
  for (const kind of kinds) {
    const chapter = kind.record.match(/^第(\d+)章$/)?.[1];
    const link = kind.record.match(/\]\((.+)\)$/)?.[1];
    assert.ok(chapter || link, `${kind.name} の記録の場所`);
    const text = chapter
      ? markdown.split(/^## /m).find((part) => part.startsWith(`${chapter}. `))
      : fs.readFileSync(path.join(ROOT, path.dirname(DOC), link), 'utf8');
    assert.ok(text?.includes(kind.name), `${kind.name} の記録が ${kind.record} にない`);
    // 比較しただけの候補ではなく、採用した大きさと画質がまとめて書かれた行（別の文書では全文）を見る。
    const adopted = chapter ? text.split('\n').filter((line) => line.includes(`${kind.size.join('×')}`) && /lossy (RGB )?Q\d+/.test(line)) : [text];
    assert.ok(adopted.length > 0, `${kind.name} の採用値の行`);
    for (const line of adopted) {
      assert.equal(Number(line.match(/lossy (?:WebP )?(?:RGB )?Q(\d+)/)[1]), kind.quality, `${kind.name} の RGB Quality`);
      if (kind.transparent) assert.equal(Number(line.match(/alpha quality (\d+)/)[1]), kind.alphaQuality, `${kind.name} の alpha quality`);
    }
    const documented = text.match(/exact=(True|False)/)?.[1];
    if (documented) assert.equal(documented === 'True', kind.exact, `${kind.name} の exact`);
  }
});

test('正本と配信画像が1枚ずつ対応し、配信画像の大きさと形式が設定表のとおり', async () => {
  const { kinds } = await settingsOf();
  assert.equal(kinds.length, 12);
  const names = (folder, extension) => fs.readdirSync(path.join(ROOT, folder)).filter((name) => name.endsWith(extension)).map((name) => name.slice(0, -extension.length)).sort();
  let count = 0;
  for (const kind of kinds) {
    const originals = names(kind.sourceFolder, '.png');
    assert.ok(originals.length > 0, kind.name);
    assert.deepEqual(names(kind.formalFolder, '.webp'), originals, `${kind.formalFolder} と正本の名前`);
    assert.deepEqual(names(kind.distFolder, '.webp'), originals, `${kind.distFolder} と正本の名前`);
    for (const name of originals) {
      assert.deepEqual(webpInfo(path.join(ROOT, kind.distFolder, `${name}.webp`)), { lossy: true, alpha: kind.transparent, metadata: [], size: kind.size }, `${kind.distFolder}/${name}.webp`);
      count += 1;
    }
  }
  assert.ok(count >= 218, `確かめた画像は${count}枚`);
});

test('今のリポジトリでは、作るものもエラーもない（すべての正本が、設定表か対象外の表に載っている）', async () => {
  const { plan } = await command;
  const result = plan(ROOT, await settingsOf());
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.make.map((item) => item.source), []);
});

test('同じWebPを置く先が、正本と配信の一致チェック（asset-source-sync）の対応と同じ', async () => {
  for (const kind of (await settingsOf()).kinds) {
    // 一致チェックの規則: 最後の webp フォルダを取り、問題背景だけは別の住所。
    const expected = kind.formalFolder.endsWith('/08_background/webp_q20') ? 'dist/assets/backgrounds/play'
      : kind.formalFolder.replace(/^asset-source/, 'dist/assets').replace(/\/webp$/, '');
    assert.equal(kind.distFolder, expected);
  }
});

// ---- 計画とエラー（画像の道具は使わない） ----

test('--list は、まだWebPがない正本だけを挙げ、何も書かない', async (t) => {
  const root = sandbox(t, { [SOURCE]: petPng(), 'asset-source/collection/11_beast_pet/png/01_wolf.png': petPng(),
    'asset-source/collection/11_beast_pet/webp/01_wolf.webp': 'a', 'dist/assets/collection/11_beast_pet/01_wolf.webp': 'a' });
  const before = snapshot(root);
  const { code, text } = await run(root, '--list');
  assert.equal(code, 0, text);
  assert.match(text, /変換済みのため何もしない: 1枚/);
  assert.match(text, /これから作る: 1枚\n.*21_owl\.png → dist\/assets\/collection\/11_beast_pet\/21_owl\.webp/);
  assert.deepEqual(snapshot(root), before);
});

test('間違った正本は、理由を示して断り、何も書かない', async (t) => {
  const pet = 'asset-source/collection/11_beast_pet/png';
  const robotName = 'asset-source/collection/02_robot/png/21_owl_super_robot.png';
  const cases = [
    [SOURCE, petPng(ball, 600), /大きさが 600×640 です.*640×640/],
    [SOURCE, 'RIFF0000WEBPVP8 0123456789', /中身がPNGではありません/],
    [`${pet}/21_owl.webp`, 'x', /WebPやJPEGを元にした変換はできません/],
    [`${pet}/21_owl.PNG`, petPng(), /小文字/],
    [`${pet}/owl.png`, petPng(), /名前が「番号2けた/],
    [`${pet}/21_owl_beast_mode.png`, petPng(), /12_beast_mode の画像です。置き場所が違います/],
    [robotName, petPng(), /03_super_robot の画像です。置き場所が違います/],
    ['asset-source/collection/11_beast_pet/21_owl.png', petPng(), /この場所の変換の条件が決まっていません/],
    ['asset-source/collection/13_new/png/21_owl.png', petPng(), /この場所の変換の条件が決まっていません.*Kimiの承認/],
    ['asset-source/collection/10_egg/png/21_pink.png', petPng(), /名前が「egg_英小文字の名前.png」の形ではありません/],
    ['asset-source/ui/reward_popup/png/new.png', petPng(), /条件が承認されていません.*Kimiの承認/],
  ];
  for (const [name, data, message] of cases) {
    const root = sandbox(t, { [name]: data });
    const before = snapshot(root);
    for (const args of [['--list'], []]) {
      const { code, text } = await run(root, ...args);
      assert.equal(code, 1, `${name}: ${text}`);
      assert.match(text, message);
      assert.match(text, /何も作っていません/);
    }
    assert.deepEqual(snapshot(root), before, name);
  }
});

test('WebPが片方にしかないときは、黙って進めない', async (t) => {
  for (const only of [FORMAL, DIST]) {
    const root = sandbox(t, { [SOURCE]: petPng(), [only]: 'old' });
    const { code, text } = await run(root);
    assert.equal(code, 1);
    assert.match(text, /片方.*--replace 21_owl/);
    assert.equal(fs.readFileSync(path.join(root, only), 'utf8'), 'old');
  }
});

test('--replace は、名前を挙げた変換済みの1枚だけを受け付ける', async (t) => {
  const { planReplace } = await command;
  const settings = await settingsOf();
  assert.deepEqual(planReplace(ROOT, settings, ['01_wolf', '01_wolf.webp']).map((item) => item.dist), ['dist/assets/collection/11_beast_pet/01_wolf.webp']);
  assert.throws(() => planReplace(ROOT, settings, ['99_none']), /正本PNGが、変換できる種類の中にありません/);
  for (const name of settings.broken.keys()) assert.throws(() => planReplace(ROOT, settings, [name]), /作り直せません/);
  const root = sandbox(t, { [SOURCE]: petPng() });
  assert.throws(() => planReplace(root, settings, ['21_owl']), /まだ作られていません/);
  for (const args of [['--replace'], ['--replace', '--list'], ['--force'], ['--list', '--verify']]) assert.equal((await run(root, ...args)).code, 2, args.join(' '));
});

test('作り直せない画像の表は、実在する正本だけを挙げている', async () => {
  const { plan } = await command;
  const settings = await settingsOf();
  const done = new Set(plan(ROOT, settings).done.map((item) => item.name));
  assert.deepEqual([...settings.broken.keys()].filter((name) => !done.has(name)), []);
});

test('配置は、既にあるファイルを上書きせず、途中で失敗したら元に戻す', async (t) => {
  const { place } = await command;
  const root = sandbox(t, { new: 'new', 'dist/b.webp': 'old b' });
  const files = [{ from: path.join(root, 'new'), to: 'dist/a.webp' }, { from: path.join(root, 'new'), to: 'dist/b.webp' }];
  const before = snapshot(root);
  assert.throws(() => place(root, files, false), /既にあります/);
  assert.deepEqual(snapshot(root), before);
  place(root, files, true);
  assert.deepEqual(fs.readdirSync(path.join(root, 'dist')).sort(), ['a.webp', 'b.webp']);
  assert.equal(fs.readFileSync(path.join(root, 'dist/b.webp'), 'utf8'), 'new');
  // 2つ目が置けないとき、上書きした1つ目も元の中身に戻る。
  fs.mkdirSync(path.join(root, 'dist/c.webp/x'), { recursive: true });
  fs.writeFileSync(path.join(root, 'dist/b.webp'), 'old b');
  assert.throws(() => place(root, [{ from: path.join(root, 'new'), to: 'dist/b.webp' }, { from: path.join(root, 'new'), to: 'dist/c.webp' }], true));
  assert.equal(fs.readFileSync(path.join(root, 'dist/b.webp'), 'utf8'), 'old b');
});

test('道具がない・版が違うときは断る', async () => {
  const { toolProblem } = await command;
  const settings = await settingsOf();
  assert.match(toolProblem(settings, null), /Pillow）がありません.*pip install pillow==12\.3\.0/);
  assert.match(toolProblem(settings, { pillow: '11.3.0', libwebp: '1.5.0' }), /版が、文書で確認済みのものと違います/);
  assert.match(toolProblem(settings, { pillow: '12.3.0', libwebp: '1.5.0' }), /版が、文書で確認済みのものと違います/);
  assert.equal(toolProblem(settings, { pillow: '12.3.0', libwebp: '1.6.0' }), null);
});

test('文書の表が壊れていたら、推測で補わずに止まる', async (t) => {
  const markdown = fs.readFileSync(path.join(ROOT, DOC), 'utf8');
  for (const [from, to, message] of [
    ['| `11_beast_pet` | `NN_名前.png` | 透明 | 640×640 | 640×640 | 60 |', '| `11_beast_pet` | `NN_名前.png` | 透明 | 640×640 | 640×640 |  |', /11_beast_pet のRGB Quality.*読めません/],
    ['| 共通の条件 | 値 |', '| 条件 | 値 |', /表がありません/],
    ['| method | `6` |', '| method | `9` |', /method/],
  ]) {
    assert.ok(markdown.includes(from), from);
    const { code, text } = await run(sandbox(t, { [DOC]: markdown.replace(from, to), [SOURCE]: petPng() }));
    assert.equal(code, 1);
    assert.match(text, message);
  }
});

// ---- 実際の変換（Python 3 と Pillow がある所だけ） ----

async function skipWithoutTool(t) {
  const { toolProblem, toolVersions } = await command;
  const problem = toolProblem(await settingsOf(), toolVersions());
  if (problem) t.skip(`実際の変換は未確認: ${problem}`);
  return Boolean(problem);
}

test('新しい正本を変換し、同じWebPを2か所に置く。2回目は何もせず、何度作っても同じ', async (t) => {
  if (await skipWithoutTool(t)) return;
  const root = sandbox(t, { [SOURCE]: petPng() });
  const before = snapshot(root);
  const first = await run(root);
  assert.equal(first.code, 0, first.text);
  const made = snapshot(root);
  assert.deepEqual(Object.keys(made).filter((name) => !(name in before)), [FORMAL, DIST].sort());
  assert.equal(made[SOURCE], before[SOURCE], '正本は変わらない');
  assert.equal(made[FORMAL], made[DIST]);
  assert.deepEqual(webpInfo(path.join(root, DIST)), { lossy: true, alpha: true, metadata: [], size: [640, 640] });
  assert.match((await run(root)).text, /これから作る: 0枚/);
  assert.deepEqual(snapshot(root), made);

  // 正本を変えても、名前を挙げるまで上書きしない。
  fs.writeFileSync(path.join(root, SOURCE), petPng((x, y) => [...ball(x, y).slice(0, 2), 0, ball(x, y)[3]]));
  await run(root);
  assert.equal(snapshot(root)[DIST], made[DIST]);
  assert.equal((await run(root, '--replace', '21_owl')).code, 0);
  const replaced = snapshot(root);
  assert.notEqual(replaced[DIST], made[DIST]);
  assert.equal(replaced[DIST], replaced[FORMAL]);
  fs.writeFileSync(path.join(root, SOURCE), petPng());
  assert.equal((await run(root, '--replace', '21_owl')).code, 0);
  assert.deepEqual(snapshot(root), made, '同じ正本からは同じファイルができる');
});

test('透過が足りない正本が1枚でもあれば、ほかの1枚も作らない', async (t) => {
  if (await skipWithoutTool(t)) return;
  const root = sandbox(t, { [SOURCE]: petPng(), 'asset-source/collection/11_beast_pet/png/22_fox.png': petPng(() => [10, 20, 30, 255]) });
  const before = snapshot(root);
  const { code, text } = await run(root);
  assert.equal(code, 1);
  assert.match(text, /22_fox\.png\n {2}背景が透明ではありません/);
  assert.deepEqual(snapshot(root), before);
});

test('今ある全部の正本を設定表の条件で変換すると、配信中の画像と同じ見た目になる（表に載せた例外を除く）', async (t) => {
  if (await skipWithoutTool(t)) return;
  const { code, text } = await run(ROOT, '--verify');
  assert.equal(code, 0, text);
  assert.equal([...text.matchAll(/既知の違い/g)].length, (await settingsOf()).broken.size, text);
});
