# TalentScout Server Modules — Integration Guide

This document is the reference for engineers adding or extending pipeline stage modules (Assessment, Interview, Offer, Notifications, etc.).

---

## Module Structure Convention

Each feature domain lives in its own directory under `server/src/modules/`:

```
modules/
  <domain>/
    index.ts              # Re-exports the router (required)
    <domain>.routes.ts    # Express Router — defines all HTTP routes
    <domain>.controller.ts# Business logic functions called by the router
    <domain>.service.ts   # (optional) Data-access / external calls
    <domain>.validators.ts# (optional) express-validator chains
```

**Naming convention**: kebab-case directory names (e.g. `company-requests`), camelCase file names per domain.

---

## Adding a New Stage Module

1. **Create the directory** under `server/src/modules/<stage>/`.

2. **Write `<stage>.controller.ts`** — export typed `RequestHandler` functions. This is the extension point for incoming teams:
   ```ts
   import { RequestHandler } from "express";
   export const createFoo: RequestHandler = async (req, res) => { /* your logic */ };
   ```

3. **Write `<stage>.routes.ts`** — define your Express router; import controllers from the controller file, apply `authenticateToken` and `requireRole()`:
   ```ts
   import { createFoo } from "./foo.controller";
   router.post("/", authenticateToken, requireRole(UserRole.Recruiter), createFoo);
   ```

4. **Update `index.ts`** to export both router and controller:
   ```ts
   export { default } from "./<stage>.routes";
   export * from "./<stage>.controller";
   ```

5. **Register in `server/src/app.ts`**:
   ```ts
   import <stage>Routes from "./modules/<stage>/<stage>.routes";
   // ...
   app.use("/api/<stage>", <stage>Routes);
   ```

6. **Add shared types** for request/response shapes in `packages/shared/src/index.ts` — rebuild the package after (`npm run build --workspace @talentscout/shared`).

---

## Shared Types to Import

All cross-cutting types live in `@talentscout/shared`. Import them in both server and client code:

```ts
import {
  ApplicationStatus,
  AssessmentDto,         AssessmentType,         AssessmentStatus,
  InterviewSlotDto,      InterviewFormat,         InterviewStatus,
  NotificationDto,       NotificationEventType,   NotificationStatus,
  PipelineStageDto,
  StatusChangeRequestDto, StatusChangeResponseDto,
  CreateAssessmentRequestDto,
  CreateInterviewRequestDto,
  SendNotificationRequestDto,
} from "@talentscout/shared";
```

---

## Database Tables

### `applicant_submissions`
Central record for a candidate's application. All pipeline stage tables reference this.

| Column        | Type          | Notes                                        |
|---------------|---------------|----------------------------------------------|
| `id`          | UUID PK       |                                              |
| `status`      | VARCHAR(20)   | Enum: see state machine below                |
| `email`       | CITEXT        |                                              |
| `job_post_id` | UUID FK       | → `job_posts.id`                             |
| `user_id`     | UUID FK       | → `users.id` (optional, set if registered)  |

### `assessment_runs`
One row per assessment sent to a candidate.

| Column          | Type           | Notes                                             |
|-----------------|----------------|---------------------------------------------------|
| `id`            | UUID PK        |                                                   |
| `submission_id` | UUID FK        | → `applicant_submissions.id` (ON DELETE CASCADE)  |
| `type`          | VARCHAR(30)    | `technical` \| `behavioral` \| `coding_challenge` \| `take_home` |
| `status`        | VARCHAR(20)    | `pending` → `sent` → `in_progress` → `completed` |
| `external_link` | TEXT           | Link to the assessment platform                   |
| `score`         | NUMERIC(8,3)   | Candidate's score (nullable until completed)      |
| `max_score`     | NUMERIC(8,3)   |                                                   |
| `due_at`        | TIMESTAMPTZ    | Expiry deadline                                   |
| `completed_at`  | TIMESTAMPTZ    |                                                   |
| `notes`         | TEXT           |                                                   |

### `interview_slots`
One row per scheduled interview.

| Column              | Type           | Notes                                               |
|---------------------|----------------|-----------------------------------------------------|
| `id`                | UUID PK        |                                                     |
| `submission_id`     | UUID FK        | → `applicant_submissions.id` (ON DELETE CASCADE)    |
| `format`            | VARCHAR(20)    | `video_call` \| `phone_call` \| `in_person` \| `technical` \| `panel` |
| `status`            | VARCHAR(20)    | `scheduled` → `confirmed` → `completed`             |
| `scheduled_at`      | TIMESTAMPTZ    | Required                                            |
| `duration_minutes`  | INTEGER        | Default 60                                          |
| `interviewer_name`  | VARCHAR(255)   |                                                     |
| `interviewer_email` | CITEXT         |                                                     |
| `meeting_link`      | TEXT           | Video call URL                                      |
| `location`          | VARCHAR(255)   | For in-person interviews                            |

### `notification_logs`
Append-only log of every notification attempt.

| Column            | Type           | Notes                                               |
|-------------------|----------------|-----------------------------------------------------|
| `id`              | UUID PK        |                                                     |
| `submission_id`   | UUID FK        | → `applicant_submissions.id` (ON DELETE SET NULL)   |
| `event_type`      | VARCHAR(50)    | See `NotificationEventType` enum in shared          |
| `recipient_email` | CITEXT         |                                                     |
| `channel`         | VARCHAR(20)    | `email` \| `sms` \| `in_app`                        |
| `status`          | VARCHAR(20)    | `pending` → `sent` \| `failed` \| `skipped`         |
| `payload`         | JSONB          | Arbitrary data passed to the notification template  |
| `failure_reason`  | TEXT           |                                                     |
| `sent_at`         | TIMESTAMPTZ    |                                                     |

---

## `applicant_submissions.status` State Machine

Values match the `ApplicationStatus` enum in `@talentscout/shared`:

```
Applied → Screened → Assessment → Interview → Offer
                  ↘                        ↘
                  Waitlist               Rejected
                                         (any stage)
```

| Value        | Meaning                                               |
|--------------|-------------------------------------------------------|
| `Applied`    | Submission received, not yet reviewed                 |
| `Screened`   | AI screening run completed                            |
| `Assessment` | Candidate sent an assessment (see `assessment_runs`)  |
| `Interview`  | Interview scheduled (see `interview_slots`)           |
| `Offer`      | Offer extended to the candidate                       |
| `Waitlist`   | Candidate on hold (can be re-activated)               |
| `Rejected`   | Pipeline ended — candidate not moving forward         |

When your controller transitions a submission status, update both the `applicant_submissions.status` column **and** log a `status_changed` notification in `notification_logs`.

---

## Active Route Stubs (501 Not Implemented)

The following endpoints are registered and return `501` until their controllers are wired in:

| Method | Path                                      | Module        |
|--------|-------------------------------------------|---------------|
| POST   | `/api/assessment/`                        | Assessment    |
| GET    | `/api/assessment/submission/:id`          | Assessment    |
| GET    | `/api/assessment/:id`                     | Assessment    |
| PATCH  | `/api/assessment/:id/status`              | Assessment    |
| DELETE | `/api/assessment/:id`                     | Assessment    |
| POST   | `/api/interview/`                         | Interview     |
| GET    | `/api/interview/submission/:id`           | Interview     |
| GET    | `/api/interview/:id`                      | Interview     |
| PATCH  | `/api/interview/:id/status`               | Interview     |
| DELETE | `/api/interview/:id`                      | Interview     |
| POST   | `/api/notifications/send`                 | Notifications |
| GET    | `/api/notifications/submission/:id`       | Notifications |
| GET    | `/api/notifications/`                     | Notifications (Admin only) |

Replace the `notImplemented` handler in each `*.routes.ts` with a real controller import when ready.

---

## Applying Migrations

New tables are already in `server/src/db/schema.sql` (idempotent, safe to re-run).
Individual migration files in `server/src/db/migrations/` document incremental changes.

To apply all schema changes to the connected database:

```bash
npm run db:schema --prefix server
```

This runs `server/scripts/apply-schema.ts` which executes the full `schema.sql` against `DATABASE_MIGRATION_URL` and falls back to `DATABASE_URL` if needed.
