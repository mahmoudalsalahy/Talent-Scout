import { Router } from "express";
import { authenticateToken } from "../../middlewares/auth.middleware";
import { requireRole } from "../../middlewares/role.middleware";
import { UserRole } from "@talentscout/shared";
import { getRecruiterAnalytics, getActivityFeed } from "./analytics.controller";

const router = Router();

router.get(
  "/recruiter",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  getRecruiterAnalytics
);

router.get(
  "/activity",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  getActivityFeed
);

export default router;
