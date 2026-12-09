-- Update job_posts table to match Frontend V3 requirements

-- 1. Add industry column
ALTER TABLE job_posts ADD COLUMN IF NOT EXISTS industry VARCHAR(100);

-- 2. Update requirements and responsibilities to JSONB
-- Note: If you have existing data as TEXT that isn't valid JSON, this might fail.
-- In that case, you might need to drop the column or fix the data.
-- We use USING clause to attempt conversion if possible, or just start fresh.
-- For safety, we'll try to alter.
BEGIN;

ALTER TABLE job_posts DROP CONSTRAINT IF EXISTS job_posts_job_type_check;
ALTER TABLE job_posts DROP CONSTRAINT IF EXISTS job_posts_experience_level_check;

-- Make existing columns nullable if needed (as per plan)
ALTER TABLE job_posts ALTER COLUMN external_url DROP NOT NULL;
ALTER TABLE job_posts ALTER COLUMN job_embedding DROP NOT NULL;

-- Add new constraints matching Frontend
ALTER TABLE job_posts ADD CONSTRAINT job_posts_job_type_check 
  CHECK (job_type IN ('Full-time', 'Part-time', 'Contract', 'Internship', 'Freelance'));

ALTER TABLE job_posts ADD CONSTRAINT job_posts_experience_level_check 
  CHECK (experience_level IN ('Entry Level', 'Mid-Senior Level', 'Senior Level', 'Director', 'Executive'));

COMMIT;

-- Handle JSONB conversion separately
-- If these fail, you might need to truncate the table: TRUNCATE TABLE job_posts;
-- ALTER TABLE job_posts ALTER COLUMN requirements TYPE JSONB USING requirements::jsonb;
-- ALTER TABLE job_posts ALTER COLUMN responsibilities TYPE JSONB USING responsibilities::jsonb;
-- Since ALTER TYPE is tricky with data presence, we assume new setup or empty table for safety.
-- If columns don't exist (fresh DB), this does nothing (but they usually exist from V1).
-- If you are starting fresh, create table was:
/*
CREATE TABLE IF NOT EXISTS job_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recruiter_id UUID REFERENCES recruiters(id),
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  requirements JSONB,
  responsibilities JSONB,
  location VARCHAR(255),
  industry VARCHAR(100),
  job_type VARCHAR(50),
  experience_level VARCHAR(50),
  salary_min INTEGER,
  salary_max INTEGER,
  status VARCHAR(20) DEFAULT 'draft',
  external_url TEXT,
  job_embedding vector(1536),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
*/
