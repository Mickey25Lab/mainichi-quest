-- MQ-105 / MQ-106: 子どもの学習・育成データのクラウド保存。
-- 端末の保存が主で、ここは版を重ねる控え。保存済みの版は書き換えない。

-- 端末側のプロフィールと子どもの対応。別の子どもへの誤保存をDB自身が拒否する。
CREATE TABLE save_links (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  profile_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (account_id, profile_id)
) STRICT;

CREATE TABLE saves (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  -- 1から始まる連番。同時に保存しても、同じ番号は1件しか入らない。
  version INTEGER NOT NULL CHECK (version >= 1),
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  saved_at INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  -- 減ったデータを見分けるための目安。
  points INTEGER NOT NULL,
  acquisitions INTEGER NOT NULL,
  progress_items INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (user_id, version)
) STRICT;

CREATE TRIGGER saves_no_update BEFORE UPDATE ON saves
BEGIN
  SELECT RAISE(ABORT, 'saves_are_immutable');
END;

-- 食い違い・減少で受け付けなかったデータ。捨てずに預かり、保護者が選べるようにする。
CREATE TABLE held_saves (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL CHECK (reason IN ('save_conflict', 'save_decreased')),
  held_at INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  points INTEGER NOT NULL,
  acquisitions INTEGER NOT NULL,
  progress_items INTEGER NOT NULL,
  data TEXT NOT NULL,
  UNIQUE (user_id, content_hash)
) STRICT;
