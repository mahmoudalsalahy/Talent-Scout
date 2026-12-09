import { UnrecoverableError, Worker } from "bullmq";
import pool from "../config/db";
import { config } from "../config/env";
import { bullMqConnection } from "../config/redis";
import { createSignedUrl } from "../config/storage";
import {
  AiClientError,
  analyzeResume,
} from "../services/aiClient";
import type { AnalyzeResumeResponse } from "../services/aiClient";
import { notifyJobRecruiter } from "../modules/notifications/notifications.controller";
import {
  SCREENING_QUEUE_NAME,
  screeningQueueDefaults,
  ScreeningJobPayload,
} from "./constants";

type ScreeningRunRow = {
  id: string;
  job_title: string;
  job_description: string;
  role_profile: string | null;
  weights: unknown;
};

type ScreeningRunItemRow = {
  id: string;
  stored_path: string;
  ai_status: string | null;
};

type ApplicantSubmissionPathRow = {
  resume_storage_path: string | null;
};

type ScreeningWeights = {
  semantic_weight: number;
  skills_weight: number;
  experience_weight: number;
};

const terminalItemStatuses = new Set(["ok", "stub", "failed", "done"]);

class RunProcessingError extends Error {
  retryable: boolean;

  constructor(message: string, retryable: boolean, cause?: unknown) {
    super(message);
    this.name = "RunProcessingError";
    this.retryable = retryable;
    if (cause) {
      (this as Error & { cause?: unknown }).cause = cause;
    }
  }
}

let screeningWorker: Worker<ScreeningJobPayload> | null = null;

function normalizeWeights(input: unknown): ScreeningWeights {
  const defaults: ScreeningWeights = {
    semantic_weight: 0.6,
    skills_weight: 0.25,
    experience_weight: 0.15,
  };

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return defaults;
  }

  const row = input as Record<string, unknown>;
  const semantic = Number(row.semantic_weight);
  const skills = Number(row.skills_weight);
  const experience = Number(row.experience_weight);

  if (!Number.isFinite(semantic) || !Number.isFinite(skills) || !Number.isFinite(experience)) {
    return defaults;
  }

  return {
    semantic_weight: semantic,
    skills_weight: skills,
    experience_weight: experience,
  };
}

function normalizeRoleProfile(value: string | null) {
  const normalized = (value || "").trim().toLowerCase();
  if (!normalized || normalized === "custom") {
    return null;
  }
  return normalized;
}

function toJsonValue(value: unknown) {
  if (value === undefined) return null;
  return JSON.stringify(value);
}

function buildErrorMessage(error: unknown) {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error.trim()) return error;
  return "Unknown processing error";
}

function normalizeAiSummary(summary: unknown, fallbackSummary: string) {
  if (summary && typeof summary === "object" && !Array.isArray(summary)) {
    const normalized = { ...(summary as Record<string, unknown>) };
    const existingSummary = normalized.summary;
    if (typeof existingSummary !== "string" || !existingSummary.trim()) {
      normalized.summary = fallbackSummary;
    }
    return normalized;
  }

  return { summary: fallbackSummary } as Record<string, unknown>;
}

async function resolveStoredPath(item: ScreeningRunItemRow) {
  if (!item.stored_path.startsWith("submission:")) {
    return item.stored_path;
  }

  const submissionId = item.stored_path.slice("submission:".length).trim();
  if (!submissionId) {
    throw new Error(`Invalid submission marker for item '${item.id}'`);
  }

  const submissionResult = await pool.query<ApplicantSubmissionPathRow>(
    `SELECT resume_storage_path
     FROM applicant_submissions
     WHERE id = $1`,
    [submissionId]
  );

  const submission = submissionResult.rows[0];
  if (!submission?.resume_storage_path) {
    throw new Error(`Submission resume not found for item '${item.id}'`);
  }

  return submission.resume_storage_path;
}

async function markRunAsProcessing(runId: string) {
  await pool.query(
    `UPDATE screening_runs
     SET status = 'processing',
         started_at = COALESCE(started_at, NOW()),
         finished_at = NULL,
         error = NULL
     WHERE id = $1`,
    [runId]
  );
}

async function markRunProgress(runId: string, progress: number) {
  const bounded = Math.max(0, Math.min(progress, 1));
  await pool.query(
    `UPDATE screening_runs
     SET progress = $2
     WHERE id = $1`,
    [runId, bounded]
  );
}

async function markRunAsDone(runId: string) {
  await pool.query(
    `UPDATE screening_runs
     SET status = 'done',
         progress = 1,
         error = NULL,
         finished_at = NOW()
     WHERE id = $1`,
    [runId]
  );
}

export async function markScreeningRunFailed(runId: string, errorMessage: string) {
  await pool.query(
    `UPDATE screening_runs
     SET status = 'failed',
         error = $2,
         finished_at = NOW()
     WHERE id = $1`,
    [runId, errorMessage]
  );
}

async function setRunError(runId: string, errorMessage: string) {
  await pool.query(
    `UPDATE screening_runs
     SET error = $2
     WHERE id = $1`,
    [runId, errorMessage]
  );
}

async function getRun(runId: string): Promise<ScreeningRunRow> {
  const runResult = await pool.query<ScreeningRunRow>(
    `SELECT id, job_title, job_description, role_profile, weights
     FROM screening_runs
     WHERE id = $1`,
    [runId]
  );

  const run = runResult.rows[0];
  if (!run) {
    throw new RunProcessingError(`screening run '${runId}' was not found`, false);
  }

  return run;
}

async function getRunItems(runId: string) {
  const itemsResult = await pool.query<ScreeningRunItemRow>(
    `SELECT items.id, items.stored_path, results.ai_status
     FROM screening_run_items items
     LEFT JOIN screening_results results
       ON results.item_id = items.id
     WHERE items.run_id = $1
     ORDER BY items.created_at ASC`,
    [runId]
  );

  return itemsResult.rows;
}

async function persistSuccess(itemId: string, result: AnalyzeResumeResponse) {
  const normalizedAiSummary = normalizeAiSummary(
    result.aiSummary,
    "No AI summary provided."
  );

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query(
      `INSERT INTO screening_results (
         item_id,
         semantic_score,
         skills_score,
         experience_years,
         experience_score,
         final_score,
         skills_json,
         ai_status,
         ai_summary,
         raw_response_json,
         ai_error,
         created_at
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NULL,NOW())
       ON CONFLICT (item_id) DO UPDATE SET
         semantic_score = EXCLUDED.semantic_score,
         skills_score = EXCLUDED.skills_score,
         experience_years = EXCLUDED.experience_years,
         experience_score = EXCLUDED.experience_score,
         final_score = EXCLUDED.final_score,
         skills_json = EXCLUDED.skills_json,
         ai_status = EXCLUDED.ai_status,
         ai_summary = EXCLUDED.ai_summary,
         raw_response_json = EXCLUDED.raw_response_json,
         ai_error = NULL`,
      [
        itemId,
        result.semanticScore,
        result.skillsScore,
        result.experienceYears,
        result.experienceScore,
        result.finalScore,
        toJsonValue(result.skills),
        result.aiStatus,
        toJsonValue(normalizedAiSummary),
        toJsonValue(result.rawResponse),
      ]
    );

    await client.query(
      `UPDATE screening_run_items
       SET extracted_email = $2,
           extracted_phone = $3
       WHERE id = $1`,
      [itemId, result.extractedEmail, result.extractedPhone]
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function persistItemFailure(itemId: string, errorMessage: string, rawResponse: unknown) {
  const normalizedAiSummary = normalizeAiSummary(
    { error: errorMessage },
    "AI analysis failed."
  );

  await pool.query(
    `INSERT INTO screening_results (
       item_id,
       semantic_score,
       skills_score,
       experience_years,
       experience_score,
       final_score,
       skills_json,
       ai_status,
       ai_summary,
       raw_response_json,
       ai_error,
       created_at
     )
     VALUES ($1,NULL,NULL,NULL,NULL,NULL,NULL,'failed',$2,$3,$4,NOW())
     ON CONFLICT (item_id) DO UPDATE SET
       semantic_score = NULL,
       skills_score = NULL,
       experience_years = NULL,
       experience_score = NULL,
       final_score = NULL,
       skills_json = NULL,
       ai_status = 'failed',
       ai_summary = EXCLUDED.ai_summary,
       raw_response_json = EXCLUDED.raw_response_json,
       ai_error = EXCLUDED.ai_error`,
    [
      itemId,
      toJsonValue(normalizedAiSummary),
      toJsonValue(rawResponse),
      errorMessage,
    ]
  );
}

async function markSubmissionScreened(storedPath: string, itemId: string) {
  if (!storedPath.startsWith("submission:")) {
    return;
  }

  const submissionId = storedPath.slice("submission:".length).trim();
  if (!submissionId) {
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query(
      `UPDATE applicant_submissions
       SET status = 'Screened'
       WHERE id = $1
         AND status = 'Applied'`,
      [submissionId]
    );

    const applicantResult = await client.query(
      `SELECT id, email, first_name, last_name, job_post_id
       FROM applicant_submissions
       WHERE id = $1`,
      [submissionId]
    );
    const applicant = applicantResult.rows[0];
    if (!applicant) {
      await client.query("ROLLBACK");
      return;
    }

    const screeningResult = await client.query(
      `SELECT
         ai_status,
         final_score,
         ai_summary ->> 'recommendation' AS recommendation
       FROM screening_results
       WHERE item_id = $1`,
      [itemId]
    );
    const screening = screeningResult.rows[0];

    // Dedup check + INSERT in one atomic statement inside the transaction.
    // Using INSERT ... WHERE NOT EXISTS so the dedup and the write are a single
    // operation — no window for two concurrent workers to both pass the check.
    const recipientName =
      `${applicant.first_name || ""} ${applicant.last_name || ""}`.trim() || applicant.email;
    // Applicants get a friendly feedback view, not raw numbers — keep the
    // screening score and internal recommendation out of the applicant-visible
    // notification payload.
    const notifPayload = JSON.stringify({
      newStatus: "Screened",
      jobPostId: applicant.job_post_id,
      screeningStatus: screening?.ai_status || null,
    });

    const notifInsert = await client.query(
      `INSERT INTO notification_logs
         (submission_id, event_type, recipient_email, recipient_name, channel, status, payload, sent_at)
       SELECT $1, 'status_changed', $2, $3, 'email', 'sent', $4::jsonb, NOW()
       WHERE NOT EXISTS (
         SELECT 1 FROM notification_logs
         WHERE submission_id = $1
           AND event_type = 'status_changed'
           AND payload ->> 'newStatus' = 'Screened'
       )`,
      [submissionId, applicant.email, recipientName, notifPayload]
    );

    await client.query("COMMIT");

    // Notify the owning recruiter once — only on the first screened transition
    // (the applicant insert above fired), so a re-run never double-alerts.
    if ((notifInsert.rowCount || 0) > 0) {
      await notifyJobRecruiter(applicant.job_post_id, {
        eventType: "candidate_screened",
        submissionId,
        payload: {
          jobPostId: applicant.job_post_id,
          candidateName: recipientName,
          screeningStatus: screening?.ai_status || null,
          recommendation: screening?.recommendation || null,
        },
      });
    }
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function processScreeningRun(payload: ScreeningJobPayload) {
  const runId = payload?.runId;
  if (!runId) {
    throw new RunProcessingError("runId is required", false);
  }

  try {
    await markRunAsProcessing(runId);
    const run = await getRun(runId);
    const items = await getRunItems(runId);
    const totalItems = items.length;

    if (!totalItems) {
      await markRunAsDone(runId);
      return;
    }

    const normalizedWeights = normalizeWeights(run.weights);
    const roleProfile = normalizeRoleProfile(run.role_profile);
    let processedItems = items.filter((item) => terminalItemStatuses.has(item.ai_status || "")).length;

    if (processedItems > 0) {
      await markRunProgress(runId, processedItems / totalItems);
    }

    for (const item of items) {
      if (terminalItemStatuses.has(item.ai_status || "")) {
        continue;
      }

      let resolvedPath: string;
      try {
        resolvedPath = await resolveStoredPath(item);
      } catch (error) {
        const message = `Failed to resolve stored path for item '${item.id}': ${buildErrorMessage(error)}`;
        await persistItemFailure(item.id, message, null);
        processedItems += 1;
        await markRunProgress(runId, processedItems / totalItems);
        continue;
      }

      let resumeUrl: string;
      try {
        resumeUrl = await createSignedUrl(resolvedPath);
      } catch (error) {
        const message = `Failed to create signed URL for item '${item.id}': ${buildErrorMessage(error)}`;
        await persistItemFailure(item.id, message, null);
        processedItems += 1;
        await markRunProgress(runId, processedItems / totalItems);
        continue;
      }

      try {
        const analysis = await analyzeResume({
          runId: run.id,
          itemId: item.id,
          resumeUrl,
          jobTitle: run.job_title,
          jobDescription: run.job_description,
          roleProfile: roleProfile || undefined,
          weights: normalizedWeights,
        });
        await persistSuccess(item.id, analysis);
        await markSubmissionScreened(item.stored_path, item.id);
      } catch (error) {
        if (error instanceof AiClientError && error.retryable) {
          if (config.aiMode === "sync") {
            const message = `Retryable AI error while processing item '${item.id}': ${error.message}`;
            await persistItemFailure(item.id, message, error.responseBody ?? null);
            await markSubmissionScreened(item.stored_path, item.id);
          } else {
            throw new RunProcessingError(
              `Retryable AI error while processing item '${item.id}': ${error.message}`,
              true,
              error
            );
          }
        }
        if (!(error instanceof AiClientError && error.retryable && config.aiMode === "sync")) {
          const nonRetryableMessage = buildErrorMessage(error);
          const rawResponse = error instanceof AiClientError ? error.responseBody : null;
          await persistItemFailure(item.id, nonRetryableMessage, rawResponse);
          await markSubmissionScreened(item.stored_path, item.id);
        }
      }

      processedItems += 1;
      await markRunProgress(runId, processedItems / totalItems);
    }

    await markRunAsDone(runId);
  } catch (error) {
    if (error instanceof RunProcessingError) {
      throw error;
    }
    throw new RunProcessingError(buildErrorMessage(error), true, error);
  }
}

export async function registerQueueProcessors() {
  if (screeningWorker) {
    return { started: true };
  }

  screeningWorker = new Worker<ScreeningJobPayload>(
    SCREENING_QUEUE_NAME,
    async (job) => {
      try {
        await processScreeningRun(job.data);
      } catch (error) {
        if (error instanceof RunProcessingError && !error.retryable) {
          throw new UnrecoverableError(error.message);
        }
        throw error;
      }
    },
    {
      connection: bullMqConnection,
      concurrency: screeningQueueDefaults.concurrency,
    }
  );

  screeningWorker.on("failed", async (job, error) => {
    if (!job?.data?.runId) return;

    const configuredAttempts =
      typeof job.opts.attempts === "number" ? job.opts.attempts : screeningQueueDefaults.attempts;
    const isFinalFailure = job.attemptsMade >= configuredAttempts || error instanceof UnrecoverableError;
    const message = buildErrorMessage(error);

    if (isFinalFailure) {
      await markScreeningRunFailed(job.data.runId, message);
    } else {
      await setRunError(job.data.runId, message);
    }
  });

  return { started: true };
}

export async function closeQueueProcessors() {
  if (screeningWorker) {
    await screeningWorker.close();
    screeningWorker = null;
  }
}
