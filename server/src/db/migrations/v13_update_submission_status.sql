-- Migrate applicant_submissions.status values from legacy labels to ApplicationStatus enum values.
-- Legacy values: 'new', 'reviewed', 'shortlisted', 'rejected'
-- New values:    'Applied', 'Screened', 'Assessment', 'Interview', 'Offer', 'Waitlist', 'Rejected'

UPDATE applicant_submissions
SET status = 'Applied'
WHERE status = 'new';

UPDATE applicant_submissions
SET status = 'Screened'
WHERE status = 'reviewed';

UPDATE applicant_submissions
SET status = 'Interview'
WHERE status = 'shortlisted';

UPDATE applicant_submissions
SET status = 'Rejected'
WHERE status = 'rejected';

-- Drop old constraint and add updated one matching ApplicationStatus enum.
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
      AND t.relname = 'applicant_submissions'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE applicant_submissions DROP CONSTRAINT IF EXISTS %I', constraint_name);
  END LOOP;
END
$$;

ALTER TABLE applicant_submissions
  ALTER COLUMN status SET DEFAULT 'Applied';

ALTER TABLE applicant_submissions
  ADD CONSTRAINT chk_applicant_submissions_status
  CHECK (status IN ('Applied', 'Screened', 'Assessment', 'Interview', 'Offer', 'Waitlist', 'Rejected'));
