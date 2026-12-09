ALTER TABLE screening_runs
  ADD COLUMN IF NOT EXISTS job_post_id UUID REFERENCES job_posts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_screening_runs_job_post_id
  ON screening_runs (job_post_id);
