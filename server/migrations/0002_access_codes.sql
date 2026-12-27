-- MQ-106: 招待（invite）・端末追加（device）・復旧（recovery）の1回限りのコード。
-- コードそのものは保存しない。合言葉は、コードを混ぜたハッシュだけを保存する。
CREATE TABLE access_codes (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK (kind IN ('invite', 'device', 'recovery')),
  code_hash TEXT NOT NULL UNIQUE,
  passphrase_hash TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  expires_at INTEGER,
  used_at INTEGER,
  revoked_at INTEGER,
  CHECK ((kind = 'invite') = (passphrase_hash IS NOT NULL)),
  CHECK (kind = 'recovery' OR expires_at IS NOT NULL)
) STRICT;
CREATE INDEX access_codes_by_account ON access_codes(account_id, kind);

-- 同じコードの同時使用や、使用と無効化のすれ違いを、DB自身が1回だけに絞る。
CREATE TRIGGER access_codes_single_use BEFORE UPDATE OF used_at ON access_codes
WHEN OLD.used_at IS NOT NULL OR OLD.revoked_at IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'code_not_usable');
END;
