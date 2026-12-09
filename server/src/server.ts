import fs from "fs";
import https from "https";
import app from "./app";
import { config } from "./config/env";
import { closeQueueProcessors, registerQueueProcessors } from "./queues";
import { ensureJobWorkflowSchema } from "./db/ensureSchema";
import { startDeadlineWorker, stopDeadlineWorker } from "./workers/deadline";
import pool from "./config/db";

const hasTls = Boolean(config.tlsKeyPath && config.tlsCertPath);
const shouldEmbedQueueWorker =
  config.aiMode === "queue" && String(process.env.EMBED_QUEUE_WORKER || "true").toLowerCase() !== "false";

async function startEmbeddedQueueWorkerIfNeeded() {
  if (!shouldEmbedQueueWorker) {
    return;
  }

  const result = await registerQueueProcessors();
  if (!result.started) {
    throw new Error("Failed to start embedded screening queue worker");
  }
  console.log("Embedded screening queue worker is running.");
}

async function shutdown(signal: string) {
  console.log(`Received ${signal}. Shutting down server...`);
  try {
    stopDeadlineWorker();
    await closeQueueProcessors();
  } catch (error) {
    console.error("Error while closing queue processors:", error);
  } finally {
    process.exit(0);
  }
}

async function bootstrap() {
  // Start the HTTP server first so the process is reachable even when the
  // database is temporarily unavailable (avoids proxy ECONNREFUSED errors).
  if (hasTls) {
    const tlsOptions = {
      key: fs.readFileSync(config.tlsKeyPath),
      cert: fs.readFileSync(config.tlsCertPath),
      ...(config.tlsCaPath ? { ca: fs.readFileSync(config.tlsCaPath) } : {}),
    };

    https.createServer(tlsOptions, app).listen(config.port, () => {
      console.log(`HTTPS server running on port ${config.port}`);
    });
  } else {
    app.listen(config.port, () => {
      console.log(`HTTP server running on port ${config.port}`);
    });
  }

  // Run schema migration after the server is listening. If the database is
  // unreachable the server still stays up and returns proper API errors
  // instead of causing a proxy ECONNREFUSED crash.
  try {
    await ensureJobWorkflowSchema();
  } catch (error) {
    console.error("⚠️  Schema migration failed (server will continue):", (error as Error).message);
    console.error("   Database-dependent routes may return errors until the DB is reachable.");
  }

  // Recover runs stuck in 'processing' from a prior server crash (the void
  // catch in aiBridge.ts never fires when the process dies mid-run).
  try {
    await pool.query(
      `UPDATE screening_runs
       SET status = 'failed',
           error = 'Server restarted while run was in progress',
           finished_at = COALESCE(finished_at, NOW())
       WHERE status = 'processing'`
    );
  } catch (recoveryError) {
    console.error("⚠️  Stale-run recovery failed:", (recoveryError as Error).message);
  }

  startDeadlineWorker();
  await startEmbeddedQueueWorkerIfNeeded();
}

void bootstrap().catch((error) => {
  console.error("Failed to bootstrap server:", error);
  process.exit(1);
});

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
