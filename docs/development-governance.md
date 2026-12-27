# 仕様管理と復旧

開発の流れは [AGENTS.md](../AGENTS.md)、検証方法は [変更別テストガイド](変更別テストガイド.md) を参照。

## 情報の管理先

[Confluence](https://maique.atlassian.net/wiki/pages/viewpage.action?pageId=1179651) は開発方針・構想・意思決定、GitHubはコード・実行手順・実装仕様・テスト、Jiraは受入条件・優先度・進捗を管理する。素材原本はDrive、構造化データはスプレッドシートに置く。構想・提案と現行仕様を区別する。

ルール変更はKimiの承認範囲で該当箇所を置き換える。正本・プロジェクト指示・関連するGitHub文書を照合し、未反映の場所を明記する。環境固有の指示は共通ルールを重複させない。

## 変更先

- [正式仕様](master/README.md) は機能別に更新する。ゲームバランスの数値はコードと `docs/master/game/` の確認表を同期し、表に参照元を記す。重要な技術判断は理由・影響・見直し条件とともに `docs/decisions/` へ残す。
- 画像は [画像生成パイプライン](asset-pipeline/画像生成パイプライン.md) に従い、WebPを再圧縮しない。
- Jiraは着手時に進行中、確認可能時にレビュー中とし、部分対応では閉じない。既存の優先度・重要度は維持し、新規の重要度は指定がなければ「-」。

## 公開と復旧

[Versionの計算](cloudflare-release-identification.md) はビルドに任せる。文書のみでもmainの履歴で進む。appVersionの手動変更や番号専用pushはしない。本番は `Version <version>`、Previewは `Version <version>_P_<ブランチ先頭15文字>_<SHA先頭7文字>` を1行表示する。

`verify-cloudflare-production.yml` の結果で本番 release-meta.json の production/main・Version・完全SHA・releaseCommit を最新mainと照合し、対象変更の反映も確かめる。不具合は保存データを維持した復旧PRで戻す。作業領域の削除前に対象PRの反映・Preview・未保存ファイルと残す成果物を確認する。
