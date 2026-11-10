-- D1 Dayboard bot (PROJECT_PLAN.md section 8.2). Forward-only: jangan edit setelah ter-apply.

-- Salinan baca dari desktop; tiap kind diganti utuh oleh PUT /snapshot (D6).
CREATE TABLE snapshot (
  kind       TEXT PRIMARY KEY CHECK (kind IN ('deadlines','tasks','agenda','focus_today')),
  json       TEXT NOT NULL,
  pushed_at  TEXT NOT NULL
);

-- Reminder yang sudah terkirim. due_at ikut primary key: deadline berubah → reminder otomatis "reset".
CREATE TABLE reminder_sent (
  deadline_uid  TEXT NOT NULL,
  due_at        TEXT NOT NULL,
  threshold     TEXT NOT NULL,                -- '7d','3d','1d','6h','1h'
  sent_at       TEXT NOT NULL,
  PRIMARY KEY (deadline_uid, due_at, threshold)
);

-- Perintah dari bot (/add, /done) yang menunggu diterapkan desktop.
CREATE TABLE inbox_commands (
  id          TEXT PRIMARY KEY,
  type        TEXT NOT NULL CHECK (type IN ('add','done')),
  payload     TEXT NOT NULL,                  -- JSON
  created_at  TEXT NOT NULL,
  acked_at    TEXT
);

-- last_push_at, stale_warned_at, brief_sent_date
CREATE TABLE meta (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);
