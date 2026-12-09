-- Migration v21: Link job posts and submissions to the AI video interview engine.
--
-- job_posts.ai_interview_job_id — the numeric job ID created in the external AI
-- engine when a recruiter saves interview questions with automated_interview=true.
--
-- applicant_submissions.ai_candidate_id — the numeric user ID created in the
-- AI engine when the candidate completes the interview room.

ALTER TABLE job_posts
  ADD COLUMN IF NOT EXISTS ai_interview_job_id INTEGER
    REFERENCES interview_ai_job_owners(ai_job_id) ON DELETE SET NULL;

ALTER TABLE applicant_submissions
  ADD COLUMN IF NOT EXISTS ai_candidate_id INTEGER;

CREATE INDEX IF NOT EXISTS idx_job_posts_ai_interview
  ON job_posts(ai_interview_job_id) WHERE ai_interview_job_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_submissions_ai_candidate
  ON applicant_submissions(ai_candidate_id) WHERE ai_candidate_id IS NOT NULL;
