-- v17: deadline-based workflow and applicant profile assets
ALTER TABLE job_posts
  ADD COLUMN IF NOT EXISTS application_deadline TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pipeline_mode VARCHAR(20) NOT NULL DEFAULT 'deadline',
  ADD COLUMN IF NOT EXISTS quiz_assessment JSONB,
  ADD COLUMN IF NOT EXISTS interview_prompt TEXT,
  ADD COLUMN IF NOT EXISTS interview_config JSONB;

ALTER TABLE job_posts
  DROP CONSTRAINT IF EXISTS chk_job_posts_pipeline_mode;

ALTER TABLE job_posts
  ADD CONSTRAINT chk_job_posts_pipeline_mode
  CHECK (pipeline_mode IN ('deadline', 'manual'));

CREATE INDEX IF NOT EXISTS idx_job_posts_application_deadline
  ON job_posts (application_deadline);

ALTER TABLE applicants
  ADD COLUMN IF NOT EXISTS resume_original_name TEXT,
  ADD COLUMN IF NOT EXISTS resume_mime_type TEXT,
  ADD COLUMN IF NOT EXISTS resume_size_bytes INTEGER
    CHECK (resume_size_bytes IS NULL OR resume_size_bytes >= 0);
