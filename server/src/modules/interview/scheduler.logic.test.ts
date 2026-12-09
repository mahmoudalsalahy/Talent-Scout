import { describe, it, expect } from "vitest";
import {
  intervalsOverlap,
  reminderDue,
  generateOpenSlots,
  type AvailabilityWindow,
} from "./scheduler.logic";

// ---------------------------------------------------------------------------
// intervalsOverlap
// ---------------------------------------------------------------------------

describe("intervalsOverlap", () => {
  const d = (isoStr: string) => new Date(isoStr);

  it("returns false when touching edges: [10:00,11:00) vs [11:00,12:00)", () => {
    expect(
      intervalsOverlap(
        d("2026-07-01T10:00:00Z"),
        d("2026-07-01T11:00:00Z"),
        d("2026-07-01T11:00:00Z"),
        d("2026-07-01T12:00:00Z")
      )
    ).toBe(false);
  });

  it("returns true for partial overlap: [10:00,11:00) vs [10:30,11:30)", () => {
    expect(
      intervalsOverlap(
        d("2026-07-01T10:00:00Z"),
        d("2026-07-01T11:00:00Z"),
        d("2026-07-01T10:30:00Z"),
        d("2026-07-01T11:30:00Z")
      )
    ).toBe(true);
  });

  it("returns true for identical intervals", () => {
    expect(
      intervalsOverlap(
        d("2026-07-01T10:00:00Z"),
        d("2026-07-01T11:00:00Z"),
        d("2026-07-01T10:00:00Z"),
        d("2026-07-01T11:00:00Z")
      )
    ).toBe(true);
  });

  it("returns false when b ends exactly when a starts: [10:00,11:00) vs [09:00,10:00)", () => {
    expect(
      intervalsOverlap(
        d("2026-07-01T10:00:00Z"),
        d("2026-07-01T11:00:00Z"),
        d("2026-07-01T09:00:00Z"),
        d("2026-07-01T10:00:00Z")
      )
    ).toBe(false);
  });

  it("returns true for partial left overlap: [10:00,11:00) vs [09:30,10:30)", () => {
    expect(
      intervalsOverlap(
        d("2026-07-01T10:00:00Z"),
        d("2026-07-01T11:00:00Z"),
        d("2026-07-01T09:30:00Z"),
        d("2026-07-01T10:30:00Z")
      )
    ).toBe(true);
  });

  it("returns true when b fully contains a", () => {
    expect(
      intervalsOverlap(
        d("2026-07-01T10:00:00Z"),
        d("2026-07-01T11:00:00Z"),
        d("2026-07-01T09:00:00Z"),
        d("2026-07-01T12:00:00Z")
      )
    ).toBe(true);
  });

  it("returns true when a fully contains b", () => {
    expect(
      intervalsOverlap(
        d("2026-07-01T09:00:00Z"),
        d("2026-07-01T12:00:00Z"),
        d("2026-07-01T10:00:00Z"),
        d("2026-07-01T11:00:00Z")
      )
    ).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// reminderDue
// ---------------------------------------------------------------------------

describe("reminderDue", () => {
  const now = new Date("2026-07-01T12:00:00Z");
  const noSent = { sent24h: null, sent1h: null };

  it('returns "24h" when slot is 23h out and no reminders sent', () => {
    const slot = new Date(now.getTime() + 23 * 60 * 60 * 1000);
    expect(reminderDue(slot, now, noSent)).toBe("24h");
  });

  it("returns null when slot is 23h out and sent24h is already set", () => {
    const slot = new Date(now.getTime() + 23 * 60 * 60 * 1000);
    expect(reminderDue(slot, now, { sent24h: new Date(), sent1h: null })).toBeNull();
  });

  it('returns "1h" when slot is 50min out and no reminders sent (1h window takes priority)', () => {
    const slot = new Date(now.getTime() + 50 * 60 * 1000);
    expect(reminderDue(slot, now, noSent)).toBe("1h");
  });

  it('returns "1h" when slot is 50min out and sent24h already set but sent1h is null', () => {
    const slot = new Date(now.getTime() + 50 * 60 * 1000);
    expect(reminderDue(slot, now, { sent24h: new Date(), sent1h: null })).toBe("1h");
  });

  it("returns null when both sent24h and sent1h are set (50min out)", () => {
    const slot = new Date(now.getTime() + 50 * 60 * 1000);
    expect(reminderDue(slot, now, { sent24h: new Date(), sent1h: new Date() })).toBeNull();
  });

  it("returns null for a past slot (diffMs < 0)", () => {
    const slot = new Date(now.getTime() - 1 * 60 * 60 * 1000);
    expect(reminderDue(slot, now, noSent)).toBeNull();
  });

  it("returns null when slot is exactly at NOW (diffMs === 0)", () => {
    expect(reminderDue(now, now, noSent)).toBeNull();
  });

  it("returns null when slot is 25h out (outside both windows)", () => {
    const slot = new Date(now.getTime() + 25 * 60 * 60 * 1000);
    expect(reminderDue(slot, now, noSent)).toBeNull();
  });

  it("returns null when slot is 30min out and sent1h is already set", () => {
    const slot = new Date(now.getTime() + 30 * 60 * 1000);
    expect(reminderDue(slot, now, { sent24h: new Date(), sent1h: new Date() })).toBeNull();
  });

  it('1h window takes precedence: 45min out with sent24h null returns "1h" not "24h"', () => {
    const slot = new Date(now.getTime() + 45 * 60 * 1000);
    // Both conditions could fire but 1h is checked first.
    expect(reminderDue(slot, now, noSent)).toBe("1h");
  });

  it('returns "24h" when slot is exactly 24h out and no reminders sent', () => {
    const slot = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    expect(reminderDue(slot, now, noSent)).toBe("24h");
  });

  it('returns "1h" when slot is exactly 1h out and no reminders sent', () => {
    const slot = new Date(now.getTime() + 60 * 60 * 1000);
    expect(reminderDue(slot, now, noSent)).toBe("1h");
  });

  it("returns null when slot is exactly 24h out and sent24h is already set", () => {
    const slot = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    expect(reminderDue(slot, now, { sent24h: new Date(), sent1h: null })).toBeNull();
  });

  it("returns null when slot is 1ms in the past", () => {
    const slot = new Date(now.getTime() - 1);
    expect(reminderDue(slot, now, noSent)).toBeNull();
  });

  it("returns null for a slot 1 week out (far future)", () => {
    const slot = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    expect(reminderDue(slot, now, noSent)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// generateOpenSlots
// ---------------------------------------------------------------------------

describe("generateOpenSlots", () => {
  // Monday 2026-06-15 is a known Monday (day-of-week check).
  // dowUtcSun for Monday = 1, so dowMon = 1 - 1 = 0 (Mon=0 in our scheme).
  const MON_2026_06_15 = "2026-06-15";
  const TUE_2026_06_16 = "2026-06-16";
  const WED_2026_06_17 = "2026-06-17";

  function makeWindow(overrides: Partial<AvailabilityWindow> = {}): AvailabilityWindow {
    return {
      id: "win-1",
      weekday: 0, // Monday
      specificDate: null,
      startMinute: 540,  // 09:00
      endMinute: 720,    // 12:00
      slotMinutes: 60,
      timezone: "UTC",
      format: "video",
      ...overrides,
    };
  }

  // nowUtc is set to well before the Monday so no slots are filtered as "past".
  const nowUtc = new Date("2026-06-14T00:00:00Z"); // Sunday before the Monday
  const fromUtc = new Date("2026-06-15T00:00:00Z");
  const toUtc = new Date("2026-06-15T23:59:59Z");

  it("yields 3 slots (09:00, 10:00, 11:00) for a 09:00-12:00 window at 60-min slots on a Monday", () => {
    const slots = generateOpenSlots([makeWindow()], [], { fromUtc, toUtc, nowUtc });
    expect(slots).toHaveLength(3);
    expect(slots[0].startUtc.toISOString()).toBe("2026-06-15T09:00:00.000Z");
    expect(slots[1].startUtc.toISOString()).toBe("2026-06-15T10:00:00.000Z");
    expect(slots[2].startUtc.toISOString()).toBe("2026-06-15T11:00:00.000Z");
  });

  it("removes a booked 10:00-11:00 slot, leaving 09:00 and 11:00", () => {
    const booked = [
      { scheduledAt: new Date("2026-06-15T10:00:00Z"), durationMinutes: 60 },
    ];
    const slots = generateOpenSlots([makeWindow()], booked, { fromUtc, toUtc, nowUtc });
    expect(slots).toHaveLength(2);
    expect(slots[0].startUtc.toISOString()).toBe("2026-06-15T09:00:00.000Z");
    expect(slots[1].startUtc.toISOString()).toBe("2026-06-15T11:00:00.000Z");
  });

  it("excludes slots that are at or before nowUtc", () => {
    // Set nowUtc to 10:00 on that Monday — so 09:00 and 10:00 slots are past.
    const laterNow = new Date("2026-06-15T10:00:00Z");
    const slots = generateOpenSlots([makeWindow()], [], { fromUtc, toUtc, nowUtc: laterNow });
    // Only 11:00 should remain (09:00 <= now, 10:00 <= now).
    expect(slots.every((s) => s.startUtc > laterNow)).toBe(true);
    expect(slots).toHaveLength(1);
    expect(slots[0].startUtc.toISOString()).toBe("2026-06-15T11:00:00.000Z");
  });

  it("clips slots outside fromUtc/toUtc range", () => {
    // Use a narrow fromUtc/toUtc that only covers the afternoon — no slots should match.
    const narrowFrom = new Date("2026-06-15T12:00:00Z");
    const narrowTo = new Date("2026-06-15T23:59:59Z");
    const slots = generateOpenSlots([makeWindow()], [], {
      fromUtc: narrowFrom,
      toUtc: narrowTo,
      nowUtc,
    });
    expect(slots).toHaveLength(0);
  });

  it("specific_date window appears exactly once and not on other days", () => {
    const specificWindow = makeWindow({
      id: "specific-win",
      weekday: null,
      specificDate: MON_2026_06_15,
    });
    // Search over 3 days
    const slots = generateOpenSlots(
      [specificWindow],
      [],
      {
        fromUtc: new Date("2026-06-15T00:00:00Z"),
        toUtc: new Date("2026-06-17T23:59:59Z"),
        nowUtc,
      }
    );
    // All slots should be on June 15 only.
    expect(slots.length).toBeGreaterThan(0);
    expect(slots.every((s) => s.startUtc.toISOString().startsWith("2026-06-15"))).toBe(true);
  });

  it("recurring weekday window appears on every matching day in the range", () => {
    const threeWeekRange = {
      fromUtc: new Date("2026-06-15T00:00:00Z"),
      toUtc: new Date("2026-06-29T23:59:59Z"),
      nowUtc,
    };
    // Mondays in that range: 15, 22, 29 June.
    const slots = generateOpenSlots([makeWindow()], [], threeWeekRange);
    const mondays = [...new Set(slots.map((s) => s.startUtc.toISOString().slice(0, 10)))];
    expect(mondays).toContain("2026-06-15");
    expect(mondays).toContain("2026-06-22");
    expect(mondays).toContain("2026-06-29");
    // Should NOT contain Tuesdays or other days.
    expect(mondays.some((d) => ["2026-06-16", "2026-06-17", "2026-06-18"].includes(d))).toBe(false);
  });

  it("returns empty array when window list is empty", () => {
    const slots = generateOpenSlots([], [], { fromUtc, toUtc, nowUtc });
    expect(slots).toHaveLength(0);
  });

  it("returns empty array when no windows match the date range", () => {
    // Tuesday-only window, but range only covers Monday.
    const tuesdayWindow = makeWindow({ weekday: 1 }); // Tuesday
    const slots = generateOpenSlots([tuesdayWindow], [], { fromUtc, toUtc, nowUtc });
    expect(slots).toHaveLength(0);
  });

  it("returns slots sorted chronologically when multiple windows exist", () => {
    // Two windows on the same day with different times.
    const morningWindow = makeWindow({ id: "win-morning", startMinute: 480, endMinute: 540 }); // 08:00-09:00
    const afternoonWindow = makeWindow({ id: "win-afternoon", startMinute: 780, endMinute: 840 }); // 13:00-14:00
    const slots = generateOpenSlots(
      [afternoonWindow, morningWindow], // intentionally reversed
      [],
      { fromUtc, toUtc, nowUtc }
    );
    expect(slots.length).toBeGreaterThan(0);
    for (let i = 1; i < slots.length; i++) {
      expect(slots[i].startUtc.getTime()).toBeGreaterThan(slots[i - 1].startUtc.getTime());
    }
  });

  it("slot endUtc equals startUtc + slotMinutes", () => {
    const slots = generateOpenSlots([makeWindow()], [], { fromUtc, toUtc, nowUtc });
    for (const slot of slots) {
      const diff = (slot.endUtc.getTime() - slot.startUtc.getTime()) / 60_000;
      expect(diff).toBe(60);
    }
  });

  it("carries forward format and availabilityId from the window", () => {
    const slots = generateOpenSlots([makeWindow({ id: "win-xyz", format: "in_person" })], [], {
      fromUtc,
      toUtc,
      nowUtc,
    });
    expect(slots.every((s) => s.format === "in_person")).toBe(true);
    expect(slots.every((s) => s.availabilityId === "win-xyz")).toBe(true);
  });

  it("booked slot with partial overlap removes the affected open slot", () => {
    // Slot 09:00-10:00 UTC; booked slot starts at 09:30 and runs for 60 min.
    const booked = [
      { scheduledAt: new Date("2026-06-15T09:30:00Z"), durationMinutes: 60 },
    ];
    const slots = generateOpenSlots([makeWindow()], booked, { fromUtc, toUtc, nowUtc });
    const starts = slots.map((s) => s.startUtc.toISOString());
    expect(starts).not.toContain("2026-06-15T09:00:00.000Z");
  });
});
