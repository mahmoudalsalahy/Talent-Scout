import { Router } from "express";
import { JobsController } from "./jobs.controller";
import { authenticateToken } from "../../middlewares/auth.middleware";
import { requireRole } from "../../middlewares/role.middleware";
import { UserRole } from "@talentscout/shared";

const router = Router();
const jobsController = new JobsController();

// Public routes
router.get("/", jobsController.getPublicJobs.bind(jobsController));

// Recruiter routes
router.post("/", authenticateToken, requireRole(UserRole.Recruiter), jobsController.createJob.bind(jobsController));
router.get("/my-jobs", authenticateToken, requireRole(UserRole.Recruiter), jobsController.getMyJobs.bind(jobsController));
router.post("/generate", authenticateToken, requireRole(UserRole.Recruiter), jobsController.generateJobDraft.bind(jobsController));
router.get("/:id", authenticateToken, requireRole(UserRole.Recruiter), jobsController.getJobById.bind(jobsController));
router.put("/:id", authenticateToken, requireRole(UserRole.Recruiter), jobsController.updateJob.bind(jobsController));
router.post("/:id/invite-to-ai-interview", authenticateToken, requireRole(UserRole.Recruiter), jobsController.inviteToAiInterview.bind(jobsController));
router.delete("/:id", authenticateToken, requireRole(UserRole.Recruiter), jobsController.deleteJob.bind(jobsController));

export default router;
