# 仕様管理と復旧

開発の流れは [AGENTS.md](../AGENTS.md)、検証方法は [変更別テストガイド](変更別テストガイド.md) を参照。

## 情報の管理先

[Confluence](https://maique.atlassian.net/wiki/pages/viewpage.action?pageId=1179651) は開発方針・構想・意思決定、GitHubはコード・実行手順・実装仕様・テスト、Jiraは受入条件・優先度・進捗を管理する。素材原本はDrive、構造化データはスプレッドシートに置く。構想・提案と現行仕様を区別する。

ルール変更はKimiの承認範囲で該当箇所を置き換える。正本・プロジェクト指示・関連するGitHub文書を照合し、未反映の場所を明記する。環境固有の指示は共通ルールを重複させない。

## 変更先

- [正式仕様](master/README.md) は機能別に更新する。ゲームバランスの数値はコードと `docs/master/game/` の確認表を同期し、表に参照元を記す。重要な技術判断は理由・影響・見直し条件とともに `docs/decisions/` へ残す。
- 画像は [画像生成パイプライン](asset-pipeline/画像生成パイプライン.md) に従い、WebPを再圧縮しない。
- Jiraは着手時に進行中、確認可能時にレビュー中とし、部分対応では閉じない。既存の優先度・重要度は維持し、新規の重要度は指定がなければ「-」。

### Jiraの自動更新

PRのタイトルにあるMQ番号をもとに、GitHubの自動チェックがJiraを更新する（`.github/scripts/sync-jira-status.mjs`、AIは使わない）。

| きっかけ | Jiraの更新 |
| --- | --- |
| 下書きのPR | To Doなら進行中 |
| レビュー可能なPR | To Do・進行中ならレビュー中 |
| マージ後、本番への反映を確認 | 版数と完全SHAをコメント。ステータスは変えない |
| 上に加え、PR本文に独立行 `Jira完了: MQ-番号` がある | 完了（同じチケットの公開中のPRがあれば変えない） |

- 公開中のPRの更新は、ブラウザ確認の終了時と6時間ごとに動く。PRのリンクもJiraに残す。
- PRを作る前の「進行中」と、上の表にない変更は手で行う。同じPRの同じ段階は1回しか処理しないため、手で直したステータスは上書きされない。
- 完了したチケットを戻すこと、優先度・重要度・説明文の変更はしない。
- 鍵はGitHubのActions secrets `JIRA_EMAIL` と `JIRA_API_TOKEN`（権限は `read:jira-work` と `write:jira-work`、期限は最長1年）。未登録なら何もしない。期限が切れると、6時間ごとの `Report PR CI completion` が失敗して知らせる。
- 止めるときは `JIRA_API_TOKEN` を削除する。再開するときは登録し直す。必須チェックの合否には影響しない。

## 公開と復旧

[Versionの計算](cloudflare-release-identification.md) はビルドに任せる。文書のみでもmainの履歴で進む。appVersionの手動変更や番号専用pushはしない。本番は `Version <version>`、Previewは `Version <version>_P_<ブランチ先頭15文字>_<SHA先頭7文字>` を1行表示する。

`verify-cloudflare-production.yml` の結果で本番 release-meta.json の production/main・Version・完全SHA・releaseCommit を最新mainと照合し、続けて本番の `/api/v1/health` でAPIの応答とデータベースの反映漏れを確かめ、対象変更の反映も確かめる。不具合は保存データを維持した復旧PRで戻す。作業領域の削除前に対象PRの反映・Preview・未保存ファイルと残す成果物を確認する。
