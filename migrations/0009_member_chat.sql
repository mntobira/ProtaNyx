-- ログインしているメンバー同士の1対1チャット
CREATE TABLE IF NOT EXISTS dm_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  cid TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_dm_pair ON dm_messages(from_id, to_id, id);
CREATE INDEX IF NOT EXISTS idx_dm_to ON dm_messages(to_id, is_read);
CREATE UNIQUE INDEX IF NOT EXISTS idx_dm_cid ON dm_messages(from_id, cid) WHERE cid IS NOT NULL;
