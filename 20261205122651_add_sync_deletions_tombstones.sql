/*
# Add sync_deletions tombstone table

## 1. Plain-English summary

Enables safe cross-device deletion propagation: when a device deletes a
record, it records a "tombstone" here (who deleted what, when) and removes
the data row. Other devices read these tombstones during sync and delete
their local copies — unless the local copy was edited after the deletion
in which case the local edit wins (last-write-wins) and is re-uploaded.

## 2. New tables

- `sync_deletions`
  - `user_id` (uuid, owner, defaults to auth.uid())
  - `table_name` (text) — the data table the row belonged to
  - `row_id` (text) — the original local id of the deleted row
  - `deleted_at` (bigint, epoch ms)
  - PK (user_id, table_name, row_id)

## 3. Security

- RLS enabled, 4 owner-scoped policies TO authenticated (auth.uid() = user_id).
- CRUD granted to authenticated only.
*/

CREATE TABLE IF NOT EXISTS sync_deletions (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  table_name text NOT NULL,
  row_id text NOT NULL,
  deleted_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint,
  PRIMARY KEY (user_id, table_name, row_id)
);

ALTER TABLE sync_deletions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON sync_deletions TO authenticated;

DROP POLICY IF EXISTS "select_own_sync_deletions" ON sync_deletions;
CREATE POLICY "select_own_sync_deletions" ON sync_deletions FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_sync_deletions" ON sync_deletions;
CREATE POLICY "insert_own_sync_deletions" ON sync_deletions FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_sync_deletions" ON sync_deletions;
CREATE POLICY "update_own_sync_deletions" ON sync_deletions FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_sync_deletions" ON sync_deletions;
CREATE POLICY "delete_own_sync_deletions" ON sync_deletions FOR DELETE
TO authenticated USING (auth.uid() = user_id);
