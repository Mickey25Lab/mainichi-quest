-- MQ-106: 問い合わせで家庭と子どもを見分ける番号。ログインには使えない。
-- 家庭は推測しにくい6文字、子どもは家庭の中の連番（おうち番号の後ろに付けて表示する）。
CREATE TABLE account_numbers (
  account_id TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  number TEXT NOT NULL UNIQUE CHECK (length(number) = 6)
) STRICT;

CREATE TABLE user_numbers (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  number INTEGER NOT NULL CHECK (number >= 1),
  UNIQUE (account_id, number)
) STRICT;

CREATE TRIGGER account_numbers_are_fixed BEFORE UPDATE ON account_numbers
BEGIN
  SELECT RAISE(ABORT, 'number_is_fixed');
END;
CREATE TRIGGER user_numbers_are_fixed BEFORE UPDATE ON user_numbers
BEGIN
  SELECT RAISE(ABORT, 'number_is_fixed');
END;
