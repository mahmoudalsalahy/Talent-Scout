import { Request, Response } from "express";
import { AuthService } from "./auth.service";
import pool from "../../config/db";
import {
  buildSafeFilename,
  createSignedUrl,
  uploadStorageObject,
} from "../../config/storage";

// file-type v19+ is pure ESM — load it dynamically so this CJS module can use it.
async function detectMime(buffer: Buffer): Promise<string | undefined> {
  const { fileTypeFromBuffer } = await import("file-type");
  const result = await fileTypeFromBuffer(buffer);
  return result?.mime;
}

const authService = new AuthService();
const PROFILE_IMAGE_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const PROFILE_CV_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const BAD_REQUEST_ERRORS = new Set([
  "Email is required",
  "Password is required",
  "Invalid role",
  "Company ID is required for recruiter registration",
  "Applicant firstName and lastName are required",
  "Role is required for new Google signup",
  "Work email domain does not match selected company",
  "Selected company does not exist",
  "Selected company is not approved yet",
  "Selected company has no approved domains",
]);

export class AuthController {
  async register(req: Request, res: Response) {
    try {
      const {
        email,
        password,
        role,
        fullName,
        companyId,
        firstName,
        lastName,
        title,
        phone,
        location,
        linkedinUrl,
        portfolioUrl,
      } = req.body;

      const result = await authService.register({
        email,
        password,
        role,
        fullName,
        companyId,
        applicantProfile: {
          firstName,
          lastName,
          title,
          phone,
          location,
          linkedinUrl,
          portfolioUrl,
        },
      });

      return res.status(201).json({
        message: "Account created successfully",
        token: result.token,
        user: result.user,
      });
    } catch (error: any) {
      if (error.message === "Email already exists") {
        return res.status(400).json({ message: error.message });
      }
      if (error.message?.startsWith("Password is too weak")) {
        return res.status(400).json({ message: error.message });
      }
      if (error.message === "Work email domain does not match selected company") {
        return res.status(403).json({ message: error.message });
      }
      if (BAD_REQUEST_ERRORS.has(error.message)) {
        return res.status(400).json({ message: error.message });
      }

      console.error("Register Error:", error);
      return res.status(500).json({ message: "Error creating account" });
    }
  }

  async login(req: Request, res: Response) {
    try {
      const { email, password } = req.body;
      const result = await authService.login(email, password);

      return res.status(200).json({
        message: "Login successful",
        token: result.token,
        user: result.user,
      });
    } catch (error: any) {
      if (error.message === "User not found") {
        return res.status(404).json({ message: error.message });
      }
      if (error.message === "Invalid password") {
        return res.status(401).json({ message: error.message });
      }
      if (error.message?.startsWith("This account uses")) {
        return res.status(400).json({ message: error.message });
      }

      console.error("Login Error:", error);
      return res.status(500).json({ message: "Server error" });
    }
  }

  async googleAuth(req: Request, res: Response) {
    try {
      const {
        access_token,
        role,
        companyId,
        firstName,
        lastName,
        title,
        phone,
        location,
        linkedinUrl,
        portfolioUrl,
      } = req.body;

      if (!access_token) {
        return res.status(400).json({ message: "Access token is required" });
      }

      const result = await authService.googleAuth({
        accessToken: access_token,
        role,
        companyId,
        applicantProfile: {
          firstName,
          lastName,
          title,
          phone,
          location,
          linkedinUrl,
          portfolioUrl,
        },
      });

      return res.status(200).json({
        message: "Google authentication successful",
        token: result.token,
        user: result.user,
      });
    } catch (error: any) {
      if (error.message === "Work email domain does not match selected company") {
        return res.status(403).json({ message: error.message });
      }
      if (BAD_REQUEST_ERRORS.has(error.message)) {
        return res.status(400).json({ message: error.message });
      }

      console.error("Google Auth Error:", error);
      return res.status(401).json({ message: error.message || "Google authentication failed" });
    }
  }

  async updateProfile(req: Request, res: Response) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json({ message: "Unauthorized" });
      }
      const { fullName, title, email, phone, location, password, currentPassword } = req.body;

      const result = await authService.updateProfile(user.userId, user.role, {
        fullName,
        title,
        email,
        phone,
        location,
        password,
        currentPassword,
      });

      return res.status(200).json({
        message: "Profile updated successfully",
        user: result.user,
      });
    } catch (error: any) {
      if (
        error.message === "Email already exists" ||
        error.message === "Current password is required" ||
        error.message === "Current password is incorrect"
      ) {
        return res.status(400).json({ message: error.message });
      }
      if (error.message === "User not found") {
        return res.status(404).json({ message: error.message });
      }
      if (error.message?.startsWith("Password is too weak")) {
        return res.status(400).json({ message: error.message });
      }
      if (error.message === "Work email domain does not match selected company") {
        return res.status(403).json({ message: error.message });
      }

      console.error("updateProfile error:", error);
      return res.status(500).json({ message: "Error updating profile" });
    }
  }

  async uploadProfileImage(req: Request, res: Response) {
    try {
      const user = req.user;
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      if (!file?.buffer) return res.status(400).json({ message: "Profile image is required" });

      const mimeType = (await detectMime(file.buffer)) ?? file.mimetype;
      if (!PROFILE_IMAGE_MIME_TYPES.has(mimeType)) {
        return res.status(400).json({ message: "Only PNG, JPG, and WebP profile images are allowed." });
      }

      const storagePath = `profile-images/${user.userId}/${buildSafeFilename(file.originalname)}`;
      await uploadStorageObject(storagePath, file.buffer, mimeType);

      if (user.role === "recruiter") {
        await pool.query(
          "UPDATE recruiters SET profile_image_url = $1, updated_at = NOW() WHERE user_id = $2",
          [storagePath, user.userId]
        );
      } else if (user.role === "applicant") {
        await pool.query(
          "UPDATE applicants SET profile_image_url = $1, updated_at = NOW() WHERE user_id = $2",
          [storagePath, user.userId]
        );
      } else {
        return res.status(403).json({ message: "Profile image upload is only available for recruiters and applicants." });
      }

      return res.json({
        profileImageUrl: await createSignedUrl(storagePath),
        profileImageStoragePath: storagePath,
      });
    } catch (error: any) {
      console.error("uploadProfileImage error:", error);
      return res.status(500).json({ message: error.message || "Error uploading profile image" });
    }
  }

  async uploadProfileCv(req: Request, res: Response) {
    try {
      const user = req.user;
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      if (user.role !== "applicant") {
        return res.status(403).json({ message: "Profile CV upload is only available for applicants." });
      }
      if (!file?.buffer) return res.status(400).json({ message: "CV file is required" });

      const mimeType = (await detectMime(file.buffer)) ?? file.mimetype;
      if (!PROFILE_CV_MIME_TYPES.has(mimeType)) {
        return res.status(400).json({ message: "Only PDF and Word CV files are allowed." });
      }

      const storagePath = `applicant-profile-cvs/${user.userId}/${buildSafeFilename(file.originalname)}`;
      await uploadStorageObject(storagePath, file.buffer, mimeType);
      await pool.query(
        `UPDATE applicants
         SET resume_storage_path = $1,
             resume_url = NULL,
             resume_original_name = $2,
             resume_mime_type = $3,
             resume_size_bytes = $4,
             updated_at = NOW()
         WHERE user_id = $5`,
        [storagePath, file.originalname, mimeType, file.size, user.userId]
      );

      return res.json({
        resumeUrl: await createSignedUrl(storagePath),
        resumeStoragePath: storagePath,
        resumeOriginalName: file.originalname,
        resumeMimeType: mimeType,
        resumeSizeBytes: file.size,
      });
    } catch (error: any) {
      console.error("uploadProfileCv error:", error);
      return res.status(500).json({ message: error.message || "Error uploading profile CV" });
    }
  }

  async getDashboardData(req: Request, res: Response) {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    try {
      const stats = {
        totalOpenings: 0,
        newApplicants: 0,
        screened: 0,
        inPipeline: 0,
        shortlisted: 0,
      };
      let roles: Array<Record<string, any>> = [];
      let recentActivity: Array<Record<string, any>> = [];
      let schedule: Array<Record<string, any>> = [];

      if (user.role === "recruiter") {
        const recruiterResult = await pool.query(
          "SELECT id FROM recruiters WHERE user_id = $1",
          [user.userId]
        );
        const recruiterId = recruiterResult.rows[0]?.id;

        if (recruiterId) {
          const openingsResult = await pool.query(
            "SELECT COUNT(*) FROM job_posts WHERE recruiter_id = $1 AND deleted_at IS NULL",
            [recruiterId]
          );
          stats.totalOpenings = Number(openingsResult.rows[0]?.count || 0);

          const newApplicantsResult = await pool.query(
            `SELECT COUNT(*)
             FROM applicant_submissions s
             INNER JOIN job_posts jp ON jp.id = s.job_post_id
             WHERE jp.recruiter_id = $1
               AND (s.status = 'Applied' OR s.created_at >= NOW() - INTERVAL '7 days')`,
            [recruiterId]
          );
          stats.newApplicants = Number(newApplicantsResult.rows[0]?.count || 0);

          const screenedResult = await pool.query(
            `SELECT COUNT(*)
             FROM applicant_submissions s
             INNER JOIN job_posts jp ON jp.id = s.job_post_id
             WHERE jp.recruiter_id = $1
               AND s.status IN ('Screened', 'Assessment', 'Interview', 'Rejected')`,
            [recruiterId]
          );
          stats.screened = Number(screenedResult.rows[0]?.count || 0);

          const inPipelineResult = await pool.query(
            `SELECT COUNT(*)
             FROM applicant_submissions s
             INNER JOIN job_posts jp ON jp.id = s.job_post_id
             WHERE jp.recruiter_id = $1
               AND s.status IN ('Assessment', 'Interview')`,
            [recruiterId]
          );
          stats.inPipeline = Number(inPipelineResult.rows[0]?.count || 0);

          const shortlistedResult = await pool.query(
            `SELECT COUNT(*)
             FROM applicant_submissions s
             INNER JOIN job_posts jp ON jp.id = s.job_post_id
             WHERE jp.recruiter_id = $1
               AND s.status IN ('Offer', 'Waitlist')`,
            [recruiterId]
          );
          stats.shortlisted = Number(shortlistedResult.rows[0]?.count || 0);

          const rolesResult = await pool.query(
            `SELECT
               jp.id,
               jp.title,
               jp.job_type,
               jp.experience_level,
               COUNT(s.*) FILTER (WHERE s.status = 'Applied') AS applied,
               COUNT(s.*) FILTER (WHERE s.status IN ('Offer', 'Waitlist')) AS shortlisted,
               COUNT(s.*) FILTER (WHERE s.status IN ('Screened', 'Assessment', 'Interview', 'Rejected')) AS reviewed
             FROM job_posts jp
             LEFT JOIN applicant_submissions s
               ON s.job_post_id = jp.id
             WHERE jp.recruiter_id = $1 AND jp.deleted_at IS NULL
             GROUP BY jp.id
             ORDER BY jp.created_at DESC
             LIMIT 6`,
            [recruiterId]
          );

          roles = rolesResult.rows.map((row) => ({
            id: row.id,
            title: row.title,
            jobType: row.job_type,
            experienceLevel: row.experience_level,
            applied: Number(row.applied || 0),
            shortlisted: Number(row.shortlisted || 0),
            reviewed: Number(row.reviewed || 0),
            hired: 0,
          }));

          const activityResult = await pool.query(
            `SELECT
               COALESCE(s.first_name || ' ' || s.last_name, nl.recipient_name, 'Candidate') AS name,
               nl.event_type,
               nl.created_at,
               jp.title AS job_title
             FROM notification_logs nl
             LEFT JOIN applicant_submissions s ON s.id = nl.submission_id
             LEFT JOIN job_posts jp ON jp.id = s.job_post_id
             WHERE jp.recruiter_id = $1
             ORDER BY nl.created_at DESC
             LIMIT 8`,
            [recruiterId]
          );
          recentActivity = activityResult.rows.map((row) => ({
            name: row.name,
            action: `${String(row.event_type || "status_changed").replace(/_/g, " ")}${row.job_title ? ` · ${row.job_title}` : ""}`,
            time: row.created_at,
          }));

          const scheduleResult = await pool.query(
            `SELECT i.scheduled_at, jp.title, s.first_name, s.last_name
             FROM interview_slots i
             INNER JOIN applicant_submissions s ON s.id = i.submission_id
             INNER JOIN job_posts jp ON jp.id = s.job_post_id
             WHERE jp.recruiter_id = $1
               AND i.status IN ('scheduled', 'confirmed')
               AND i.scheduled_at >= NOW() - INTERVAL '1 day'
             ORDER BY i.scheduled_at ASC
             LIMIT 6`,
            [recruiterId]
          );
          schedule = scheduleResult.rows.map((row) => ({
            time: row.scheduled_at,
            title: `${row.title} · ${row.first_name || ""} ${row.last_name || ""}`.trim(),
          }));
        }
      } else if (user.role === "applicant") {
        const applicantStatsResult = await pool.query(
          `SELECT
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE status IN ('Applied','Screened','Assessment','Interview','Waitlist'))::int AS active,
             COUNT(*) FILTER (WHERE status = 'Assessment')::int AS assessments,
             COUNT(*) FILTER (WHERE status = 'Interview')::int AS interviews
           FROM applicant_submissions
           WHERE user_id = $1`,
          [user.userId]
        );
        const applicantStats = applicantStatsResult.rows[0] || {};
        stats.totalOpenings = Number(applicantStats.total || 0);
        stats.newApplicants = Number(applicantStats.active || 0);
        stats.screened = Number(applicantStats.assessments || 0);
        stats.inPipeline = Number(applicantStats.interviews || 0);

        const applicationsResult = await pool.query(
          `SELECT s.id, s.status, s.created_at, jp.title, r.company_name
           FROM applicant_submissions s
           LEFT JOIN job_posts jp ON jp.id = s.job_post_id
           LEFT JOIN recruiters r ON r.id = jp.recruiter_id
           WHERE s.user_id = $1
           ORDER BY s.created_at DESC
           LIMIT 6`,
          [user.userId]
        );
        roles = applicationsResult.rows.map((row) => ({
          id: row.id,
          title: row.title || "Untitled role",
          jobType: row.company_name,
          experienceLevel: row.status,
          applied: 1,
          reviewed: ["Screened", "Assessment", "Interview", "Offer", "Rejected"].includes(row.status) ? 1 : 0,
          shortlisted: ["Assessment", "Interview", "Offer", "Waitlist"].includes(row.status) ? 1 : 0,
          hired: row.status === "Offer" ? 1 : 0,
        }));

        const activityResult = await pool.query(
          `SELECT
             nl.event_type,
             nl.created_at,
             jp.title AS job_title
           FROM notification_logs nl
           INNER JOIN applicant_submissions s ON s.id = nl.submission_id
           LEFT JOIN job_posts jp ON jp.id = s.job_post_id
           WHERE s.user_id = $1
           ORDER BY nl.created_at DESC
           LIMIT 8`,
          [user.userId]
        );
        recentActivity = activityResult.rows.map((row) => ({
          name: row.job_title || "Application",
          action: String(row.event_type || "status_changed").replace(/_/g, " "),
          time: row.created_at,
        }));

        const scheduleResult = await pool.query(
          `SELECT i.scheduled_at, jp.title
           FROM interview_slots i
           INNER JOIN applicant_submissions s ON s.id = i.submission_id
           LEFT JOIN job_posts jp ON jp.id = s.job_post_id
           WHERE s.user_id = $1
             AND i.status IN ('scheduled', 'confirmed')
             AND i.scheduled_at >= NOW() - INTERVAL '1 day'
           ORDER BY i.scheduled_at ASC
           LIMIT 6`,
          [user.userId]
        );
        schedule = scheduleResult.rows.map((row) => ({
          time: row.scheduled_at,
          title: row.title || "Interview",
        }));
      }

      return res.json({
        message: "Welcome to the dashboard",
        stats,
        roles,
        recentActivity,
        schedule,
      });
    } catch (error) {
      console.error("getDashboardData error:", error);
      return res.status(500).json({ message: "Server error" });
    }
  }
}
