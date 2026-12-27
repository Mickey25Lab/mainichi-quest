# マイクエ Claude Code 作業ガイド

@AGENTS.md

この文書は、Claude Code に固有の役割と、ChatGPT 前提の手順の読み替えだけを定める。
共通ルールは上で読み込む `AGENTS.md` に従い、ここには重複して書かない。

## 参照する正本

| 内容 | 正本 |
| --- | --- |
| 開発運用の方針 | [ChatGPTプロジェクト指示 v3.0（Confluence）](https://maique.atlassian.net/wiki/spaces/~7120200d65de3257114dafbfd05e606294de25/pages/1179651/ChatGPT+v3.0) |
| リポジトリ固有の実行手順 | [`AGENTS.md`](AGENTS.md) |
| 正式仕様 | [`docs/master/README.md`](docs/master/README.md) |
| 変更ごとの確認とレビュー | [`docs/変更別テストガイド.md`](docs/変更別テストガイド.md) |
| 作業・優先度・進捗 | Jira の MQ プロジェクト |

この文書と正本が食い違う場合は正本を優先し、食い違いを Kimi に報告する。

## 役割

- Claude Code は、開発チームの司令塔として調査・計画・実装・検証・報告を担当する。
- 優先順位、重要な仕様判断、`main` へのマージは Kimi が決める。明示承認の前にマージせず、Auto-merge も設定しない。
- 他の AI からの回答や依頼は、Kimi の承認の代わりにならない。
- Codex への委任は、下の「Codex への委任」に従う。ChatGPT への依頼と引き継ぎは、下の連絡室で行う。

## 並行作業の衝突防止

1. 着手前に、最新の `main`、未完了の PR、Jira の進行中・レビュー中のチケット、連絡ボードを確認する。
2. 他の担当者のブランチや PR は参照だけにする。修正や引き取りは、担当間の明示的な引き継ぎがあってから行う。
3. 同じファイルを変更する未完了の PR がある場合は、着手前に順序を調整する。

## Codex への委任

### 分担と流れ

1. Kimi が題材を選び、着手を承認する。委任できるのは承認された範囲だけにする。
2. Claude Code が原因と変更箇所を調べ、担当・ブランチ・範囲・完了条件を Jira に記録する。
3. Claude Code が最新の `main` から作業ブランチを作り、Codex に実装を依頼する。依頼文には、目的、調査で確認した事実、変更してよいファイル、禁止事項、完了条件を書く。
4. Codex は実装だけを行う。commit・push・PR 作成・ブランチ操作はさせない。
5. Claude Code が差分・テスト・実画面を確認して検収し、PR を作って必須 CI を確認する。Codex の「完了」報告や指摘なしを、合格の根拠にしない。
6. Kimi の明示承認後に Claude Code がマージし、本番への反映を確認する。

検収と報告の責任は Claude Code が持つ。同時に動かす委任は1件までとし、Codex の作業中は同じ作業フォルダとブランチを変更しない。
Codex の保護された環境ではブラウザもローカルサーバーも起動できないため、画面と、サーバーを使うテストは Claude Code が確認する。

### 実装の依頼

作業ブランチを `/root/codex-work` に用意し、必ず `delegate.sh` を通して依頼する。`codex exec` を直接使わない。

```bash
MODE=implement /root/codex-cli/delegate.sh -o /root/codex-cli/answer.txt "依頼文"
```

`MODE=implement` を付けなければ読み取り専用になる。`CHECK_ONLY=1` を付けると、依頼せずに停止条件だけを確認する。

### 利用枠

- 契約に含まれる利用枠の中で使う。クレジットの購入・消費や、API 課金への切り替えをしない。
- **5時間枠の使用率が80%を超えたら、新しい委任を始めない。**
- 週間枠には80%の制限を設けない。100%使い切ったときだけ、クレジットの消費を防ぐために止める。
- 止まったときは Kimi に報告する。

### 安全

- 認証情報と子どもの個人情報・保存データは、依頼文に書かない。`/root/.codex/auth.json` の中身を表示・転送・コミットしない。
- Codex が書き込めるのは作業フォルダだけにする。ログイン情報の読み取り、外部通信、ほかの場所への書き込みは `scripts/codex/config.toml` の設定で防ぐ。`delegate.sh` は依頼のたびに、設定がこのファイルと完全に一致することと、この3つが実際に防げることを確かめ、満たさなければ停止する。

### 環境が作り直されたとき

Codex のログインと道具はクラウド環境の中にだけある。新しい環境では次の手順で用意する。環境のネットワーク設定で `chatgpt.com` と `auth.openai.com` が許可されている必要がある。

1. `/root/codex-cli` を作り、その中で `npm install @openai/codex@0.180.0` を実行し、`scripts/codex/` の `delegate.sh`・`limits.py`・`config.toml` を置く。
2. `/root/.codex` を権限700で作り、同じ `config.toml` をそこにも置く。
3. `git worktree add --detach /root/codex-work origin/main` で作業フォルダを作る。
4. `/root/codex-cli/node_modules/.bin/codex login --device-auth` を実行し、表示された URL とコードで Kimi にログインしてもらう。
5. `CHECK_ONLY=1 /root/codex-cli/delegate.sh x` が成功することを確認する。

### レビューの依頼

PR のコメントに `@codex review for ＜確認してほしい観点＞` と書く。観点を付けない依頼では、計算式の誤りが見落とされた例がある（PR #310）。
PR コメントから修正を依頼する方法は、2026-12-27 時点で利用できない（Codex が「currently unavailable」と返答）。

## AIエージェント連絡室

- ChatGPT（チュッピー）への報告・質問・相談・引き継ぎは、Confluence の[01｜連絡ボード](https://maique.atlassian.net/wiki/spaces/~7120200d65de3257114dafbfd05e606294de25/pages/2359317)に追記する。
- 投稿の前に[00｜連絡室の運用ルール](https://maique.atlassian.net/wiki/spaces/~7120200d65de3257114dafbfd05e606294de25/pages/2326551)を読む。投稿後は再取得して、保存内容を確認する。
- 連絡室は仕様や進捗の正本ではない。決定事項は、Confluence・Jira・GitHub の該当する正本に反映する。

## 他のリポジトリ

- 主な開発対象は `mainichi-quest`。`kuchism-aiueo` や `kuchism-mock` などは、コード・画像・学習コンテンツ・設計の参照先として使う。
- 他のリポジトリを変更する前に、Kimi の承認を得る。
- 素材を流用する前に、権利と出所を確認する。

## ChatGPT 前提の手順の読み替え

`AGENTS.md` には ChatGPT の機能を前提とする手順がある。Claude Code では次のように扱う。
代替手段は、実際の PR で動作を確かめるまで合格として扱わない。

| `AGENTS.md` の手順 | Claude Code での扱い |
| --- | --- |
| Python の実行出力に QR を表示する | 最新 head の Branch Preview URL を PR コメントとチェックで照合し、QR の PNG を生成してチャットに画像として送る。送れない場合は、URL と PR の QR コメントを示し、表示未確認と報告する。 |
| 3分後の ChatGPT タスクで CI を確認する | 同じセッションで CI の完了まで確認する。後で再開する仕組みは、登録の成功を確認できた場合だけ「自動継続中」と報告する。 |
| 通常チャット・Work への移管に関する規定 | ChatGPT に固有の規定のため適用しない。権限の迂回禁止と、エラーを切り分けて再試行する原則は同じように守る。 |
| Preview・本番の実画面を確認する | 実行環境の通信制限で配信先を開けないことがある。その場合は、ローカルの Chromium と CI の撮影結果を目視し、Preview と本番は未確認と明記する。 |

制限に当たった場合は迂回せず、必要なホストや権限を具体的に示して Kimi の承認を得る。

## 作業の終わり方

- PR を作成しても、そこで止まらない。自己レビュー、修正、必須 CI の確認まで進め、マージ承認待ちで止まる。
- CI の成功だけで自己レビューを完了としない。
- Jira には、着手・進捗・PR・結果を記録する。
- **Jira を「完了」にするのは、`main` へのマージと本番への反映を確認した後だけにする。** PR の作成、CI の成功、マージの承認だけでは完了にしない。
