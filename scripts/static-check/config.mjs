// 静的チェックの設定（MQ-149）。
// 目的は「動かす前に分かる確実な誤り」を見つけることだけで、書き方の好み（字下げ・引用符・
// セミコロン・使っていない変数）は対象にしない。実行は run.mjs が行う。

// 使う道具の版。上げるときは、ここを変えて `node scripts/static-check/run.mjs` が通ることを確かめる。
export const toolVersions = Object.freeze({ eslint: "10.17.0", globals: "17.15.1" });

// dist/ のファイル同士が window 経由で受け渡す名前。
// 定義する側（`window.名前 = …` / `root.名前 = …`）をコードから拾って並べたもの。
// ここに無い名前を `window.名前` で読み書きすると、mq/window-globals が失敗する。
// 逆に、ここにあるのにどこでも定義されていない名前があると、run.mjs が失敗する。
export const crossFileGlobals = Object.freeze([
  // dist/index.html のインラインスクリプト
  "__startupStylesReady", "__modeFontStylesReady", "__resolveModeFontStyles",
  // dist/scripts/*.js
  "AcquisitionMovie", "MQAvatarBlink", "MQLevelUpCelebration", "MQLevelUpNotice", "MQPlayerAvatar", "BeastFusion", "BuddyHatch", "MiqueLevelSystem",
  "MQCharacterInfo", "MQCharge", "MQCollectionPlayer", "MQDolchTest", "MQEnergyCapsule", "MQEnglishTalk", "MQEnglishTalkArt", "MQEnglishVoice",
  "MQFamilySync", "MQFriendNews", "MQFusionLab", "MQFusionLabScene", "MQGarageEntrySound", "MQHomeQuest", "MQHomeQuestUi", "MQHomeQuestGift", "MQIncubator", "MQLearningRecords", "MQPhonicsLesson", "MQPhonicsWords",
  "MQProfileStorage", "MQSaveFailureNotice", "MQSaveVersionGuard", "MQStorageKeys", "MQVehicleMaster", "MQVehicleRequest", "MQVehicleRequestMaster", "MQWordLesson", "RarityBadge",
  // dist/app.js
  "MQCreatePlayer", "MQRefreshTopPlayer",
  // YouTube IFrame API が呼び出す関数（dist/app.js が定義する）
  "onYouTubeIframeAPIReady",
]);

// 外部のスクリプトやブラウザが用意する名前で、道具の一覧に無いもの。
export const externalGlobals = Object.freeze([
  "YT",                 // YouTube IFrame API
  "webkitAudioContext", // 古い Safari の AudioContext
  "orientation",        // iOS Safari の古い画面の向き（非推奨だが iPad の診断で読む）
]);

// 確実な誤りだけを選んだルール。警告は使わず、すべて失敗として扱う。
export const rules = Object.freeze({
  // 存在しない名前・宣言の誤り
  "no-undef": "error",
  "no-redeclare": "error",
  "no-const-assign": "error",
  "no-class-assign": "error",
  "no-func-assign": "error",
  "no-import-assign": "error",
  "no-ex-assign": "error",
  "no-global-assign": "error",
  "no-shadow-restricted-names": "error",
  "no-unassigned-vars": "error",
  "no-delete-var": "error",
  // 宣言より前に、同じ場所で let / const / class を使う（実行すると必ず例外になる）
  "no-use-before-define": ["error", { functions: false, classes: false, variables: false }],
  // 重複
  "no-dupe-keys": "error",
  "no-dupe-args": "error",
  "no-dupe-class-members": "error",
  "no-dupe-else-if": "error",
  "no-duplicate-case": "error",
  // 実行されない・意味を持たないコード
  "no-unreachable": "error",
  "no-unreachable-loop": "error",
  "no-constant-condition": "error",
  "no-constant-binary-expression": "error",
  "no-self-assign": "error",
  "no-self-compare": "error",
  "no-fallthrough": "error",
  "for-direction": "error",
  "no-unexpected-multiline": "error",
  // 必ず誤った結果になる式
  "use-isnan": "error",
  "valid-typeof": "error",
  "no-compare-neg-zero": "error",
  "no-unsafe-negation": "error",
  "no-unsafe-optional-chaining": "error",
  "no-obj-calls": "error",
  "no-new-native-nonconstructor": "error",
  "no-loss-of-precision": "error",
  "no-cond-assign": ["error", "except-parens"],
  "no-sparse-arrays": "error",
  "no-empty-pattern": "error",
  "array-callback-return": "error",
  // 正規表現
  "no-invalid-regexp": "error",
  "no-empty-character-class": "error",
  "no-misleading-character-class": "error",
  "no-useless-backreference": "error",
  // クラス・関数の決まり
  "constructor-super": "error",
  "no-this-before-super": "error",
  "no-constructor-return": "error",
  "getter-return": "error",
  "no-setter-return": "error",
  "no-async-promise-executor": "error",
  "no-unsafe-finally": "error",
  // 古い書き方・消し忘れ
  "no-debugger": "error",
  "no-with": "error",
  "no-octal": "error",
  "no-nonoctal-decimal-escape": "error",
  // 文字列・コメント・正規表現の中の全角空白などは対象外（日本語の文言で使う）
  "no-irregular-whitespace": ["error", { skipStrings: true, skipTemplates: true, skipComments: true, skipRegExps: true }],
});

// 既に main にある指摘のうち、まだ直していないもの。
// ファイルとルールの組ごとに件数を固定する。件数が増えても減っても失敗するので、
// 直したらここから消す。新しい指摘をここに足して通すことはしない（直すか、Kimi の判断を仰ぐ）。
export const knownFindings = Object.freeze([
  {
    file: "dist/app.js",
    rule: "no-unreachable",
    count: 1,
    reason: "collectionTimeUp の中で return; が2行続いている。2行目は実行されないだけで、動作に影響はない。dist/ の修正は別の作業で行う。",
  },
  {
    file: "tests/visual-review/run.cjs",
    rule: "no-unsafe-finally",
    count: 2,
    reason: "finally の中の throw は、同じ finally の中の try / catch で必ず受け止めている。道具の誤検知。",
  },
]);

// 対象ファイル。git が管理しているファイル（と、まだ追加していない新しいファイル）から選ぶ。
export const scriptPatterns = Object.freeze(["*.js", "*.mjs", "*.cjs"]);
// インラインの <script> を取り出して調べる HTML。
export const htmlFiles = Object.freeze(["dist/index.html", "admin/page.html"]);

export function createConfig({ globals, windowGlobalsPlugin }) {
  const named = names => Object.fromEntries(names.map(name => [name, "readonly"]));
  const appGlobals = { ...globals.browser, ...named(crossFileGlobals), ...named(externalGlobals) };
  return [
    { linterOptions: { reportUnusedDisableDirectives: "off" }, rules },
    {
      // アプリ本体。ブラウザで、ビルドなしの古い形式のスクリプトとして動く。
      files: ["dist/**/*.js", "dist/index.html/*.js"],
      languageOptions: { sourceType: "script", ecmaVersion: "latest", globals: appGlobals },
      plugins: { mq: windowGlobalsPlugin },
      rules: {
        "mq/window-globals": ["error", { known: [...Object.keys(globals.browser), ...crossFileGlobals, ...externalGlobals] }],
      },
    },
    {
      // テストから require() でも読み込めるようにしている部品。module / require は、有無を確かめてから使っている。
      files: ["dist/scripts/*.js"],
      languageOptions: { globals: { module: "readonly", require: "readonly" } },
    },
    {
      // 配信用 Service Worker は無い。管理画面のインラインスクリプトはブラウザだけで動く。
      files: ["admin/page.html/*.js"],
      languageOptions: { sourceType: "script", ecmaVersion: "latest", globals: globals.browser },
    },
    {
      // サーバー（Cloudflare Workers / Pages Functions）。Node.js の名前は使えない。
      files: ["server/src/**/*.mjs", "functions/**/*.js", "admin/worker.mjs"],
      languageOptions: { sourceType: "module", ecmaVersion: "latest", globals: globals.serviceworker },
    },
    {
      // CI と開発用のスクリプト、サーバーのテスト。
      files: [".github/scripts/**/*.mjs", "scripts/**/*.mjs", "scripts/**/*.js", "tests/**/*.mjs"],
      languageOptions: { sourceType: "module", ecmaVersion: "latest", globals: globals.node },
    },
    {
      // Preview の画面に入れるスクリプト。ブラウザで動く。
      files: ["scripts/preview/**/*.js"],
      languageOptions: { sourceType: "script", ecmaVersion: "latest", globals: globals.browser },
    },
    {
      // テストから require() でも読み込む部品。
      files: ["scripts/preview/princess/storage.js"],
      languageOptions: { globals: { module: "readonly" } },
    },
    {
      // テスト。Node.js で動き、ブラウザの中で実行する関数（page.evaluate など）も書く。
      files: ["tests/**/*.cjs"],
      languageOptions: { sourceType: "commonjs", ecmaVersion: "latest", globals: { ...globals.node, ...globals.browser } },
    },
  ];
}
