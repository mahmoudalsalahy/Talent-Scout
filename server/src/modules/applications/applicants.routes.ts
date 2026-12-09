import express, { Request, Response, NextFunction } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import {
  createApplicantPublic,
  createRecruiterApplicantUpload,
  listApplicantSubmissions,
  listMyApplicantSubmissions,
  updateApplicantStatus,
  batchUpdateStatus,
  startAiInterview,
  submitAiInterview,
  ensureAiInterview,
  getMyScreeningFeedback,
} from "./applicants.controller";
import { authenticateToken, optionalAuth } from "../../middlewares/auth.middleware";
import { requireRole } from "../../middlewares/role.middleware";
import { UserRole } from "@talentscout/shared";
import { validateRequest } from "../../middlewares/error.middleware";
import { publicApplicantValidators } from "./applicants.validators";
import { buildSafeFilename } from "../../config/storage";

const router = express.Router();

const uploadDir = path.join(process.cwd(), "uploads", "tmp");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (
    req: Request,
    file: Express.Multer.File,
    cb: (error: Error | null, destination: string) => void
  ) => {
    cb(null, uploadDir);
  },
  filename: (
    req: Request,
    file: Express.Multer.File,
    cb: (error: Error | null, filename: string) => void
  ) => {
    cb(null, buildSafeFilename(file.originalname));
  },
});

const allowedMimeTypes = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      return cb(new Error("Invalid file type. Only PDF, DOC, or DOCX files are allowed."));
    }
    return cb(null, true);
  },
});

router.post(
  "/",
  optionalAuth,
  upload.single("cv"),
  publicApplicantValidators,
  validateRequest,
  (req: Request, res: Response) => createApplicantPublic(req, res)
);

router.post(
  "/recruiter-upload",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  upload.single("cv"),
  publicApplicantValidators,
  validateRequest,
  (req: Request, res: Response) => createRecruiterApplicantUpload(req, res)
);

router.get(
  "/mine",
  authenticateToken,
  requireRole(UserRole.Applicant),
  (req: Request, res: Response) => listMyApplicantSubmissions(req, res)
);

router.get(
  "/mine/:submissionId/feedback",
  authenticateToken,
  requireRole(UserRole.Applicant),
  (req: Request, res: Response) => getMyScreeningFeedback(req, res)
);

router.get(
  "/submissions",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  (req: Request, res: Response) => listApplicantSubmissions(req, res)
);

router.get(
  "/",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  (req: Request, res: Response) => listApplicantSubmissions(req, res)
);

router.put(
  "/:id/status",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  (req: Request, res: Response) => updateApplicantStatus(req, res)
);

router.post(
  "/:submissionId/start-ai-interview",
  authenticateToken,
  requireRole(UserRole.Applicant),
  (req: Request, res: Response) => startAiInterview(req, res)
);

router.post(
  "/mine/:submissionId/ensure-ai-interview",
  authenticateToken,
  requireRole(UserRole.Applicant),
  (req: Request, res: Response) => ensureAiInterview(req, res)
);

router.post(
  "/:submissionId/submit-ai-interview",
  authenticateToken,
  requireRole(UserRole.Applicant),
  (req: Request, res: Response) => submitAiInterview(req, res)
);

router.put(
  "/batch-status",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  (req: Request, res: Response) => batchUpdateStatus(req, res)
);

router.use(
  (err: Error, req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ message: "File too large. Max size is 5MB." });
      }
      return res.status(400).json({ message: err.message });
    }
    if (err?.message?.startsWith("Invalid file type")) {
      return res.status(400).json({ message: err.message });
    }
    return next(err);
  }
);

export default router;
