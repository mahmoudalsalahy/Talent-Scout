import { closeQueueProcessors, registerQueueProcessors } from "./queues";

async function main() {
  const result = await registerQueueProcessors();
  if (!result.started) {
    throw new Error("Failed to start screening queue worker");
  }

  console.log("Screening queue worker is running.");
}

async function shutdown(signal: string) {
  console.log(`Received ${signal}. Closing screening queue worker...`);
  await closeQueueProcessors();
  process.exit(0);
}

void main().catch((error) => {
  console.error("Failed to bootstrap screening queue worker:", error);
  process.exit(1);
});

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
