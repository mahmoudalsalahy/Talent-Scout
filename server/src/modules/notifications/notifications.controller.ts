import { RequestHandler } from "express";
import type { JwtUserPayload } from "../../types/express";
import pool from "../../config/db";
import { toCamelRow, toCamelRows } from "../../utils/caseHelpers";
import { verifySubmissionOwnership } from "../../utils/ownership";
import { sendEmail } from "../../services/email.service";
import { buildNotificationEmail } from "../../services/notificationTemplates";

type LogNotificationParams = {
  submissionId?: string;
  eventType: string;
  recipientEmail: string;
  recipientName?: string;
  recipientId?: string;
  channel?: string;
  payload?: Record<string, unknown>;
};

/**
 * Records a notification event and — for email channel — attempts real delivery
 * via the email service. The DB row stores the true delivery outcome
 * (sent / skipped / failed) so the audit trail reflects reality instead of
 * always claiming "sent". Never throws: notification side-effects must not break
 * the parent request.
 */
export async function logNotification(params: LogNotificationParams) {
  const {
    submissionId,
    eventType,
    recipientEmail,
    recipientName,
    recipientId,
    channel = "email",
    payload,
  } = params;

  let status: "sent" | "skipped" | "failed" = "skipped";
  let failureReason: string | null = null;

  if (channel === "email") {
    try {
      const { subject, body } = buildNotificationEmail(eventType, {
        recipientName,
        payload,
      });
      const result = await sendEmail(recipientEmail, subject, body);
      if (result.delivered) {
        status = "sent";
      } else if ("error" in result && result.error) {
        status = "failed";
        failureReason = result.error;
      } else {
        status = "skipped";
        failureReason = "reason" in result ? result.reason : "email_disabled";
      }
    } catch (err: any) {
      status = "failed";
      failureReason = err?.message || "email_send_failed";
    }
  } else {
    // Non-email channels (sms/in_app) are recorded but not delivered here.
    status = "skipped";
    failureReason = `channel_not_delivered:${channel}`;
  }

  try {
    await pool.query(
      `INSERT INTO notification_logs
         (submission_id, event_type, recipient_email, recipient_name, recipient_id, channel, status, payload, failure_reason, sent_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        submissionId || null,
        eventType,
        recipientEmail,
        recipientName || null,
        recipientId || null,
        channel,
        status,
        payload ? JSON.stringify(payload) : null,
        failureReason,
        status === "sent" ? new Date() : null,
      ]
    );
  } catch (err) {
    console.error("logNotification error:", err);
  }
}

/**
 * Creates an in-app notification targeted at a specific user (recruiter/admin).
 * No email is sent — these surface only in the in-app bell. Never throws.
 */
export async function notifyUser(params: {
  recipientId: string;
  recipientEmail: string;
  recipientName?: string;
  eventType: string;
  submissionId?: string;
  payload?: Record<string, unknown>;
}) {
  try {
    await pool.query(
      `INSERT INTO notification_logs
         (submission_id, event_type, recipient_email, recipient_name, recipient_id, channel, status, payload)
       VALUES ($1, $2, $3, $4, $5, 'in_app', 'skipped', $6)`,
      [
        params.submissionId || null,
        params.eventType,
        params.recipientEmail,
        params.recipientName || null,
        params.recipientId,
        params.payload ? JSON.stringify(params.payload) : null,
      ]
    );
  } catch (err) {
    console.error("notifyUser error:", err);
  }
}

/**
 * Notifies the recruiter who owns a given job post (resolved through the
 * recruiters table). Used for candidate-driven events: new application,
 * screening finished, assessment submitted. No-op when the job or owner can't
 * be resolved. Never throws.
 */
export async function notifyJobRecruiter(
  jobPostId: string | null | undefined,
  params: { eventType: string; submissionId?: string; payload?: Record<string, unknown> }
) {
  if (!jobPostId) return;
  try {
    const owner = await pool.query(
      `SELECT u.id, u.email, u.full_name
         FROM job_posts jp
         INNER JOIN recruiters r ON r.id = jp.recruiter_id
         INNER JOIN users u ON u.id = r.user_id
        WHERE jp.id = $1`,
      [jobPostId]
    );
    const row = owner.rows[0];
    if (!row) return;
    await notifyUser({
      recipientId: row.id,
      recipientEmail: row.email,
      recipientName: row.full_name || undefined,
      eventType: params.eventType,
      submissionId: params.submissionId,
      payload: params.payload,
    });
  } catch (err) {
    console.error("notifyJobRecruiter error:", err);
  }
}

/**
 * Notifies the recruiter who owns the job behind a submission. Convenient when a
 * handler has the submission id but not the job id. Never throws.
 */
export async function notifyRecruiterBySubmission(
  submissionId: string | null | undefined,
  params: { eventType: string; payload?: Record<string, unknown> }
) {
  if (!submissionId) return;
  try {
    const owner = await pool.query(
      `SELECT u.id, u.email, u.full_name
         FROM applicant_submissions s
         INNER JOIN job_posts jp ON jp.id = s.job_post_id
         INNER JOIN recruiters r ON r.id = jp.recruiter_id
         INNER JOIN users u ON u.id = r.user_id
        WHERE s.id = $1`,
      [submissionId]
    );
    const row = owner.rows[0];
    if (!row) return;
    await notifyUser({
      recipientId: row.id,
      recipientEmail: row.email,
      recipientName: row.full_name || undefined,
      eventType: params.eventType,
      submissionId,
      payload: params.payload,
    });
  } catch (err) {
    console.error("notifyRecruiterBySubmission error:", err);
  }
}

/**
 * Notifies a recruiter/admin resolved directly by their user id (e.g. the owner
 * of an AI interview job). Never throws.
 */
export async function notifyUserById(
  userId: string | null | undefined,
  params: { eventType: string; submissionId?: string; payload?: Record<string, unknown> }
) {
  if (!userId) return;
  try {
    const res = await pool.query(`SELECT id, email, full_name FROM users WHERE id = $1`, [userId]);
    const row = res.rows[0];
    if (!row) return;
    await notifyUser({
      recipientId: row.id,
      recipientEmail: row.email,
      recipientName: row.full_name || undefined,
      eventType: params.eventType,
      submissionId: params.submissionId,
      payload: params.payload,
    });
  } catch (err) {
    console.error("notifyUserById error:", err);
  }
}

/**
 * Fans a notification out to every admin user (e.g. a new company onboarding
 * request). Never throws.
 */
export async function notifyAdmins(params: {
  eventType: string;
  payload?: Record<string, unknown>;
}) {
  try {
    const admins = await pool.query(
      `SELECT id, email, full_name FROM users WHERE role = 'admin'`
    );
    for (const admin of admins.rows) {
      await notifyUser({
        recipientId: admin.id,
        recipientEmail: admin.email,
        recipientName: admin.full_name || undefined,
        eventType: params.eventType,
        payload: params.payload,
      });
    }
  } catch (err) {
    console.error("notifyAdmins error:", err);
  }
}

export const sendNotification: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { submissionId, eventType, recipientEmail, recipientName, channel, payload } = req.body;

    if (!eventType || !recipientEmail) {
      return res.status(400).json({ message: "eventType and recipientEmail are required." });
    }

    if (submissionId && !(await verifySubmissionOwnership(submissionId, user.userId, user.role))) {
      return res.status(403).json({ message: "Access denied." });
    }

    const result = await pool.query(
      `INSERT INTO notification_logs
         (submission_id, event_type, recipient_email, recipient_name, channel, status, payload, sent_at)
       VALUES ($1, $2, $3, $4, $5, 'sent', $6, NOW())
       RETURNING *`,
      [
        submissionId || null,
        eventType,
        recipientEmail,
        recipientName || null,
        channel || "email",
        payload ? JSON.stringify(payload) : null,
      ]
    );

    return res.status(201).json(toCamelRow(result.rows[0]));
  } catch (err: any) {
    console.error("sendNotification error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

export const getNotificationsBySubmission: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const submissionId = req.params.submissionId as string;

    if (!(await verifySubmissionOwnership(submissionId, user.userId, user.role))) {
      return res.status(403).json({ message: "Access denied." });
    }

    const result = await pool.query(
      "SELECT * FROM notification_logs WHERE submission_id = $1 ORDER BY created_at DESC",
      [submissionId]
    );
    return res.json(toCamelRows(result.rows));
  } catch (err: any) {
    console.error("getNotificationsBySubmission error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

export const getMyNotifications: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const limit = Math.min(parseInt(req.query.limit as string) || 25, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const result = await pool.query(
      `SELECT
         n.*,
         s.status AS current_status,
         s.job_post_id,
         jp.title AS job_title
       FROM notification_logs n
       INNER JOIN applicant_submissions s
         ON s.id = n.submission_id
       LEFT JOIN job_posts jp
         ON jp.id = s.job_post_id
       WHERE s.user_id = $1
         AND n.channel = 'in_app'
       ORDER BY COALESCE(n.sent_at, n.created_at) DESC, n.created_at DESC
       LIMIT $2 OFFSET $3`,
      [user.userId, limit, offset]
    );

    const countResult = await pool.query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE n.read_at IS NULL)::int AS unread
       FROM notification_logs n
       INNER JOIN applicant_submissions s
         ON s.id = n.submission_id
       WHERE s.user_id = $1
         AND n.channel = 'in_app'`,
      [user.userId]
    );

    return res.json({
      notifications: toCamelRows(result.rows),
      total: countResult.rows[0]?.total || 0,
      unreadCount: countResult.rows[0]?.unread || 0,
      limit,
      offset,
    });
  } catch (err: any) {
    console.error("getMyNotifications error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

/**
 * Marks all of the logged-in applicant's notifications as read. Called when they
 * open the bell so the unread badge resets — same behaviour across all roles.
 */
export const markMyNotificationsRead: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const result = await pool.query(
      `UPDATE notification_logs n
          SET read_at = NOW()
         FROM applicant_submissions s
        WHERE s.id = n.submission_id
          AND s.user_id = $1
          AND n.channel = 'in_app'
          AND n.read_at IS NULL`,
      [user.userId]
    );
    return res.json({ updated: result.rowCount || 0 });
  } catch (err: any) {
    console.error("markMyNotificationsRead error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

/**
 * Notification inbox for recruiters and admins — everything targeted directly at
 * the logged-in user via recipient_id, enriched with job/submission context.
 */
export const getInboxNotifications: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const limit = Math.min(parseInt(req.query.limit as string) || 25, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const result = await pool.query(
      `SELECT
         n.*,
         s.status AS current_status,
         s.job_post_id,
         jp.title AS job_title
       FROM notification_logs n
       LEFT JOIN applicant_submissions s ON s.id = n.submission_id
       LEFT JOIN job_posts jp ON jp.id = s.job_post_id
       WHERE n.recipient_id = $1
         AND n.channel = 'in_app'
       ORDER BY n.created_at DESC
       LIMIT $2 OFFSET $3`,
      [user.userId, limit, offset]
    );

    const countResult = await pool.query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE read_at IS NULL)::int AS unread
       FROM notification_logs
       WHERE recipient_id = $1
         AND channel = 'in_app'`,
      [user.userId]
    );

    return res.json({
      notifications: toCamelRows(result.rows),
      total: countResult.rows[0]?.total || 0,
      unreadCount: countResult.rows[0]?.unread || 0,
      limit,
      offset,
    });
  } catch (err: any) {
    console.error("getInboxNotifications error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

/** Marks all of the logged-in recruiter/admin's notifications as read. */
export const markInboxRead: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const result = await pool.query(
      `UPDATE notification_logs
          SET read_at = NOW()
        WHERE recipient_id = $1
          AND channel = 'in_app'
          AND read_at IS NULL`,
      [user.userId]
    );
    return res.json({ updated: result.rowCount || 0 });
  } catch (err: any) {
    console.error("markInboxRead error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

/** Returns the unread in_app notification count for the logged-in applicant. */
export const getMyUnreadCount: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const result = await pool.query(
      `SELECT COUNT(*)::int AS unread
       FROM notification_logs n
       INNER JOIN applicant_submissions s ON s.id = n.submission_id
       WHERE s.user_id = $1
         AND n.channel = 'in_app'
         AND n.read_at IS NULL`,
      [user.userId]
    );
    return res.json({ unreadCount: result.rows[0]?.unread || 0 });
  } catch (err: any) {
    console.error("getMyUnreadCount error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

/** Returns the unread in_app notification count for the logged-in recruiter/admin. */
export const getInboxUnreadCount: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const result = await pool.query(
      `SELECT COUNT(*)::int AS unread
       FROM notification_logs
       WHERE recipient_id = $1
         AND channel = 'in_app'
         AND read_at IS NULL`,
      [user.userId]
    );
    return res.json({ unreadCount: result.rows[0]?.unread || 0 });
  } catch (err: any) {
    console.error("getInboxUnreadCount error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

/**
 * Marks a single in_app notification read for the logged-in applicant.
 * Ownership is verified by joining through applicant_submissions.
 * Returns { updated: 0 } when already read or not found — never 404.
 */
export const markMyNotificationRead: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const notificationId = req.params.id as string;
    const result = await pool.query(
      `UPDATE notification_logs n
          SET read_at = NOW()
         FROM applicant_submissions s
        WHERE s.id = n.submission_id
          AND s.user_id = $1
          AND n.id = $2
          AND n.channel = 'in_app'
          AND n.read_at IS NULL`,
      [user.userId, notificationId]
    );
    return res.json({ updated: result.rowCount || 0 });
  } catch (err: any) {
    console.error("markMyNotificationRead error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

/**
 * Marks a single in_app notification read for the logged-in recruiter/admin.
 * Ownership is verified via recipient_id.
 * Returns { updated: 0 } when already read or not found — never 404.
 */
export const markInboxNotificationRead: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const notificationId = req.params.id as string;
    const result = await pool.query(
      `UPDATE notification_logs
          SET read_at = NOW()
        WHERE id = $1
          AND recipient_id = $2
          AND channel = 'in_app'
          AND read_at IS NULL`,
      [notificationId, user.userId]
    );
    return res.json({ updated: result.rowCount || 0 });
  } catch (err: any) {
    console.error("markInboxNotificationRead error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

export const listNotifications: RequestHandler = async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
    const offset = parseInt(req.query.offset as string) || 0;

    const result = await pool.query(
      "SELECT * FROM notification_logs ORDER BY created_at DESC LIMIT $1 OFFSET $2",
      [limit, offset]
    );

    const countResult = await pool.query("SELECT COUNT(*)::int AS total FROM notification_logs");

    return res.json({
      notifications: toCamelRows(result.rows),
      total: countResult.rows[0].total,
      limit,
      offset,
    });
  } catch (err: any) {
    console.error("listNotifications error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};
