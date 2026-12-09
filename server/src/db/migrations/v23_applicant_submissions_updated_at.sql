-- v23: applicant_submissions.updated_at + auto-update trigger
-- Fixes a runtime bug: the status-transition and batch-status update paths
-- (applicants.controller.ts) write `SET status = $1, updated_at = NOW()` on
-- applicant_submissions, but the column did not exist, so every pipeline stage
-- move threw `column "updated_at" does not exist`.
--
-- This migration is idempotent and is also folded into schema.sql + ensureSchema.ts.

ALTER TABLE applicant_submissions
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DROP TRIGGER IF EXISTS trg_applicant_submissions_set_updated_at ON applicant_submissions;
CREATE TRIGGER trg_applicant_submissions_set_updated_at
BEFORE UPDATE ON applicant_submissions
FOR EACH ROW
EXECUTE FUNCTION set_updated_at_column();
