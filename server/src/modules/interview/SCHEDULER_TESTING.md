# Interview Scheduler — Test Tiers

## Tier 1 — Pure unit tests (no infra required)

Command: `npm test` (from `server/`)

Config: `vitest.config.ts` — picks up `src/**/*.test.ts`

Files:
- `src/modules/interview/scheduler.logic.test.ts` — intervalsOverlap, reminderDue, generateOpenSlots
- `src/utils/timezone.test.ts` — localMinuteToUtc, formatInTz
- `src/services/icsBuilder.test.ts` — buildIcs (CRLF, UTC Z format, escaping, DTEND)
- `src/workers/reminders.test.ts` — reminder decision logic via reminderDue

Guards: all pure-function branches, DST boundary behaviour, ICS RFC-5545 conformance.

## Tier 2 — Booking integration tests (requires Postgres)

Command: `RUN_DB_TESTS=1 npm run test:int`

Config: `vitest.integration.config.ts` — picks up `src/**/*.int.test.ts`

Files:
- `src/modules/interview/interview.booking.int.test.ts`

Guards: full booking lifecycle, token expiry/reuse, duplicate-booking rejection, reschedule reset of reminder columns.

## Tier 3 — Ownership / IDOR and Concurrency (requires Postgres)

Command: `RUN_DB_TESTS=1 npm run test:int`

Files:
- `src/modules/interview/interview.ownership.int.test.ts`
- `src/modules/interview/interview.concurrency.int.test.ts`

Guards: cross-recruiter and cross-applicant access denied; double-booking under concurrency; reminder idempotency under concurrent workers.

## Spinning up the test database

```sh
docker-compose up -d postgres
export DATABASE_URL=postgresql://postgres:postgres@localhost:5432/talentscout_test
npm run db:schema   # applies migrations to the test DB
RUN_DB_TESTS=1 npm run test:int
```

Tier 2/3 tests are currently stubs (it.todo) and will not fail CI without a DB.
