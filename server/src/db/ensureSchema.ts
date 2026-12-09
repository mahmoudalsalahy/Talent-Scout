import pool from "../config/db";

let ensureJobWorkflowSchemaPromise: Promise<void> | null = null;

/**
 * Idempotent runtime guard that adds the per-job hiring workflow columns
 * (automated assessment / interview toggles + setup JSONB payloads) when
 * the SQL migration has not yet been applied to this database.
 *
 * Safe to call repeatedly; only runs the ALTER once per process.
 */
export function ensureJobWorkflowSchema(): Promise<void> {
  if (!ensureJobWorkflowSchemaPromise) {
    ensureJobWorkflowSchemaPromise = (async () => {
      try {
        await pool.query(`
          ALTER TABLE job_posts
            ADD COLUMN IF NOT EXISTS automated_assessment BOOLEAN NOT NULL DEFAULT FALSE,
            ADD COLUMN IF NOT EXISTS automated_interview  BOOLEAN NOT NULL DEFAULT FALSE,
            ADD COLUMN IF NOT EXISTS assessment_task      JSONB,
            ADD COLUMN IF NOT EXISTS interview_questions  JSONB
        `);

        // AI video interview ↔ pipeline integration. The ownership table is the
        // FK target for job_posts.ai_interview_job_id, so create it first.
        await pool.query(`
          CREATE TABLE IF NOT EXISTS interview_ai_job_owners (
            ai_job_id          INTEGER     PRIMARY KEY,
            recruiter_user_id  UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);

        await pool.query(`
          ALTER TABLE job_posts
            ADD COLUMN IF NOT EXISTS ai_interview_job_id INTEGER
              REFERENCES interview_ai_job_owners(ai_job_id) ON DELETE SET NULL
        `);

        await pool.query(`
          ALTER TABLE applicant_submissions
            ADD COLUMN IF NOT EXISTS ai_candidate_id INTEGER,
            ADD COLUMN IF NOT EXISTS gender          VARCHAR(20),
            ADD COLUMN IF NOT EXISTS degree          VARCHAR(255),
            ADD COLUMN IF NOT EXISTS updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
        `);

        // Partial indexes for the AI video interview ↔ pipeline links (v21).
        await pool.query(`
          CREATE INDEX IF NOT EXISTS idx_job_posts_ai_interview
            ON job_posts(ai_interview_job_id) WHERE ai_interview_job_id IS NOT NULL
        `);
        await pool.query(`
          CREATE INDEX IF NOT EXISTS idx_submissions_ai_candidate
            ON applicant_submissions(ai_candidate_id) WHERE ai_candidate_id IS NOT NULL
        `);

        // Recruiter decision after AI screening (v19): accept / reject / review
        // plus free-text feedback recorded on the submission.
        await pool.query(`
          ALTER TABLE applicant_submissions
            ADD COLUMN IF NOT EXISTS hr_decision VARCHAR(20)
              CHECK (hr_decision IS NULL OR hr_decision IN ('accept', 'reject', 'review')),
            ADD COLUMN IF NOT EXISTS hr_feedback TEXT
        `);

        // Prevent duplicate active screening runs per job post (v18). Two
        // concurrent requests or deadline ticks cannot both queue a run.
        await pool.query(`
          CREATE UNIQUE INDEX IF NOT EXISTS uq_screening_runs_active_job
            ON screening_runs (job_post_id)
            WHERE status IN ('queued', 'processing')
        `);

        // applicant_submissions.updated_at is written by status-transition and
        // batch-status updates. Guarantee the auto-update trigger (and its
        // backing function) exist even when schema.sql has not been applied yet.
        await pool.query(`
          CREATE OR REPLACE FUNCTION set_updated_at_column()
          RETURNS TRIGGER AS $$
          BEGIN
            NEW.updated_at = NOW();
            RETURN NEW;
          END;
          $$ language 'plpgsql'
        `);
        await pool.query(
          `DROP TRIGGER IF EXISTS trg_applicant_submissions_set_updated_at ON applicant_submissions`
        );
        await pool.query(`
          CREATE TRIGGER trg_applicant_submissions_set_updated_at
          BEFORE UPDATE ON applicant_submissions
          FOR EACH ROW
          EXECUTE FUNCTION set_updated_at_column()
        `);

        // Profile assets (canonical applicant CV + avatar) and the per-application
        // resume snapshot. These live in schema.sql but are guarded here too so
        // CV upload / profile image / per-application CV keep working on a DB
        // where the full schema wasn't re-applied.
        await pool.query(`
          ALTER TABLE applicants
            ADD COLUMN IF NOT EXISTS profile_image_url    TEXT,
            ADD COLUMN IF NOT EXISTS resume_url           TEXT,
            ADD COLUMN IF NOT EXISTS resume_storage_path  TEXT,
            ADD COLUMN IF NOT EXISTS resume_original_name TEXT,
            ADD COLUMN IF NOT EXISTS resume_mime_type     TEXT,
            ADD COLUMN IF NOT EXISTS resume_size_bytes    INTEGER
        `);
        await pool.query(`
          ALTER TABLE applicant_submissions
            ADD COLUMN IF NOT EXISTS resume_storage_path  TEXT,
            ADD COLUMN IF NOT EXISTS resume_original_name TEXT,
            ADD COLUMN IF NOT EXISTS resume_mime_type     TEXT,
            ADD COLUMN IF NOT EXISTS resume_size_bytes    INTEGER
        `);

        // In-app notification inbox for recruiters and admins. The original
        // notification_logs table was an email audit keyed by submission+email;
        // these columns let us target a specific user (recipient_id) and track a
        // read/unread state (read_at) so the bell badge can reset on open.
        await pool.query(`
          ALTER TABLE notification_logs
            ADD COLUMN IF NOT EXISTS recipient_id UUID REFERENCES users(id) ON DELETE CASCADE,
            ADD COLUMN IF NOT EXISTS read_at      TIMESTAMPTZ
        `);
        await pool.query(`
          CREATE INDEX IF NOT EXISTS idx_notification_logs_recipient
            ON notification_logs (recipient_id, read_at)
        `);

        // Widen the event_type allow-list to cover recruiter/admin events.
        await pool.query(
          `ALTER TABLE notification_logs DROP CONSTRAINT IF EXISTS notification_logs_event_type_check`
        );
        await pool.query(`
          ALTER TABLE notification_logs ADD CONSTRAINT notification_logs_event_type_check
          CHECK (event_type IN (
            'application_received', 'status_changed', 'assessment_invited',
            'assessment_completed', 'interview_scheduled', 'interview_reminder',
            'offer_extended', 'offer_accepted', 'offer_declined', 'rejected',
            'new_application', 'candidate_screened', 'candidate_assessment_completed',
            'candidate_interview_completed', 'company_request_submitted'
          ))
        `);

        // Admins operate their own recruiter workspace (post jobs, manage their
        // candidates). Backfill a recruiter profile for every admin so the
        // recruiter-scoped queries resolve a row instead of 404-ing.
        await pool.query(`
          INSERT INTO recruiters (user_id, company_name)
          SELECT id, 'Administrator' FROM users WHERE role = 'admin'
          ON CONFLICT (user_id) DO NOTHING
        `);

        // Seed in-app notifications for historical submissions so recruiters see
        // their past candidates immediately without waiting for new activity.
        // Each INSERT is idempotent: the NOT EXISTS guard prevents duplicates on
        // repeated server restarts.

        // new_application — one per submission that has a recruiter-owned job.
        await pool.query(`
          INSERT INTO notification_logs
            (submission_id, event_type, recipient_email, recipient_name,
             recipient_id, channel, status, payload)
          SELECT
            s.id,
            'new_application',
            u.email,
            u.full_name,
            u.id,
            'in_app',
            'skipped',
            jsonb_build_object(
              'candidateName',
              TRIM(COALESCE(s.first_name,'') || ' ' || COALESCE(s.last_name,''))
            )
          FROM applicant_submissions s
          INNER JOIN job_posts jp ON jp.id = s.job_post_id
          INNER JOIN recruiters r  ON r.id  = jp.recruiter_id
          INNER JOIN users u       ON u.id  = r.user_id
          WHERE NOT EXISTS (
            SELECT 1 FROM notification_logs nl
             WHERE nl.submission_id = s.id
               AND nl.event_type    = 'new_application'
               AND nl.recipient_id  = u.id
          )
        `);

        // candidate_screened — submissions that advanced past Applied.
        await pool.query(`
          INSERT INTO notification_logs
            (submission_id, event_type, recipient_email, recipient_name,
             recipient_id, channel, status, payload)
          SELECT
            s.id,
            'candidate_screened',
            u.email,
            u.full_name,
            u.id,
            'in_app',
            'skipped',
            jsonb_build_object(
              'candidateName',
              TRIM(COALESCE(s.first_name,'') || ' ' || COALESCE(s.last_name,''))
            )
          FROM applicant_submissions s
          INNER JOIN job_posts jp ON jp.id = s.job_post_id
          INNER JOIN recruiters r  ON r.id  = jp.recruiter_id
          INNER JOIN users u       ON u.id  = r.user_id
          WHERE s.status <> 'Applied'
            AND NOT EXISTS (
              SELECT 1 FROM notification_logs nl
               WHERE nl.submission_id = s.id
                 AND nl.event_type    = 'candidate_screened'
                 AND nl.recipient_id  = u.id
            )
        `);

        // candidate_assessment_completed — submissions with a completed assessment.
        await pool.query(`
          INSERT INTO notification_logs
            (submission_id, event_type, recipient_email, recipient_name,
             recipient_id, channel, status, payload)
          SELECT DISTINCT ON (s.id, u.id)
            s.id,
            'candidate_assessment_completed',
            u.email,
            u.full_name,
            u.id,
            'in_app',
            'skipped',
            jsonb_build_object(
              'candidateName',
              TRIM(COALESCE(s.first_name,'') || ' ' || COALESCE(s.last_name,''))
            )
          FROM applicant_submissions s
          INNER JOIN assessment_runs ar ON ar.submission_id = s.id AND ar.status = 'completed'
          INNER JOIN job_posts jp ON jp.id = s.job_post_id
          INNER JOIN recruiters r  ON r.id  = jp.recruiter_id
          INNER JOIN users u       ON u.id  = r.user_id
          WHERE NOT EXISTS (
            SELECT 1 FROM notification_logs nl
             WHERE nl.submission_id = s.id
               AND nl.event_type    = 'candidate_assessment_completed'
               AND nl.recipient_id  = u.id
          )
        `);

        // v25: interview_availability table
        await pool.query(`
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
          )
        `);

        // v25: extend interview_slots with scheduler columns
        await pool.query(`
          ALTER TABLE interview_slots
            ADD COLUMN IF NOT EXISTS recruiter_id         UUID REFERENCES recruiters(id) ON DELETE CASCADE,
            ADD COLUMN IF NOT EXISTS timezone             TEXT NOT NULL DEFAULT 'UTC',
            ADD COLUMN IF NOT EXISTS availability_id      UUID REFERENCES interview_availability(id) ON DELETE SET NULL,
            ADD COLUMN IF NOT EXISTS booked_by            VARCHAR(20) NOT NULL DEFAULT 'recruiter'
                                      CHECK (booked_by IN ('recruiter','candidate')),
            ADD COLUMN IF NOT EXISTS reminder_24h_sent_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS reminder_1h_sent_at  TIMESTAMPTZ
        `);

        // v25: backfill recruiter_id for existing interview_slots rows
        await pool.query(`
          UPDATE interview_slots i
          SET recruiter_id = jp.recruiter_id
          FROM applicant_submissions s
          JOIN job_posts jp ON jp.id = s.job_post_id
          WHERE s.id = i.submission_id AND i.recruiter_id IS NULL
        `);

        // v25: enable btree_gist extension required for the exclusion constraint
        await pool.query(`CREATE EXTENSION IF NOT EXISTS btree_gist`);

        // v25: double-booking exclusion constraint (guarded — idempotent)
        await pool.query(`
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
          $$
        `);

        // v25: interview_booking_tokens table
        await pool.query(`
          CREATE TABLE IF NOT EXISTS interview_booking_tokens (
            token                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            submission_id           UUID NOT NULL REFERENCES applicant_submissions(id) ON DELETE CASCADE,
            created_by_recruiter_id UUID NOT NULL REFERENCES recruiters(id) ON DELETE CASCADE,
            expires_at              TIMESTAMPTZ NOT NULL,
            used_at                 TIMESTAMPTZ,
            created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);

        // v25: indexes for availability and booking tokens
        await pool.query(`
          CREATE INDEX IF NOT EXISTS idx_avail_recruiter ON interview_availability (recruiter_id)
        `);
        await pool.query(`
          CREATE INDEX IF NOT EXISTS idx_avail_job ON interview_availability (job_post_id)
        `);
        await pool.query(`
          CREATE INDEX IF NOT EXISTS idx_booking_tokens_submission ON interview_booking_tokens (submission_id)
        `);
        await pool.query(`
          CREATE INDEX IF NOT EXISTS idx_booking_tokens_recruiter ON interview_booking_tokens (created_by_recruiter_id)
        `);

      } catch (error) {
        // Reset so a later attempt can retry on transient failures.
        ensureJobWorkflowSchemaPromise = null;
        throw error;
      }
    })();
  }
  return ensureJobWorkflowSchemaPromise;
}
