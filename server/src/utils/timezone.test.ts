import { describe, it, expect } from "vitest";
import { localMinuteToUtc, formatInTz } from "./timezone";

// ---------------------------------------------------------------------------
// localMinuteToUtc
// ---------------------------------------------------------------------------

describe("localMinuteToUtc", () => {
  it("converts 09:00 Cairo (UTC+3 in July) to 06:00 UTC", () => {
    // Africa/Cairo is permanently UTC+3 since Egypt abolished DST in 2011.
    // 09:00 local = 09:00 - 03:00 = 06:00 UTC.
    const result = localMinuteToUtc("2026-07-01", 540, "Africa/Cairo");
    expect(result.toISOString()).toBe("2026-07-01T06:00:00.000Z");
  });

  it("converts 09:00 Cairo (UTC+2 in winter, January) to 07:00 UTC", () => {
    // Africa/Cairo: since 2011 there is no DST — it is UTC+2 year-round.
    // Egypt restored DST in 2023 (UTC+3 in summer, UTC+2 in winter).
    // In January 2026 Cairo is UTC+2, so 09:00 local = 07:00 UTC.
    const result = localMinuteToUtc("2026-01-15", 540, "Africa/Cairo");
    // 540 min = 09:00; UTC+2 in winter → 07:00 UTC.
    expect(result.toISOString()).toBe("2026-01-15T07:00:00.000Z");
  });

  it("maps 09:00 Europe/London on 2026-03-28 (UTC+0) to 09:00 UTC", () => {
    // UK clocks go forward on last Sunday of March. In 2026 that is 2026-03-29.
    // So on 2026-03-28 London is still UTC+0.
    const result = localMinuteToUtc("2026-03-28", 540, "Europe/London");
    expect(result.toISOString()).toBe("2026-03-28T09:00:00.000Z");
  });

  it("maps 09:00 Europe/London on 2026-03-29 (UTC+1 after clocks change) to 08:00 UTC", () => {
    // UK clocks spring forward to BST (UTC+1) on 2026-03-29.
    // 09:00 BST = 08:00 UTC.
    const result = localMinuteToUtc("2026-03-29", 540, "Europe/London");
    expect(result.toISOString()).toBe("2026-03-29T08:00:00.000Z");
  });

  it("confirms London DST boundary shifts UTC result by exactly 1 hour", () => {
    const before = localMinuteToUtc("2026-03-28", 540, "Europe/London"); // UTC+0
    const after  = localMinuteToUtc("2026-03-29", 540, "Europe/London"); // UTC+1
    const diffHours = (before.getTime() - after.getTime()) / (60 * 60 * 1000);
    expect(diffHours).toBe(1);
  });

  it("throws RangeError for an invalid IANA timezone string", () => {
    expect(() => localMinuteToUtc("2026-07-01", 540, "Not/A_TZ")).toThrow(RangeError);
  });

  it("throws for an empty timezone string", () => {
    expect(() => localMinuteToUtc("2026-07-01", 540, "")).toThrow();
  });

  it("returns a Date object (not null or undefined)", () => {
    const result = localMinuteToUtc("2026-07-01", 0, "UTC");
    expect(result).toBeInstanceOf(Date);
    expect(isNaN(result.getTime())).toBe(false);
  });

  it("converts midnight (minute=0) in UTC correctly", () => {
    const result = localMinuteToUtc("2026-07-01", 0, "UTC");
    expect(result.toISOString()).toBe("2026-07-01T00:00:00.000Z");
  });

  it("converts 23:59 (minute=1439) in UTC correctly", () => {
    const result = localMinuteToUtc("2026-07-01", 1439, "UTC");
    expect(result.toISOString()).toBe("2026-07-01T23:59:00.000Z");
  });

  it("converts 12:00 (minute=720) in UTC to 12:00 UTC", () => {
    const result = localMinuteToUtc("2026-07-01", 720, "UTC");
    expect(result.toISOString()).toBe("2026-07-01T12:00:00.000Z");
  });

  it("converts 09:00 America/New_York (UTC-4 in July) to 13:00 UTC", () => {
    // New York is EDT (UTC-4) in July.
    // 09:00 local + 4h = 13:00 UTC.
    const result = localMinuteToUtc("2026-07-01", 540, "America/New_York");
    expect(result.toISOString()).toBe("2026-07-01T13:00:00.000Z");
  });
});

// ---------------------------------------------------------------------------
// formatInTz
// ---------------------------------------------------------------------------

describe("formatInTz", () => {
  const utcInstant = new Date("2026-07-14T09:00:00Z");

  it("returns a non-empty string for a valid UTC instant and timezone", () => {
    const result = formatInTz(utcInstant, "UTC", "en");
    expect(typeof result).toBe("string");
    expect(result.trim().length).toBeGreaterThan(0);
  });

  it("returns different strings for UTC vs Cairo on the same instant", () => {
    const inUtc   = formatInTz(utcInstant, "UTC", "en");
    const inCairo = formatInTz(utcInstant, "Africa/Cairo", "en");
    // Cairo is UTC+2/+3 so the formatted time differs from UTC.
    expect(inUtc).not.toBe(inCairo);
  });

  it("does not throw for valid inputs", () => {
    expect(() => formatInTz(utcInstant, "America/Los_Angeles", "en")).not.toThrow();
  });

  it("falls back gracefully for an invalid timezone (returns ISO string)", () => {
    // The implementation catches the error and returns utc.toISOString().
    const result = formatInTz(utcInstant, "Invalid/TZ", "en");
    expect(typeof result).toBe("string");
    expect(result.trim().length).toBeGreaterThan(0);
  });

  it("reflects the correct local hour for Cairo (UTC+3 in July)", () => {
    // 09:00 UTC in Cairo (UTC+3) should appear as 12:00.
    const result = formatInTz(utcInstant, "Africa/Cairo", "en");
    expect(result).toMatch(/12/);
  });

  it("returns a string containing year information", () => {
    const result = formatInTz(utcInstant, "UTC", "en");
    expect(result).toContain("2026");
  });
});
