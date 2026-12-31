# 04_super_robot_equipped 正式PNG FIX記録

- FIX日: 2026-10-10
- 正式PNG: 20枚
- キャンバス: 1254 × 1254 px
- モード: RGBA
- 背景: 透明
- alpha前処理: `alpha < 16`を完全透明化
- 目線: 全20車種をY=374に整列
- 足元: 全20車種をY=1164（下余白90px）に整列
- 横位置: 顔中心を基本に配置し、大型装備がある車種のみキャンバス内へ収める制約補正を適用
- レッカー車: 2本ウインチ版を採用
- ブルドーザー: 両肩のスペシャル装備を約1.5倍に拡大し、頭頂部より上へ張り出す版を採用
- 飛行機: 円形スペシャル装備の穴越しに背後の機体を描画した版を採用
- 正式PNG: `asset-source/collection/04_super_robot_equipped/png/`の高解像度個別PNG。正式化前のレビュー成果物は削除済み
- レビューシートからの切り出しは不使用
- スノーモービル: 顔の修正（MQ-17、2026-12-21にdistだけ反映）の正本PNGがリポジトリに未反映だったため、2026-12-30にGoogle Driveの承認済みPNGへ差し替えた（MQ-18）。配置と外形は変わらない
- 飛行機: 切り抜きが約3.5px外側にずれ、暗いふちと、角の間の茶色い背景が残っていた。2026-12-30に輪郭を内側へ詰めて取り除いた（MQ-18）。位置と大きさは変えていない

## 承認証跡

Kimiが`04_super_robot_equipped_eye_aligned_face_center_review_v4_20.png`を確認し、現20車種を正式PNGとしてFIXした。

## 成果物

- 正式PNG: `asset-source/collection/04_super_robot_equipped/png/`
- 配置・ハッシュ記録: `docs/asset-pipeline/review-records/04_super_robot_equipped/final_layout_params.csv`
- 正式PNGマニフェスト: `docs/asset-pipeline/review-records/04_super_robot_equipped/formal_png_manifest.json`
- 正式PNGの配置・ハッシュ記録: `docs/asset-pipeline/review-records/04_super_robot_equipped/final_layout_params.csv`

`final_layout_params.csv`と`formal_png_manifest.json`の`source`欄は、正式化時に使ったレビュー領域の履歴名を保持している。該当レビュー画像は正式化後に削除済みであり、現在の正本は`asset-source`側とする。

## 正式WebP

- 正式化日: 2026-12-30（MQ-18。2026-10-12の768 × 768 px・RGB Quality 50から変更）
- 解像度: 896 × 896 px
- 形式: WebP lossy（透過維持）
- RGB Quality: 70
- Alpha Quality: 60
- method: 6
- リサイズ: LANCZOS
- 生成経路: 正式PNGから各WebPを直接生成
- metadata: EXIF / ICC / XMPを付与しない
- 正式WebP: `asset-source/collection/04_super_robot_equipped/webp/`
- 配信用WebP: `dist/assets/collection/04_super_robot_equipped/`
- 生成: `python3 docs/asset-pipeline/review-records/04_super_robot_equipped/build_formal_assets.py`（記録も更新する。画像メトリクスは MQ-179 で廃止した）
- 生成・ハッシュ記録: `formal_webp_manifest.json`

変更理由: 装備付きは詳細画面で約1.108倍（目線をそろえる共通係数）に拡大されるうえ、RGB Qualityが装備なし（70）より低く、装備なしより粗く見えていた。解像度を拡大率に見合う大きさへ上げ、RGB Qualityを装備なしとそろえた。Kimiがパトカー・消防車・救急車の比較を見て採用した。

`asset-source`と`dist`の20枚は全件同一バイトとする。
