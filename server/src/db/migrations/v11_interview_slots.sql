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
