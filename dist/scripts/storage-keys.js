/* MQ-176：端末（localStorage）に保存するものの名前は、すべてここに書く。ほかのファイルには書かない。
   名前を変えると、保存済みの記録が読めなくなる。足し方は docs/master/platform/プロファイル・保存・復元.md の「保存キーの一覧」。
   owner    … だれの記録か。child：子ども1人ずつ、legacy：プレイヤー機能ができる前の形式、device：端末に1つ
   onDelete … プレイヤーを消すときの扱い（child と legacy には必ず書く）
     remove     … その子のキーを、キーごと消す
     custom     … player-delete.js の plan に専用の処理がある（みんなで1つの保存から、その子の分を抜くなど）
     ifMigrated … 古い形式の記録を引き継いだプレイヤーを消すときだけ、キーごと消す
     keep       … 消さずに残る */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MQStorageKeys = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  // この文字で始まるキーは、一覧になくても、端末間の移行が運び、最後の1人を消すときに消える。
  const APP_PREFIX = "warizan-robot:";
  // 英単語テストのパートごとに、キーの後ろに付く文字。クラウドに送る記録の中でも項目の名前に使っているので、変えない。
  const WORD_PARTS = Object.freeze(["", ".part2", ".part3"]);

  const items = {
    // --- プレイヤーの記録（profile-storage.js） ---
    profiles: { owner: "child", onDelete: "custom", key: APP_PREFIX + "profiles-v1" }, // 全員の名前・育成・報酬・ポイント・設定
    activeProfileId: { owner: "child", onDelete: "custom", key: APP_PREFIX + "active-profile-id-v1" }, // 選んでいるプレイヤー
    qaState: { owner: "child", onDelete: "custom", key: APP_PREFIX + "profile-qa-state-v1" }, // QAモードの一時的な記録
    migration: { owner: "child", onDelete: "ifMigrated", key: APP_PREFIX + "profile-migration-v1" }, // 古い形式の記録を、だれに引き継いだか

    // --- プロフィールの外にある、子どもの記録 ---
    // 英単語テストの履歴と、えいごのことばの進み具合。part は WORD_PARTS のどれか。
    wordHistory: { owner: "child", onDelete: "remove", parts: WORD_PARTS,
      key: (profileId, part) => "mq.dolch-test.v1." + encodeURIComponent(profileId) + part },
    learningRecords: { owner: "child", onDelete: "remove", key: (profileId) => APP_PREFIX + "learning-records-v1:" + encodeURIComponent(profileId) }, // 学習の記録（1問ずつの答え）
    vehicleRequests: { owner: "child", onDelete: "custom", key: "maique:vehicle-requests-v1" }, // のりもののリクエスト（全員分の行）
    vehicleRequestPending: { owner: "child", onDelete: "custom", key: "maique:vehicle-request-pending-v1" }, // リクエストの画面をまだ出していない子と日付（プロフィールIDと日付だけ）

    // --- おうちのアカウント ---
    familyLinks: { owner: "child", onDelete: "custom", key: "mq-family:links-v1" }, // クラウドの子どもと、端末のプレイヤーの対応
    familyAdopting: { owner: "child", onDelete: "custom", key: "mq-family:adopting-v1" }, // 引き継ぎの途中の組み合わせ
    familyGenders: { owner: "child", onDelete: "custom", key: "mq-family:genders-v1" }, // アバターを決める性別の写し
    familySync: { owner: "child", onDelete: "custom", key: "mq-family:sync-v1" }, // 子どもごとの、クラウド保存の状態
    friendNews: { owner: "child", onDelete: "custom", key: "mq-family:friend-news-v1" }, // お友達のお知らせで、送った日と、もう見せたもの（名前は入れない）
    familyBackup: { owner: "child", onDelete: "custom", key: (userId) => "mq-family:backup-v1:" + userId }, // クラウドの記録に置き換える前の控え（クラウドの子どものIDごと）
    familyAdoptBackup: { owner: "child", onDelete: "custom", key: (profileId) => "mq-family:adopt-backup-v1:" + profileId }, // 引き継ぐ前の控え

    // --- プレイヤー機能ができる前の形式。引き継いだ後も、写しとして残してある ---
    legacyBestTime: { owner: "legacy", onDelete: "ifMigrated", key: APP_PREFIX + "best-time-ms" },
    legacyCollection: { owner: "legacy", onDelete: "ifMigrated", key: APP_PREFIX + "vehicle-collection-v1" },
    legacyRecentVehicles: { owner: "legacy", onDelete: "ifMigrated", key: APP_PREFIX + "recent-vehicles-v1" },
    legacyHistory: { owner: "legacy", onDelete: "ifMigrated", key: APP_PREFIX + "history" },
    legacyRanking: { owner: "legacy", onDelete: "ifMigrated", key: APP_PREFIX + "ranking" },
    legacyTopCollectionLastUsedJst: { owner: "legacy", onDelete: "ifMigrated", key: APP_PREFIX + "top-collection-last-used-jst" },
    legacyRewardProgressPhase1: { owner: "legacy", onDelete: "ifMigrated", key: APP_PREFIX + "reward-progress-phase1-v1" },

    // --- 端末に1つ。子どもの名前・ID・学習の内容は入れない ---
    bgmEnabled: { owner: "device", key: APP_PREFIX + "bgm-enabled-v1" }, // BGMのオン・オフ
    saveFailures: { owner: "device", key: "mq-001:save-failure-diagnostics-v1" }, // 保存に失敗した記録の控え
    saveFailureNoticeShown: { owner: "device", key: "mq-001:save-failure-notice-shown-v1" }, // 保存の失敗を最後に知らせた日
    visualDiagnostics: { owner: "device", key: "mq-001:visual-diagnostics-v1" }, // 画像の診断の記録
    viewportDiagnosticsEnabled: { owner: "device", key: "mq-001:viewport-diagnostics-enabled-v1" }, // 画面の大きさの診断のオン・オフ
    viewportDiagnostics: { owner: "device", key: "mq-001:viewport-diagnostics-v1" }, // 画面の大きさの診断の記録
    bgmDiagnosticsEnabled: { owner: "device", key: "mq:bgm-loss-diagnostics-enabled-v1" }, // BGMが消える不具合の診断のオン・オフ
    bgmDiagnostics: { owner: "device", key: "mq:bgm-loss-diagnostics-log-v1" } // BGMが消える不具合の診断の記録
  };
  Object.values(items).forEach(Object.freeze);

  // 使う側は key.profiles、key.learningRecords(profileId) のように読む。
  const key = Object.freeze(Object.fromEntries(Object.entries(items).map(([name, item]) => [name, item.key])));
  const withOnDelete = (value) => Object.values(items).filter((item) => item.onDelete === value);
  // プレイヤーを消すとき、キーごと消すもの。
  const keysRemovedWithPlayer = (profileId) => withOnDelete("remove").flatMap((item) => (item.parts ?? [undefined]).map((part) => item.key(profileId, part)));
  // 古い形式の記録を引き継いだプレイヤーを消すときに、一緒に消すもの。
  const migratedKeys = Object.freeze(withOnDelete("ifMigrated").map((item) => item.key));

  return Object.freeze({ APP_PREFIX, WORD_PARTS, items: Object.freeze(items), key, keysRemovedWithPlayer, migratedKeys });
});
