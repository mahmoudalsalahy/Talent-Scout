import express, { Request, Response, NextFunction } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { authenticateToken } from "../../middlewares/auth.middleware";
import { requireRole } from "../../middlewares/role.middleware";
import { UserRole } from "@talentscout/shared";
import { buildSafeFilename } from "../../config/storage";
import {
  createScreeningRun,
  getLatestScreeningRun,
  getSubmissionScreeningSummary,
  getScreeningRunResults,
  getScreeningRunStatus,
  updateScreeningDecision,
  batchApproveScreeningDecisions,
} from "./screening.controller";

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

const allowedMimeTypes = new Set(["application/pdf"]);

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      return cb(new Error("Invalid file type. Only PDF files are allowed."));
    }
    return cb(null, true);
  },
});

router.post(
  "/runs",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  upload.array("cvs", 50),
  (req: Request, res: Response) => createScreeningRun(req, res)
);

router.get(
  "/runs/latest",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  (req: Request, res: Response) => getLatestScreeningRun(req, res)
);

router.get(
  "/submissions/:id/latest",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  (req: Request, res: Response) => getSubmissionScreeningSummary(req, res)
);

router.get(
  "/runs/:id",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  (req: Request, res: Response) => getScreeningRunStatus(req, res)
);

router.get(
  "/runs/:id/results",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  (req: Request, res: Response) => getScreeningRunResults(req, res)
);

// batch-approve must come before /:id so Express doesn't match "batch-approve" as an id param
router.post(
  "/decisions/batch-approve",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  (req: Request, res: Response) => batchApproveScreeningDecisions(req, res)
);

router.put(
  "/decisions/:id",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  (req: Request, res: Response) => updateScreeningDecision(req, res)
);

router.use(
  (err: Error, req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ message: "File too large. Max size is 10MB." });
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
