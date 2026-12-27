# 仕様管理と復旧

開発の流れは [AGENTS.md](../AGENTS.md)、検証方法は [変更別テストガイド](変更別テストガイド.md) を参照。

## 変更先

- [正式仕様](master/README.md) は機能別に更新する。ゲームバランスの数値はコードと `docs/master/game/` の確認表を同期し、表に参照元を記す。重要な技術判断は理由・影響・見直し条件とともに `docs/decisions/` へ残す。
- 画像は [画像生成パイプライン](asset-pipeline/画像生成パイプライン.md) に従い、WebPを再圧縮しない。
- Jiraは着手時に進行中、確認可能時にレビュー中とし、部分対応では閉じない。既存の優先度・重要度は維持し、新規の重要度は指定がなければ「-」。

## 公開と復旧

[Versionの計算](cloudflare-release-identification.md) はビルドに任せる。文書のみでもmainの履歴で進む。appVersionの手動変更や番号専用pushはしない。本番は `Version <version>`、Previewは `Version <version>_P_<ブランチ先頭15文字>_<SHA先頭7文字>` を1行表示する。

`verify-cloudflare-production.yml` の結果で本番 release-meta.json の production/main・Version・完全SHA・releaseCommit を最新mainと照合し、対象変更の反映も確かめる。不具合は保存データを維持した復旧PRで戻す。作業領域の削除前に対象PRの反映・Preview・未保存ファイルと残す成果物を確認する。
