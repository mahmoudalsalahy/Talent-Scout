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
      'rejected'
    )),
  recipient_email CITEXT NOT NULL,
  recipient_name VARCHAR(255),
  channel VARCHAR(20) NOT NULL DEFAULT 'email'
    CHECK (channel IN ('email', 'sms', 'in_app')),
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  payload JSONB,
  failure_reason TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_logs_submission_id
  ON notification_logs (submission_id);

CREATE INDEX IF NOT EXISTS idx_notification_logs_event_type
  ON notification_logs (event_type);

CREATE INDEX IF NOT EXISTS idx_notification_logs_status
  ON notification_logs (status);

CREATE INDEX IF NOT EXISTS idx_notification_logs_created_at
  ON notification_logs (created_at DESC);
