-- Queue lifecycle timestamps on screening runs
ALTER TABLE screening_runs
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS finished_at TIMESTAMPTZ;

-- Store raw AI payloads + normalized failure messages for troubleshooting
ALTER TABLE screening_results
  ADD COLUMN IF NOT EXISTS raw_response_json JSONB,
  ADD COLUMN IF NOT EXISTS ai_error TEXT;

-- Replace historical ai_status check with queue-contract values.
DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  FOR constraint_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'screening_results'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%ai_status%'
  LOOP
    EXECUTE format('ALTER TABLE screening_results DROP CONSTRAINT IF EXISTS %I', constraint_name);
  END LOOP;
END
$$;

ALTER TABLE screening_results
  ADD CONSTRAINT chk_screening_results_ai_status
  CHECK (ai_status IN ('pending', 'done', 'failed', 'stub', 'ok'));

CREATE INDEX IF NOT EXISTS idx_screening_runs_status_created_at
  ON screening_runs (status, created_at DESC);
