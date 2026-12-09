ALTER TABLE applicant_submissions
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_applicant_submissions_user_id
  ON applicant_submissions (user_id);
