-- コーチ業務ツール: アンケート / 集金 / 日程 / リマインド / 振り返り / カルテ / リーグ
ALTER TABLE users ADD COLUMN league INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS surveys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  journal_id INTEGER REFERENCES journal(id) ON DELETE SET NULL,
  rating INTEGER NOT NULL,
  confidence INTEGER NOT NULL,
  gain TEXT,
  wish TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  UNIQUE (user_id, journal_id)
);
CREATE INDEX IF NOT EXISTS idx_surveys_user ON surveys(user_id, id);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  amount INTEGER NOT NULL,
  due TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','paid','waived')),
  paid_at TEXT,
  method TEXT,
  memo TEXT,
  reminded_at TEXT,
  UNIQUE (user_id, month)
);
CREATE INDEX IF NOT EXISTS idx_pay_month ON payments(month);

CREATE TABLE IF NOT EXISTS settings (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  start_at TEXT NOT NULL UNIQUE,
  minutes INTEGER NOT NULL DEFAULT 60,
  booked_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  booked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_slots_start ON slots(start_at);

CREATE TABLE IF NOT EXISTS reminders (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  PRIMARY KEY (user_id, at)
);

CREATE TABLE IF NOT EXISTS coach_kpt (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  held_at TEXT NOT NULL,
  keep TEXT,
  problem TEXT,
  try TEXT,
  scores TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_kpt_held ON coach_kpt(held_at);

CREATE TABLE IF NOT EXISTS kartes (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  view TEXT,
  concern TEXT,
  next_step TEXT,
  tags TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS league_cheers (
  week_start TEXT NOT NULL,
  from_user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  PRIMARY KEY (week_start, from_user, to_user)
);

ALTER TABLE messages ADD COLUMN auto INTEGER NOT NULL DEFAULT 0;
