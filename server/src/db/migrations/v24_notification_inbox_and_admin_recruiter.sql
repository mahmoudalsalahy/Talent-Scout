-- v24: In-app notification inbox for recruiters/admins + admin recruiter workspace.
--
-- 1) notification_logs gains a direct user target (recipient_id) and a read
--    state (read_at) so recruiters and admins get an in-app bell whose unread
--    badge resets when opened. Applicant notifications keep resolving via
--    submission_id and leave recipient_id null.
-- 2) The event_type allow-list is widened with recruiter/admin event types.
-- 3) Every admin user is backfilled with a recruiter profile so they can post
--    jobs and manage their own candidates (own-workspace model).
--
-- Idempotent and safe to re-run. The same statements run at startup via
-- ensureSchema.ts for databases where migrations are not applied manually.

ALTER TABLE notification_logs
  ADD COLUMN IF NOT EXISTS recipient_id UUID REFERENCES users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS read_at      TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_notification_logs_recipient
  ON notification_logs (recipient_id, read_at);

ALTER TABLE notification_logs DROP CONSTRAINT IF EXISTS notification_logs_event_type_check;
ALTER TABLE notification_logs ADD CONSTRAINT notification_logs_event_type_check
  CHECK (event_type IN (
    'application_received', 'status_changed', 'assessment_invited',
    'assessment_completed', 'interview_scheduled', 'interview_reminder',
    'offer_extended', 'offer_accepted', 'offer_declined', 'rejected',
    'new_application', 'candidate_screened', 'candidate_assessment_completed',
    'candidate_interview_completed', 'company_request_submitted'
  ));

INSERT INTO recruiters (user_id, company_name)
SELECT id, 'Administrator' FROM users WHERE role = 'admin'
ON CONFLICT (user_id) DO NOTHING;
