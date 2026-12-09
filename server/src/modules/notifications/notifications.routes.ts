import express from "express";
import { authenticateToken } from "../../middlewares/auth.middleware";
import { requireRole } from "../../middlewares/role.middleware";
import { UserRole } from "@talentscout/shared";
import {
  sendNotification,
  getMyNotifications,
  markMyNotificationsRead,
  getMyUnreadCount,
  markMyNotificationRead,
  getInboxNotifications,
  markInboxRead,
  getInboxUnreadCount,
  markInboxNotificationRead,
  getNotificationsBySubmission,
  listNotifications,
} from "./notifications.controller";

const router = express.Router();

router.post(
  "/send",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  sendNotification
);

router.get(
  "/mine",
  authenticateToken,
  requireRole(UserRole.Applicant),
  getMyNotifications
);

router.post(
  "/mine/read-all",
  authenticateToken,
  requireRole(UserRole.Applicant),
  markMyNotificationsRead
);

router.get(
  "/mine/unread-count",
  authenticateToken,
  requireRole(UserRole.Applicant),
  getMyUnreadCount
);

router.post(
  "/mine/:id/read",
  authenticateToken,
  requireRole(UserRole.Applicant),
  markMyNotificationRead
);

// In-app inbox for recruiters and admins (admin passes via superuser override).
router.get(
  "/inbox",
  authenticateToken,
  requireRole(UserRole.Recruiter, UserRole.Admin),
  getInboxNotifications
);

router.post(
  "/inbox/read-all",
  authenticateToken,
  requireRole(UserRole.Recruiter, UserRole.Admin),
  markInboxRead
);

router.get(
  "/inbox/unread-count",
  authenticateToken,
  requireRole(UserRole.Recruiter, UserRole.Admin),
  getInboxUnreadCount
);

router.post(
  "/inbox/:id/read",
  authenticateToken,
  requireRole(UserRole.Recruiter, UserRole.Admin),
  markInboxNotificationRead
);

router.get(
  "/submission/:submissionId",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  getNotificationsBySubmission
);

router.get(
  "/",
  authenticateToken,
  requireRole(UserRole.Admin),
  listNotifications
);

export default router;
