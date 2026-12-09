-- v5: admin role + approved companies + company requests

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users DROP CONSTRAINT IF EXISTS chk_users_role;
ALTER TABLE users ADD CONSTRAINT chk_users_role
  CHECK (role IN ('admin', 'recruiter', 'applicant'));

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

DROP TRIGGER IF EXISTS trg_company_requests_set_updated_at ON company_requests;
CREATE TRIGGER trg_company_requests_set_updated_at
BEFORE UPDATE ON company_requests
FOR EACH ROW
EXECUTE FUNCTION set_updated_at_column();

-- Seed data removed. Create companies and admin users via the API or a separate seed script.
