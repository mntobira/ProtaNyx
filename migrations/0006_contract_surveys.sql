-- 契約管理（Googleログインは契約中の本人だけ）
ALTER TABLE users ADD COLUMN google_sub TEXT;
ALTER TABLE users ADD COLUMN contract_status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE users ADD COLUMN contract_email TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL;

-- アンケート（セッション前・後の自動配信、コーチが送るもの）をまとめて持つ
CREATE TABLE IF NOT EXISTS sent_surveys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('pre','post','ask')),
  title TEXT NOT NULL,
  questions TEXT NOT NULL,
  answers TEXT,
  session_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  answered_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_ss_user ON sent_surveys(user_id, id);
