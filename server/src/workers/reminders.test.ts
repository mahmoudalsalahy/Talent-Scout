/**
 * Tier 4 — Worker reminder-decision tests.
 *
 * These tests do NOT import the real dispatchInterviewReminders (which requires
 * a database connection). Instead they validate the reminder-scheduling logic
 * directly through reminderDue() from scheduler.logic.ts.
 *
 * Invariant documented here (not tested in code):
 *   The worker query in dispatchInterviewReminders filters
 *   "WHERE i.status IN ('scheduled','confirmed')", which means cancelled slots
 *   are never fetched and therefore never sent reminders. This is enforced at
 *   the SQL layer, not in reminderDue(), so no unit test is needed for it.
 */

import { describe, it, expect } from "vitest";
import { reminderDue } from "../modules/interview/scheduler.logic";

const noSent = { sent24h: null, sent1h: null };
const sentBoth = { sent24h: new Date(), sent1h: new Date() };

describe("Worker reminder decision logic (via reminderDue)", () => {
  it('slot 23h out gets "24h" reminder', () => {
    const now = new Date("2026-07-01T12:00:00Z");
    const slot = new Date(now.getTime() + 23 * 60 * 60 * 1000);
    expect(reminderDue(slot, now, noSent)).toBe("24h");
  });

  it('slot 50min out gets "1h" reminder', () => {
    const now = new Date("2026-07-01T12:00:00Z");
    const slot = new Date(now.getTime() + 50 * 60 * 1000);
    expect(reminderDue(slot, now, noSent)).toBe("1h");
  });

  it("past slot (diffMs <= 0) returns null — worker would never log a notification", () => {
    const now = new Date("2026-07-01T12:00:00Z");
    const pastSlot = new Date(now.getTime() - 1 * 60 * 60 * 1000);
    expect(reminderDue(pastSlot, now, noSent)).toBeNull();
  });

  it("slot exactly 24h out returns \"24h\" (boundary: diffMs === h24Ms)", () => {
    const now = new Date("2026-07-01T12:00:00Z");
    const slot = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    expect(reminderDue(slot, now, noSent)).toBe("24h");
  });

  it('slot exactly 1h out returns "1h" (boundary: diffMs === h1Ms)', () => {
    const now = new Date("2026-07-01T12:00:00Z");
    const slot = new Date(now.getTime() + 60 * 60 * 1000);
    expect(reminderDue(slot, now, noSent)).toBe("1h");
  });

  it("slot with both reminders already sent returns null — worker will skip it", () => {
    const now = new Date("2026-07-01T12:00:00Z");
    const slot = new Date(now.getTime() + 30 * 60 * 1000);
    expect(reminderDue(slot, now, sentBoth)).toBeNull();
  });

  it("slot 23h out with sent24h already set returns null (no duplicate 24h reminder)", () => {
    const now = new Date("2026-07-01T12:00:00Z");
    const slot = new Date(now.getTime() + 23 * 60 * 60 * 1000);
    expect(reminderDue(slot, now, { sent24h: new Date(), sent1h: null })).toBeNull();
  });

  it("slot 25h out (outside both windows) returns null", () => {
    const now = new Date("2026-07-01T12:00:00Z");
    const slot = new Date(now.getTime() + 25 * 60 * 60 * 1000);
    expect(reminderDue(slot, now, noSent)).toBeNull();
  });

  it("1h window takes precedence: 45min out with no reminders sent returns \"1h\" not \"24h\"", () => {
    const now = new Date("2026-07-01T12:00:00Z");
    const slot = new Date(now.getTime() + 45 * 60 * 1000);
    // Both 24h and 1h conditions are satisfied, but 1h is evaluated first.
    expect(reminderDue(slot, now, noSent)).toBe("1h");
  });

  it("slot exactly at NOW (diffMs === 0) returns null", () => {
    const now = new Date("2026-07-01T12:00:00Z");
    expect(reminderDue(now, now, noSent)).toBeNull();
  });

  /*
   * Invariant: Worker skips cancelled slots via SQL WHERE clause.
   *
   * The SQL query in dispatchInterviewReminders contains:
   *   WHERE i.status IN ('scheduled','confirmed')
   *
   * This ensures that slots in 'cancelled' or any other status are never
   * fetched, so reminderDue() is never called for them. The guard is at the
   * database layer and requires an integration test with a real DB to verify
   * end-to-end. No additional unit test is needed here for that invariant.
   */
});
