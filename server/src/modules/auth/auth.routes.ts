import { Router, Request, Response } from "express";
import multer from "multer";
import { AuthController } from "./auth.controller";
import { authenticateToken, authRateLimiter } from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/error.middleware";
import { requireRole } from "../../middlewares/role.middleware";
import { UserRole } from "@talentscout/shared";
import {
  googleAuthValidators,
  loginValidators,
  profileUpdateValidators,
  registerValidators,
} from "./auth.validators";

const router = Router();
const authController = new AuthController();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

// --- 2. Route Definitions ---

// === Public Routes ===

// Register Route
router.post(
  "/register",
  authRateLimiter,
  registerValidators,
  validateRequest,
  (req: Request, res: Response) => authController.register(req, res)
);

// Login Route
router.post(
  "/login",
  authRateLimiter,
  loginValidators,
  validateRequest,
  (req: Request, res: Response) => authController.login(req, res)
);

// Google OAuth Route
router.post(
  "/google",
  authRateLimiter,
  googleAuthValidators,
  validateRequest,
  (req: Request, res: Response) => authController.googleAuth(req, res)
);

// === Protected Routes ===

router.get(
  "/dashboard-data",
  authenticateToken,
  requireRole(UserRole.Recruiter, UserRole.Applicant),
  (req: Request, res: Response) => authController.getDashboardData(req, res)
);

router.put(
  "/profile",
  authenticateToken,
  profileUpdateValidators,
  validateRequest,
  (req: Request, res: Response) => authController.updateProfile(req, res)
);

// POST route for profile (same as PUT)
router.post(
  "/profile",
  authenticateToken,
  profileUpdateValidators,
  validateRequest,
  (req: Request, res: Response) => authController.updateProfile(req, res)
);

router.post(
  "/profile/image",
  authenticateToken,
  upload.single("image"),
  (req: Request, res: Response) => authController.uploadProfileImage(req, res)
);

router.post(
  "/profile/cv",
  authenticateToken,
  requireRole(UserRole.Applicant),
  upload.single("cv"),
  (req: Request, res: Response) => authController.uploadProfileCv(req, res)
);

export default router;
