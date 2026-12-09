import { describe, it, expect } from "vitest";
import { sendEmail, isEmailEnabled } from "./email.service";

// The vitest config sets SMTP_HOST="" so the service runs in disabled mode.
// These tests verify the graceful, never-throw contract relied on by
// logNotification (notification side-effects must never break the request).

describe("email.service (disabled mode)", () => {
  it("reports email as disabled when SMTP_HOST is empty", () => {
    expect(isEmailEnabled()).toBe(false);
  });

  it("skips delivery (does not throw) when disabled", async () => {
    const result = await sendEmail("user@example.com", "Subject", "Body");
    expect(result.delivered).toBe(false);
    expect(result).toMatchObject({ skipped: true, reason: "email_disabled" });
  });

  it("skips with a clear reason when the recipient is missing", async () => {
    const result = await sendEmail("", "Subject", "Body");
    expect(result.delivered).toBe(false);
    expect(result).toMatchObject({ skipped: true, reason: "missing_recipient" });
  });
});
