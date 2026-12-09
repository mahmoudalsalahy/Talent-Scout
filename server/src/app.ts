import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { config } from "./config/env";
import db from "./config/db";
import authRoutes from "./modules/auth/auth.routes";
import applicantsRoutes from "./modules/applications/applicants.routes";
import screeningRoutes from "./modules/screening/screening.routes";
import applicantScreeningRoutes from "./modules/applications/applicant-screening.routes";
import jobsRoutes from "./modules/jobs/jobs.routes";
import companiesRoutes from "./modules/companies/companies.routes";
import companyRequestsRoutes from "./modules/company-requests/company-requests.routes";
import adminRoutes from "./modules/admin/admin.routes";
import assessmentRoutes from "./modules/assessment/assessment.routes";
import interviewRoutes from "./modules/interview/interview.routes";
import interviewAiRoutes from "./modules/interview-ai/interview-ai.routes";
import notificationsRoutes from "./modules/notifications/notifications.routes";
import analyticsRoutes from "./modules/analytics/analytics.routes";
import feedbackRoutes from "./modules/feedback/feedback.routes";
import { errorMiddleware } from "./middlewares/error.middleware";

const app = express();
app.set("trust proxy", 1);

// === Security Middleware ===
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        connectSrc: ["'self'", "https:", "http://localhost:*", "ws://localhost:*"],
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: false,
  })
);

// Global rate limiter — intentionally loose. It exists as a coarse
// abuse safety net only; sensitive endpoints have their own per-route
// limiters (e.g. login bruteforce protection in auth.middleware.ts).
// A typical authenticated SPA page load fans out to 6–10 API calls
// (auth/me, jobs, applicants, notifications, analytics, …), so a low
// limit here breaks normal usage without adding meaningful security.
const globalLimiter = rateLimit({
  windowMs: config.rateLimitWindowMs,
  max: config.rateLimitMax,
  message: { message: "Too many requests, please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
  // Don't count CORS preflight against the user's quota.
  skip: (req) => {
    if (req.method === "OPTIONS") return true;
    // In development the SPA is reloaded constantly (HMR + StrictMode
    // double-mount), which artificially inflates request counts.
    if (config.nodeEnv !== "production") return true;
    return false;
  },
});
app.use(globalLimiter);

const corsOriginFn = (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
  if (!origin) return callback(null, true);
  if (config.nodeEnv !== "production" && /\.replit\.dev$/.test(origin)) {
    return callback(null, true);
  }
  if (config.corsOrigins.includes(origin)) return callback(null, true);
  callback(null, false);
};

app.use(
  cors({
    origin: corsOriginFn,
    credentials: true,
  })
);
app.use(express.json({ limit: "1mb" }));

// === Health Check ===
app.get("/api/health", async (_req, res) => {
  let dbConnected = false;
  try {
    await db.query("SELECT 1");
    dbConnected = true;
  } catch {
    // DB is down — report it but don't crash.
  }
  res.status(dbConnected ? 200 : 503).json({
    status: dbConnected ? "ok" : "degraded",
    uptime: Math.floor(process.uptime()),
    dbConnected,
  });
});

// === Routes ===
app.use("/api/auth", authRoutes);
app.use("/api/applicants", applicantsRoutes);
app.use("/api/screening", screeningRoutes);
app.use("/api/applicant-screening", applicantScreeningRoutes);
app.use("/api/jobs", jobsRoutes);
app.use("/api/companies", companiesRoutes);
app.use("/api/company-requests", companyRequestsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/assessment", assessmentRoutes);
app.use("/api/interview", interviewRoutes);
app.use("/api/interview-ai", interviewAiRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/feedback", feedbackRoutes);

app.use(errorMiddleware);

export default app;
