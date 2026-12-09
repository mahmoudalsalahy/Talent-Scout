-- Add job_post_id to applicant_submissions to link application to specific job
ALTER TABLE applicant_submissions
  ADD COLUMN IF NOT EXISTS job_post_id UUID REFERENCES job_posts(id) ON DELETE SET NULL;

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_applicant_submissions_job_post_id ON applicant_submissions (job_post_id);
