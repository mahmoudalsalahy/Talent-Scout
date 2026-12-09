const { spawn } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const redisHost = process.env.REDIS_HOST || "127.0.0.1";
const redisPort = Number.parseInt(process.env.REDIS_PORT || "6379", 10);
const minioHost = process.env.MINIO_HOST || "127.0.0.1";
const minioPort = Number.parseInt(process.env.MINIO_PORT || "9000", 10);
const dockerTimeoutMs = Number.parseInt(process.env.DEV_STACK_DOCKER_TIMEOUT_MS || "30000", 10);
const stackWaitMs = Number.parseInt(process.env.DEV_STACK_WAIT_MS || "15000", 10);
const services = [
  { name: "Redis", host: redisHost, port: redisPort },
  { name: "MinIO", host: minioHost, port: minioPort },
];

function canConnect(host, port, timeoutMs = 750) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let settled = false;

    const finish = (ok) => {
      if (settled) {
        return;
      }
      settled = true;
      socket.destroy();
      resolve(ok);
    };

    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

async function getUnavailableServices() {
  const results = await Promise.all(
    services.map(async (service) => ({
      ...service,
      available: await canConnect(service.host, service.port),
    }))
  );
  return results.filter((service) => !service.available);
}

async function waitForServices(deadlineMs) {
  const deadline = Date.now() + deadlineMs;
  while (Date.now() < deadline) {
    if ((await getUnavailableServices()).length === 0) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

function runDockerCompose() {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", ["compose", "up", "-d"], {
      cwd: root,
      stdio: "inherit",
      windowsHide: true,
    });

    const timeout = setTimeout(() => {
      child.kill();
      reject(
        new Error(
          `Docker did not respond within ${Math.round(dockerTimeoutMs / 1000)}s while starting the dev stack.`
        )
      );
    }, dockerTimeoutMs);

    child.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });

    child.once("exit", (code) => {
      clearTimeout(timeout);
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`Docker Compose exited with code ${code}.`));
    });
  });
}

async function main() {
  const missing = await getUnavailableServices();
  if (missing.length === 0) {
    console.log("Dev stack services are already available; skipping Docker Compose.");
    return;
  }

  console.log(
    `Missing dev stack services: ${missing
      .map((service) => `${service.name} at ${service.host}:${service.port}`)
      .join(", ")}. Starting Docker Compose.`
  );

  try {
    await runDockerCompose();
  } catch (error) {
    const message = error && error.code === "ENOENT"
      ? "Docker CLI was not found. Install Docker Desktop or start Redis locally."
      : error.message;

    console.error(message);
    console.error(
      `Start Docker Desktop, or start the required services locally, then run npm run dev:full again.`
    );
    process.exit(1);
  }

  if (!(await waitForServices(stackWaitMs))) {
    const stillMissing = await getUnavailableServices();
    console.error(
      `Dev stack services did not become reachable: ${stillMissing
        .map((service) => `${service.name} at ${service.host}:${service.port}`)
        .join(", ")}.`
    );
    console.error("Check Docker Desktop and run: docker compose logs");
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
