-- 目標の階層（最終 / 中長期 / 今年 / 今月 / 今週）
CREATE TABLE IF NOT EXISTS goal_levels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('vision','mid','year','month','week')),
  period TEXT NOT NULL,
  title TEXT NOT NULL,
  parent_id INTEGER,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, level, period)
);
CREATE INDEX IF NOT EXISTS idx_goal_levels_user ON goal_levels(user_id, level);
-- プッシュ通知の購読
CREATE TABLE IF NOT EXISTS push_subs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_push_user ON push_subs(user_id);
-- カレンダー購読トークン / 進捗の公開同意
ALTER TABLE users ADD COLUMN cal_token TEXT;
ALTER TABLE users ADD COLUMN share_goal INTEGER NOT NULL DEFAULT 0;
