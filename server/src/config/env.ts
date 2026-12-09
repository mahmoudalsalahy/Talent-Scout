import dotenv from "dotenv";
import fs from "fs";
import path from "path";

// override: true makes the server's own .env authoritative over any pre-existing
// shell/process/Docker env var, so a stale ambient value (e.g. INTERNAL_API_KEY,
// JWT_SECRET, DATABASE_URL) can't silently shadow the configured one.
const envPaths = [
  path.resolve(process.cwd(), ".env"),
  path.resolve(process.cwd(), "server/.env"),
  path.resolve(__dirname, "../../.env"),
];

for (const envPath of envPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: true, quiet: true });
  }
}

dotenv.config({ override: true, quiet: true });


function parseIntOrDefault(value: string | undefined, fallback: number) {
  if (!value || !value.trim()) {
    return fallback;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const databaseUrl =
  process.env.DATABASE_URL || "";

const nodeEnv = process.env.NODE_ENV || "development";
const aiModeRaw = (process.env.AI_MODE || "queue").toLowerCase();

export type AiMode = "sync" | "queue";
export type JobPostProvider = "qwen" | "gemini" | "deepseek" | "glm" | "openrouter" | "groq";

const aiMode: AiMode = aiModeRaw === "queue" ? "queue" : "sync";
const jobPostProviderRaw = (process.env.JOB_POST_PROVIDER || "qwen").trim().toLowerCase();
const jobPostProvider: JobPostProvider =
  jobPostProviderRaw === "gemini" ? "gemini" : jobPostProviderRaw === "deepseek" ? "deepseek" : jobPostProviderRaw === "glm" ? "glm" : jobPostProviderRaw === "openrouter" ? "openrouter" : jobPostProviderRaw === "groq" ? "groq" : "qwen";
const defaultJobPostGenerationTimeoutMs = jobPostProvider === "qwen" || jobPostProvider === "groq" ? 45000 : 8000;

// Validate required environment variables
if (!process.env.JWT_SECRET) {
  if (nodeEnv === "development") {
    console.warn("Warning: JWT_SECRET not set in .env file. Using a dev fallback.");
  } else {
    console.error("Error: JWT_SECRET is required for production environments.");
    process.exit(1);
  }
}

if (!databaseUrl) {
  console.error("Error: DATABASE_URL is required in .env file");
  process.exit(1);
}

if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.warn("Warning: Supabase storage is not configured. CV uploads will fail.");
}

// Handle proxy for university/corporate networks
if (process.env.HTTP_PROXY || process.env.HTTPS_PROXY) {
  console.log(" Proxy detected:", process.env.HTTP_PROXY || process.env.HTTPS_PROXY);
}

export const config = {
  port: parseIntOrDefault(process.env.PORT, 3000),
  jwtSecret: process.env.JWT_SECRET || (nodeEnv === "development" ? "dev-insecure-secret" : ""),
  databaseUrl,
  nodeEnv,
  aiMode,
  aiEngineUrl: process.env.AI_ENGINE_URL || "http://127.0.0.1:8000",
  aiEngineTimeoutMs: parseIntOrDefault(process.env.AI_ENGINE_TIMEOUT_MS, 120000),
  interviewAiEngineUrl:
    process.env.INTERVIEW_AI_ENGINE_URL || "http://127.0.0.1:8001",
  interviewAiEngineTimeoutMs: parseIntOrDefault(
    process.env.INTERVIEW_AI_ENGINE_TIMEOUT_MS,
    300000
  ),
  jobPostProvider,
  qwenApiKey: process.env.QWEN_API_KEY || process.env.DASHSCOPE_API_KEY || "",
  qwenApiBaseUrl:
    process.env.QWEN_API_BASE_URL ||
    process.env.DASHSCOPE_API_BASE_URL ||
    "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions",
  geminiApiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || "",
  deepseekApiKey: process.env.DEEPSEEK_API_KEY || "",
  deepseekApiBaseUrl:
    process.env.DEEPSEEK_API_BASE_URL || "https://api.deepseek.com/v1/chat/completions",
  glmApiKey: process.env.GLM_API_KEY || "",
  glmApiBaseUrl: process.env.GLM_API_BASE_URL || "https://open.bigmodel.cn/api/paas/v4/chat/completions",
  openrouterApiKey: process.env.OPENROUTER_API_KEY || "",
  openrouterApiBaseUrl: process.env.OPENROUTER_API_BASE_URL || "https://openrouter.ai/api/v1/chat/completions",
  groqApiKey: process.env.GROQ_API_KEY || "",
  groqApiBaseUrl:
    process.env.GROQ_API_BASE_URL || "https://api.groq.com/openai/v1/chat/completions",
  groqModel: process.env.GROQ_MODEL || "qwen/qwen3-32b",
  groqFallbackModel: process.env.GROQ_FALLBACK_MODEL || "llama-3.3-70b-versatile",
  groqFallbackModels:
    (process.env.GROQ_FALLBACK_MODELS || "llama-3.1-8b-instant")
      .split(",")
      .map((model) => model.trim())
      .filter(Boolean),
  jobPostModel:
    process.env.JOB_POST_MODEL ||
    (jobPostProvider === "qwen" ? "qwen-plus" : jobPostProvider === "deepseek" ? "deepseek-chat" : jobPostProvider === "glm" ? "glm-4" : jobPostProvider === "openrouter" ? "google/gemini-2.5-flash" : jobPostProvider === "groq" ? (process.env.GROQ_MODEL || "qwen/qwen3-32b") : "gemini-2.5-flash"),
  jobPostGenerationTimeoutMs: parseIntOrDefault(
    process.env.JOB_POST_GENERATION_TIMEOUT_MS,
    defaultJobPostGenerationTimeoutMs
  ),
  redisHost: process.env.REDIS_HOST || "127.0.0.1",
  redisPort: parseIntOrDefault(process.env.REDIS_PORT, 6379),
  redisPassword: process.env.REDIS_PASSWORD || undefined,
  redisDb: parseIntOrDefault(process.env.REDIS_DB, 0),
  screeningQueueAttempts: parseIntOrDefault(process.env.SCREENING_QUEUE_ATTEMPTS, 3),
  screeningQueueBackoffMs: parseIntOrDefault(process.env.SCREENING_QUEUE_BACKOFF_MS, 5000),
  screeningQueueConcurrency: parseIntOrDefault(process.env.SCREENING_QUEUE_CONCURRENCY, 2),
  // Assessment auto-pass: ratio of auto-graded (MCQ) answers a candidate must get
  // right to be auto-advanced to the interview stage. Integer percent in env (0-100).
  assessmentPassThreshold:
    Math.min(Math.max(parseIntOrDefault(process.env.ASSESSMENT_PASS_THRESHOLD, 60), 0), 100) / 100,
  // Google OAuth
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  // Supabase Storage
  supabaseUrl: process.env.SUPABASE_URL || "",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  supabaseStorageBucket: process.env.SUPABASE_STORAGE_BUCKET || "talent-scout-resumes",
  supabaseSignedUrlTtlSeconds: parseIntOrDefault(process.env.SUPABASE_SIGNED_URL_TTL, 3600),
  corsOrigins: (() => {
    const defaults = [
      "http://localhost:5173",
      "http://localhost:5174",
      "http://localhost:5000",
      "http://localhost:3000",
      "http://127.0.0.1:5173",
      "http://127.0.0.1:5174",
      "http://127.0.0.1:5000",
      "http://127.0.0.1:3000",
    ];
    if (process.env.FRONTEND_URL) {
      defaults.push(process.env.FRONTEND_URL);
    }
    const replitDomain = process.env.REPLIT_DEV_DOMAIN;
    if (replitDomain) {
      defaults.push(`https://${replitDomain}`);
    }
    const configured = (process.env.CORS_ORIGINS || "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean);
    return configured.length ? configured : defaults;
  })(),
  rateLimitWindowMs: parseIntOrDefault(
    process.env.RATE_LIMIT_WINDOW_MS,
    15 * 60 * 1000
  ),
  rateLimitMax: parseIntOrDefault(process.env.RATE_LIMIT_MAX, 1000),
  // TLS (optional)
  tlsKeyPath: process.env.TLS_KEY_PATH || "",
  tlsCertPath: process.env.TLS_CERT_PATH || "",
  tlsCaPath: process.env.TLS_CA_PATH || "",
  // Email (SMTP) — leave SMTP_HOST empty to run with delivery disabled.
  smtpHost: process.env.SMTP_HOST || "",
  smtpPort: parseIntOrDefault(process.env.SMTP_PORT, 587),
  smtpSecure: String(process.env.SMTP_SECURE || "").toLowerCase() === "true",
  smtpUser: process.env.SMTP_USER || "",
  smtpPass: process.env.SMTP_PASS || "",
  emailFrom:
    process.env.EMAIL_FROM ||
    process.env.SMTP_USER ||
    "Talent Scout <no-reply@talentscout.dev>",
};
