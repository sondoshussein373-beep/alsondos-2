/*
# Create user-scoped schema for Al-Sondos sync

## 1. Plain-English summary

Creates all tables needed to later sync the app's existing local data
(IndexedDB) between devices. Every table is owned by a signed-in user via a
`user_id` column. Nothing in the frontend is changed in this step; the app
keeps running fully on IndexedDB until login/sync is implemented later.

Existing local string IDs (tasks, projects, tracks, sub-lists, space keys)
are preserved as `text`/composite primary keys so future data migration maps
1:1 without regenerating IDs or breaking relationships.

## 2. New tables

- `user_profiles`          — one row per user (display name, job title, sleep/wake/quiet hours, evening summary marker). PK = user_id.
- `user_preferences`       — one row per user (theme, notifications enabled). PK = user_id.
- `work_schedule_rows`     — 7 rows per user (weekday, is workday, start/end time). PK = (user_id, weekday).
- `spaces`                 — spaces (name, color, default sub-lists, archived, background image). PK = (user_id, key).
- `sub_lists`              — sub-lists per space. PK = (user_id, id), FK to spaces.
- `tasks`                  — all tasks with dates, time, importance, recurrence, status, work state, completed marker, and optional project/track/sub-list relations. PK = (user_id, id).
- `work_projects`          — work-space projects. PK = (user_id, id).
- `work_tracks`            — tracks per project. PK = (user_id, id), FK to projects.
- `work_metrics`           — post-sale indicators per track. PK = (user_id, id), FK to tracks.
- `day_status`             — per-date work/off marker. PK = (user_id, date).
- `daily_priorities`       — per-date selected task IDs + confirmed flag. PK = (user_id, date).

Note: the locally stored `gemini_api_key` setting is intentionally NOT
mirrored here — API keys must not be synced to the database.

## 3. Relationships (foreign keys)

- `sub_lists(user_id, space_key)`      → `spaces(user_id, key)` ON DELETE CASCADE
- `tasks(user_id, sub_list_id)`        → `sub_lists(user_id, id)` ON DELETE SET NULL
- `tasks(user_id, project_id)`         → `work_projects(user_id, id)` ON DELETE SET NULL
- `tasks(user_id, track_id)`           → `work_tracks(user_id, id)` ON DELETE SET NULL
- `work_tracks(user_id, project_id)`   → `work_projects(user_id, id)` ON DELETE CASCADE
- `work_metrics(user_id, track_id)`    → `work_tracks(user_id, id)` ON DELETE CASCADE

Composite foreign keys include `user_id` so a row can never reference
another user's parent, even in theory.

## 4. Security changes

- Row Level Security ENABLED on every table.
- Every table gets exactly 4 owner-scoped policies (SELECT / INSERT / UPDATE
  / DELETE), each `TO authenticated` with `auth.uid() = user_id`.
- `user_id uuid NOT NULL DEFAULT auth.uid()` on every table so inserts that
  omit it are filled from the session.
- Privileges granted ONLY to `authenticated` (SELECT, INSERT, UPDATE, DELETE).
  No `anon` grants: this app will always require sign-in for sync.

## 5. Important notes

- Date/time values are stored as `text` (YYYY-MM-DD / HH:MM) and epoch
  milliseconds as `bigint`, exactly matching the app's local format.
- `background_image` is `text` (currently data URLs); it may move to file
  storage later without a schema break.
- Recurring tasks are NOT duplicated in the database — derived in the app
  from `due_date` + `recurrence`, same as today.
- The migration is idempotent and safe to re-run.
*/

-- ============ 1. User profile (settings key "profile") ============
CREATE TABLE IF NOT EXISTS user_profiles (
  user_id uuid PRIMARY KEY NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  job_title text NOT NULL DEFAULT '',
  sleep_time text NOT NULL DEFAULT '23:00',
  wake_time text NOT NULL DEFAULT '07:00',
  quiet_start text,
  quiet_end text,
  evening_summary_shown_for text,
  updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
);

-- ============ 2. User preferences (settings key "preferences") ============
CREATE TABLE IF NOT EXISTS user_preferences (
  user_id uuid PRIMARY KEY NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  theme text NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark')),
  notifications_enabled boolean NOT NULL DEFAULT true,
  updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
);

-- ============ 3. Work schedule (settings key "work_schedule") ============
CREATE TABLE IF NOT EXISTS work_schedule_rows (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  weekday integer NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  is_workday boolean NOT NULL DEFAULT true,
  start_time text,
  end_time text,
  PRIMARY KEY (user_id, weekday)
);

-- ============ 4. Spaces ============
CREATE TABLE IF NOT EXISTS spaces (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  key text NOT NULL,
  name text NOT NULL,
  color text NOT NULL DEFAULT '',
  default_sub_lists text[] NOT NULL DEFAULT '{}',
  is_default boolean NOT NULL DEFAULT false,
  archived boolean NOT NULL DEFAULT false,
  background_image text,
  updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint,
  PRIMARY KEY (user_id, key)
);

-- ============ 5. Sub-lists ============
CREATE TABLE IF NOT EXISTS sub_lists (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  id text NOT NULL,
  space_key text NOT NULL,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_default boolean NOT NULL DEFAULT false,
  updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, space_key) REFERENCES spaces(user_id, key) ON DELETE CASCADE
);

-- ============ 6. Work projects ============
CREATE TABLE IF NOT EXISTS work_projects (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  id text NOT NULL,
  space_key text NOT NULL DEFAULT 'work',
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  is_default boolean NOT NULL DEFAULT false,
  archived boolean NOT NULL DEFAULT false,
  background_image text,
  updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint,
  PRIMARY KEY (user_id, id)
);

-- ============ 7. Work tracks ============
CREATE TABLE IF NOT EXISTS work_tracks (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  id text NOT NULL,
  project_id text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  is_default boolean NOT NULL DEFAULT false,
  archived boolean NOT NULL DEFAULT false,
  background_image text,
  updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, project_id) REFERENCES work_projects(user_id, id) ON DELETE CASCADE
);

-- ============ 8. Tasks ============
CREATE TABLE IF NOT EXISTS tasks (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  id text NOT NULL,
  space_key text NOT NULL,
  sub_list_id text,
  title text NOT NULL,
  notes text NOT NULL DEFAULT '',
  due_date text,
  due_time text,
  importance text NOT NULL DEFAULT 'medium' CHECK (importance IN ('high', 'medium', 'low')),
  recurrence text NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none', 'daily', 'weekly', 'monthly')),
  status text NOT NULL DEFAULT 'current' CHECK (status IN ('current', 'completed')),
  completed_at bigint,
  sort_order integer NOT NULL DEFAULT 0,
  created_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint,
  updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint,
  project_id text,
  track_id text,
  work_state text CHECK (work_state IN ('new', 'in_progress', 'completed', 'deferred')),
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, sub_list_id) REFERENCES sub_lists(user_id, id) ON DELETE SET NULL,
  FOREIGN KEY (user_id, project_id) REFERENCES work_projects(user_id, id) ON DELETE SET NULL,
  FOREIGN KEY (user_id, track_id) REFERENCES work_tracks(user_id, id) ON DELETE SET NULL
);

-- ============ 9. Work metrics ============
CREATE TABLE IF NOT EXISTS work_metrics (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  id text NOT NULL,
  project_id text NOT NULL,
  track_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('security', 'cleanliness', 'subscriptions', 'complaints')),
  label text NOT NULL,
  status text NOT NULL DEFAULT 'green' CHECK (status IN ('green', 'yellow', 'red')),
  note text NOT NULL DEFAULT '',
  updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, track_id) REFERENCES work_tracks(user_id, id) ON DELETE CASCADE
);

-- ============ 10. Day status ============
CREATE TABLE IF NOT EXISTS day_status (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  date text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('work', 'off')),
  updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint,
  PRIMARY KEY (user_id, date)
);

-- ============ 11. Daily priorities ============
CREATE TABLE IF NOT EXISTS daily_priorities (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  date text NOT NULL,
  task_ids text[] NOT NULL DEFAULT '{}',
  confirmed boolean NOT NULL DEFAULT false,
  updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint,
  PRIMARY KEY (user_id, date)
);

-- ============ Indexes ============
CREATE INDEX IF NOT EXISTS idx_tasks_user_space ON tasks(user_id, space_key);
CREATE INDEX IF NOT EXISTS idx_tasks_user_due_date ON tasks(user_id, due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_user_status ON tasks(user_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_user_project ON tasks(user_id, project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_user_track ON tasks(user_id, track_id);
CREATE INDEX IF NOT EXISTS idx_sub_lists_user_space ON sub_lists(user_id, space_key);
CREATE INDEX IF NOT EXISTS idx_work_tracks_user_project ON work_tracks(user_id, project_id);
CREATE INDEX IF NOT EXISTS idx_work_metrics_user_track ON work_metrics(user_id, track_id);

-- ============ Row Level Security ============
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_schedule_rows ENABLE ROW LEVEL SECURITY;
ALTER TABLE spaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE sub_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE day_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_priorities ENABLE ROW LEVEL SECURITY;

-- ============ Grants (authenticated only, full CRUD) ============
GRANT SELECT, INSERT, UPDATE, DELETE ON user_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON user_preferences TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON work_schedule_rows TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON spaces TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON sub_lists TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON work_projects TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON work_tracks TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON tasks TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON work_metrics TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON day_status TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON daily_priorities TO authenticated;

-- ============ Policies: user_profiles ============
DROP POLICY IF EXISTS "select_own_user_profiles" ON user_profiles;
CREATE POLICY "select_own_user_profiles" ON user_profiles FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_user_profiles" ON user_profiles;
CREATE POLICY "insert_own_user_profiles" ON user_profiles FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_user_profiles" ON user_profiles;
CREATE POLICY "update_own_user_profiles" ON user_profiles FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_user_profiles" ON user_profiles;
CREATE POLICY "delete_own_user_profiles" ON user_profiles FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ============ Policies: user_preferences ============
DROP POLICY IF EXISTS "select_own_user_preferences" ON user_preferences;
CREATE POLICY "select_own_user_preferences" ON user_preferences FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_user_preferences" ON user_preferences;
CREATE POLICY "insert_own_user_preferences" ON user_preferences FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_user_preferences" ON user_preferences;
CREATE POLICY "update_own_user_preferences" ON user_preferences FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_user_preferences" ON user_preferences;
CREATE POLICY "delete_own_user_preferences" ON user_preferences FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ============ Policies: work_schedule_rows ============
DROP POLICY IF EXISTS "select_own_work_schedule_rows" ON work_schedule_rows;
CREATE POLICY "select_own_work_schedule_rows" ON work_schedule_rows FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_work_schedule_rows" ON work_schedule_rows;
CREATE POLICY "insert_own_work_schedule_rows" ON work_schedule_rows FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_work_schedule_rows" ON work_schedule_rows;
CREATE POLICY "update_own_work_schedule_rows" ON work_schedule_rows FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_work_schedule_rows" ON work_schedule_rows;
CREATE POLICY "delete_own_work_schedule_rows" ON work_schedule_rows FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ============ Policies: spaces ============
DROP POLICY IF EXISTS "select_own_spaces" ON spaces;
CREATE POLICY "select_own_spaces" ON spaces FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_spaces" ON spaces;
CREATE POLICY "insert_own_spaces" ON spaces FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_spaces" ON spaces;
CREATE POLICY "update_own_spaces" ON spaces FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_spaces" ON spaces;
CREATE POLICY "delete_own_spaces" ON spaces FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ============ Policies: sub_lists ============
DROP POLICY IF EXISTS "select_own_sub_lists" ON sub_lists;
CREATE POLICY "select_own_sub_lists" ON sub_lists FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_sub_lists" ON sub_lists;
CREATE POLICY "insert_own_sub_lists" ON sub_lists FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_sub_lists" ON sub_lists;
CREATE POLICY "update_own_sub_lists" ON sub_lists FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_sub_lists" ON sub_lists;
CREATE POLICY "delete_own_sub_lists" ON sub_lists FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ============ Policies: work_projects ============
DROP POLICY IF EXISTS "select_own_work_projects" ON work_projects;
CREATE POLICY "select_own_work_projects" ON work_projects FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_work_projects" ON work_projects;
CREATE POLICY "insert_own_work_projects" ON work_projects FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_work_projects" ON work_projects;
CREATE POLICY "update_own_work_projects" ON work_projects FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_work_projects" ON work_projects;
CREATE POLICY "delete_own_work_projects" ON work_projects FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ============ Policies: work_tracks ============
DROP POLICY IF EXISTS "select_own_work_tracks" ON work_tracks;
CREATE POLICY "select_own_work_tracks" ON work_tracks FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_work_tracks" ON work_tracks;
CREATE POLICY "insert_own_work_tracks" ON work_tracks FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_work_tracks" ON work_tracks;
CREATE POLICY "update_own_work_tracks" ON work_tracks FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_work_tracks" ON work_tracks;
CREATE POLICY "delete_own_work_tracks" ON work_tracks FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ============ Policies: tasks ============
DROP POLICY IF EXISTS "select_own_tasks" ON tasks;
CREATE POLICY "select_own_tasks" ON tasks FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_tasks" ON tasks;
CREATE POLICY "insert_own_tasks" ON tasks FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_tasks" ON tasks;
CREATE POLICY "update_own_tasks" ON tasks FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_tasks" ON tasks;
CREATE POLICY "delete_own_tasks" ON tasks FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ============ Policies: work_metrics ============
DROP POLICY IF EXISTS "select_own_work_metrics" ON work_metrics;
CREATE POLICY "select_own_work_metrics" ON work_metrics FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_work_metrics" ON work_metrics;
CREATE POLICY "insert_own_work_metrics" ON work_metrics FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_work_metrics" ON work_metrics;
CREATE POLICY "update_own_work_metrics" ON work_metrics FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_work_metrics" ON work_metrics;
CREATE POLICY "delete_own_work_metrics" ON work_metrics FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ============ Policies: day_status ============
DROP POLICY IF EXISTS "select_own_day_status" ON day_status;
CREATE POLICY "select_own_day_status" ON day_status FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_day_status" ON day_status;
CREATE POLICY "insert_own_day_status" ON day_status FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_day_status" ON day_status;
CREATE POLICY "update_own_day_status" ON day_status FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_day_status" ON day_status;
CREATE POLICY "delete_own_day_status" ON day_status FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ============ Policies: daily_priorities ============
DROP POLICY IF EXISTS "select_own_daily_priorities" ON daily_priorities;
CREATE POLICY "select_own_daily_priorities" ON daily_priorities FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_daily_priorities" ON daily_priorities;
CREATE POLICY "insert_own_daily_priorities" ON daily_priorities FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_daily_priorities" ON daily_priorities;
CREATE POLICY "update_own_daily_priorities" ON daily_priorities FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_daily_priorities" ON daily_priorities;
CREATE POLICY "delete_own_daily_priorities" ON daily_priorities FOR DELETE
TO authenticated USING (auth.uid() = user_id);
