-- Track how each applicant entered the hiring pipeline.

ALTER TABLE applicant_submissions
  ADD COLUMN IF NOT EXISTS application_source VARCHAR(30),
  ADD COLUMN IF NOT EXISTS created_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL;

UPDATE applicant_submissions
SET application_source = CASE
  WHEN created_by_user_id IS NOT NULL THEN 'recruiter_upload'
  WHEN user_id IS NOT NULL THEN 'applicant_user'
  ELSE 'guest'
END
WHERE application_source IS NULL;

ALTER TABLE applicant_submissions
  ALTER COLUMN application_source SET DEFAULT 'guest',
  ALTER COLUMN application_source SET NOT NULL;

ALTER TABLE applicant_submissions
  DROP CONSTRAINT IF EXISTS chk_applicant_submissions_source;

ALTER TABLE applicant_submissions
  ADD CONSTRAINT chk_applicant_submissions_source
  CHECK (application_source IN ('guest', 'applicant_user', 'recruiter_upload'));

CREATE INDEX IF NOT EXISTS idx_applicant_submissions_source
  ON applicant_submissions (application_source);

CREATE INDEX IF NOT EXISTS idx_applicant_submissions_created_by_user
  ON applicant_submissions (created_by_user_id);
