import pool from "../config/db";
import { DEFAULT_SCREENING_WEIGHTS } from "../queues/constants";
import { dispatchScreeningJob } from "../services/aiBridge";
import { logNotification } from "../modules/notifications/notifications.controller";
import { formatInTz } from "../utils/timezone";

const DEADLINE_CHECK_INTERVAL_MS = 60 * 1000; // 1 minute
// Soft-deleted jobs are permanently purged after this retention window.
const SOFT_DELETE_RETENTION_WEEKS = 4;

let intervalId: NodeJS.Timeout | null = null;
let isRunning = false;

function mapExperienceLevelToRoleProfile(experienceLevel: string | null | undefined): string {
  switch ((experienceLevel || "").trim()) {
    case "Entry Level":
      return "fresh_grad";
    case "Junior":
      return "junior";
    case "Mid Level":
      return "mid";
    case "Senior":
      return "senior";
    case "Lead":
      return "lead";
    case "Manager":
      return "manager";
    default:
      return "custom";
  }
}

export function startDeadlineWorker() {
  if (intervalId) return;

  intervalId = setInterval(async () => {
    if (isRunning) return;
    isRunning = true;
    try {
      await processExpiredDeadlines();
      await purgeSoftDeletedJobs();
      await resetStuckScreeningRuns();
      await expireOverdueAssessments();
      await dispatchInterviewReminders();
    } catch (error) {
      console.error("Error in deadline worker:", error);
    } finally {
      isRunning = false;
    }
  }, DEADLINE_CHECK_INTERVAL_MS);

  console.log("Deadline worker started.");
}

export function stopDeadlineWorker() {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
}

async function processExpiredDeadlines() {
  const client = await pool.connect();

  // Collect runIds to dispatch after the transaction commits
  const pendingDispatches: Array<{ runId: string; jobId: string }> = [];

  try {
    await client.query("BEGIN");

    // Find jobs that have expired, are still 'active', and are in 'deadline' mode
    const expiredJobsResult = await client.query(`
      SELECT id, recruiter_id, title, description, requirements, responsibilities, skills, experience_level
      FROM job_posts
      WHERE status = 'active'
        AND pipeline_mode = 'deadline'
        AND application_deadline <= NOW()
        AND deleted_at IS NULL
      FOR UPDATE SKIP LOCKED
    `);

    const expiredJobs = expiredJobsResult.rows;

    for (const job of expiredJobs) {
      // 1. Update job status to 'closed'
      await client.query(`
        UPDATE job_posts
        SET status = 'closed', updated_at = NOW()
        WHERE id = $1
      `, [job.id]);

      // 2. Find recruiter user_id
      const recruiterResult = await client.query(`
        SELECT user_id FROM recruiters WHERE id = $1
      `, [job.recruiter_id]);
      const recruiterUserId = recruiterResult.rows[0]?.user_id;

      if (!recruiterUserId) continue;

      // 3. Find submissions for this job that have CVs but haven't been screened yet
      const submissionsResult = await client.query(`
        SELECT s.id, s.resume_original_name
        FROM applicant_submissions s
        WHERE s.job_post_id = $1
          AND s.resume_storage_path IS NOT NULL
          AND NOT EXISTS (
            SELECT 1
            FROM screening_run_items sri
            INNER JOIN screening_results sr ON sr.item_id = sri.id
            WHERE sri.stored_path = ('submission:' || s.id::text)
              AND sr.ai_status IN ('ok', 'done', 'failed', 'stub')
          )
      `, [job.id]);

      const submissions = submissionsResult.rows;

      if (submissions.length > 0) {
        const roleProfile = mapExperienceLevelToRoleProfile(job.experience_level);

        // Enqueue a screening run
        const runResult = await client.query(`
          INSERT INTO screening_runs (recruiter_user_id, job_post_id, job_title, job_description, role_profile, weights, status, progress, created_at, updated_at)
          VALUES ($1, $2, $3, $4, $5, $6, 'queued', 0, NOW(), NOW())
          RETURNING id
        `, [
          recruiterUserId,
          job.id,
          job.title,
          job.description,
          roleProfile,
          JSON.stringify(DEFAULT_SCREENING_WEIGHTS),
        ]);

        const runId = runResult.rows[0].id;

        for (const submission of submissions) {
          await client.query(`
            INSERT INTO screening_run_items (run_id, original_filename, stored_path, created_at)
            VALUES ($1, $2, $3, NOW())
          `, [runId, submission.resume_original_name || submission.id, `submission:${submission.id}`]);
        }

        // Collect for dispatch after commit — dispatching inside the transaction
        // would leave orphan BullMQ jobs if a later error triggers ROLLBACK.
        pendingDispatches.push({ runId, jobId: job.id });
      }
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  // Dispatch outside the transaction so a Redis failure cannot orphan DB rows
  for (const { runId, jobId } of pendingDispatches) {
    try {
      await dispatchScreeningJob({ runId });
    } catch (dispatchError) {
      console.error(`Failed to dispatch screening job for job post ${jobId}:`, dispatchError);
      await pool.query(
        `UPDATE screening_runs SET status = 'failed', error = 'Failed to enqueue' WHERE id = $1`,
        [runId]
      );
    }
  }
}

// Hard-delete job_posts that were soft-deleted more than SOFT_DELETE_RETENTION_WEEKS ago.
// Related rows in applicant_submissions and screening_runs have ON DELETE SET NULL so they
// are preserved — only their job_post_id foreign-key is nulled out.
async function purgeSoftDeletedJobs() {
  const result = await pool.query<{ id: string; title: string }>(`
    DELETE FROM job_posts
    WHERE deleted_at IS NOT NULL
      AND deleted_at < NOW() - ($1::integer * INTERVAL '1 week')
    RETURNING id, title
  `, [SOFT_DELETE_RETENTION_WEEKS]);

  if (result.rowCount && result.rowCount > 0) {
    console.log(
      `[deadline-worker] Purged ${result.rowCount} soft-deleted job(s) ` +
      `older than ${SOFT_DELETE_RETENTION_WEEKS} weeks:`,
      result.rows.map(r => `"${r.title}" (${r.id})`).join(", ")
    );
  }
}

// Reset screening_runs that have been stuck in 'processing' for over 10 minutes.
// This can happen when the Node process crashes mid-flight leaving rows in processing.
async function resetStuckScreeningRuns() {
  const result = await pool.query<{ id: string }>(
    `UPDATE screening_runs
     SET status = 'failed',
         error = 'Processing timeout: run was stuck in processing for over 10 minutes',
         finished_at = NOW()
     WHERE status = 'processing'
       AND started_at < NOW() - INTERVAL '10 minutes'
     RETURNING id`
  );
  if (result.rowCount && result.rowCount > 0) {
    console.log(
      `[deadline-worker] Reset ${result.rowCount} stuck screening run(s):`,
      result.rows.map(r => r.id).join(', ')
    );
  }
}

// Expire assessment_runs that passed their due_at deadline without being completed.
async function expireOverdueAssessments() {
  const result = await pool.query<{ id: string }>(
    `UPDATE assessment_runs
     SET status = 'expired', updated_at = NOW()
     WHERE status IN ('pending', 'sent', 'in_progress')
       AND due_at IS NOT NULL AND due_at < NOW()
     RETURNING id`
  );
  if (result.rowCount && result.rowCount > 0) {
    console.log(
      `[deadline-worker] Expired ${result.rowCount} overdue assessment run(s):`,
      result.rows.map(r => r.id).join(', ')
    );
  }
}

// Send 24h and 1h reminder notifications for upcoming interviews.
// Uses FOR UPDATE OF i SKIP LOCKED so multiple workers cannot double-send.
// Notifications are dispatched AFTER the transaction commits.
async function dispatchInterviewReminders(): Promise<void> {
  const client = await pool.connect();
  const toNotify: Array<{
    id: string;
    kind: "24h" | "1h";
    submissionId: string;
    email: string;
    firstName: string;
    lastName: string;
    title: string;
    scheduledAt: Date;
    timezone: string;
  }> = [];

  try {
    await client.query("BEGIN");

    // 24h window
    const due24 = await client.query(`
      SELECT i.id, i.scheduled_at, i.timezone, s.id AS submission_id,
             s.email, s.first_name, s.last_name, jp.title
      FROM interview_slots i
      JOIN applicant_submissions s ON s.id = i.submission_id
      JOIN job_posts jp            ON jp.id = s.job_post_id
      WHERE i.status IN ('scheduled','confirmed')
        AND i.scheduled_at > NOW()
        AND i.scheduled_at <= NOW() + INTERVAL '24 hours'
        AND i.reminder_24h_sent_at IS NULL
      FOR UPDATE OF i SKIP LOCKED
    `);
    for (const row of due24.rows) {
      await client.query(
        `UPDATE interview_slots SET reminder_24h_sent_at = NOW() WHERE id = $1`,
        [row.id]
      );
      toNotify.push({
        id: row.id,
        kind: "24h",
        submissionId: row.submission_id,
        email: row.email,
        firstName: row.first_name,
        lastName: row.last_name,
        title: row.title,
        scheduledAt: row.scheduled_at,
        timezone: row.timezone,
      });
    }

    // 1h window
    const due1h = await client.query(`
      SELECT i.id, i.scheduled_at, i.timezone, s.id AS submission_id,
             s.email, s.first_name, s.last_name, jp.title
      FROM interview_slots i
      JOIN applicant_submissions s ON s.id = i.submission_id
      JOIN job_posts jp            ON jp.id = s.job_post_id
      WHERE i.status IN ('scheduled','confirmed')
        AND i.scheduled_at > NOW()
        AND i.scheduled_at <= NOW() + INTERVAL '1 hour'
        AND i.reminder_1h_sent_at IS NULL
      FOR UPDATE OF i SKIP LOCKED
    `);
    for (const row of due1h.rows) {
      await client.query(
        `UPDATE interview_slots SET reminder_1h_sent_at = NOW() WHERE id = $1`,
        [row.id]
      );
      toNotify.push({
        id: row.id,
        kind: "1h",
        submissionId: row.submission_id,
        email: row.email,
        firstName: row.first_name,
        lastName: row.last_name,
        title: row.title,
        scheduledAt: row.scheduled_at,
        timezone: row.timezone,
      });
    }

    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }

  // Send after commit — never re-enters the transaction; logNotification never throws.
  for (const n of toNotify) {
    await logNotification({
      submissionId: n.submissionId,
      eventType: "interview_reminder",
      recipientEmail: n.email,
      recipientName: `${n.firstName} ${n.lastName}`.trim(),
      channel: "email",
      payload: {
        jobTitle: n.title,
        scheduledAt: formatInTz(n.scheduledAt, n.timezone, "en"),
      },
    });
  }

  if (toNotify.length > 0) {
    console.log(
      `[deadline-worker] Sent ${toNotify.length} interview reminder(s):`,
      toNotify.map((n) => `${n.id}(${n.kind})`).join(", ")
    );
  }
}
