# Database migrations

## How schema is actually applied

`npm run db:schema --prefix server` runs [`scripts/apply-schema.ts`](../../../scripts/apply-schema.ts),
which applies **`src/db/schema.sql` wholesale** (it is the source of truth and is
written to be idempotent — `CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`,
`DROP TRIGGER IF EXISTS` …). At runtime, [`ensureSchema.ts`](../ensureSchema.ts) adds a
small set of workflow columns as a safety net when `schema.sql` has not been re-applied.

The numbered files in this folder are a **chronological changelog** of schema deltas.
They are not auto-run; treat them as documentation and as copy-paste SQL for applying a
single delta to an existing database.

## Numbering policy

- One delta per file, named `v<N>_<short_description>.sql` with `<N>` strictly increasing.
- **Never reuse a number.** `v17` was previously duplicated
  (`v17_add_job_setup_fields.sql` + `v17_deadline_profile_assets.sql`); the redundant
  former file was removed and its columns are fully covered by
  `v17_deadline_profile_assets.sql` and `schema.sql`.
- Every delta must also be folded into `schema.sql` (and `ensureSchema.ts` if it is a
  hot-path workflow column) so a fresh `db:schema` produces the same final state.
- Keep each statement idempotent (`IF NOT EXISTS` / `IF EXISTS`).
