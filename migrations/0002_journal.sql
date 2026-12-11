-- 航海日誌: コーチのセッション議事録・非公開メモ（提出物・フィードバック・ノートは既存表から自動で束ねる）
CREATE TABLE IF NOT EXISTS journal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('session','memo')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  held_at TEXT NOT NULL,
  coach_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_journal_user ON journal(user_id, held_at);
