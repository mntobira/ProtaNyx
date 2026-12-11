-- 目標項目（枝分かれ）、行動と今週目標のリンク、AI下書き、公開の同意状態
CREATE TABLE IF NOT EXISTS goal_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  level TEXT NOT NULL CHECK (level IN ('mid','year','month','week')),
  period TEXT NOT NULL,
  title TEXT NOT NULL,
  due TEXT,
  parent_id INTEGER REFERENCES goal_items(id) ON DELETE SET NULL,
  pos INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_goal_items_user ON goal_items(user_id, level, period);

INSERT INTO goal_items (user_id, level, period, title) SELECT user_id, level, period, title FROM goal_levels;
UPDATE goal_items SET parent_id=(SELECT p.id FROM goal_items p WHERE p.user_id=goal_items.user_id AND p.level='mid' ORDER BY p.id LIMIT 1) WHERE level='year';
UPDATE goal_items SET parent_id=(SELECT p.id FROM goal_items p WHERE p.user_id=goal_items.user_id AND p.level='year' ORDER BY p.id LIMIT 1) WHERE level='month';
UPDATE goal_items SET parent_id=(SELECT p.id FROM goal_items p WHERE p.user_id=goal_items.user_id AND p.level='month' ORDER BY p.id LIMIT 1) WHERE level='week';

ALTER TABLE actions ADD COLUMN goal_id INTEGER;
ALTER TABLE users ADD COLUMN goal_due TEXT;
ALTER TABLE users ADD COLUMN share_asked INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS ai_drafts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  ref_id INTEGER NOT NULL,
  user_id INTEGER,
  body TEXT,
  decision TEXT,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  UNIQUE (kind, ref_id)
);

-- 自動通知の送信済み記録
CREATE TABLE IF NOT EXISTS notices (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  k TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  PRIMARY KEY (user_id, k)
);
