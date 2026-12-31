import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// 公開する時に、アプリのファイルの呼び出しに中身の番号（?v=…）を付ける。中身が変わればアドレスも変わるので、
// 端末に残った古いファイルが、新しい画面に混ざらない（iPadで styles.css だけが古く、画面が崩れた不具合への対策）。
// リポジトリの中のファイルには付けない。Cloudflare の組み立ての中だけで書きかえる。
// require("./…") は、テストが Node で読む時だけの書き方なので変えない。
const reference = /(?<!require\()(["'])\.\/((?:scripts\/)?[\w.-]+\.(?:js|css))\1/g;

export function versionAppFiles(dist = "dist") {
  const index = join(dist, "index.html");
  if (!existsSync(index)) return 0;
  let count = 0;
  const stamp = (file) => {
    const text = readFileSync(file, "utf8");
    const next = text.replace(reference, (whole, quote, name) => {
      const target = join(dist, name);
      if (!existsSync(target)) throw Error(`${file}: ${name} が見つかりません`);
      count += 1;
      return `${quote}./${name}?v=${createHash("sha256").update(readFileSync(target)).digest("hex").slice(0, 12)}${quote}`;
    });
    if (next !== text) writeFileSync(file, next);
  };
  // プログラムが後から読むファイルが先、画面（index.html）が最後。番号は、書きかえた後の中身で決まる。
  const scripts = readdirSync(join(dist, "scripts")).filter((name) => name.endsWith(".js")).sort();
  for (const name of scripts) stamp(join(dist, "scripts", name));
  stamp(join(dist, "app.js"));
  stamp(index);
  return count;
}
