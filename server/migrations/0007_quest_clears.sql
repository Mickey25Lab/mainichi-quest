-- MQ-132: お友達へのお知らせ。「だれが・どの日に、きょうのクエストを全部終えたか」だけを置く。
-- 名前・点数・学習の内容は入れない。残すのは、日本時間のきょうときのうの分だけ（保存するたびに古い日を消す）。
CREATE TABLE quest_clears (
  day TEXT NOT NULL CHECK (length(day) = 10),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  at INTEGER NOT NULL,
  PRIMARY KEY (day, user_id)
) STRICT;
CREATE INDEX quest_clears_by_user ON quest_clears(user_id);
