import { Pool } from "pg";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";

const serverEnvPath = path.resolve(__dirname, "../../.env");
dotenv.config({ path: serverEnvPath, override: true });
dotenv.config({ override: true });

// Supabase/Postgres over the internet requires SSL.
// pg's `ssl` option enables TLS even if the URL doesn't include sslmode.
// Use strict TLS verification by default.
const connectionString =
  process.env.DATABASE_URL || "";

const needsSsl =
  // Supabase pooler + most managed Postgres providers require TLS
  /supabase\.com/i.test(connectionString) ||
  /sslmode=(require|verify-ca|verify-full|no-verify)/i.test(connectionString) ||
  process.env.USE_SSL === "true";

const sslModeNoVerify = /sslmode=no-verify/i.test(connectionString);
const sslRejectUnauthorized = sslModeNoVerify
  ? false
  : process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false";
const sslCaPath = process.env.DB_SSL_CA_PATH;
const sslConfig = needsSsl
  ? {
      rejectUnauthorized: sslRejectUnauthorized,
      ...(sslCaPath ? { ca: fs.readFileSync(sslCaPath, "utf8") } : {}),
    }
  : false;

// Supabase's SESSION-mode pooler (port 5432) caps TOTAL concurrent client
// connections for the project (commonly pool_size: 15). The API server and the
// queue worker each open their own pool, so a large per-process `max` quickly
// exhausts the cap (10 + 10 = 20 > 15 → "EMAXCONNSESSION: max clients reached").
// Keep the per-process max small. The worker needs fewer connections than the
// API server; even if process detection misses, 6 + 6 = 12 stays under 15.
// Override with DB_POOL_MAX, or — better for higher concurrency — point
// DATABASE_URL at the TRANSACTION pooler (port 6543), which multiplexes and
// is not limited to 15 clients.
const dbEntryFile = (require.main && require.main.filename) || "";
const isWorkerProcess =
  String(process.env.DB_ROLE || "").toLowerCase() === "worker" ||
  /worker\.[jt]s$/i.test(dbEntryFile);
const defaultPoolMax = isWorkerProcess ? 3 : 6;

const pool = new Pool({
  connectionString,
  ssl: sslConfig,
  connectionTimeoutMillis: Number(process.env.DB_CONN_TIMEOUT_MS || 15000),
  idleTimeoutMillis: Number(process.env.DB_IDLE_TIMEOUT_MS || 10000),
  max: Number(process.env.DB_POOL_MAX || defaultPoolMax),
  keepAlive: true,
  keepAliveInitialDelayMillis: Number(process.env.DB_KEEPALIVE_INITIAL_DELAY_MS || 10000),
});

const originalQuery = pool.query.bind(pool) as (...args: any[]) => any;
const maxRetries = Number(process.env.DB_QUERY_RETRIES || 2);
const retryDelayMs = Number(process.env.DB_QUERY_RETRY_DELAY_MS || 250);

function isTransientDbError(err: any) {
  const code = err?.code || "";
  const message = String(err?.message || "").toLowerCase();
  return (
    ["57P01", "57P02", "57P03", "ECONNRESET", "ETIMEDOUT", "EPIPE"].includes(code) ||
    message.includes("terminating connection") ||
    message.includes("connection terminated unexpectedly") ||
    message.includes("server closed the connection unexpectedly")
  );
}

// Retry transient connection failures to avoid crashing requests on dropped connections.
(pool as any).query = async (...args: any[]) => {
  let attempt = 0;
  while (true) {
    try {
      return await originalQuery(...args);
    } catch (err) {
      attempt += 1;
      if (!isTransientDbError(err) || attempt > maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs * attempt));
    }
  }
};

// Test Database Connection on Start
pool.query("SELECT NOW()")
  .then(() => console.log("Database connected successfully."))
  .catch((err) => {
    console.error("Database connection failed:", err.message);
    console.log("Tip: Verify your Supabase DATABASE_URL, password, and network access.");
  });

pool.on("error", (err) => {
  console.error("Unexpected database client error:", err);
});

const keepAliveIntervalMs = Number(process.env.DB_KEEPALIVE_INTERVAL_MS || 300000);
if (keepAliveIntervalMs > 0) {
  const interval = setInterval(async () => {
    try {
      await pool.query("SELECT 1");
    } catch (err) {
      console.warn("Database keepalive failed:", err);
    }
  }, keepAliveIntervalMs);
  if (typeof interval.unref === "function") {
    interval.unref();
  }
}

export default pool;
