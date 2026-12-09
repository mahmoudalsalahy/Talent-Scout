import { describe, it, expect } from "vitest";
import { buildNotificationEmail } from "./notificationTemplates";

describe("buildNotificationEmail", () => {
  it("greets by name when provided", () => {
    const { body } = buildNotificationEmail("application_received", {
      recipientName: "Sara",
    });
    expect(body.startsWith("Hi Sara,")).toBe(true);
  });

  it("falls back to a generic greeting without a name", () => {
    const { body } = buildNotificationEmail("application_received", {});
    expect(body.startsWith("Hello,")).toBe(true);
  });

  it("includes the job title when present in payload", () => {
    const { subject, body } = buildNotificationEmail("assessment_invited", {
      recipientName: "Sara",
      payload: { jobTitle: "Backend Engineer", dueAt: "2026-07-01" },
    });
    expect(subject).toContain("Backend Engineer");
    expect(body).toContain("Backend Engineer");
    expect(body).toContain("2026-07-01");
  });

  it("surfaces the new status for status_changed", () => {
    const { body } = buildNotificationEmail("status_changed", {
      payload: { newStatus: "Interview" },
    });
    expect(body).toContain("Interview");
  });

  it("produces a distinct subject per known event type", () => {
    const events = [
      "application_received",
      "status_changed",
      "assessment_invited",
      "assessment_completed",
      "interview_scheduled",
      "interview_reminder",
      "offer_extended",
      "offer_accepted",
      "offer_declined",
      "rejected",
    ];
    const subjects = events.map((e) => buildNotificationEmail(e).subject);
    // No empty subjects, and at least 8 distinct ones.
    expect(subjects.every((s) => s.trim().length > 0)).toBe(true);
    expect(new Set(subjects).size).toBeGreaterThanOrEqual(8);
  });

  it("falls back to a generic, non-empty message for unknown events", () => {
    const { subject, body } = buildNotificationEmail("totally_unknown_event", {
      recipientName: "Sara",
    });
    expect(subject.trim().length).toBeGreaterThan(0);
    expect(body).toContain("Talent Scout");
  });
});
