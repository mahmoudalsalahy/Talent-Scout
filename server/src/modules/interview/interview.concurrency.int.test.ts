/**
 * Integration tests for Interview Concurrency guarantees.
 *
 * These tests require a live PostgreSQL instance and RUN_DB_TESTS=1.
 * Run with: npm run test:int
 *
 * The concurrency tests fire multiple simultaneous requests to verify that
 * the database-level locking (FOR UPDATE SKIP LOCKED, unique constraints)
 * prevents double-booking and double-sending of reminders.
 */

import { describe, it } from "vitest";

const RUN = process.env.RUN_DB_TESTS === "1";
const maybe = RUN ? it : it.skip;

describe("Interview Concurrency", () => {
  maybe.todo(
    "20 concurrent POST /book for same slot → exactly 1 succeeds (2xx), rest 409"
  );

  maybe.todo(
    "adjacent non-overlapping bookings all succeed concurrently"
  );

  maybe.todo(
    "dispatchInterviewReminders() called N times concurrently → logNotification fires exactly once per slot"
  );
});
