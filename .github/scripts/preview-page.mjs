import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Preview の時だけ、公開する画面を Kimi が確認しやすい形にする。本番では呼ばない。
// messages … そのブランチだけにあるコミットのメッセージ（新しい順）。
const newest = (messages, line) => messages.map((message) => message.match(line)?.[1]).find(Boolean);

// タブ名（MQ-204）。Safari でたくさん開いても、先頭の数文字で題材が分かるようにする。
export function previewTabName(messages) {
  const name = newest(messages, /^Previewのタブ名[:：][ \t　]*(\S.*?)\s*$/m);
  if (name) return name;
  // 名前の行がなければ、最初のコミットの題名から、どれも同じに見える先頭の「MQ-番号」と記号を除いて使う。
  const subject = messages.at(-1)?.trim().split("\n")[0] ?? "";
  return subject.replace(/^(?:MQ-\d+|[\s　:：/／、,・「『【\[(（])+/i, "").trim() || null;
}

// プレイヤー「テスト」で始めるか（MQ-206）。「作る」と書いたブランチだけ、名前の入力から始める。
export function startsWithTestPlayer(messages) {
  return newest(messages, /^Previewのプレイヤー[:：][ \t　]*(\S+)[ \t　]*\r?$/m) !== "作る";
}

const testPlayer = readFileSync(new URL("../../scripts/preview/test-player.js", import.meta.url), "utf8");
const escapeHtml = (text) => text.replace(/[&<>]/g, (char) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;" })[char]);

export function preparePreviewPage(dist, messages) {
  const name = previewTabName(messages), withTestPlayer = startsWithTestPlayer(messages);
  for (const file of ["index.html", "sample.html"]) { // sample.html は見本の子で開くページ。Preview の時だけ dist にある。
    const path = join(dist, file);
    if (!existsSync(path)) continue;
    let html = readFileSync(path, "utf8");
    if (name) html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(name)}｜マイクエ</title>`);
    if (withTestPlayer && file === "index.html") html = html.replace(/<\/body>/, () => `<script>\n${testPlayer}</script>\n</body>`);
    writeFileSync(path, html);
  }
  return { name, withTestPlayer };
}
