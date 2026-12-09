import express, { Request, Response } from "express";
import { authenticateToken } from "../../middlewares/auth.middleware";
import { requireRole } from "../../middlewares/role.middleware";
import { UserRole } from "@talentscout/shared";
import { generateFeedbackToken, getFeedbackByToken } from "./feedback.controller";

const router = express.Router();

// HR generates a feedback link (authenticated)
router.post(
  "/generate",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  (req: Request, res: Response) => generateFeedbackToken(req, res)
);

// Candidate views feedback (public, no auth)
router.get(
  "/:token",
  (req: Request, res: Response) => getFeedbackByToken(req, res)
);

export default router;
