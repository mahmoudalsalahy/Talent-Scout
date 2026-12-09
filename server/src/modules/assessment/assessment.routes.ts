import express from "express";
import { authenticateToken } from "../../middlewares/auth.middleware";
import { requireRole } from "../../middlewares/role.middleware";
import { UserRole } from "@talentscout/shared";
import {
  createAssessment,
  generateQuizQuestions,
  getAssessmentsBySubmission,
  getAssessmentById,
  updateAssessmentStatus,
  deleteAssessment,
  startAssessmentAsApplicant,
  submitAssessmentAsApplicant,
} from "./assessment.controller";

const router = express.Router();

router.post(
  "/",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  createAssessment
);

router.get(
  "/submission/:submissionId",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  getAssessmentsBySubmission
);

router.post(
  "/generate-quiz",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  generateQuizQuestions
);

router.post(
  "/:id/start",
  authenticateToken,
  requireRole(UserRole.Applicant),
  startAssessmentAsApplicant
);

router.post(
  "/:id/submit",
  authenticateToken,
  requireRole(UserRole.Applicant),
  submitAssessmentAsApplicant
);

router.get(
  "/:id",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  getAssessmentById
);

router.patch(
  "/:id/status",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  updateAssessmentStatus
);

router.delete(
  "/:id",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  deleteAssessment
);

export default router;
