-- MQ-105 / MQ-106: 家庭アカウント、子どもユーザー、端末セッション、監査ログ。
-- 個人情報の列を増やす前に docs/master/platform/家庭アカウント基盤.md の取得方針を確認する。

CREATE TABLE accounts (
  id TEXT PRIMARY KEY NOT NULL,
  -- 運営者が家庭を見分けるための目印。氏名・連絡先は入れない。
  operator_label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  user_limit INTEGER NOT NULL CHECK (user_limit BETWEEN 0 AND 50),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE TABLE users (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  nickname TEXT NOT NULL CHECK (length(nickname) BETWEEN 1 AND 24),
  gender TEXT NOT NULL CHECK (gender IN ('boy', 'girl', 'no_answer')),
  birth_year INTEGER NOT NULL CHECK (birth_year BETWEEN 2000 AND 2100),
  birth_month INTEGER NOT NULL CHECK (birth_month BETWEEN 1 AND 12),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;
CREATE INDEX users_by_account ON users(account_id, created_at);

-- 登録枠はDB自身が守る。どの経路から追加しても、同時に追加しても超えない。
-- 利用停止中のユーザーも数える（停止と追加を繰り返して枠を増やせないようにする）。
CREATE TRIGGER users_enforce_limit BEFORE INSERT ON users
WHEN (SELECT COUNT(*) FROM users WHERE account_id = NEW.account_id)
  >= (SELECT user_limit FROM accounts WHERE id = NEW.account_id)
BEGIN
  SELECT RAISE(ABORT, 'user_limit_reached');
END;

CREATE TRIGGER users_account_is_fixed BEFORE UPDATE OF account_id ON users
WHEN NEW.account_id <> OLD.account_id
BEGIN
  SELECT RAISE(ABORT, 'user_account_is_fixed');
END;

CREATE TABLE sessions (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  -- トークンそのものは保存しない。
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER
) STRICT;
CREATE INDEX sessions_by_account ON sessions(account_id);

CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  account_id TEXT,
  target_id TEXT,
  -- 変更した項目名や上限値だけ。ニックネームや生年月は書かない。
  detail TEXT NOT NULL DEFAULT '{}'
) STRICT;
CREATE INDEX audit_by_account ON audit_log(account_id, id);

CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON audit_log
BEGIN
  SELECT RAISE(ABORT, 'audit_log_is_append_only');
END;
