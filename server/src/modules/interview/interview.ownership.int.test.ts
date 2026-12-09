/**
 * Integration tests for Interview Ownership / IDOR checks.
 *
 * These tests require a live PostgreSQL instance and RUN_DB_TESTS=1.
 * Run with: npm run test:int
 *
 * Scope: ensure that cross-recruiter and cross-applicant access is denied at
 * every relevant endpoint, closing IDOR (Insecure Direct Object Reference)
 * vulnerabilities in the interview module.
 */

import { describe, it } from "vitest";

const RUN = process.env.RUN_DB_TESTS === "1";
const maybe = RUN ? it : it.skip;

describe("Interview Ownership / IDOR", () => {
  maybe.todo(
    "Recruiter B cannot read Recruiter A availability → 404"
  );

  maybe.todo(
    "Recruiter B cannot update Recruiter A slot → 404"
  );

  maybe.todo(
    "Applicant cannot hit recruiter-only availability routes → 403"
  );

  maybe.todo(
    "Applicant X cannot book via Applicant Y submission → 404"
  );

  maybe.todo(
    "calendar.ics for non-owned slot → 404"
  );
});
