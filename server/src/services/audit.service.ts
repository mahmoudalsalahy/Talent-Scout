import pool from "../config/db";

/**
 * Event types that map to the notification_logs.event_type column.
 * Kept as a union type to stay aligned with @talentscout/shared enums.
 */
type AuditEventType =
  | "application_received"
  | "status_changed"
  | "assessment_invited"
  | "assessment_completed"
  | "interview_scheduled"
  | "interview_reminder"
  | "offer_extended"
  | "offer_accepted"
  | "offer_declined"
  | "rejected";

type AuditChannel = "email" | "sms" | "in_app";

interface AuditEventPayload {
  submissionId?: string;
  eventType: AuditEventType;
  recipientEmail: string;
  recipientName?: string;
  channel?: AuditChannel;
  payload?: Record<string, unknown>;
}

/**
 * Record an audit event in the notification_logs table.
 *
 * Every hiring workflow transition (status change, assessment invite,
 * interview schedule, offer action) should call this function to maintain
 * an immutable compliance trail (GDPR/PDPL requirement).
 */
export async function auditEvent(event: AuditEventPayload) {
  try {
    const result = await pool.query(
      `INSERT INTO notification_logs
         (submission_id, event_type, recipient_email, recipient_name, channel, status, payload, created_at)
       VALUES ($1, $2, $3, $4, $5, 'pending', $6, NOW())
       RETURNING id`,
      [
        event.submissionId || null,
        event.eventType,
        event.recipientEmail,
        event.recipientName || null,
        event.channel || "in_app",
        event.payload ? JSON.stringify(event.payload) : null,
      ]
    );
    return { stored: true, id: result.rows[0]?.id };
  } catch (error) {
    // Audit failures should not crash the main request — log and continue.
    console.error("auditEvent failed:", error);
    return { stored: false };
  }
}
