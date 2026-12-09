/**
 * Interview AI Controller
 *
 * Proxies requests from the React client to the Interview AI Engine (port 8001).
 * Ownership is tracked in `interview_ai_job_owners` so each recruiter only sees
 * and operates on their own jobs.
 */

import { RequestHandler } from "express";
import pool from "../../config/db";
import {
  interviewAiHealth,
  interviewAiCreateJob,
  interviewAiGetJobs,
  interviewAiGetJobInfo,
  interviewAiCreateUser,
  interviewAiListUsers,
  interviewAiComputeScores,
  interviewAiTaskStatus,
  interviewAiGetUserScores,
  InterviewAiError,
} from "../../services/interviewAiClient";
import { config } from "../../config/env";

// ── Helpers ───────────────────────────────────────────────────────────────────

async function ownsAiJob(aiJobId: number, recruiterUserId: string): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1 FROM interview_ai_job_owners
     WHERE ai_job_id = $1 AND recruiter_user_id = $2`,
    [aiJobId, recruiterUserId]
  );
  return result.rows.length > 0;
}

function toErrorResponse(err: unknown): { status: number; message: string } {
  if (err instanceof InterviewAiError) {
    return { status: err.statusCode || 500, message: err.message };
  }
  return {
    status: 500,
    message: err instanceof Error ? err.message : "Internal server error",
  };
}

// ── Health check ──────────────────────────────────────────────────────────────

export const healthCheck: RequestHandler = async (_req, res) => {
  try {
    const result = await interviewAiHealth();
    return res.json(result);
  } catch (err) {
    return res.status(503).json({
      status: "unavailable",
      message: err instanceof Error ? err.message : "Interview AI engine offline",
    });
  }
};

// ── Job management (Recruiter) ────────────────────────────────────────────────

export const createJob: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { title, description, salary, company, job_type, questions } = req.body ?? {};

    // Validate required fields before touching the AI engine (S2-6).
    if (
      !String(title || "").trim() ||
      !String(description || "").trim() ||
      !String(company || "").trim() ||
      !String(job_type || "").trim()
    ) {
      return res.status(400).json({
        message: "title, description, company, and job_type are required.",
      });
    }
    const salaryNum = Number(salary);
    if (!Number.isFinite(salaryNum) || salaryNum <= 0) {
      return res.status(400).json({ message: "salary must be a positive number." });
    }
    if (!Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({ message: "At least one interview question is required." });
    }

    const result = (await interviewAiCreateJob(req.body)) as any;

    // Record ownership so getJobs / computeScores / scores can enforce per-recruiter
    // isolation — the AI engine has no concept of ownership (S2-3, S2-4, S2-6).
    if (result?.id) {
      await pool.query(
        `INSERT INTO interview_ai_job_owners (ai_job_id, recruiter_user_id)
         VALUES ($1, $2)
         ON CONFLICT (ai_job_id) DO NOTHING`,
        [result.id, user.userId]
      );
    }

    return res.status(201).json(result);
  } catch (err) {
    console.error("interview-ai createJob error:", err);
    const { status, message } = toErrorResponse(err);
    return res.status(status).json({ message });
  }
};

export const getJobs: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;

    // Only return jobs this recruiter created — the AI engine returns all jobs
    // from all recruiters and has no per-user filter (S2-3).
    const owned = await pool.query(
      `SELECT ai_job_id FROM interview_ai_job_owners WHERE recruiter_user_id = $1`,
      [user.userId]
    );
    if (owned.rows.length === 0) {
      return res.json({ jobs: [] });
    }

    const ownedIds = new Set(owned.rows.map((r: any) => Number(r.ai_job_id)));
    const allJobs = (await interviewAiGetJobs()) as any;
    const filtered = (allJobs?.jobs ?? []).filter((j: any) => ownedIds.has(j.id));
    return res.json({ jobs: filtered });
  } catch (err) {
    console.error("interview-ai getJobs error:", err);
    const { status, message } = toErrorResponse(err);
    return res.status(status).json({ message });
  }
};

export const getJobInfo: RequestHandler = async (req, res) => {
  try {
    const rawJobId =
      req.params.jobId ||
      (Array.isArray(req.query.job_id) ? req.query.job_id[0] : req.query.job_id) ||
      "";
    const jobId = parseInt(String(rawJobId), 10);
    if (!Number.isFinite(jobId)) {
      return res.status(400).json({ message: "Valid job_id is required" });
    }
    const result = await interviewAiGetJobInfo(jobId);
    return res.json(result);
  } catch (err) {
    console.error("interview-ai getJobInfo error:", err);
    const { status, message } = toErrorResponse(err);
    return res.status(status).json({ message });
  }
};

// ── Candidate management ──────────────────────────────────────────────────────

// No auth required — external candidates (no account) call this to register
// themselves for a video interview (S2-2).
// NOTE: Rate limiting via express-rate-limit is deferred (requires adding a
// dependency) — input validation alone closes the primary bot-registration
// attack vector (ISSUE-051).
export const createCandidate: RequestHandler = async (req, res) => {
  try {
    const { name, email } = req.body || {};

    // Validate required fields to prevent bot registrations (ISSUE-051)
    if (!name || typeof name !== "string" || name.trim().length === 0 || name.trim().length > 100) {
      return res.status(400).json({ message: "name must be a non-empty string (max 100 characters)" });
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || typeof email !== "string" || !emailRegex.test(email.trim())) {
      return res.status(400).json({ message: "A valid email address is required" });
    }

    const result = await interviewAiCreateUser(req.body);
    return res.status(201).json(result);
  } catch (err) {
    console.error("interview-ai createCandidate error:", err);
    const { status, message } = toErrorResponse(err);
    return res.status(status).json({ message });
  }
};

export const listCandidates: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const jobId = parseInt(String(req.params.jobId || ""), 10);
    if (!Number.isFinite(jobId)) {
      return res.status(400).json({ message: "Valid job_id is required" });
    }
    if (!(await ownsAiJob(jobId, user.userId))) {
      return res.status(404).json({ message: "Interview job not found." });
    }
    const result = await interviewAiListUsers(jobId);
    return res.json(result);
  } catch (err) {
    console.error("interview-ai listCandidates error:", err);
    const { status, message } = toErrorResponse(err);
    return res.status(status).json({ message });
  }
};

// ── Upload proxy (CV + Video) ─────────────────────────────────────────────────

// No auth required — external candidates upload their own files (S2-2).
// Size and content-type are validated here; the AI engine validates the actual
// file contents.
const UPLOAD_MAX_BYTES = 500 * 1024 * 1024; // 500 MB

export const proxyUpload: RequestHandler = async (req, res) => {
  try {
    const params = req.params as Record<string, string | string[] | undefined>;
    const pathParam = params.path ?? params[0];
    const targetPath = Array.isArray(pathParam) ? pathParam.join("/") : pathParam;
    if (!targetPath) {
      return res.status(400).json({ message: "Upload target path is required" });
    }

    // Reject oversized uploads using Content-Length (S2-9).
    const contentLength = Number(req.headers["content-length"]);
    if (Number.isFinite(contentLength) && contentLength > UPLOAD_MAX_BYTES) {
      return res.status(413).json({ message: "File too large. Maximum upload size is 500 MB." });
    }

    // File uploads must use multipart/form-data (S2-9).
    const contentType = req.headers["content-type"] || "";
    if (!contentType.includes("multipart/form-data")) {
      return res.status(400).json({ message: "Upload requests must use multipart/form-data." });
    }

    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(req.query)) {
      if (Array.isArray(value)) {
        for (const item of value) {
          if (item !== undefined) query.append(key, String(item));
        }
      } else if (value !== undefined) {
        query.append(key, String(value));
      }
    }
    const queryString = query.toString();
    const fullPath = `/${targetPath}${queryString ? `?${queryString}` : ""}`;
    const aiUrl = `${config.interviewAiEngineUrl.replace(/\/$/, "")}${fullPath}`;

    // Add timeout + internal auth token — the old inline fetch omitted both (S2-5).
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), config.interviewAiEngineTimeoutMs);
    const internalToken = process.env.INTERNAL_API_KEY || "";

    const headers: Record<string, string> = { "content-type": contentType };
    if (internalToken) headers["X-Internal-Token"] = internalToken;

    try {
      const fetchRes = await fetch(aiUrl, {
        method: req.method,
        headers,
        body: req.method !== "GET" && req.method !== "HEAD" ? req : undefined,
        duplex: "half",
        signal: controller.signal,
      } as any);

      const ct = fetchRes.headers.get("content-type") || "";
      const body = ct.includes("application/json")
        ? await fetchRes.json().catch(() => null)
        : await fetchRes.text().catch(() => null);

      return res.status(fetchRes.status).json(body);
    } finally {
      clearTimeout(timeout);
    }
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return res.status(504).json({ message: "Upload timed out. Please try again." });
    }
    console.error("interview-ai proxyUpload error:", err);
    return res.status(502).json({
      message: err instanceof Error ? err.message : "Upload proxy failed",
    });
  }
};

// ── Score computation & results (Recruiter) ───────────────────────────────────

export const computeScores: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const jobId = Number(req.body?.job_id);
    if (!Number.isFinite(jobId)) {
      return res.status(400).json({ message: "job_id is required." });
    }
    // Prevent a recruiter from triggering analysis on another recruiter's job (S2-4).
    if (!(await ownsAiJob(jobId, user.userId))) {
      return res.status(404).json({ message: "Interview job not found." });
    }
    const result = await interviewAiComputeScores(req.body);
    return res.status(202).json(result);
  } catch (err) {
    console.error("interview-ai computeScores error:", err);
    const { status, message } = toErrorResponse(err);
    return res.status(status).json({ message });
  }
};

export const getTaskStatus: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const userId = parseInt(String(req.params.userId || ""), 10);
    const jobId = parseInt(String(req.params.jobId || ""), 10);
    if (!Number.isFinite(userId) || !Number.isFinite(jobId)) {
      return res.status(400).json({ message: "Valid userId and jobId are required" });
    }
    // Ownership check (S2-4).
    if (!(await ownsAiJob(jobId, user.userId))) {
      return res.status(404).json({ message: "Interview job not found." });
    }
    const result = await interviewAiTaskStatus(userId, jobId);
    return res.json(result);
  } catch (err) {
    console.error("interview-ai getTaskStatus error:", err);
    const { status, message } = toErrorResponse(err);
    return res.status(status).json({ message });
  }
};

export const getUserScores: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const jobId = Number(req.body?.job_id);
    if (!Number.isFinite(jobId)) {
      return res.status(400).json({ message: "job_id is required." });
    }
    // Ownership check (S2-4).
    if (!(await ownsAiJob(jobId, user.userId))) {
      return res.status(404).json({ message: "Interview job not found." });
    }
    const result = await interviewAiGetUserScores(req.body);
    return res.json(result);
  } catch (err) {
    console.error("interview-ai getUserScores error:", err);
    const { status, message } = toErrorResponse(err);
    return res.status(status).json({ message });
  }
};
