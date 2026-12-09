import { describe, it, expect } from "vitest";
import { buildIcs, type IcsEvent } from "./icsBuilder";

function makeEvent(overrides: Partial<IcsEvent> = {}): IcsEvent {
  return {
    uid: "test-uid-123",
    summary: "Technical Interview",
    startUtc: new Date("2026-07-14T09:00:00Z"),
    durationMinutes: 60,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Structure
// ---------------------------------------------------------------------------

describe("buildIcs — structure", () => {
  it("output starts with BEGIN:VCALENDAR", () => {
    const output = buildIcs(makeEvent());
    expect(output.startsWith("BEGIN:VCALENDAR")).toBe(true);
  });

  it("output contains BEGIN:VEVENT and END:VEVENT", () => {
    const output = buildIcs(makeEvent());
    expect(output).toContain("BEGIN:VEVENT");
    expect(output).toContain("END:VEVENT");
  });

  it("output ends with END:VCALENDAR followed by CRLF", () => {
    const output = buildIcs(makeEvent());
    expect(output.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("uses CRLF (\\r\\n) line endings exclusively", () => {
    const output = buildIcs(makeEvent());
    // Split on CRLF — all segments should be non-empty or trailing empty.
    const lines = output.split("\r\n");
    expect(lines.length).toBeGreaterThan(5);
    // No bare \n (LF-only line ending).
    const bareNewlines = output.split("\r\n").join("").includes("\n");
    expect(bareNewlines).toBe(false);
  });

  it("contains VERSION:2.0", () => {
    expect(buildIcs(makeEvent())).toContain("VERSION:2.0");
  });
});

// ---------------------------------------------------------------------------
// DTSTART / DTEND
// ---------------------------------------------------------------------------

describe("buildIcs — DTSTART and DTEND", () => {
  it("DTSTART is in UTC Z format (no dashes or colons, ends with Z)", () => {
    const output = buildIcs(makeEvent());
    // Should be DTSTART:20260714T090000Z
    expect(output).toMatch(/DTSTART:\d{8}T\d{6}Z/);
  });

  it("DTEND is in UTC Z format", () => {
    const output = buildIcs(makeEvent());
    expect(output).toMatch(/DTEND:\d{8}T\d{6}Z/);
  });

  it("DTSTART value is correct for a known input", () => {
    const output = buildIcs(makeEvent());
    expect(output).toContain("DTSTART:20260714T090000Z");
  });

  it("DTEND equals DTSTART + durationMinutes (60 min → 10:00 UTC)", () => {
    const output = buildIcs(makeEvent({ durationMinutes: 60 }));
    expect(output).toContain("DTEND:20260714T100000Z");
  });

  it("DTEND equals DTSTART + 90 minutes for a 90-min event", () => {
    const output = buildIcs(makeEvent({ durationMinutes: 90 }));
    expect(output).toContain("DTEND:20260714T103000Z");
  });

  it("DTEND equals DTSTART + 30 minutes for a 30-min event", () => {
    const output = buildIcs(makeEvent({ durationMinutes: 30 }));
    expect(output).toContain("DTEND:20260714T093000Z");
  });

  it("DTSTART does not contain dashes or colons", () => {
    const output = buildIcs(makeEvent());
    const dtstart = output.split("\r\n").find((l) => l.startsWith("DTSTART:"))!;
    const value = dtstart.replace("DTSTART:", "");
    expect(value).not.toContain("-");
    expect(value).not.toContain(":");
  });
});

// ---------------------------------------------------------------------------
// UID
// ---------------------------------------------------------------------------

describe("buildIcs — UID", () => {
  it("UID contains the event uid and @talentscout domain", () => {
    const output = buildIcs(makeEvent({ uid: "abc-def-123" }));
    expect(output).toContain("UID:abc-def-123@talentscout");
  });

  it("UID line is present exactly once", () => {
    const output = buildIcs(makeEvent());
    const uidLines = output.split("\r\n").filter((l) => l.startsWith("UID:"));
    expect(uidLines).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Special-character escaping in SUMMARY
// ---------------------------------------------------------------------------

describe("buildIcs — SUMMARY escaping", () => {
  it("escapes comma in SUMMARY as \\,", () => {
    const output = buildIcs(makeEvent({ summary: "Hello, World" }));
    const summaryLine = output.split("\r\n").find((l) => l.startsWith("SUMMARY:"))!;
    expect(summaryLine).toContain("Hello\\, World");
  });

  it("escapes semicolon in SUMMARY as \\;", () => {
    const output = buildIcs(makeEvent({ summary: "Step 1; Step 2" }));
    const summaryLine = output.split("\r\n").find((l) => l.startsWith("SUMMARY:"))!;
    expect(summaryLine).toContain("Step 1\\; Step 2");
  });

  it("escapes newline in SUMMARY as \\n", () => {
    const output = buildIcs(makeEvent({ summary: "Line 1\nLine 2" }));
    const summaryLine = output.split("\r\n").find((l) => l.startsWith("SUMMARY:"))!;
    expect(summaryLine).toContain("Line 1\\nLine 2");
  });

  it("escapes backslash in SUMMARY as \\\\", () => {
    const output = buildIcs(makeEvent({ summary: "C:\\path" }));
    const summaryLine = output.split("\r\n").find((l) => l.startsWith("SUMMARY:"))!;
    expect(summaryLine).toContain("C:\\\\path");
  });

  it("combines multiple special characters correctly", () => {
    const output = buildIcs(makeEvent({ summary: "A, B; C\nD" }));
    const summaryLine = output.split("\r\n").find((l) => l.startsWith("SUMMARY:"))!;
    expect(summaryLine).toContain("A\\, B\\; C\\nD");
  });
});

// ---------------------------------------------------------------------------
// Optional fields: DESCRIPTION and LOCATION
// ---------------------------------------------------------------------------

describe("buildIcs — optional fields", () => {
  it("includes DESCRIPTION line when description is provided", () => {
    const output = buildIcs(makeEvent({ description: "Interview with John" }));
    expect(output).toContain("DESCRIPTION:Interview with John");
  });

  it("omits DESCRIPTION line when description is not provided", () => {
    const output = buildIcs(makeEvent());
    expect(output).not.toContain("DESCRIPTION:");
  });

  it("includes LOCATION line when location is provided", () => {
    const output = buildIcs(makeEvent({ location: "Cairo Office, Floor 3" }));
    expect(output).toContain("LOCATION:");
  });

  it("omits LOCATION when location is not provided", () => {
    const output = buildIcs(makeEvent());
    expect(output).not.toContain("LOCATION:");
  });

  it("includes URL when url is provided", () => {
    const output = buildIcs(makeEvent({ url: "https://meet.example.com/abc" }));
    expect(output).toContain("URL:https://meet.example.com/abc");
  });

  it("omits URL when url is not provided", () => {
    const output = buildIcs(makeEvent());
    expect(output).not.toContain("URL:");
  });

  it("escapes special characters in DESCRIPTION", () => {
    const output = buildIcs(makeEvent({ description: "Notes: see doc, link; below\nnext line" }));
    const descLine = output.split("\r\n").find((l) => l.startsWith("DESCRIPTION:"))!;
    expect(descLine).toContain("\\,");
    expect(descLine).toContain("\\;");
    expect(descLine).toContain("\\n");
  });

  it("escapes special characters in LOCATION", () => {
    const output = buildIcs(makeEvent({ location: "Room 1, Floor 2; Cairo" }));
    const locLine = output.split("\r\n").find((l) => l.startsWith("LOCATION:"))!;
    expect(locLine).toContain("\\,");
    expect(locLine).toContain("\\;");
  });
});

// ---------------------------------------------------------------------------
// DTSTAMP (presence only — value will vary at runtime)
// ---------------------------------------------------------------------------

describe("buildIcs — DTSTAMP", () => {
  it("contains a DTSTAMP line in UTC Z format", () => {
    const output = buildIcs(makeEvent());
    expect(output).toMatch(/DTSTAMP:\d{8}T\d{6}Z/);
  });
});
