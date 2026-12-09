import { config } from "../config/env";

export const SCREENING_QUEUE_NAME = "screening-runs";
export const SCREENING_JOB_NAME = "screening.run";

export type ScreeningJobPayload = {
  runId: string;
};

export const screeningQueueDefaults = {
  attempts: config.screeningQueueAttempts,
  backoffMs: config.screeningQueueBackoffMs,
  concurrency: config.screeningQueueConcurrency,
};

export const DEFAULT_SCREENING_WEIGHTS = {
  semantic_weight: 0.6,
  skills_weight: 0.25,
  experience_weight: 0.15,
} as const;
