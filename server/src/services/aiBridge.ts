import { config } from "../config/env";
import type { ScreeningJobPayload } from "../queues/constants";
import { enqueueScreeningJob } from "../queues/producers";
import {
  markScreeningRunFailed,
  processScreeningRun,
} from "../queues/processors";

export class AiEngineUnavailableError extends Error {
  constructor(message = "AI Engine unavailable. Please try again later.") {
    super(message);
    this.name = "AiEngineUnavailableError";
  }
}

async function ensureAiEngineAvailable() {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    Math.min(config.aiEngineTimeoutMs, 5000)
  );

  try {
    const healthUrl = `${config.aiEngineUrl.replace(/\/$/, "")}/health`;
    const res = await fetch(healthUrl, { method: "GET", signal: controller.signal });
    if (!res.ok) {
      throw new AiEngineUnavailableError();
    }
  } catch (error) {
    if (error instanceof AiEngineUnavailableError) {
      throw error;
    }
    throw new AiEngineUnavailableError();
  } finally {
    clearTimeout(timeout);
  }
}

async function runSync(payload: ScreeningJobPayload) {
  await ensureAiEngineAvailable();

  // Keep the API response fast even in sync mode by processing in background.
  void processScreeningRun(payload).catch(async (error) => {
    const message = error instanceof Error ? error.message : "Sync screening processing failed";
    console.error("sync screening processing error:", error);
    await markScreeningRunFailed(payload.runId, message);
  });

  return { mode: "sync" as const, accepted: true };
}

async function runQueue(payload: ScreeningJobPayload) {
  await enqueueScreeningJob(payload);
  return { mode: "queue" as const, accepted: true };
}

export async function dispatchScreeningJob(payload: ScreeningJobPayload) {
  if (config.aiMode === "queue") {
    return runQueue(payload);
  }
  return runSync(payload);
}
