/**
 * Interview AI Routes
 *
 * All routes under /api/interview-ai/* are proxied to the Interview AI Engine (port 8001).
 */

import express from "express";
import { authenticateToken } from "../../middlewares/auth.middleware";
import { requireRole } from "../../middlewares/role.middleware";
import { UserRole } from "@talentscout/shared";
import {
  healthCheck,
  createJob,
  getJobs,
  getJobInfo,
  createCandidate,
  listCandidates,
  computeScores,
  getTaskStatus,
  getUserScores,
  proxyUpload,
} from "./interview-ai.controller";

const router = express.Router();

// ── Public ───────────────────────────────────────────────────────────────────
router.get("/health", healthCheck);

// ── Recruiter endpoints ──────────────────────────────────────────────────────
router.post(
  "/jobs",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  createJob
);

router.get(
  "/jobs",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  getJobs
);

router.get(
  "/jobs/:jobId/candidates",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  listCandidates
);

router.post(
  "/compute-scores",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  computeScores
);

router.get(
  "/task-status/:userId/:jobId",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  getTaskStatus
);

router.post(
  "/scores",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  getUserScores
);

// ── Public candidate-facing endpoints ────────────────────────────────────────
// External candidates (no Talent Scout account) access these to participate in
// AI video interviews. No authentication required (S2-2).

// Fetch job details (questions, company, etc.) so the interview room can render.
router.get("/jobs/:jobId", getJobInfo);

// Register a new candidate profile for a job.
router.post("/candidates", createCandidate);

// Upload proxy: CV and video uploads forwarded to interview AI engine.
// Matches /upload/user/upload-CV, /upload/user/upload-video, etc.
router.all("/upload/*path", proxyUpload);

export default router;
