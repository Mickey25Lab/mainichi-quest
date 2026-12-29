-- MQ-106: 子ども1人につき、使える端末は1台（Kimi決定、2026-12-28）。
-- 端末は、ログイン（セッション）で見分ける。新しい端末に移ると、行を書き換える。
CREATE TABLE user_devices (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE RESTRICT,
  since INTEGER NOT NULL
) STRICT;
CREATE INDEX user_devices_by_session ON user_devices(session_id);
