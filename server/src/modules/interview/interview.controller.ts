import { RequestHandler } from "express";
import pool from "../../config/db";
import { logNotification } from "../notifications/notifications.controller";
import { toCamelRow, toCamelRows } from "../../utils/caseHelpers";
import { generateOpenSlots, AvailabilityWindow } from "./scheduler.logic";
import { buildIcs } from "../../services/icsBuilder";
import { UserRole } from "@talentscout/shared";

const VALID_FORMATS = ["video_call", "phone_call", "in_person", "technical", "panel"] as const;
const VALID_STATUSES = ["scheduled", "confirmed", "completed", "cancelled", "no_show"] as const;

// Ownership join reused in every handler — returns 404 whether the slot doesn't
// exist or belongs to a different recruiter (no IDOR oracle).
const OWNERSHIP_JOIN = `
  INNER JOIN applicant_submissions s ON s.id = i.submission_id
  INNER JOIN job_posts jp ON jp.id = s.job_post_id
  INNER JOIN recruiters r ON r.id = jp.recruiter_id`;

// ---------------------------------------------------------------------------
// Helper: resolve recruiter row for the authenticated user
// ---------------------------------------------------------------------------
async function resolveRecruiterId(userId: string): Promise<string | null> {
  const res = await pool.query(
    `SELECT r.id FROM recruiters r WHERE r.user_id = $1`,
    [userId]
  );
  return res.rows[0]?.id ?? null;
}

// ---------------------------------------------------------------------------
// Existing handlers (unchanged in behaviour; createInterviewSlot extended)
// ---------------------------------------------------------------------------

export const createInterviewSlot: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const {
      submissionId,
      format,
      scheduledAt,
      durationMinutes,
      interviewerName,
      interviewerEmail,
      meetingLink,
      location,
      notes,
      timezone,
    } = req.body;

    if (!submissionId || !scheduledAt) {
      return res.status(400).json({ message: "submissionId and scheduledAt are required." });
    }

    const resolvedFormat: string = format || "video_call";
    if (!(VALID_FORMATS as readonly string[]).includes(resolvedFormat)) {
      return res.status(400).json({
        message: `format must be one of: ${VALID_FORMATS.join(", ")}.`,
      });
    }

    // Ownership-aware lookup: returns 404 whether submission is missing or
    // belongs to a different recruiter — no IDOR oracle (I-1 / createInterviewSlot).
    const sub = await pool.query(
      `SELECT s.id, s.email, s.first_name, s.last_name, s.status
       FROM applicant_submissions s
       INNER JOIN job_posts jp ON jp.id = s.job_post_id
       INNER JOIN recruiters r ON r.id = jp.recruiter_id
       WHERE s.id = $1 AND r.user_id = $2`,
      [submissionId, user.userId]
    );
    if (!sub.rows.length) {
      return res.status(404).json({ message: "Submission not found." });
    }

    // Resolve recruiter id for the slot so the exclusion constraint can apply.
    const recruiterIdForSlot = await resolveRecruiterId(user.userId);

    // Wrap INSERT + status UPDATE in a single transaction so a crash between
    // the two writes never leaves a slot without the matching status change (I-2).
    const client = await pool.connect();
    let slotRow: Record<string, unknown>;
    try {
      await client.query("BEGIN");

      const result = await client.query(
        `INSERT INTO interview_slots
           (submission_id, format, status, scheduled_at, duration_minutes,
            interviewer_name, interviewer_email, meeting_link, location, notes,
            recruiter_id, timezone, booked_by)
         VALUES ($1, $2, 'scheduled', $3, $4, $5, $6, $7, $8, $9, $10, $11, 'recruiter')
         RETURNING *`,
        [
          submissionId,
          resolvedFormat,
          scheduledAt,
          durationMinutes || 60,
          interviewerName || null,
          interviewerEmail || null,
          meetingLink || null,
          location || null,
          notes || null,
          recruiterIdForSlot || null,
          timezone || "UTC",
        ]
      );

      await client.query(
        `UPDATE applicant_submissions
         SET status = 'Interview'
         WHERE id = $1 AND status NOT IN ('Offer', 'Rejected')`,
        [submissionId]
      );

      await client.query("COMMIT");
      slotRow = result.rows[0];
    } catch (err: unknown) {
      await client.query("ROLLBACK");
      const pgErr = err as { code?: string };
      if (pgErr.code === "23P01") {
        return res.status(409).json({ message: "This time slot overlaps an existing interview." });
      }
      throw err;
    } finally {
      client.release();
    }

    const submission = sub.rows[0];
    await logNotification({
      submissionId,
      eventType: "interview_scheduled",
      recipientEmail: submission.email,
      recipientName: `${submission.first_name} ${submission.last_name}`.trim(),
      channel: "email",
      payload: {
        interviewId: slotRow.id,
        format: resolvedFormat,
        scheduledAt,
      },
    });

    return res.status(201).json(toCamelRow(slotRow));
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("createInterviewSlot error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

export const getInterviewsBySubmission: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const submissionId = req.params.submissionId as string;

    const result = await pool.query(
      `SELECT i.*
       FROM interview_slots i
       ${OWNERSHIP_JOIN}
       WHERE i.submission_id = $1 AND r.user_id = $2
       ORDER BY i.scheduled_at DESC`,
      [submissionId, user.userId]
    );
    return res.json(toCamelRows(result.rows));
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("getInterviewsBySubmission error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

export const getInterviewById: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { id } = req.params;

    // Ownership embedded in query — 404 whether slot is missing or not owned (I-1).
    const result = await pool.query(
      `SELECT i.*
       FROM interview_slots i
       ${OWNERSHIP_JOIN}
       WHERE i.id = $1 AND r.user_id = $2`,
      [id, user.userId]
    );
    if (!result.rows.length) {
      return res.status(404).json({ message: "Interview slot not found." });
    }

    return res.json(toCamelRow(result.rows[0]));
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("getInterviewById error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

export const updateInterviewStatus: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { id } = req.params;
    const { status, notes } = req.body;

    // Enum validation before touching the DB (I-3).
    if (!status || !(VALID_STATUSES as readonly string[]).includes(status)) {
      return res.status(400).json({
        message: `status must be one of: ${VALID_STATUSES.join(", ")}.`,
      });
    }

    // Ownership embedded in query — 404 whether slot is missing or not owned (I-1).
    const existing = await pool.query(
      `SELECT i.submission_id
       FROM interview_slots i
       ${OWNERSHIP_JOIN}
       WHERE i.id = $1 AND r.user_id = $2`,
      [id, user.userId]
    );
    if (!existing.rows.length) {
      return res.status(404).json({ message: "Interview slot not found." });
    }

    const setClauses: string[] = ["status = $2"];
    const values: unknown[] = [id, status];
    let idx = 3;

    if (notes !== undefined) {
      setClauses.push(`notes = $${idx++}`);
      values.push(notes);
    }

    const result = await pool.query(
      `UPDATE interview_slots SET ${setClauses.join(", ")} WHERE id = $1 RETURNING *`,
      values
    );

    if (!result.rows.length) {
      return res.status(404).json({ message: "Interview slot not found." });
    }

    const slot = result.rows[0];

    const sub = await pool.query(
      "SELECT id, email, first_name, last_name FROM applicant_submissions WHERE id = $1",
      [slot.submission_id]
    );
    if (sub.rows.length) {
      const submission = sub.rows[0];
      // Use interview_scheduled for confirmed (meaningful), status_changed for others (I-4).
      const eventType = status === "confirmed" ? "interview_scheduled" : "status_changed";
      await logNotification({
        submissionId: slot.submission_id,
        eventType,
        recipientEmail: submission.email,
        recipientName: `${submission.first_name} ${submission.last_name}`.trim(),
        channel: "email",
        payload: { interviewId: id, interviewStatus: status },
      });
    }

    return res.json(toCamelRow(slot));
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("updateInterviewStatus error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

export const deleteInterviewSlot: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { id } = req.params;

    // Ownership embedded in query — 404 whether slot is missing or not owned (I-1).
    const existing = await pool.query(
      `SELECT i.submission_id
       FROM interview_slots i
       ${OWNERSHIP_JOIN}
       WHERE i.id = $1 AND r.user_id = $2`,
      [id, user.userId]
    );
    if (!existing.rows.length) {
      return res.status(404).json({ message: "Interview slot not found." });
    }

    await pool.query("DELETE FROM interview_slots WHERE id = $1", [id]);
    return res.json({ success: true, message: "Interview slot deleted." });
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("deleteInterviewSlot error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

// ---------------------------------------------------------------------------
// Availability window handlers (Recruiter)
// ---------------------------------------------------------------------------

export const createAvailabilityWindow: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const {
      jobPostId,
      weekday,
      specificDate,
      startMinute,
      endMinute,
      slotMinutes,
      timezone,
      format,
      isActive,
    } = req.body;

    // Validate required numeric fields
    if (startMinute === undefined || startMinute === null || endMinute === undefined || endMinute === null) {
      return res.status(400).json({ message: "startMinute and endMinute are required." });
    }
    if (typeof startMinute !== "number" || startMinute < 0 || startMinute > 1439) {
      return res.status(400).json({ message: "startMinute must be an integer between 0 and 1439." });
    }
    if (typeof endMinute !== "number" || endMinute < 1 || endMinute > 1440) {
      return res.status(400).json({ message: "endMinute must be an integer between 1 and 1440." });
    }
    if (endMinute <= startMinute) {
      return res.status(400).json({ message: "endMinute must be greater than startMinute." });
    }

    // Exactly one of weekday / specificDate must be set
    const hasWeekday = weekday !== undefined && weekday !== null;
    const hasSpecificDate = specificDate !== undefined && specificDate !== null && specificDate !== "";
    if (hasWeekday === hasSpecificDate) {
      return res.status(400).json({ message: "Exactly one of weekday or specificDate must be provided." });
    }
    if (hasWeekday && (typeof weekday !== "number" || weekday < 0 || weekday > 6)) {
      return res.status(400).json({ message: "weekday must be an integer between 0 (Mon) and 6 (Sun)." });
    }

    const resolvedSlotMinutes = slotMinutes ?? 60;
    if (typeof resolvedSlotMinutes !== "number" || resolvedSlotMinutes < 15 || resolvedSlotMinutes > 240) {
      return res.status(400).json({ message: "slotMinutes must be between 15 and 240." });
    }

    const resolvedFormat: string = format || "video_call";
    if (!(VALID_FORMATS as readonly string[]).includes(resolvedFormat)) {
      return res.status(400).json({ message: `format must be one of: ${VALID_FORMATS.join(", ")}.` });
    }

    const recruiterId = await resolveRecruiterId(user.userId);
    if (!recruiterId) {
      return res.status(403).json({ message: "Recruiter profile not found." });
    }

    const result = await pool.query(
      `INSERT INTO interview_availability
         (recruiter_id, job_post_id, weekday, specific_date, start_minute, end_minute,
          slot_minutes, timezone, format, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        recruiterId,
        jobPostId || null,
        hasWeekday ? weekday : null,
        hasSpecificDate ? specificDate : null,
        startMinute,
        endMinute,
        resolvedSlotMinutes,
        timezone || "UTC",
        resolvedFormat,
        isActive !== undefined ? isActive : true,
      ]
    );

    console.log(`[interview-scheduler] createAvailabilityWindow: recruiter=${recruiterId}`);
    return res.status(201).json(toCamelRow(result.rows[0]));
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("createAvailabilityWindow error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

export const getAvailabilityWindows: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { jobPostId } = req.query;

    const recruiterId = await resolveRecruiterId(user.userId);
    if (!recruiterId) {
      return res.status(403).json({ message: "Recruiter profile not found." });
    }

    const params: unknown[] = [recruiterId];
    let whereExtra = "";
    if (jobPostId && typeof jobPostId === "string") {
      whereExtra = ` AND job_post_id = $2`;
      params.push(jobPostId);
    }

    const result = await pool.query(
      `SELECT * FROM interview_availability
       WHERE recruiter_id = $1${whereExtra}
       ORDER BY created_at DESC`,
      params
    );

    return res.json(toCamelRows(result.rows));
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("getAvailabilityWindows error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

export const updateAvailabilityWindow: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { id } = req.params;

    const recruiterId = await resolveRecruiterId(user.userId);
    if (!recruiterId) {
      return res.status(403).json({ message: "Recruiter profile not found." });
    }

    // Confirm ownership
    const existing = await pool.query(
      `SELECT id FROM interview_availability WHERE id = $1 AND recruiter_id = $2`,
      [id, recruiterId]
    );
    if (!existing.rows.length) {
      return res.status(404).json({ message: "Availability window not found." });
    }

    const allowedFields: Record<string, string> = {
      weekday: "weekday",
      specificDate: "specific_date",
      startMinute: "start_minute",
      endMinute: "end_minute",
      slotMinutes: "slot_minutes",
      timezone: "timezone",
      format: "format",
      isActive: "is_active",
    };

    const setClauses: string[] = ["updated_at = NOW()"];
    const values: unknown[] = [];
    let idx = 1;

    for (const [bodyKey, colName] of Object.entries(allowedFields)) {
      if (req.body[bodyKey] !== undefined) {
        setClauses.push(`${colName} = $${idx++}`);
        values.push(req.body[bodyKey]);
      }
    }

    if (setClauses.length === 1) {
      // Only updated_at — nothing to update
      return res.json(toCamelRow(existing.rows[0]));
    }

    values.push(id, recruiterId);
    const idxId = idx++;
    const idxRec = idx;

    const result = await pool.query(
      `UPDATE interview_availability
       SET ${setClauses.join(", ")}
       WHERE id = $${idxId} AND recruiter_id = $${idxRec}
       RETURNING *`,
      values
    );

    if (!result.rows.length) {
      return res.status(404).json({ message: "Availability window not found." });
    }

    return res.json(toCamelRow(result.rows[0]));
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("updateAvailabilityWindow error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

export const deleteAvailabilityWindow: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { id } = req.params;

    const recruiterId = await resolveRecruiterId(user.userId);
    if (!recruiterId) {
      return res.status(403).json({ message: "Recruiter profile not found." });
    }

    const result = await pool.query(
      `DELETE FROM interview_availability WHERE id = $1 AND recruiter_id = $2 RETURNING id`,
      [id, recruiterId]
    );

    if (!result.rows.length) {
      return res.status(404).json({ message: "Availability window not found." });
    }

    return res.json({ success: true, message: "Availability window deleted." });
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("deleteAvailabilityWindow error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

// ---------------------------------------------------------------------------
// Reschedule handler (Recruiter + Applicant)
// ---------------------------------------------------------------------------

export const rescheduleInterviewSlot: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { id } = req.params;
    const { scheduledAt, durationMinutes, timezone } = req.body;

    if (!scheduledAt) {
      return res.status(400).json({ message: "scheduledAt is required." });
    }

    const isRecruiter = user.role === UserRole.Recruiter || user.role === UserRole.Admin;

    // Role-based ownership check
    let existingRow: Record<string, unknown> | null = null;

    if (isRecruiter) {
      const result = await pool.query(
        `SELECT i.id, i.duration_minutes, i.timezone, i.submission_id
         FROM interview_slots i
         ${OWNERSHIP_JOIN}
         WHERE i.id = $1 AND r.user_id = $2`,
        [id, user.userId]
      );
      existingRow = result.rows[0] ?? null;
    } else {
      // Applicant ownership via user_id on submissions
      const result = await pool.query(
        `SELECT i.id, i.status, i.duration_minutes, i.timezone, i.submission_id, i.scheduled_at
         FROM interview_slots i
         INNER JOIN applicant_submissions s ON s.id = i.submission_id
         WHERE i.id = $1 AND s.user_id = $2`,
        [id, user.userId]
      );
      existingRow = result.rows[0] ?? null;

      if (existingRow) {
        // Applicant guard: must be active and more than 1h away
        if (!["scheduled", "confirmed"].includes(existingRow.status as string)) {
          return res.status(400).json({ message: "Interview cannot be rescheduled in its current status." });
        }
        const scheduledAtDb = existingRow.scheduled_at as Date;
        const oneHourFromNow = new Date(Date.now() + 60 * 60 * 1000);
        if (scheduledAtDb <= oneHourFromNow) {
          return res.status(400).json({ message: "Interview cannot be rescheduled less than 1 hour before its start time." });
        }
      }
    }

    if (!existingRow) {
      return res.status(404).json({ message: "Interview slot not found." });
    }

    const resolvedDuration = durationMinutes ?? existingRow.duration_minutes;
    const resolvedTimezone = timezone ?? existingRow.timezone ?? "UTC";

    const client = await pool.connect();
    let updatedRow: Record<string, unknown>;
    try {
      await client.query("BEGIN");

      const result = await client.query(
        `UPDATE interview_slots
         SET scheduled_at = $2,
             duration_minutes = $3,
             timezone = $4,
             reminder_24h_sent_at = NULL,
             reminder_1h_sent_at = NULL
         WHERE id = $1
         RETURNING *`,
        [id, scheduledAt, resolvedDuration, resolvedTimezone]
      );

      await client.query("COMMIT");
      updatedRow = result.rows[0];
    } catch (err: unknown) {
      await client.query("ROLLBACK");
      const pgErr = err as { code?: string };
      if (pgErr.code === "23P01") {
        return res.status(409).json({ message: "This time slot overlaps an existing interview." });
      }
      throw err;
    } finally {
      client.release();
    }

    // Fetch submission info for notification
    const subRes = await pool.query(
      `SELECT email, first_name, last_name FROM applicant_submissions WHERE id = $1`,
      [existingRow.submission_id]
    );
    if (subRes.rows.length) {
      const sub = subRes.rows[0];
      await logNotification({
        submissionId: existingRow.submission_id as string,
        eventType: "interview_scheduled",
        recipientEmail: sub.email,
        recipientName: `${sub.first_name} ${sub.last_name}`.trim(),
        channel: "email",
        payload: { interviewId: id, scheduledAt },
      });
    }

    console.log(`[interview-scheduler] rescheduleInterviewSlot: id=${id} scheduledAt=${scheduledAt}`);
    return res.json(toCamelRow(updatedRow));
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("rescheduleInterviewSlot error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

// ---------------------------------------------------------------------------
// Calendar handlers (Recruiter)
// ---------------------------------------------------------------------------

export const getCalendar: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { from, to } = req.query;

    if (!from || !to || typeof from !== "string" || typeof to !== "string") {
      return res.status(400).json({ message: "from and to query parameters are required (ISO date strings)." });
    }

    const fromDate = new Date(from);
    const toDate = new Date(to);
    if (isNaN(fromDate.getTime()) || isNaN(toDate.getTime())) {
      return res.status(400).json({ message: "from and to must be valid ISO date strings." });
    }

    const result = await pool.query(
      `SELECT i.*,
              s.first_name, s.last_name, s.email AS candidate_email,
              jp.title AS job_title
       FROM interview_slots i
       ${OWNERSHIP_JOIN}
       WHERE r.user_id = $1
         AND i.scheduled_at >= $2
         AND i.scheduled_at <= $3
       ORDER BY i.scheduled_at ASC`,
      [user.userId, fromDate.toISOString(), toDate.toISOString()]
    );

    return res.json(toCamelRows(result.rows));
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("getCalendar error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

export const getCalendarIcs: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { id } = req.params;

    const result = await pool.query(
      `SELECT i.*, s.first_name, s.last_name, jp.title AS job_title, jp.id AS job_post_id
       FROM interview_slots i
       ${OWNERSHIP_JOIN}
       WHERE i.id = $1 AND r.user_id = $2`,
      [id, user.userId]
    );

    if (!result.rows.length) {
      return res.status(404).json({ message: "Interview slot not found." });
    }

    const slot = result.rows[0];
    const candidateName = `${slot.first_name || ""} ${slot.last_name || ""}`.trim();

    const ics = buildIcs({
      uid: slot.id,
      summary: `Interview: ${candidateName} — ${slot.job_title || "Position"}`,
      description: slot.notes || undefined,
      location: slot.location || undefined,
      url: slot.meeting_link || undefined,
      startUtc: new Date(slot.scheduled_at),
      durationMinutes: slot.duration_minutes || 60,
    });

    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="interview.ics"`);
    return res.send(ics);
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("getCalendarIcs error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

// ---------------------------------------------------------------------------
// Booking token handlers
// ---------------------------------------------------------------------------

export const createBookingToken: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { submissionId, expiresInHours } = req.body;

    if (!submissionId) {
      return res.status(400).json({ message: "submissionId is required." });
    }

    // Verify recruiter owns this submission
    const subCheck = await pool.query(
      `SELECT s.id FROM applicant_submissions s
       INNER JOIN job_posts jp ON jp.id = s.job_post_id
       INNER JOIN recruiters r ON r.id = jp.recruiter_id
       WHERE s.id = $1 AND r.user_id = $2`,
      [submissionId, user.userId]
    );
    if (!subCheck.rows.length) {
      return res.status(404).json({ message: "Submission not found." });
    }

    const recruiterId = await resolveRecruiterId(user.userId);
    if (!recruiterId) {
      return res.status(403).json({ message: "Recruiter profile not found." });
    }

    const hours = typeof expiresInHours === "number" && expiresInHours > 0 ? expiresInHours : 72;
    const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);

    const result = await pool.query(
      `INSERT INTO interview_booking_tokens
         (submission_id, created_by_recruiter_id, expires_at)
       VALUES ($1, $2, $3)
       RETURNING token, expires_at`,
      [submissionId, recruiterId, expiresAt.toISOString()]
    );

    const row = result.rows[0];
    console.log(`[interview-scheduler] createBookingToken: submission=${submissionId} recruiter=${recruiterId}`);
    return res.status(201).json({ token: row.token, expiresAt: row.expires_at });
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("createBookingToken error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

export const resolveBookingToken: RequestHandler = async (req, res) => {
  try {
    const { token } = req.params;

    const tokenRes = await pool.query(
      `SELECT * FROM interview_booking_tokens WHERE token = $1`,
      [token]
    );

    if (!tokenRes.rows.length) {
      return res.status(404).json({ message: "Booking token not found." });
    }

    const tokenRow = tokenRes.rows[0];
    if (tokenRow.expires_at < new Date() || tokenRow.used_at !== null) {
      return res.status(410).json({ message: "Booking token has expired or has already been used." });
    }

    // Fetch submission summary
    const subRes = await pool.query(
      `SELECT s.id, s.first_name, s.last_name, s.email, s.status,
              jp.title AS job_title, jp.id AS job_post_id,
              r.id AS recruiter_id
       FROM applicant_submissions s
       INNER JOIN job_posts jp ON jp.id = s.job_post_id
       INNER JOIN recruiters r ON r.id = jp.recruiter_id
       WHERE s.id = $1`,
      [tokenRow.submission_id]
    );

    if (!subRes.rows.length) {
      return res.status(404).json({ message: "Submission not found." });
    }

    const sub = subRes.rows[0];

    // Fetch availability windows for the owning recruiter
    const availRes = await pool.query(
      `SELECT * FROM interview_availability
       WHERE recruiter_id = $1 AND is_active = TRUE
       ORDER BY created_at ASC`,
      [sub.recruiter_id]
    );

    // Fetch booked slots for the recruiter in the next 14 days
    const now = new Date();
    const horizon = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

    const bookedRes = await pool.query(
      `SELECT scheduled_at, duration_minutes
       FROM interview_slots
       WHERE recruiter_id = $1
         AND status IN ('scheduled','confirmed')
         AND scheduled_at >= $2
         AND scheduled_at <= $3`,
      [sub.recruiter_id, now.toISOString(), horizon.toISOString()]
    );

    const windows: AvailabilityWindow[] = availRes.rows.map((w) => ({
      id: w.id,
      weekday: w.weekday,
      specificDate: w.specific_date ? w.specific_date.toISOString().slice(0, 10) : null,
      startMinute: w.start_minute,
      endMinute: w.end_minute,
      slotMinutes: w.slot_minutes,
      timezone: w.timezone,
      format: w.format,
    }));

    const bookedSlots = bookedRes.rows.map((b) => ({
      scheduledAt: new Date(b.scheduled_at),
      durationMinutes: b.duration_minutes,
    }));

    const openSlots = generateOpenSlots(windows, bookedSlots, {
      fromUtc: now,
      toUtc: horizon,
      nowUtc: now,
    });

    return res.json({
      submission: {
        id: sub.id,
        firstName: sub.first_name,
        lastName: sub.last_name,
        email: sub.email,
        status: sub.status,
        jobTitle: sub.job_title,
        jobPostId: sub.job_post_id,
      },
      openSlots: openSlots.map((s) => ({
        startUtc: s.startUtc.toISOString(),
        endUtc: s.endUtc.toISOString(),
        format: s.format,
        availabilityId: s.availabilityId,
      })),
    });
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("resolveBookingToken error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

export const bookViaToken: RequestHandler = async (req, res) => {
  try {
    const { token } = req.params;
    const { startUtc: startUtcStr } = req.body;

    if (!startUtcStr) {
      return res.status(400).json({ message: "startUtc is required." });
    }

    const startUtc = new Date(startUtcStr);
    if (isNaN(startUtc.getTime())) {
      return res.status(400).json({ message: "startUtc must be a valid ISO date string." });
    }

    const client = await pool.connect();
    let slotRow: Record<string, unknown>;
    let submissionId: string;
    let recruiterIdForToken: string;

    try {
      await client.query("BEGIN");

      // Lock the token row
      const tokenRes = await client.query(
        `SELECT * FROM interview_booking_tokens WHERE token = $1 FOR UPDATE`,
        [token]
      );

      if (!tokenRes.rows.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({ message: "Booking token not found." });
      }

      const tokenRow = tokenRes.rows[0];
      if (tokenRow.expires_at < new Date() || tokenRow.used_at !== null) {
        await client.query("ROLLBACK");
        return res.status(410).json({ message: "Booking token has expired or has already been used." });
      }

      submissionId = tokenRow.submission_id;

      // Get recruiter_id from submission chain
      const subRes = await client.query(
        `SELECT jp.recruiter_id, s.email, s.first_name, s.last_name, jp.title AS job_title
         FROM applicant_submissions s
         INNER JOIN job_posts jp ON jp.id = s.job_post_id
         WHERE s.id = $1`,
        [submissionId]
      );

      if (!subRes.rows.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({ message: "Submission not found." });
      }

      recruiterIdForToken = subRes.rows[0].recruiter_id;
      const subData = subRes.rows[0];

      // Validate startUtc is an open slot by checking availability windows
      const availRes = await client.query(
        `SELECT * FROM interview_availability
         WHERE recruiter_id = $1 AND is_active = TRUE`,
        [recruiterIdForToken]
      );

      const now = new Date();
      if (startUtc <= now) {
        await client.query("ROLLBACK");
        return res.status(400).json({ message: "startUtc must be in the future." });
      }

      const bookedRes = await client.query(
        `SELECT scheduled_at, duration_minutes
         FROM interview_slots
         WHERE recruiter_id = $1
           AND status IN ('scheduled','confirmed')`,
        [recruiterIdForToken]
      );

      const windows: AvailabilityWindow[] = availRes.rows.map((w) => ({
        id: w.id,
        weekday: w.weekday,
        specificDate: w.specific_date ? new Date(w.specific_date).toISOString().slice(0, 10) : null,
        startMinute: w.start_minute,
        endMinute: w.end_minute,
        slotMinutes: w.slot_minutes,
        timezone: w.timezone,
        format: w.format,
      }));

      const bookedSlots = bookedRes.rows.map((b) => ({
        scheduledAt: new Date(b.scheduled_at),
        durationMinutes: b.duration_minutes,
      }));

      const horizon = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
      const openSlots = generateOpenSlots(windows, bookedSlots, {
        fromUtc: now,
        toUtc: horizon,
        nowUtc: now,
      });

      const isOpen = openSlots.some(
        (s) => Math.abs(s.startUtc.getTime() - startUtc.getTime()) < 60_000
      );

      if (!isOpen) {
        await client.query("ROLLBACK");
        return res.status(400).json({ message: "The requested time slot is not available." });
      }

      // Determine format and duration from the matched open slot (not from DB join).
      // This ensures consistency: the duration inserted matches what generateOpenSlots computed.
      const matchedSlot = openSlots.find(
        (s) => Math.abs(s.startUtc.getTime() - startUtc.getTime()) < 60_000
      );
      const resolvedFormat = matchedSlot?.format || "video_call";
      // Use the window's slotMinutes for the matched slot.
      const windowForSlot = windows.find((w) => w.id === matchedSlot?.availabilityId);
      const slotDuration = windowForSlot?.slotMinutes || 60;

      // Insert the interview slot
      const insertRes = await client.query(
        `INSERT INTO interview_slots
           (submission_id, format, status, scheduled_at, duration_minutes,
            recruiter_id, timezone, booked_by,
            availability_id)
         VALUES ($1, $2, 'scheduled', $3, $4, $5, 'UTC', 'candidate', $6)
         RETURNING *`,
        [
          submissionId,
          resolvedFormat,
          startUtc.toISOString(),
          slotDuration,
          recruiterIdForToken,
          matchedSlot?.availabilityId || null,
        ]
      );

      slotRow = insertRes.rows[0];

      // Update submission status
      await client.query(
        `UPDATE applicant_submissions
         SET status = 'Interview'
         WHERE id = $1 AND status NOT IN ('Offer','Rejected')`,
        [submissionId]
      );

      // Mark token as used
      await client.query(
        `UPDATE interview_booking_tokens SET used_at = NOW() WHERE token = $1`,
        [token]
      );

      await client.query("COMMIT");

      // Send notification after commit
      await logNotification({
        submissionId,
        eventType: "interview_scheduled",
        recipientEmail: subData.email,
        recipientName: `${subData.first_name} ${subData.last_name}`.trim(),
        channel: "email",
        payload: {
          interviewId: slotRow.id,
          format: resolvedFormat,
          scheduledAt: startUtc.toISOString(),
          jobTitle: subData.job_title,
        },
      });
    } catch (err: unknown) {
      await client.query("ROLLBACK");
      const pgErr = err as { code?: string };
      if (pgErr.code === "23P01") {
        return res.status(409).json({ message: "This time slot overlaps an existing interview." });
      }
      throw err;
    } finally {
      client.release();
    }

    console.log(`[interview-scheduler] bookViaToken: submission=${submissionId} token=${token}`);
    return res.status(201).json(toCamelRow(slotRow));
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("bookViaToken error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

// ---------------------------------------------------------------------------
// Applicant self-service handlers
// ---------------------------------------------------------------------------

export const getOpenSlotsAuthenticated: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { submissionId, days } = req.query;

    if (!submissionId || typeof submissionId !== "string") {
      return res.status(400).json({ message: "submissionId query parameter is required." });
    }

    // Ownership: applicant owns the submission via user_id
    const subRes = await pool.query(
      `SELECT s.id, jp.recruiter_id
       FROM applicant_submissions s
       INNER JOIN job_posts jp ON jp.id = s.job_post_id
       WHERE s.id = $1 AND s.user_id = $2`,
      [submissionId, user.userId]
    );

    if (!subRes.rows.length) {
      return res.status(404).json({ message: "Submission not found." });
    }

    const recruiterId: string = subRes.rows[0].recruiter_id;

    // Clamp horizon: default 14, max 60
    let horizonDays = typeof days === "string" ? parseInt(days, 10) : 14;
    if (isNaN(horizonDays) || horizonDays < 1) horizonDays = 14;
    if (horizonDays > 60) horizonDays = 60;

    const now = new Date();
    const horizon = new Date(now.getTime() + horizonDays * 24 * 60 * 60 * 1000);

    const availRes = await pool.query(
      `SELECT * FROM interview_availability
       WHERE recruiter_id = $1 AND is_active = TRUE
       ORDER BY created_at ASC`,
      [recruiterId]
    );

    const bookedRes = await pool.query(
      `SELECT scheduled_at, duration_minutes
       FROM interview_slots
       WHERE recruiter_id = $1
         AND status IN ('scheduled','confirmed')
         AND scheduled_at >= $2
         AND scheduled_at <= $3`,
      [recruiterId, now.toISOString(), horizon.toISOString()]
    );

    const windows: AvailabilityWindow[] = availRes.rows.map((w) => ({
      id: w.id,
      weekday: w.weekday,
      specificDate: w.specific_date ? new Date(w.specific_date).toISOString().slice(0, 10) : null,
      startMinute: w.start_minute,
      endMinute: w.end_minute,
      slotMinutes: w.slot_minutes,
      timezone: w.timezone,
      format: w.format,
    }));

    const bookedSlots = bookedRes.rows.map((b) => ({
      scheduledAt: new Date(b.scheduled_at),
      durationMinutes: b.duration_minutes,
    }));

    const openSlots = generateOpenSlots(windows, bookedSlots, {
      fromUtc: now,
      toUtc: horizon,
      nowUtc: now,
    });

    return res.json(
      openSlots.map((s) => ({
        startUtc: s.startUtc.toISOString(),
        endUtc: s.endUtc.toISOString(),
        format: s.format,
        availabilityId: s.availabilityId,
      }))
    );
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("getOpenSlotsAuthenticated error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

export const bookAuthenticated: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { submissionId, startUtc: startUtcStr, format } = req.body;

    if (!submissionId || !startUtcStr) {
      return res.status(400).json({ message: "submissionId and startUtc are required." });
    }

    const startUtc = new Date(startUtcStr);
    if (isNaN(startUtc.getTime())) {
      return res.status(400).json({ message: "startUtc must be a valid ISO date string." });
    }

    // Ownership: applicant owns the submission
    const subOwnerRes = await pool.query(
      `SELECT s.id, s.email, s.first_name, s.last_name,
              jp.recruiter_id, jp.title AS job_title
       FROM applicant_submissions s
       INNER JOIN job_posts jp ON jp.id = s.job_post_id
       WHERE s.id = $1 AND s.user_id = $2`,
      [submissionId, user.userId]
    );

    if (!subOwnerRes.rows.length) {
      return res.status(404).json({ message: "Submission not found." });
    }

    const subData = subOwnerRes.rows[0];
    const recruiterId: string = subData.recruiter_id;

    const now = new Date();
    if (startUtc <= now) {
      return res.status(400).json({ message: "startUtc must be in the future." });
    }

    const availRes = await pool.query(
      `SELECT * FROM interview_availability
       WHERE recruiter_id = $1 AND is_active = TRUE`,
      [recruiterId]
    );

    const bookedRes = await pool.query(
      `SELECT scheduled_at, duration_minutes
       FROM interview_slots
       WHERE recruiter_id = $1
         AND status IN ('scheduled','confirmed')`,
      [recruiterId]
    );

    const windows: AvailabilityWindow[] = availRes.rows.map((w) => ({
      id: w.id,
      weekday: w.weekday,
      specificDate: w.specific_date ? new Date(w.specific_date).toISOString().slice(0, 10) : null,
      startMinute: w.start_minute,
      endMinute: w.end_minute,
      slotMinutes: w.slot_minutes,
      timezone: w.timezone,
      format: w.format,
    }));

    // Guard: must check for zero windows BEFORE calling generateOpenSlots (ISSUE-046)
    if (windows.length === 0) {
      return res.status(400).json({ message: "No availability windows have been configured for this recruiter." });
    }

    const bookedSlots = bookedRes.rows.map((b) => ({
      scheduledAt: new Date(b.scheduled_at),
      durationMinutes: b.duration_minutes,
    }));

    const horizon = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
    const openSlots = generateOpenSlots(windows, bookedSlots, {
      fromUtc: now,
      toUtc: horizon,
      nowUtc: now,
    });

    const matchedSlot = openSlots.find(
      (s) => Math.abs(s.startUtc.getTime() - startUtc.getTime()) < 60_000
    );

    if (!matchedSlot) {
      return res.status(400).json({ message: "The requested time slot is not available." });
    }

    const resolvedFormat = format || matchedSlot?.format || "video_call";
    if (!(VALID_FORMATS as readonly string[]).includes(resolvedFormat)) {
      return res.status(400).json({ message: `format must be one of: ${VALID_FORMATS.join(", ")}.` });
    }

    const slotDuration = matchedSlot
      ? (matchedSlot.endUtc.getTime() - matchedSlot.startUtc.getTime()) / 60_000
      : 60;

    const client = await pool.connect();
    let slotRow: Record<string, unknown>;
    try {
      await client.query("BEGIN");

      const insertRes = await client.query(
        `INSERT INTO interview_slots
           (submission_id, format, status, scheduled_at, duration_minutes,
            recruiter_id, timezone, booked_by, availability_id)
         VALUES ($1, $2, 'scheduled', $3, $4, $5, 'UTC', 'candidate', $6)
         RETURNING *`,
        [
          submissionId,
          resolvedFormat,
          startUtc.toISOString(),
          slotDuration,
          recruiterId,
          matchedSlot?.availabilityId || null,
        ]
      );

      slotRow = insertRes.rows[0];

      await client.query(
        `UPDATE applicant_submissions
         SET status = 'Interview'
         WHERE id = $1 AND status NOT IN ('Offer','Rejected')`,
        [submissionId]
      );

      await client.query("COMMIT");
    } catch (err: unknown) {
      await client.query("ROLLBACK");
      const pgErr = err as { code?: string };
      if (pgErr.code === "23P01") {
        return res.status(409).json({ message: "This time slot overlaps an existing interview." });
      }
      throw err;
    } finally {
      client.release();
    }

    await logNotification({
      submissionId,
      eventType: "interview_scheduled",
      recipientEmail: subData.email,
      recipientName: `${subData.first_name} ${subData.last_name}`.trim(),
      channel: "email",
      payload: {
        interviewId: slotRow.id,
        format: resolvedFormat,
        scheduledAt: startUtc.toISOString(),
        jobTitle: subData.job_title,
      },
    });

    console.log(`[interview-scheduler] bookAuthenticated: submission=${submissionId} applicant=${user.userId}`);
    return res.status(201).json(toCamelRow(slotRow));
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("bookAuthenticated error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

export const cancelMyBooking: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { id } = req.params;

    // Ownership: applicant owns the submission (user_id)
    const existing = await pool.query(
      `SELECT i.id, i.status, i.scheduled_at, i.submission_id,
              s.email, s.first_name, s.last_name
       FROM interview_slots i
       INNER JOIN applicant_submissions s ON s.id = i.submission_id
       WHERE i.id = $1 AND s.user_id = $2`,
      [id, user.userId]
    );

    if (!existing.rows.length) {
      return res.status(404).json({ message: "Interview slot not found." });
    }

    const slot = existing.rows[0];

    // Guard: must be active and more than 1h away
    if (!["scheduled", "confirmed"].includes(slot.status)) {
      return res.status(400).json({ message: "Interview cannot be cancelled in its current status." });
    }

    const scheduledAt = new Date(slot.scheduled_at);
    const oneHourFromNow = new Date(Date.now() + 60 * 60 * 1000);
    if (scheduledAt <= oneHourFromNow) {
      return res.status(400).json({
        message: "Interview cannot be cancelled less than 1 hour before its start time.",
      });
    }

    await pool.query(
      `UPDATE interview_slots SET status = 'cancelled' WHERE id = $1`,
      [id]
    );

    await logNotification({
      submissionId: slot.submission_id,
      eventType: "status_changed",
      recipientEmail: slot.email,
      recipientName: `${slot.first_name} ${slot.last_name}`.trim(),
      channel: "email",
      payload: { interviewId: id, newStatus: "cancelled" },
    });

    console.log(`[interview-scheduler] cancelMyBooking: id=${id} applicant=${user.userId}`);
    return res.json({ success: true, message: "Interview booking cancelled." });
  } catch (err: unknown) {
    const e = err as { message?: string };
    console.error("cancelMyBooking error:", err);
    return res.status(500).json({ message: e.message || "Internal server error." });
  }
};

