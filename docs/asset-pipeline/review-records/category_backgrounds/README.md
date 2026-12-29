# コレクションカテゴリ背景 正式WebP

- 採用日: 2026-10-17（バディ・ビーストは 2026-12-28 に同じ条件で追加）
- 対象: 乗り物 / ロボット / スーパーロボット / スペシャル装備 / マスターメダル / バディ2枚 / ビースト5枚
- キャンバス: 1400 × 1050px
- 正式条件: lossy WebP RGB Q60、method 6、リサイズ・トリミングなし
- 入力: `asset-source/collection/category_backgrounds/png/` の正本PNG
- 正式WebP: `asset-source/collection/category_backgrounds/webp/`
- 配信用WebP: `dist/assets/collection/category_backgrounds/`
- 正式WebPと配信用WebPは12/12でSHA-256一致
- `dist/app.js` は7カテゴリすべてWebPを参照
- バディ・ビーストの正本PNGはKimiがChatGPTで作成して支給。台の座標は一覧ごとに全背景で共通
- 2026-12-29: ビースト1枚目（夕焼けの谷）の月の足跡を爪あとに変更（MQ-139）。Kimi支給の新しい正本PNGに差し替え、同じ条件で変換。月以外の絵と台の座標は同じ
- 比較画像は正式化後に削除済み。採用条件は本記録を正とする
- 詳細ハッシュ・容量: `formal_webp_manifest.json`
