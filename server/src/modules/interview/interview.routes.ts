import express from "express";
import { authenticateToken } from "../../middlewares/auth.middleware";
import { requireRole } from "../../middlewares/role.middleware";
import { UserRole } from "@talentscout/shared";
import {
  createInterviewSlot,
  getInterviewsBySubmission,
  getInterviewById,
  updateInterviewStatus,
  deleteInterviewSlot,
  // Availability window handlers (Recruiter)
  createAvailabilityWindow,
  getAvailabilityWindows,
  updateAvailabilityWindow,
  deleteAvailabilityWindow,
  // Calendar handlers (Recruiter)
  getCalendar,
  // Booking token handlers
  createBookingToken,
  resolveBookingToken,
  bookViaToken,
  // Applicant self-service
  getOpenSlotsAuthenticated,
  bookAuthenticated,
  // Reschedule (Recruiter + Applicant)
  rescheduleInterviewSlot,
  // Cancel (Applicant)
  cancelMyBooking,
  // ICS export (Recruiter)
  getCalendarIcs,
} from "./interview.controller";

const router = express.Router();

// ============================================================
// Static routes — must come before parameterized routes
// ============================================================

// Availability windows (Recruiter)
router.get(
  "/availability",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  getAvailabilityWindows
);
router.post(
  "/availability",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  createAvailabilityWindow
);
router.put(
  "/availability/:id",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  updateAvailabilityWindow
);
router.delete(
  "/availability/:id",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  deleteAvailabilityWindow
);

// Calendar (Recruiter)
router.get(
  "/calendar",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  getCalendar
);

// Applicant open-slots and self-booking
router.get(
  "/open-slots",
  authenticateToken,
  requireRole(UserRole.Applicant),
  getOpenSlotsAuthenticated
);
router.post(
  "/book",
  authenticateToken,
  requireRole(UserRole.Applicant),
  bookAuthenticated
);

// Booking token creation (Recruiter)
router.post(
  "/booking-token",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  createBookingToken
);

// Public booking token resolution and booking (NO auth middleware)
router.get("/booking/:token", resolveBookingToken);
router.post("/booking/:token", bookViaToken);

// ============================================================
// Existing routes (keep as-is — order preserved)
// ============================================================

router.post(
  "/",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  createInterviewSlot
);

router.get(
  "/submission/:submissionId",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  getInterviewsBySubmission
);

router.get(
  "/:id",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  getInterviewById
);

router.patch(
  "/:id/status",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  updateInterviewStatus
);

router.delete(
  "/:id",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  deleteInterviewSlot
);

// ============================================================
// New parameterized routes (after existing)
// ============================================================

// Reschedule — accessible by both Recruiter and Applicant
router.patch(
  "/:id/reschedule",
  authenticateToken,
  requireRole(UserRole.Recruiter, UserRole.Applicant),
  rescheduleInterviewSlot
);

// Cancel — Applicant only
router.patch(
  "/:id/cancel",
  authenticateToken,
  requireRole(UserRole.Applicant),
  cancelMyBooking
);

// ICS export — Recruiter only
router.get(
  "/:id/calendar.ics",
  authenticateToken,
  requireRole(UserRole.Recruiter),
  getCalendarIcs
);

export default router;
