/*
# Widen sort_order columns from integer to bigint

## 1. Plain-English summary

The one-time local-data upload failed for the `tasks` table because some
local task rows carry a large (negative, timestamp-based) `sort_order`
value that exceeds the 32-bit `integer` range. Widening the column to
`bigint` accepts the full range of values the app can produce.

## 2. Modified tables

- `tasks.sort_order`        integer → bigint
- `sub_lists.sort_order`    integer → bigint (same risk, preventive)
- `work_projects.sort_order` integer → bigint (same risk, preventive)
- `work_tracks.sort_order`  integer → bigint (same risk, preventive)

## 3. Safety

- Widening integer → bigint is lossless: every existing value is preserved
  exactly; no rows, IDs, or foreign keys are touched.
- No data is deleted or modified; no migration of app data is triggered.
- Idempotent in effect (re-running the ALTER is a no-op cost-wise).
*/

ALTER TABLE tasks ALTER COLUMN sort_order TYPE bigint;
ALTER TABLE sub_lists ALTER COLUMN sort_order TYPE bigint;
ALTER TABLE work_projects ALTER COLUMN sort_order TYPE bigint;
ALTER TABLE work_tracks ALTER COLUMN sort_order TYPE bigint;
