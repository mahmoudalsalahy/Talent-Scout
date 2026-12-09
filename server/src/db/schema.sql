CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE OR REPLACE FUNCTION set_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email CITEXT NOT NULL UNIQUE,
  password_hash TEXT,
  role VARCHAR(20) NOT NULL DEFAULT 'recruiter'
    CHECK (role IN ('admin', 'recruiter', 'applicant')),
  full_name VARCHAR(255),
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  auth_provider VARCHAR(30) NOT NULL DEFAULT 'email'
    CHECK (auth_provider IN ('email', 'password', 'google')),
  google_id VARCHAR(255) UNIQUE,
  provider_user_id VARCHAR(255),
  last_login TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Backward-compatible hardening for legacy databases that were created
-- before auth columns were fully standardized.
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'recruiter';
ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(30) NOT NULL DEFAULT 'email';
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS provider_user_id VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

UPDATE users
SET auth_provider = 'email'
WHERE auth_provider IS NULL
  OR auth_provider NOT IN ('email', 'password', 'google');

UPDATE users
SET auth_provider = 'google'
WHERE auth_provider IN ('email', 'password')
  AND password_hash IS NULL
  AND (google_id IS NOT NULL OR provider_user_id IS NOT NULL);

UPDATE users
SET provider_user_id = google_id
WHERE auth_provider = 'google'
  AND provider_user_id IS NULL
  AND google_id IS NOT NULL;

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users DROP CONSTRAINT IF EXISTS chk_users_role;
ALTER TABLE users ADD CONSTRAINT chk_users_role
  CHECK (role IN ('admin', 'recruiter', 'applicant'));

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_auth_provider_check;
ALTER TABLE users DROP CONSTRAINT IF EXISTS chk_users_auth_provider;
ALTER TABLE users ADD CONSTRAINT chk_users_auth_provider
  CHECK (auth_provider IN ('email', 'password', 'google'));

ALTER TABLE users DROP CONSTRAINT IF EXISTS chk_users_auth_credentials;
ALTER TABLE users ADD CONSTRAINT chk_users_auth_credentials
  CHECK (
    (
      auth_provider IN ('email', 'password')
      AND password_hash IS NOT NULL
    )
    OR (
      auth_provider = 'google'
      AND (google_id IS NOT NULL OR provider_user_id IS NOT NULL)
    )
  ) NOT VALID;

COMMENT ON COLUMN users.password_hash IS
  'Argon2 hash of the password. Plaintext passwords are never stored.';
COMMENT ON COLUMN users.auth_provider IS
  'Primary login provider: email/password or Google OAuth.';

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_id
  ON users (google_id)
  WHERE google_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_provider_user_id
  ON users (provider_user_id)
  WHERE provider_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_users_full_name
  ON users (full_name);

CREATE TABLE IF NOT EXISTS companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(255) NOT NULL UNIQUE,
  industry VARCHAR(100),
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE companies ADD COLUMN IF NOT EXISTS is_approved BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS company_domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  domain CITEXT NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, domain)
);

CREATE INDEX IF NOT EXISTS idx_company_domains_domain
  ON company_domains (domain);

CREATE TABLE IF NOT EXISTS company_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name VARCHAR(255) NOT NULL,
  website TEXT,
  industry VARCHAR(100),
  requester_name VARCHAR(255) NOT NULL,
  requester_email CITEXT NOT NULL,
  requested_domains TEXT[] NOT NULL DEFAULT '{}',
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  review_notes TEXT,
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_company_requests_status
  ON company_requests (status);

CREATE INDEX IF NOT EXISTS idx_company_requests_created_at
  ON company_requests (created_at DESC);

CREATE TABLE IF NOT EXISTS recruiters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
  company_name VARCHAR(255) NOT NULL,
  company_website TEXT,
  phone VARCHAR(50),
  position VARCHAR(100),
  location VARCHAR(255),
  profile_image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recruiters_company_id
  ON recruiters (company_id);

CREATE TABLE IF NOT EXISTS applicants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  title VARCHAR(120),
  phone VARCHAR(50),
  location VARCHAR(255),
  linkedin_url TEXT,
  portfolio_url TEXT,
  resume_url TEXT,
  resume_storage_path TEXT,
  profile_image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS job_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recruiter_id UUID NOT NULL REFERENCES recruiters(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  requirements JSONB NOT NULL DEFAULT '[]'::jsonb,
  responsibilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  location VARCHAR(255),
  industry VARCHAR(100),
  job_type VARCHAR(50)
    CHECK (job_type IN ('Full-time', 'Part-time', 'Contract', 'Internship', 'Freelance')),
  experience_level VARCHAR(50)
    CHECK (experience_level IN ('Entry Level', 'Mid-Senior Level', 'Senior Level', 'Director', 'Executive')),
  salary_min INTEGER CHECK (salary_min IS NULL OR salary_min >= 0),
  salary_max INTEGER CHECK (salary_max IS NULL OR salary_max >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'paused', 'closed')),
  application_deadline TIMESTAMPTZ,
  pipeline_mode VARCHAR(20) NOT NULL DEFAULT 'deadline'
    CHECK (pipeline_mode IN ('deadline', 'manual')),
  external_url TEXT,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_job_posts_salary_range CHECK (
    salary_min IS NULL OR salary_max IS NULL OR salary_max >= salary_min
  )
);

CREATE INDEX IF NOT EXISTS idx_job_posts_recruiter_id
  ON job_posts (recruiter_id);
CREATE INDEX IF NOT EXISTS idx_job_posts_status
  ON job_posts (status);
CREATE INDEX IF NOT EXISTS idx_job_posts_created_at
  ON job_posts (created_at DESC);

ALTER TABLE job_posts
  ADD COLUMN IF NOT EXISTS skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS application_deadline TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pipeline_mode VARCHAR(20) NOT NULL DEFAULT 'deadline',
  ADD COLUMN IF NOT EXISTS quiz_assessment JSONB,
  ADD COLUMN IF NOT EXISTS interview_prompt TEXT,
  ADD COLUMN IF NOT EXISTS interview_config JSONB;

ALTER TABLE applicants
  ADD COLUMN IF NOT EXISTS resume_original_name TEXT,
  ADD COLUMN IF NOT EXISTS resume_mime_type TEXT,
  ADD COLUMN IF NOT EXISTS resume_size_bytes INTEGER CHECK (resume_size_bytes IS NULL OR resume_size_bytes >= 0);

CREATE TABLE IF NOT EXISTS applicant_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  email CITEXT NOT NULL,
  phone VARCHAR(50),
  github_url VARCHAR(255),
  title VARCHAR(120),
  location VARCHAR(255),
  linkedin_url TEXT,
  portfolio_url TEXT,
  resume_storage_path TEXT,
  resume_original_name TEXT,
  resume_mime_type TEXT,
  resume_size_bytes INTEGER CHECK (resume_size_bytes IS NULL OR resume_size_bytes >= 0),
  job_post_id UUID REFERENCES job_posts(id) ON DELETE SET NULL,
  application_source VARCHAR(30) NOT NULL DEFAULT 'guest'
    CHECK (application_source IN ('guest', 'applicant_user', 'recruiter_upload')),
  created_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Applied'
    CHECK (status IN ('Applied', 'Screened', 'Assessment', 'Interview', 'Offer', 'Waitlist', 'Rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE applicant_submissions
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE applicant_submissions
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE applicant_submissions
  ADD COLUMN IF NOT EXISTS application_source VARCHAR(30),
  ADD COLUMN IF NOT EXISTS created_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL;

UPDATE applicant_submissions
SET application_source = CASE
  WHEN created_by_user_id IS NOT NULL THEN 'recruiter_upload'
  WHEN user_id IS NOT NULL THEN 'applicant_user'
  ELSE 'guest'
END
WHERE application_source IS NULL;

ALTER TABLE applicant_submissions
  ALTER COLUMN application_source SET DEFAULT 'guest',
  ALTER COLUMN application_source SET NOT NULL;

ALTER TABLE applicant_submissions
  DROP CONSTRAINT IF EXISTS chk_applicant_submissions_source;

ALTER TABLE applicant_submissions
  ADD CONSTRAINT chk_applicant_submissions_source
  CHECK (application_source IN ('guest', 'applicant_user', 'recruiter_upload'));

UPDATE applicant_submissions SET status = 'Applied' WHERE status = 'new';
UPDATE applicant_submissions SET status = 'Screened' WHERE status = 'reviewed';
UPDATE applicant_submissions SET status = 'Interview' WHERE status = 'shortlisted';
UPDATE applicant_submissions SET status = 'Rejected' WHERE status = 'rejected';

DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  FOR constraint_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'applicant_submissions'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE applicant_submissions DROP CONSTRAINT IF EXISTS %I', constraint_name);
  END LOOP;
END
$$;

ALTER TABLE applicant_submissions
  ALTER COLUMN status SET DEFAULT 'Applied';

ALTER TABLE applicant_submissions
  ADD CONSTRAINT chk_applicant_submissions_status
  CHECK (status IN ('Applied', 'Screened', 'Assessment', 'Interview', 'Offer', 'Waitlist', 'Rejected'));

ALTER TABLE applicant_submissions
  ADD COLUMN IF NOT EXISTS hr_decision VARCHAR(20)
    CHECK (hr_decision IS NULL OR hr_decision IN ('accept', 'reject', 'review')),
  ADD COLUMN IF NOT EXISTS hr_feedback TEXT;

CREATE INDEX IF NOT EXISTS idx_applicant_submissions_email
  ON applicant_submissions (email);
CREATE INDEX IF NOT EXISTS idx_applicant_submissions_status
  ON applicant_submissions (status);
CREATE INDEX IF NOT EXISTS idx_applicant_submissions_created_at
  ON applicant_submissions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_applicant_submissions_job_post_id
  ON applicant_submissions (job_post_id);
CREATE INDEX IF NOT EXISTS idx_applicant_submissions_user_id
  ON applicant_submissions (user_id);
CREATE INDEX IF NOT EXISTS idx_applicant_submissions_source
  ON applicant_submissions (application_source);
CREATE INDEX IF NOT EXISTS idx_applicant_submissions_created_by_user
  ON applicant_submissions (created_by_user_id);

CREATE TABLE IF NOT EXISTS screening_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recruiter_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_post_id UUID REFERENCES job_posts(id) ON DELETE SET NULL,
  job_title VARCHAR(255) NOT NULL,
  job_description TEXT NOT NULL,
  role_profile VARCHAR(30),
  weights JSONB NOT NULL DEFAULT '{"semantic_weight":0.6,"skills_weight":0.25,"experience_weight":0.15}'::jsonb,
  status VARCHAR(20) NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'processing', 'done', 'failed')),
  progress NUMERIC(5,4) NOT NULL DEFAULT 0
    CHECK (progress >= 0 AND progress <= 1),
  error TEXT,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE screening_runs
  ADD COLUMN IF NOT EXISTS job_post_id UUID REFERENCES job_posts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS role_profile VARCHAR(30),
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS finished_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_screening_runs_status
  ON screening_runs (status);
CREATE INDEX IF NOT EXISTS idx_screening_runs_status_created_at
  ON screening_runs (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_screening_runs_recruiter_user
  ON screening_runs (recruiter_user_id);
CREATE INDEX IF NOT EXISTS idx_screening_runs_job_post_id
  ON screening_runs (job_post_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_screening_runs_active_job
  ON screening_runs (job_post_id)
  WHERE status IN ('queued', 'processing');

CREATE TABLE IF NOT EXISTS screening_run_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES screening_runs(id) ON DELETE CASCADE,
  original_filename TEXT NOT NULL,
  stored_path TEXT NOT NULL,
  extracted_email TEXT,
  extracted_phone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_screening_run_items_run_id
  ON screening_run_items (run_id);

CREATE TABLE IF NOT EXISTS screening_results (
  item_id UUID PRIMARY KEY REFERENCES screening_run_items(id) ON DELETE CASCADE,
  semantic_score NUMERIC(8,3),
  skills_score NUMERIC(8,3),
  experience_years INTEGER,
  experience_score NUMERIC(8,3),
  final_score NUMERIC(8,3),
  skills_json JSONB,
  ai_status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (ai_status IN ('pending', 'done', 'failed', 'stub', 'ok')),
  ai_summary JSONB,
  raw_response_json JSONB,
  ai_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE screening_results
  ADD COLUMN IF NOT EXISTS raw_response_json JSONB,
  ADD COLUMN IF NOT EXISTS ai_error TEXT;

DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  FOR constraint_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'screening_results'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%ai_status%'
  LOOP
    EXECUTE format('ALTER TABLE screening_results DROP CONSTRAINT IF EXISTS %I', constraint_name);
  END LOOP;
END
$$;

ALTER TABLE screening_results
  ADD CONSTRAINT chk_screening_results_ai_status
  CHECK (ai_status IN ('pending', 'done', 'failed', 'stub', 'ok'));

CREATE INDEX IF NOT EXISTS idx_screening_results_final_score
  ON screening_results (final_score DESC);

CREATE TABLE IF NOT EXISTS login_rate_limits (
  identifier TEXT PRIMARY KEY,
  ip TEXT NOT NULL,
  email TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  blocked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_login_rate_limits_blocked_until
  ON login_rate_limits (blocked_until);

DROP TRIGGER IF EXISTS trg_users_set_updated_at ON users;
CREATE TRIGGER trg_users_set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION set_updated_at_column();

DROP TRIGGER IF EXISTS trg_companies_set_updated_at ON companies;
CREATE TRIGGER trg_companies_set_updated_at
BEFORE UPDATE ON companies
FOR EACH ROW
EXECUTE FUNCTION set_updated_at_column();

DROP TRIGGER IF EXISTS trg_company_requests_set_updated_at ON company_requests;
CREATE TRIGGER trg_company_requests_set_updated_at
BEFORE UPDATE ON company_requests
FOR EACH ROW
EXECUTE FUNCTION set_updated_at_column();

DROP TRIGGER IF EXISTS trg_recruiters_set_updated_at ON recruiters;
CREATE TRIGGER trg_recruiters_set_updated_at
BEFORE UPDATE ON recruiters
FOR EACH ROW
EXECUTE FUNCTION set_updated_at_column();

DROP TRIGGER IF EXISTS trg_applicants_set_updated_at ON applicants;
CREATE TRIGGER trg_applicants_set_updated_at
BEFORE UPDATE ON applicants
FOR EACH ROW
EXECUTE FUNCTION set_updated_at_column();

DROP TRIGGER IF EXISTS trg_applicant_submissions_set_updated_at ON applicant_submissions;
CREATE TRIGGER trg_applicant_submissions_set_updated_at
BEFORE UPDATE ON applicant_submissions
FOR EACH ROW
EXECUTE FUNCTION set_updated_at_column();

DROP TRIGGER IF EXISTS trg_job_posts_set_updated_at ON job_posts;
CREATE TRIGGER trg_job_posts_set_updated_at
BEFORE UPDATE ON job_posts
FOR EACH ROW
EXECUTE FUNCTION set_updated_at_column();

DROP TRIGGER IF EXISTS trg_screening_runs_set_updated_at ON screening_runs;
CREATE TRIGGER trg_screening_runs_set_updated_at
BEFORE UPDATE ON screening_runs
FOR EACH ROW
EXECUTE FUNCTION set_updated_at_column();

DROP TRIGGER IF EXISTS trg_login_rate_limits_set_updated_at ON login_rate_limits;
CREATE TRIGGER trg_login_rate_limits_set_updated_at
BEFORE UPDATE ON login_rate_limits
FOR EACH ROW
EXECUTE FUNCTION set_updated_at_column();

CREATE TABLE IF NOT EXISTS assessment_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES applicant_submissions(id) ON DELETE CASCADE,
  type VARCHAR(30) NOT NULL DEFAULT 'technical'
    CHECK (type IN ('technical', 'behavioral', 'coding_challenge', 'take_home')),
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sent', 'in_progress', 'completed', 'expired', 'cancelled')),
  external_link TEXT,
  score NUMERIC(8, 3),
  max_score NUMERIC(8, 3),
  due_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assessment_runs_submission_id
  ON assessment_runs (submission_id);
CREATE INDEX IF NOT EXISTS idx_assessment_runs_status
  ON assessment_runs (status);

DROP TRIGGER IF EXISTS trg_assessment_runs_set_updated_at ON assessment_runs;
CREATE TRIGGER trg_assessment_runs_set_updated_at
BEFORE UPDATE ON assessment_runs
FOR EACH ROW
EXECUTE FUNCTION set_updated_at_column();

CREATE TABLE IF NOT EXISTS interview_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES applicant_submissions(id) ON DELETE CASCADE,
  format VARCHAR(20) NOT NULL DEFAULT 'video_call'
    CHECK (format IN ('video_call', 'phone_call', 'in_person', 'technical', 'panel')),
  status VARCHAR(20) NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'confirmed', 'completed', 'cancelled', 'no_show')),
  scheduled_at TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 60,
  interviewer_name VARCHAR(255),
  interviewer_email CITEXT,
  meeting_link TEXT,
  location VARCHAR(255),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_interview_slots_submission_id
  ON interview_slots (submission_id);
CREATE INDEX IF NOT EXISTS idx_interview_slots_scheduled_at
  ON interview_slots (scheduled_at);
CREATE INDEX IF NOT EXISTS idx_interview_slots_status
  ON interview_slots (status);

DROP TRIGGER IF EXISTS trg_interview_slots_set_updated_at ON interview_slots;
CREATE TRIGGER trg_interview_slots_set_updated_at
BEFORE UPDATE ON interview_slots
FOR EACH ROW
EXECUTE FUNCTION set_updated_at_column();

CREATE TABLE IF NOT EXISTS notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID REFERENCES applicant_submissions(id) ON DELETE SET NULL,
  event_type VARCHAR(50) NOT NULL
    CHECK (event_type IN (
      'application_received',
      'status_changed',
      'assessment_invited',
      'assessment_completed',
      'interview_scheduled',
      'interview_reminder',
      'offer_extended',
      'offer_accepted',
      'offer_declined',
      'rejected',
      -- Recruiter / admin in-app inbox events
      'new_application',
      'candidate_screened',
      'candidate_assessment_completed',
      'candidate_interview_completed',
      'company_request_submitted'
    )),
  -- Direct user target for in-app recruiter/admin notifications. Applicant
  -- notifications are resolved via submission_id instead and leave this null.
  recipient_id UUID REFERENCES users(id) ON DELETE CASCADE,
  recipient_email CITEXT NOT NULL,
  recipient_name VARCHAR(255),
  channel VARCHAR(20) NOT NULL DEFAULT 'email'
    CHECK (channel IN ('email', 'sms', 'in_app')),
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  payload JSONB,
  failure_reason TEXT,
  -- Null until the recipient opens their notification bell.
  read_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_logs_submission_id
  ON notification_logs (submission_id);
CREATE INDEX IF NOT EXISTS idx_notification_logs_recipient
  ON notification_logs (recipient_id, read_at);
CREATE INDEX IF NOT EXISTS idx_notification_logs_event_type
  ON notification_logs (event_type);
CREATE INDEX IF NOT EXISTS idx_notification_logs_status
  ON notification_logs (status);
CREATE INDEX IF NOT EXISTS idx_notification_logs_created_at
  ON notification_logs (created_at DESC);

-- ============================================================
-- SEED DATA — development / testing
-- Safe to re-run: deletes old dev data first, then re-inserts.
-- Password for all dev users: DevPass@123
-- ============================================================

DELETE FROM notification_logs WHERE id IN (
  'aa000000-0000-0000-0000-000000000001','aa000000-0000-0000-0000-000000000002',
  'aa000000-0000-0000-0000-000000000003','aa000000-0000-0000-0000-000000000004',
  'aa000000-0000-0000-0000-000000000005');
DELETE FROM interview_slots WHERE id IN (
  'ab000000-0000-0000-0000-000000000001','ab000000-0000-0000-0000-000000000002');
DELETE FROM assessment_runs WHERE id IN (
  'ac000000-0000-0000-0000-000000000001','ac000000-0000-0000-0000-000000000002');
DELETE FROM screening_results WHERE item_id IN (
  'f1000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000002',
  'f1000000-0000-0000-0000-000000000003');
DELETE FROM screening_run_items WHERE id IN (
  'f1000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000002',
  'f1000000-0000-0000-0000-000000000003');
DELETE FROM screening_runs WHERE id IN (
  'f0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000002');
DELETE FROM applicant_submissions WHERE id IN (
  'e0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000002',
  'e0000000-0000-0000-0000-000000000003','e0000000-0000-0000-0000-000000000004',
  'e0000000-0000-0000-0000-000000000005');
DELETE FROM job_posts WHERE id IN (
  'd0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000002',
  'd0000000-0000-0000-0000-000000000003');
DELETE FROM applicants WHERE id = 'c1000000-0000-0000-0000-000000000001';
DELETE FROM recruiters WHERE id = 'c0000000-0000-0000-0000-000000000001';
DELETE FROM company_requests WHERE id IN (
  'b2000000-0000-0000-0000-000000000001','b2000000-0000-0000-0000-000000000002');
DELETE FROM company_domains WHERE id IN (
  'b1000000-0000-0000-0000-000000000001','b1000000-0000-0000-0000-000000000002');
DELETE FROM companies WHERE id IN (
  'b0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000002');
DELETE FROM users WHERE email IN ('admin@talentscout.dev','recruiter@talentscout.dev','applicant@talentscout.dev');

-- 1) users
INSERT INTO users (id, email, password_hash, role, full_name, is_verified, auth_provider)
VALUES
  ('a0000000-0000-0000-0000-000000000001', 'admin@talentscout.dev',
   '$argon2id$v=19$m=65536,t=3,p=4$ogZ3cqF5GUxKJO9dl8/jng$YGRLjkA60Y54nZMg0exUfApNAQKYA8ISxq6qTlK/wvQ',
   'admin', 'Dev Admin', true, 'email'),

  ('a0000000-0000-0000-0000-000000000002', 'recruiter@talentscout.dev',
   '$argon2id$v=19$m=65536,t=3,p=4$ogZ3cqF5GUxKJO9dl8/jng$YGRLjkA60Y54nZMg0exUfApNAQKYA8ISxq6qTlK/wvQ',
   'recruiter', 'Dev Recruiter', true, 'email'),

  ('a0000000-0000-0000-0000-000000000003', 'applicant@talentscout.dev',
   '$argon2id$v=19$m=65536,t=3,p=4$ogZ3cqF5GUxKJO9dl8/jng$YGRLjkA60Y54nZMg0exUfApNAQKYA8ISxq6qTlK/wvQ',
   'applicant', 'Dev Applicant', true, 'email')
ON CONFLICT (email) DO NOTHING;

-- 2) companies
INSERT INTO companies (id, name, slug, industry, is_approved, created_by)
VALUES
  ('b0000000-0000-0000-0000-000000000001', 'TalentScout Inc.', 'talentscout-inc', 'Technology', true,
   'a0000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000002', 'Acme Corp', 'acme-corp', 'Manufacturing', true,
   'a0000000-0000-0000-0000-000000000001')
ON CONFLICT (slug) DO NOTHING;

-- 3) company_domains
INSERT INTO company_domains (id, company_id, domain, is_primary)
VALUES
  ('b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'talentscout.dev', true),
  ('b1000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'acme.com', true)
ON CONFLICT (company_id, domain) DO NOTHING;

-- 4) company_requests (one pending, one approved)
INSERT INTO company_requests (id, company_name, website, industry, requester_name, requester_email, requested_domains, status)
VALUES
  ('b2000000-0000-0000-0000-000000000001', 'Startup Labs', 'https://startuplabs.io', 'Technology',
   'Sara Ahmed', 'sara@startuplabs.io', ARRAY['startuplabs.io'], 'pending'),
  ('b2000000-0000-0000-0000-000000000002', 'Acme Corp', 'https://acme.com', 'Manufacturing',
   'John Acme', 'john@acme.com', ARRAY['acme.com'], 'approved')
ON CONFLICT (id) DO NOTHING;

-- 5) recruiters
INSERT INTO recruiters (id, user_id, company_id, company_name, company_website, phone, position, location)
VALUES
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002',
   'b0000000-0000-0000-0000-000000000001', 'TalentScout Inc.', 'https://talentscout.dev',
   '+201000000000', 'Lead Recruiter', 'Cairo')
ON CONFLICT (user_id) DO NOTHING;

-- 6) applicants
INSERT INTO applicants (id, user_id, first_name, last_name, title, phone, location, linkedin_url, portfolio_url)
VALUES
  ('c1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003',
   'Dev', 'Applicant', 'Frontend Developer', '+201111111111', 'Cairo',
   'https://linkedin.com/in/dev-applicant', 'https://portfolio.dev-applicant.local')
ON CONFLICT (user_id) DO NOTHING;

-- 7) job_posts (two active, one draft)
INSERT INTO job_posts (id, recruiter_id, title, description, requirements, responsibilities, skills,
                       location, industry, job_type, experience_level, salary_min, salary_max, status)
VALUES
  ('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001',
   'Senior Frontend Developer',
   'We are looking for an experienced frontend developer to build modern, responsive web applications using React and TypeScript.',
   '["3+ years React experience","Strong TypeScript skills","CSS/Tailwind expertise","Git proficiency"]'::jsonb,
   '["Build and maintain frontend features","Code review and mentoring","Write unit and integration tests","Collaborate with design team"]'::jsonb,
   '["React","TypeScript","Tailwind CSS","Vite","Jest"]'::jsonb,
   'Cairo, Egypt', 'Technology', 'Full-time', 'Mid-Senior Level', 15000, 25000, 'active'),

  ('d0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001',
   'Backend Engineer (Node.js)',
   'Join our backend team to design and implement scalable APIs and microservices using Node.js, Express, and PostgreSQL.',
   '["2+ years Node.js experience","SQL and database design","REST API design","Docker basics"]'::jsonb,
   '["Design and build RESTful APIs","Database schema design","Performance optimization","Write documentation"]'::jsonb,
   '["Node.js","Express","PostgreSQL","Redis","Docker"]'::jsonb,
   'Remote', 'Technology', 'Full-time', 'Mid-Senior Level', 18000, 30000, 'active'),

  ('d0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001',
   'UX/UI Designer',
   'We need a creative designer to craft intuitive user experiences for our hiring platform.',
   '["Portfolio of web/mobile designs","Figma proficiency","Understanding of accessibility","User research experience"]'::jsonb,
   '["Create wireframes and prototypes","Conduct user research","Maintain design system","Collaborate with developers"]'::jsonb,
   '["Figma","Adobe XD","User Research","Design Systems","Prototyping"]'::jsonb,
   'Cairo, Egypt', 'Technology', 'Contract', 'Entry Level', 8000, 15000, 'draft')
ON CONFLICT (id) DO NOTHING;

-- 8) applicant_submissions (various pipeline stages)
INSERT INTO applicant_submissions (id, user_id, first_name, last_name, email, phone, title, location,
                                   linkedin_url, job_post_id, application_source, status)
VALUES
  ('e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003',
   'Dev', 'Applicant', 'applicant@talentscout.dev', '+201111111111',
   'Frontend Developer', 'Cairo', 'https://linkedin.com/in/dev-applicant',
   'd0000000-0000-0000-0000-000000000001', 'applicant_user', 'Screened'),

  ('e0000000-0000-0000-0000-000000000002', NULL,
   'Nour', 'Hassan', 'nour.hassan@example.com', '+201222222222',
   'Full Stack Developer', 'Alexandria', 'https://linkedin.com/in/nour-hassan',
   'd0000000-0000-0000-0000-000000000001', 'guest', 'Assessment'),

  ('e0000000-0000-0000-0000-000000000003', NULL,
   'Ahmed', 'Salem', 'ahmed.salem@example.com', '+201333333333',
   'Backend Developer', 'Giza', NULL,
   'd0000000-0000-0000-0000-000000000002', 'guest', 'Interview'),

  ('e0000000-0000-0000-0000-000000000004', NULL,
   'Mona', 'Fathy', 'mona.fathy@example.com', '+201444444444',
   'Senior Node.js Developer', 'Remote', 'https://linkedin.com/in/mona-fathy',
   'd0000000-0000-0000-0000-000000000002', 'guest', 'Applied'),

  ('e0000000-0000-0000-0000-000000000005', NULL,
   'Youssef', 'Khaled', 'youssef.k@example.com', '+201555555555',
   'React Developer', 'Cairo', NULL,
   'd0000000-0000-0000-0000-000000000001', 'guest', 'Rejected')
ON CONFLICT (id) DO NOTHING;

-- 9) screening_runs
INSERT INTO screening_runs (id, recruiter_user_id, job_post_id, job_title, job_description,
                            role_profile, status, progress, started_at, finished_at)
VALUES
  ('f0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002',
   'd0000000-0000-0000-0000-000000000001', 'Senior Frontend Developer',
   'We are looking for an experienced frontend developer...',
   'frontend', 'done', 1.0, NOW() - INTERVAL '2 hours', NOW() - INTERVAL '1 hour'),

  ('f0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002',
   'd0000000-0000-0000-0000-000000000002', 'Backend Engineer (Node.js)',
   'Join our backend team to design and implement scalable APIs...',
   'backend', 'done', 1.0, NOW() - INTERVAL '1 hour', NOW() - INTERVAL '30 minutes')
ON CONFLICT (id) DO NOTHING;

-- 10) screening_run_items
INSERT INTO screening_run_items (id, run_id, original_filename, stored_path, extracted_email, extracted_phone)
VALUES
  ('f1000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001',
   'dev_applicant_cv.pdf', '/uploads/resumes/dev_applicant_cv.pdf',
   'applicant@talentscout.dev', '+201111111111'),

  ('f1000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000001',
   'nour_hassan_cv.pdf', '/uploads/resumes/nour_hassan_cv.pdf',
   'nour.hassan@example.com', '+201222222222'),

  ('f1000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000002',
   'ahmed_salem_cv.pdf', '/uploads/resumes/ahmed_salem_cv.pdf',
   'ahmed.salem@example.com', '+201333333333')
ON CONFLICT (id) DO NOTHING;

-- 11) screening_results
INSERT INTO screening_results (item_id, semantic_score, skills_score, experience_years, experience_score,
                               final_score, skills_json, ai_status, ai_summary)
VALUES
  ('f1000000-0000-0000-0000-000000000001', 0.920, 0.850, 4, 0.780, 0.875,
   '["React","TypeScript","CSS","Git","Jest"]'::jsonb, 'done',
   '{"strengths":["Strong React skills","Good TypeScript knowledge"],"weaknesses":["Limited backend experience"],"recommendation":"Shortlist"}'::jsonb),

  ('f1000000-0000-0000-0000-000000000002', 0.810, 0.780, 3, 0.650, 0.770,
   '["React","JavaScript","Node.js","MongoDB","Tailwind"]'::jsonb, 'done',
   '{"strengths":["Full stack capability","Fast learner"],"weaknesses":["TypeScript needs improvement"],"recommendation":"Consider"}'::jsonb),

  ('f1000000-0000-0000-0000-000000000003', 0.880, 0.900, 5, 0.850, 0.885,
   '["Node.js","Express","PostgreSQL","Docker","Redis"]'::jsonb, 'done',
   '{"strengths":["Excellent backend skills","Strong database knowledge"],"weaknesses":["No frontend experience"],"recommendation":"Shortlist"}'::jsonb)
ON CONFLICT (item_id) DO NOTHING;

-- 12) assessment_runs
INSERT INTO assessment_runs (id, submission_id, type, status, external_link, score, max_score, due_at, completed_at, notes)
VALUES
  ('ac000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000002',
   'technical', 'sent', 'https://codility.com/test/demo-frontend-001', NULL, NULL,
   NOW() + INTERVAL '5 days', NULL, 'React + TypeScript coding challenge'),

  ('ac000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000003',
   'coding_challenge', 'completed', 'https://hackerrank.com/test/demo-backend-001', 82.500, 100.000,
   NOW() - INTERVAL '2 days', NOW() - INTERVAL '1 day', 'Node.js API design challenge — scored well')
ON CONFLICT (id) DO NOTHING;

-- 13) interview_slots
INSERT INTO interview_slots (id, submission_id, format, status, scheduled_at, duration_minutes,
                             interviewer_name, interviewer_email, meeting_link, location, notes)
VALUES
  ('ab000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000003',
   'video_call', 'scheduled', NOW() + INTERVAL '3 days', 45,
   'Dev Recruiter', 'recruiter@talentscout.dev', 'https://meet.google.com/abc-defg-hij',
   NULL, 'First round technical interview — focus on system design'),

  ('ab000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001',
   'phone_call', 'completed', NOW() - INTERVAL '4 days', 30,
   'Dev Recruiter', 'recruiter@talentscout.dev', NULL,
   NULL, 'Quick intro call — candidate was very prepared')
ON CONFLICT (id) DO NOTHING;

-- 14) notification_logs
INSERT INTO notification_logs (id, submission_id, event_type, recipient_email, recipient_name, channel, status, payload, sent_at)
VALUES
  ('aa000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001',
   'application_received', 'applicant@talentscout.dev', 'Dev Applicant', 'email', 'sent',
   '{"jobTitle":"Senior Frontend Developer"}'::jsonb, NOW() - INTERVAL '7 days'),

  ('aa000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000002',
   'assessment_invited', 'nour.hassan@example.com', 'Nour Hassan', 'email', 'sent',
   '{"assessmentId":"ac000000-0000-0000-0000-000000000001","type":"technical"}'::jsonb, NOW() - INTERVAL '3 days'),

  ('aa000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000003',
   'assessment_completed', 'ahmed.salem@example.com', 'Ahmed Salem', 'email', 'sent',
   '{"assessmentId":"ac000000-0000-0000-0000-000000000002","score":82.5}'::jsonb, NOW() - INTERVAL '1 day'),

  ('aa000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000003',
   'interview_scheduled', 'ahmed.salem@example.com', 'Ahmed Salem', 'email', 'sent',
   '{"interviewId":"ab000000-0000-0000-0000-000000000001","format":"video_call"}'::jsonb, NOW() - INTERVAL '12 hours'),

  ('aa000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000005',
   'rejected', 'youssef.k@example.com', 'Youssef Khaled', 'email', 'sent',
   '{"jobTitle":"Senior Frontend Developer","reason":"Not enough experience"}'::jsonb, NOW() - INTERVAL '2 days')
ON CONFLICT (id) DO NOTHING;

-- login_rate_limits: no seed needed (operational data only)
-- ============================================================

-- ============================================================
-- Feedback tokens — shareable candidate feedback links
-- ============================================================

CREATE TABLE IF NOT EXISTS feedback_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES screening_run_items(id) ON DELETE CASCADE,
  job_title VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE INDEX IF NOT EXISTS idx_feedback_tokens_token ON feedback_tokens(token);
CREATE INDEX IF NOT EXISTS idx_feedback_tokens_item ON feedback_tokens(item_id);


DELETE FROM notification_logs WHERE id IN (
  'aa000000-0000-0000-0000-000000000001','aa000000-0000-0000-0000-000000000002',
  'aa000000-0000-0000-0000-000000000003','aa000000-0000-0000-0000-000000000004',
  'aa000000-0000-0000-0000-000000000005');
DELETE FROM interview_slots WHERE id IN (
  'ab000000-0000-0000-0000-000000000001','ab000000-0000-0000-0000-000000000002');
DELETE FROM assessment_runs WHERE id IN (
  'ac000000-0000-0000-0000-000000000001','ac000000-0000-0000-0000-000000000002');
DELETE FROM screening_results WHERE item_id IN (
  'f1000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000002',
  'f1000000-0000-0000-0000-000000000003');
DELETE FROM screening_run_items WHERE id IN (
  'f1000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000002',
  'f1000000-0000-0000-0000-000000000003');
DELETE FROM screening_runs WHERE id IN (
  'f0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000002');
DELETE FROM applicant_submissions WHERE id IN (
  'e0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000002',
  'e0000000-0000-0000-0000-000000000003','e0000000-0000-0000-0000-000000000004',
  'e0000000-0000-0000-0000-000000000005');
DELETE FROM job_posts WHERE id IN (
  'd0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000002',
  'd0000000-0000-0000-0000-000000000003');
DELETE FROM applicants WHERE id = 'c1000000-0000-0000-0000-000000000001';
DELETE FROM recruiters WHERE id = 'c0000000-0000-0000-0000-000000000001';
DELETE FROM company_requests WHERE id IN (
  'b2000000-0000-0000-0000-000000000001','b2000000-0000-0000-0000-000000000002');
DELETE FROM company_domains WHERE id IN (
  'b1000000-0000-0000-0000-000000000001','b1000000-0000-0000-0000-000000000002');
DELETE FROM companies WHERE id IN (
  'b0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000002');
DELETE FROM users WHERE email IN ('admin@talentscout.dev','recruiter@talentscout.dev','applicant@talentscout.dev');

-- 1) users
INSERT INTO users (id, email, password_hash, role, full_name, is_verified, auth_provider)
VALUES
  ('a0000000-0000-0000-0000-000000000001', 'admin@talentscout.dev',
   '$argon2id$v=19$m=65536,t=3,p=4$ogZ3cqF5GUxKJO9dl8/jng$YGRLjkA60Y54nZMg0exUfApNAQKYA8ISxq6qTlK/wvQ',
   'admin', 'Dev Admin', true, 'email'),

  ('a0000000-0000-0000-0000-000000000002', 'recruiter@talentscout.dev',
   '$argon2id$v=19$m=65536,t=3,p=4$ogZ3cqF5GUxKJO9dl8/jng$YGRLjkA60Y54nZMg0exUfApNAQKYA8ISxq6qTlK/wvQ',
   'recruiter', 'Dev Recruiter', true, 'email'),

  ('a0000000-0000-0000-0000-000000000003', 'applicant@talentscout.dev',
   '$argon2id$v=19$m=65536,t=3,p=4$ogZ3cqF5GUxKJO9dl8/jng$YGRLjkA60Y54nZMg0exUfApNAQKYA8ISxq6qTlK/wvQ',
   'applicant', 'Dev Applicant', true, 'email')
ON CONFLICT (email) DO NOTHING;

-- 2) companies
INSERT INTO companies (id, name, slug, industry, is_approved, created_by)
VALUES
  ('b0000000-0000-0000-0000-000000000001', 'TalentScout Inc.', 'talentscout-inc', 'Technology', true,
   'a0000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000002', 'Acme Corp', 'acme-corp', 'Manufacturing', true,
   'a0000000-0000-0000-0000-000000000001')
ON CONFLICT (slug) DO NOTHING;

-- 3) company_domains
INSERT INTO company_domains (id, company_id, domain, is_primary)
VALUES
  ('b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'talentscout.dev', true),
  ('b1000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'acme.com', true)
ON CONFLICT (company_id, domain) DO NOTHING;

-- 4) company_requests (one pending, one approved)
INSERT INTO company_requests (id, company_name, website, industry, requester_name, requester_email, requested_domains, status)
VALUES
  ('b2000000-0000-0000-0000-000000000001', 'Startup Labs', 'https://startuplabs.io', 'Technology',
   'Sara Ahmed', 'sara@startuplabs.io', ARRAY['startuplabs.io'], 'pending'),
  ('b2000000-0000-0000-0000-000000000002', 'Acme Corp', 'https://acme.com', 'Manufacturing',
   'John Acme', 'john@acme.com', ARRAY['acme.com'], 'approved')
ON CONFLICT (id) DO NOTHING;

-- 5) recruiters
INSERT INTO recruiters (id, user_id, company_id, company_name, company_website, phone, position, location)
VALUES
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002',
   'b0000000-0000-0000-0000-000000000001', 'TalentScout Inc.', 'https://talentscout.dev',
   '+201000000000', 'Lead Recruiter', 'Cairo')
ON CONFLICT (user_id) DO NOTHING;

-- 6) applicants
INSERT INTO applicants (id, user_id, first_name, last_name, title, phone, location, linkedin_url, portfolio_url)
VALUES
  ('c1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003',
   'Dev', 'Applicant', 'Frontend Developer', '+201111111111', 'Cairo',
   'https://linkedin.com/in/dev-applicant', 'https://portfolio.dev-applicant.local')
ON CONFLICT (user_id) DO NOTHING;

-- 7) job_posts (two active, one draft)
INSERT INTO job_posts (id, recruiter_id, title, description, requirements, responsibilities, skills,
                       location, industry, job_type, experience_level, salary_min, salary_max, status)
VALUES
  ('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001',
   'Senior Frontend Developer',
   'We are looking for an experienced frontend developer to build modern, responsive web applications using React and TypeScript.',
   '["3+ years React experience","Strong TypeScript skills","CSS/Tailwind expertise","Git proficiency"]'::jsonb,
   '["Build and maintain frontend features","Code review and mentoring","Write unit and integration tests","Collaborate with design team"]'::jsonb,
   '["React","TypeScript","Tailwind CSS","Vite","Jest"]'::jsonb,
   'Cairo, Egypt', 'Technology', 'Full-time', 'Mid-Senior Level', 15000, 25000, 'active'),

  ('d0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001',
   'Backend Engineer (Node.js)',
   'Join our backend team to design and implement scalable APIs and microservices using Node.js, Express, and PostgreSQL.',
   '["2+ years Node.js experience","SQL and database design","REST API design","Docker basics"]'::jsonb,
   '["Design and build RESTful APIs","Database schema design","Performance optimization","Write documentation"]'::jsonb,
   '["Node.js","Express","PostgreSQL","Redis","Docker"]'::jsonb,
   'Remote', 'Technology', 'Full-time', 'Mid-Senior Level', 18000, 30000, 'active'),

  ('d0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001',
   'UX/UI Designer',
   'We need a creative designer to craft intuitive user experiences for our hiring platform.',
   '["Portfolio of web/mobile designs","Figma proficiency","Understanding of accessibility","User research experience"]'::jsonb,
   '["Create wireframes and prototypes","Conduct user research","Maintain design system","Collaborate with developers"]'::jsonb,
   '["Figma","Adobe XD","User Research","Design Systems","Prototyping"]'::jsonb,
   'Cairo, Egypt', 'Technology', 'Contract', 'Entry Level', 8000, 15000, 'draft')
ON CONFLICT (id) DO NOTHING;

-- 8) applicant_submissions (various pipeline stages)
INSERT INTO applicant_submissions (id, user_id, first_name, last_name, email, phone, title, location,
                                   linkedin_url, job_post_id, application_source, status)
VALUES
  ('e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003',
   'Dev', 'Applicant', 'applicant@talentscout.dev', '+201111111111',
   'Frontend Developer', 'Cairo', 'https://linkedin.com/in/dev-applicant',
   'd0000000-0000-0000-0000-000000000001', 'applicant_user', 'Screened'),

  ('e0000000-0000-0000-0000-000000000002', NULL,
   'Nour', 'Hassan', 'nour.hassan@example.com', '+201222222222',
   'Full Stack Developer', 'Alexandria', 'https://linkedin.com/in/nour-hassan',
   'd0000000-0000-0000-0000-000000000001', 'guest', 'Assessment'),

  ('e0000000-0000-0000-0000-000000000003', NULL,
   'Ahmed', 'Salem', 'ahmed.salem@example.com', '+201333333333',
   'Backend Developer', 'Giza', NULL,
   'd0000000-0000-0000-0000-000000000002', 'guest', 'Interview'),

  ('e0000000-0000-0000-0000-000000000004', NULL,
   'Mona', 'Fathy', 'mona.fathy@example.com', '+201444444444',
   'Senior Node.js Developer', 'Remote', 'https://linkedin.com/in/mona-fathy',
   'd0000000-0000-0000-0000-000000000002', 'guest', 'Applied'),

  ('e0000000-0000-0000-0000-000000000005', NULL,
   'Youssef', 'Khaled', 'youssef.k@example.com', '+201555555555',
   'React Developer', 'Cairo', NULL,
   'd0000000-0000-0000-0000-000000000001', 'guest', 'Rejected')
ON CONFLICT (id) DO NOTHING;

-- 9) screening_runs
INSERT INTO screening_runs (id, recruiter_user_id, job_post_id, job_title, job_description,
                            role_profile, status, progress, started_at, finished_at)
VALUES
  ('f0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002',
   'd0000000-0000-0000-0000-000000000001', 'Senior Frontend Developer',
   'We are looking for an experienced frontend developer...',
   'frontend', 'done', 1.0, NOW() - INTERVAL '2 hours', NOW() - INTERVAL '1 hour'),

  ('f0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002',
   'd0000000-0000-0000-0000-000000000002', 'Backend Engineer (Node.js)',
   'Join our backend team to design and implement scalable APIs...',
   'backend', 'done', 1.0, NOW() - INTERVAL '1 hour', NOW() - INTERVAL '30 minutes')
ON CONFLICT (id) DO NOTHING;

-- 10) screening_run_items
INSERT INTO screening_run_items (id, run_id, original_filename, stored_path, extracted_email, extracted_phone)
VALUES
  ('f1000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001',
   'dev_applicant_cv.pdf', '/uploads/resumes/dev_applicant_cv.pdf',
   'applicant@talentscout.dev', '+201111111111'),

  ('f1000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000001',
   'nour_hassan_cv.pdf', '/uploads/resumes/nour_hassan_cv.pdf',
   'nour.hassan@example.com', '+201222222222'),

  ('f1000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000002',
   'ahmed_salem_cv.pdf', '/uploads/resumes/ahmed_salem_cv.pdf',
   'ahmed.salem@example.com', '+201333333333')
ON CONFLICT (id) DO NOTHING;

-- 11) screening_results
INSERT INTO screening_results (item_id, semantic_score, skills_score, experience_years, experience_score,
                               final_score, skills_json, ai_status, ai_summary)
VALUES
  ('f1000000-0000-0000-0000-000000000001', 0.920, 0.850, 4, 0.780, 0.875,
   '["React","TypeScript","CSS","Git","Jest"]'::jsonb, 'done',
   '{"strengths":["Strong React skills","Good TypeScript knowledge"],"weaknesses":["Limited backend experience"],"recommendation":"Shortlist"}'::jsonb),

  ('f1000000-0000-0000-0000-000000000002', 0.810, 0.780, 3, 0.650, 0.770,
   '["React","JavaScript","Node.js","MongoDB","Tailwind"]'::jsonb, 'done',
   '{"strengths":["Full stack capability","Fast learner"],"weaknesses":["TypeScript needs improvement"],"recommendation":"Consider"}'::jsonb),

  ('f1000000-0000-0000-0000-000000000003', 0.880, 0.900, 5, 0.850, 0.885,
   '["Node.js","Express","PostgreSQL","Docker","Redis"]'::jsonb, 'done',
   '{"strengths":["Excellent backend skills","Strong database knowledge"],"weaknesses":["No frontend experience"],"recommendation":"Shortlist"}'::jsonb)
ON CONFLICT (item_id) DO NOTHING;

-- 12) assessment_runs
INSERT INTO assessment_runs (id, submission_id, type, status, external_link, score, max_score, due_at, completed_at, notes)
VALUES
  ('ac000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000002',
   'technical', 'sent', 'https://codility.com/test/demo-frontend-001', NULL, NULL,
   NOW() + INTERVAL '5 days', NULL, 'React + TypeScript coding challenge'),

  ('ac000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000003',
   'coding_challenge', 'completed', 'https://hackerrank.com/test/demo-backend-001', 82.500, 100.000,
   NOW() - INTERVAL '2 days', NOW() - INTERVAL '1 day', 'Node.js API design challenge — scored well')
ON CONFLICT (id) DO NOTHING;

-- 13) interview_slots
INSERT INTO interview_slots (id, submission_id, format, status, scheduled_at, duration_minutes,
                             interviewer_name, interviewer_email, meeting_link, location, notes)
VALUES
  ('ab000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000003',
   'video_call', 'scheduled', NOW() + INTERVAL '3 days', 45,
   'Dev Recruiter', 'recruiter@talentscout.dev', 'https://meet.google.com/abc-defg-hij',
   NULL, 'First round technical interview — focus on system design'),

  ('ab000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001',
   'phone_call', 'completed', NOW() - INTERVAL '4 days', 30,
   'Dev Recruiter', 'recruiter@talentscout.dev', NULL,
   NULL, 'Quick intro call — candidate was very prepared')
ON CONFLICT (id) DO NOTHING;

-- 14) notification_logs
INSERT INTO notification_logs (id, submission_id, event_type, recipient_email, recipient_name, channel, status, payload, sent_at)
VALUES
  ('aa000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001',
   'application_received', 'applicant@talentscout.dev', 'Dev Applicant', 'email', 'sent',
   '{"jobTitle":"Senior Frontend Developer"}'::jsonb, NOW() - INTERVAL '7 days'),

  ('aa000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000002',
   'assessment_invited', 'nour.hassan@example.com', 'Nour Hassan', 'email', 'sent',
   '{"assessmentId":"ac000000-0000-0000-0000-000000000001","type":"technical"}'::jsonb, NOW() - INTERVAL '3 days'),

  ('aa000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000003',
   'assessment_completed', 'ahmed.salem@example.com', 'Ahmed Salem', 'email', 'sent',
   '{"assessmentId":"ac000000-0000-0000-0000-000000000002","score":82.5}'::jsonb, NOW() - INTERVAL '1 day'),

  ('aa000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000003',
   'interview_scheduled', 'ahmed.salem@example.com', 'Ahmed Salem', 'email', 'sent',
   '{"interviewId":"ab000000-0000-0000-0000-000000000001","format":"video_call"}'::jsonb, NOW() - INTERVAL '12 hours'),

  ('aa000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000005',
   'rejected', 'youssef.k@example.com', 'Youssef Khaled', 'email', 'sent',
   '{"jobTitle":"Senior Frontend Developer","reason":"Not enough experience"}'::jsonb, NOW() - INTERVAL '2 days')
ON CONFLICT (id) DO NOTHING;

-- login_rate_limits: no seed needed (operational data only)
-- ============================================================

-- ============================================================
-- Feedback tokens — shareable candidate feedback links
-- ============================================================

CREATE TABLE IF NOT EXISTS feedback_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES screening_run_items(id) ON DELETE CASCADE,
  job_title VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE INDEX IF NOT EXISTS idx_feedback_tokens_token ON feedback_tokens(token);
CREATE INDEX IF NOT EXISTS idx_feedback_tokens_item ON feedback_tokens(item_id);

-- ============================================================
-- Interview AI job ownership
-- Links AI engine job IDs (numeric, from the external Python service)
-- to the Talent Scout recruiter that created them.  This is the
-- authoritative source for per-recruiter isolation because the AI
-- engine itself has no multi-tenant concept.
-- ============================================================

CREATE TABLE IF NOT EXISTS interview_ai_job_owners (
  ai_job_id          INTEGER   PRIMARY KEY,
  recruiter_user_id  UUID      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_interview_ai_job_owners_recruiter
  ON interview_ai_job_owners(recruiter_user_id);

-- Pipeline integration: link job posts and submissions to the AI video interview engine.
ALTER TABLE job_posts
  ADD COLUMN IF NOT EXISTS ai_interview_job_id INTEGER
    REFERENCES interview_ai_job_owners(ai_job_id) ON DELETE SET NULL;

ALTER TABLE applicant_submissions
  ADD COLUMN IF NOT EXISTS ai_candidate_id INTEGER;

CREATE INDEX IF NOT EXISTS idx_job_posts_ai_interview
  ON job_posts(ai_interview_job_id) WHERE ai_interview_job_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_submissions_ai_candidate
  ON applicant_submissions(ai_candidate_id) WHERE ai_candidate_id IS NOT NULL;

-- Application-time profile fields reused by the AI video interview (no re-entry).
ALTER TABLE applicant_submissions
  ADD COLUMN IF NOT EXISTS gender VARCHAR(20),
  ADD COLUMN IF NOT EXISTS degree VARCHAR(255);
