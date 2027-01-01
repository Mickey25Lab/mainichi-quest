import assert from "node:assert/strict";
import { test } from "node:test";
import { previewTabName, startsWithTestPlayer } from "./preview-page.mjs";

test("the newest tab name line wins", () => {
  assert.equal(previewTabName(["直す", "MQ-1 直す\n\nPreviewのタブ名: 合体 \r\n\nCo-Authored-By: x", "MQ-1 作る\n\nPreviewのタブ名：ガレージ"]), "合体");
});

test("without the line, the first commit's subject is used without its ticket numbers", () => {
  assert.equal(previewTabName(["指摘を直す", "MQ-200 インキュベーターの動画を出す\n\n本文"]), "インキュベーターの動画を出す");
  assert.equal(previewTabName(["MQ-121 MQ-122: 「フォニックス」を直す"]), "フォニックス」を直す");
  assert.equal(previewTabName(["MQ-159: 本文に Previewのタブ名: と書いただけ"]), "本文に Previewのタブ名: と書いただけ");
});

test("nothing to show leaves the title alone", () => {
  assert.equal(previewTabName([]), null);
  assert.equal(previewTabName(["MQ-1"]), null);
});

test("only a branch that says so starts from the name entry", () => {
  assert.equal(startsWithTestPlayer([]), true);
  assert.equal(startsWithTestPlayer(["直す", "MQ-1 名前の画面\n\nPreviewのタブ名: 名前\nPreviewのプレイヤー: 作る\n"]), false);
  assert.equal(startsWithTestPlayer(["Previewのプレイヤー：テスト", "Previewのプレイヤー: 作る"]), true, "the newest line wins");
});
