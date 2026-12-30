-- MQ-106: 運営者の設定。今は、家庭に共通の合言葉（common_passphrase）だけ。
-- 運営者の画面に表示するため、そのままの文字で保存する。単独ではログインできない（招待コードも必要）。
CREATE TABLE operator_settings (
  key TEXT PRIMARY KEY NOT NULL CHECK (key IN ('common_passphrase')),
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

-- 管理画面のログイン。パスワードはWorkerの秘密の設定にだけ置き、DBには残さない。
CREATE TABLE operator_sessions (
  -- トークンとパスワードを混ぜたハッシュ。パスワードを変えると、全部使えなくなる。
  token_hash TEXT PRIMARY KEY NOT NULL,
  expires_at INTEGER NOT NULL
) STRICT;

-- 総当たりを止めるための、ログインを試した回数。1行だけ。
CREATE TABLE operator_login_attempts (
  id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
  since INTEGER NOT NULL,
  attempts INTEGER NOT NULL
) STRICT;
