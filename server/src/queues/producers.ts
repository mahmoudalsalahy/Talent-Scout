import { Queue } from "bullmq";
import { bullMqConnection } from "../config/redis";
import {
  SCREENING_JOB_NAME,
  SCREENING_QUEUE_NAME,
  screeningQueueDefaults,
} from "./constants";
import type { ScreeningJobPayload } from "./constants";

let screeningQueue: Queue<ScreeningJobPayload> | null = null;

function getScreeningQueue() {
  if (!screeningQueue) {
    screeningQueue = new Queue<ScreeningJobPayload>(SCREENING_QUEUE_NAME, {
      connection: bullMqConnection,
      defaultJobOptions: {
        attempts: screeningQueueDefaults.attempts,
        backoff: {
          type: "exponential",
          delay: screeningQueueDefaults.backoffMs,
        },
        removeOnComplete: 1000,
        removeOnFail: 1000,
      },
    });
  }
  return screeningQueue;
}

export async function enqueueScreeningJob(payload: ScreeningJobPayload) {
  const queue = getScreeningQueue();
  const job = await queue.add(SCREENING_JOB_NAME, payload, {
    // One job per run id prevents duplicate orchestration.
    jobId: payload.runId,
  });

  return {
    enqueued: true,
    queueName: SCREENING_QUEUE_NAME,
    jobId: String(job.id),
    payload,
  };
}

export async function closeQueueProducers() {
  if (screeningQueue) {
    await screeningQueue.close();
    screeningQueue = null;
  }
}
