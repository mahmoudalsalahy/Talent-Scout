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
