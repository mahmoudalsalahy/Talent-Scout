-- v14: per-job hiring workflow toggles + setup payloads
-- Adds two boolean toggles for automated stages and two JSONB columns to
-- store the recruiter-configured assessment task and interview questions.
ALTER TABLE job_posts
  ADD COLUMN IF NOT EXISTS automated_assessment BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS automated_interview  BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS assessment_task      JSONB,
  ADD COLUMN IF NOT EXISTS interview_questions  JSONB;
