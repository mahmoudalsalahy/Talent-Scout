-- Migration v20: Interview AI job ownership table
-- Tracks which recruiter owns each AI engine job for per-recruiter isolation.

CREATE TABLE IF NOT EXISTS interview_ai_job_owners (
  ai_job_id          INTEGER   PRIMARY KEY,
  recruiter_user_id  UUID      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_interview_ai_job_owners_recruiter
  ON interview_ai_job_owners(recruiter_user_id);
