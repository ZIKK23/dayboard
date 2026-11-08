-- 0001_init: skema awal SQLite lokal (PROJECT_PLAN.md section 8.1).
-- Forward-only: JANGAN edit file ini setelah ter-apply, buat 0002_*.sql.

CREATE TABLE projects (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  color       TEXT,
  archived    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE courses (                       -- alias kode CATEGORIES / course WS
  code              TEXT PRIMARY KEY,         -- mis. BZK4AAC4-BS1SI-47-REG-02
  name              TEXT,                     -- nama tampilan (editable)
  moodle_course_id  INTEGER,                  -- dari WS kalau ada
  color             TEXT
);

CREATE TABLE lms_deadlines (
  id               TEXT PRIMARY KEY,
  source_uid       TEXT NOT NULL UNIQUE,      -- UID iCal atau "ws:<event id>"
  course_code      TEXT REFERENCES courses(code),
  title            TEXT NOT NULL,             -- tanpa suffix " is due"
  description      TEXT,
  due_at           TEXT NOT NULL,
  previous_due_at  TEXT,                      -- terisi kalau due berubah → badge "berubah"
  url              TEXT,                      -- URL activity (WS); NULL → day view
  last_modified    TEXT,
  first_seen_at    TEXT NOT NULL,
  last_seen_at     TEXT NOT NULL,
  removed_at       TEXT,                      -- hilang dari feed
  seen_at          TEXT,                      -- sudah dilihat user → hilangkan badge "baru"
  done_at          TEXT,                      -- ditandai selesai manual
  submitted        INTEGER                    -- dari WS kalau tersedia
);
CREATE INDEX idx_lms_deadlines_due ON lms_deadlines(due_at);

CREATE TABLE tasks (
  id               TEXT PRIMARY KEY,
  num              INTEGER NOT NULL UNIQUE,   -- nomor pendek #12 untuk Telegram
  project_id       TEXT REFERENCES projects(id) ON DELETE SET NULL,
  parent_id        TEXT REFERENCES tasks(id) ON DELETE CASCADE,
  title            TEXT NOT NULL,
  notes            TEXT,
  priority         INTEGER NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3),
  status           TEXT NOT NULL DEFAULT 'todo'
                   CHECK (status IN ('inbox','todo','doing','done')),
  due_at           TEXT,
  est_sessions     INTEGER,
  source           TEXT NOT NULL DEFAULT 'manual'
                   CHECK (source IN ('manual','lms','telegram')),
  lms_deadline_id  TEXT REFERENCES lms_deadlines(id) ON DELETE SET NULL,
  completed_at     TEXT,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);
CREATE INDEX idx_tasks_status ON tasks(status);

CREATE TABLE calendar_events (               -- cache hasil expand, diganti tiap fetch
  id             TEXT PRIMARY KEY,
  uid            TEXT NOT NULL,
  recurrence_id  TEXT,
  title          TEXT NOT NULL,
  start_at       TEXT NOT NULL,
  end_at         TEXT NOT NULL,
  all_day        INTEGER NOT NULL DEFAULT 0,
  location       TEXT,
  fetched_at     TEXT NOT NULL
);
CREATE INDEX idx_calendar_events_start ON calendar_events(start_at);

CREATE TABLE focus_sessions (                -- hanya sesi fokus (D8)
  id               TEXT PRIMARY KEY,
  task_id          TEXT REFERENCES tasks(id) ON DELETE SET NULL,
  project_id       TEXT REFERENCES projects(id) ON DELETE SET NULL,
  lms_deadline_id  TEXT REFERENCES lms_deadlines(id) ON DELETE SET NULL,
  label            TEXT,
  planned_minutes  INTEGER NOT NULL,
  started_at       TEXT NOT NULL,
  paused_at        TEXT,                      -- terisi saat sedang pause
  paused_ms        INTEGER NOT NULL DEFAULT 0,
  last_tick_at     TEXT NOT NULL,             -- heartbeat 15 detik (D9)
  ended_at         TEXT,                      -- NULL = sesi aktif
  end_reason       TEXT CHECK (end_reason IN
                   ('completed','stopped','interrupted_cut','interrupted_counted'))
);
CREATE INDEX idx_focus_sessions_started ON focus_sessions(started_at);

CREATE TABLE pinned_paths (
  id          TEXT PRIMARY KEY,
  label       TEXT NOT NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('file','folder','url')),
  value       TEXT NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE settings (                      -- NON-secret saja
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL                        -- JSON
);

CREATE TABLE fetch_log (                     -- untuk "update terakhir", dipangkas ke 500 baris
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  source   TEXT NOT NULL CHECK (source IN ('lms_ical','lms_ws','gcal_ical','sync')),
  ok       INTEGER NOT NULL,
  at       TEXT NOT NULL,
  message  TEXT                               -- tipe error + status code, TANPA URL
);

CREATE TABLE inbox_applied (                 -- idempotensi command dari bot (Phase 2)
  command_id  TEXT PRIMARY KEY,
  applied_at  TEXT NOT NULL
);
