import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Preview のタブ名（MQ-204）。Kimi が Safari でたくさん開いても、先頭の数文字で題材が分かるようにする。
// messages … そのブランチだけにあるコミットのメッセージ（新しい順）。
export function previewTabName(messages) {
  for (const message of messages) {
    const name = message.match(/^Previewのタブ名[:：][ \t　]*(\S.*?)\s*$/m)?.[1];
    if (name) return name;
  }
  // 名前の行がなければ、最初のコミットの題名から、どれも同じに見える先頭の「MQ-番号」と記号を除いて使う。
  const subject = messages.at(-1)?.trim().split("\n")[0] ?? "";
  return subject.replace(/^(?:MQ-\d+|[\s　:：/／、,・「『【\[(（])+/i, "").trim() || null;
}

const escapeHtml = (text) => text.replace(/[&<>]/g, (char) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;" })[char]);

// 本番では呼ばない。sample.html は Preview の時だけ dist にある。
export function writePreviewTabName(dist, name) {
  for (const file of ["index.html", "sample.html"]) {
    const path = join(dist, file);
    if (!existsSync(path)) continue;
    const html = readFileSync(path, "utf8");
    writeFileSync(path, html.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(name)}｜マイクエ</title>`));
  }
}
