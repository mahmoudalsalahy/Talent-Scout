-- Prevent duplicate active screening runs for the same job post.
-- Two concurrent requests (or two deadline ticks) cannot both create a run
-- with status 'queued' or 'processing' for the same job_post_id.
CREATE UNIQUE INDEX IF NOT EXISTS uq_screening_runs_active_job
  ON screening_runs (job_post_id)
  WHERE status IN ('queued', 'processing');
