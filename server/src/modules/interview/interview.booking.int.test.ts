/**
 * Integration tests for Interview Booking flows.
 *
 * These tests require a live PostgreSQL instance and RUN_DB_TESTS=1.
 * Run with: npm run test:int
 *
 * Each test should:
 *   1. Seed the minimum required rows (recruiter, job_post, availability windows, submissions).
 *   2. Perform the action under test via the Express app (supertest) or service layer.
 *   3. Assert DB state + HTTP response.
 *   4. Roll back or truncate test rows in afterEach.
 */

import { describe, it } from "vitest";

const RUN = process.env.RUN_DB_TESTS === "1";
const maybe = RUN ? it : it.skip;

describe("Interview Booking Integration", () => {
  maybe.todo(
    "recruiter creates availability → GET open-slots returns expected grid"
  );

  maybe.todo(
    "candidate books open slot → row created with booked_by=candidate, submission=Interview, token used, notification logged"
  );

  maybe.todo(
    "booking an already-booked overlapping slot → 409, no second row"
  );

  maybe.todo(
    "expired token → 410"
  );

  maybe.todo(
    "malformed/unknown token → 404"
  );

  maybe.todo(
    "used token → 410"
  );

  maybe.todo(
    "reschedule resets both reminder_24h_sent_at and reminder_1h_sent_at columns to NULL"
  );

  maybe.todo(
    "candidate cannot book within 1h of slot start"
  );
});
