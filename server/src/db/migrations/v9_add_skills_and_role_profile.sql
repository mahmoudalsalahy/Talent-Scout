ALTER TABLE job_posts
  ADD COLUMN IF NOT EXISTS skills JSONB DEFAULT '[]'::jsonb;

UPDATE job_posts
SET skills = '[]'::jsonb
WHERE skills IS NULL;

ALTER TABLE job_posts
  ALTER COLUMN skills SET DEFAULT '[]'::jsonb;

ALTER TABLE job_posts
  ALTER COLUMN skills SET NOT NULL;

ALTER TABLE screening_runs
  ADD COLUMN IF NOT EXISTS role_profile VARCHAR(30);
