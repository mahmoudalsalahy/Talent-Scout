-- Add storage path for applicants
ALTER TABLE applicants
  ADD COLUMN IF NOT EXISTS resume_storage_path TEXT;

-- Public applicant submissions (no account required)
CREATE TABLE IF NOT EXISTS applicant_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  email CITEXT NOT NULL,
  phone VARCHAR(50),
  github_url VARCHAR(255),
  title VARCHAR(100),
  location VARCHAR(255),
  linkedin_url TEXT,
  portfolio_url TEXT,
  resume_storage_path TEXT,
  resume_original_name TEXT,
  resume_mime_type TEXT,
  resume_size_bytes INTEGER CHECK (resume_size_bytes >= 0),
  status VARCHAR(20) DEFAULT 'new'
    CHECK (status IN ('new', 'reviewed', 'shortlisted', 'rejected')),
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_applicant_submissions_email ON applicant_submissions (email);
CREATE INDEX IF NOT EXISTS idx_applicant_submissions_status ON applicant_submissions (status);
CREATE INDEX IF NOT EXISTS idx_applicant_submissions_created_at ON applicant_submissions (created_at DESC);
