-- v25: Interview Scheduler
-- Adds availability windows, booking tokens, extends interview_slots with
-- recruiter ownership + double-booking exclusion + reminder tracking.
-- Idempotent: all statements use IF NOT EXISTS / DO $$ guards.

-- ============================================================
-- 1. interview_availability
-- ============================================================
CREATE TABLE IF NOT EXISTS interview_availability (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recruiter_id  UUID NOT NULL REFERENCES recruiters(id) ON DELETE CASCADE,
  job_post_id   UUID REFERENCES job_posts(id) ON DELETE CASCADE,
  weekday       SMALLINT CHECK (weekday BETWEEN 0 AND 6),
  specific_date DATE,
  start_minute  SMALLINT NOT NULL CHECK (start_minute BETWEEN 0 AND 1439),
  end_minute    SMALLINT NOT NULL CHECK (end_minute   BETWEEN 1 AND 1440),
  slot_minutes  SMALLINT NOT NULL DEFAULT 60 CHECK (slot_minutes BETWEEN 15 AND 240),
  timezone      TEXT NOT NULL DEFAULT 'UTC',
  format        VARCHAR(20) NOT NULL DEFAULT 'video_call'
                  CHECK (format IN ('video_call','phone_call','in_person','technical','panel')),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_avail_range CHECK (end_minute > start_minute),
  CONSTRAINT chk_avail_kind  CHECK ((weekday IS NOT NULL) <> (specific_date IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_avail_recruiter ON interview_availability (recruiter_id);
CREATE INDEX IF NOT EXISTS idx_avail_job       ON interview_availability (job_post_id);

-- ============================================================
-- 2. Extend interview_slots
-- ============================================================
ALTER TABLE interview_slots
  ADD COLUMN IF NOT EXISTS recruiter_id         UUID REFERENCES recruiters(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS timezone             TEXT NOT NULL DEFAULT 'UTC',
  ADD COLUMN IF NOT EXISTS availability_id      UUID REFERENCES interview_availability(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS booked_by            VARCHAR(20) NOT NULL DEFAULT 'recruiter'
                            CHECK (booked_by IN ('recruiter','candidate')),
  ADD COLUMN IF NOT EXISTS reminder_24h_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reminder_1h_sent_at  TIMESTAMPTZ;

-- Backfill recruiter_id for existing slots that have a submission chain
UPDATE interview_slots i
SET recruiter_id = jp.recruiter_id
FROM applicant_submissions s
JOIN job_posts jp ON jp.id = s.job_post_id
WHERE s.id = i.submission_id AND i.recruiter_id IS NULL;

-- ============================================================
-- 3. Double-booking exclusion constraint (btree_gist required)
-- ============================================================
CREATE EXTENSION IF NOT EXISTS btree_gist;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'no_overlap_per_recruiter'
      AND conrelid = 'interview_slots'::regclass
  ) THEN
    ALTER TABLE interview_slots
      ADD CONSTRAINT no_overlap_per_recruiter
      EXCLUDE USING gist (
        recruiter_id WITH =,
        tstzrange(scheduled_at, scheduled_at + make_interval(mins => duration_minutes)) WITH &&
      ) WHERE (status IN ('scheduled','confirmed') AND recruiter_id IS NOT NULL);
  END IF;
END
$$;

-- ============================================================
-- 4. interview_booking_tokens
-- ============================================================
CREATE TABLE IF NOT EXISTS interview_booking_tokens (
  token                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id           UUID NOT NULL REFERENCES applicant_submissions(id) ON DELETE CASCADE,
  created_by_recruiter_id UUID NOT NULL REFERENCES recruiters(id) ON DELETE CASCADE,
  expires_at              TIMESTAMPTZ NOT NULL,
  used_at                 TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_booking_tokens_submission ON interview_booking_tokens (submission_id);
CREATE INDEX IF NOT EXISTS idx_booking_tokens_recruiter  ON interview_booking_tokens (created_by_recruiter_id);
