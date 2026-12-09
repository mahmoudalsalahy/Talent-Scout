import { Request, Response } from "express";
import fs from "fs/promises";
import { ApplicationSource } from "@talentscout/shared";

// file-type v19+ is pure ESM — load it dynamically so this CJS module can use it.
async function detectMime(buffer: Buffer): Promise<string | undefined> {
  const { fileTypeFromBuffer } = await import("file-type");
  const result = await fileTypeFromBuffer(buffer);
  return result?.mime;
}
import pool from "../../config/db";
import {
  cleanupTempFile,
  createSignedUrl,
  downloadStorageObject,
  removeStorageObjects,
  uploadStorageObject,
} from "../../config/storage";
import { logNotification, notifyJobRecruiter, notifyRecruiterBySubmission } from "../notifications/notifications.controller";
import { sanitizeQuizForApplicant } from "../assessment/grading";
import {
  mapRatingToMatchLevel,
  rewordProsAsStrengths,
  rewordConsAsSuggestions,
} from "../feedback/feedback.controller";
import {
  interviewAiCreateJob,
  interviewAiCreateUser,
  interviewAiUploadCv,
  interviewAiComputeScores,
} from "../../services/interviewAiClient";

type ResumeUploadResult = {
  storagePath: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
};

const APPLICATION_SOURCE_LABELS: Record<ApplicationSource, string> = {
  [ApplicationSource.Guest]: "Guest application",
  [ApplicationSource.ApplicantUser]: "Applicant account",
  [ApplicationSource.RecruiterUpload]: "Recruiter upload",
};

function normalizeApplicationSource(
  source: string | null | undefined,
  userId?: string | null,
  createdByUserId?: string | null
): ApplicationSource {
  if (
    source === ApplicationSource.Guest ||
    source === ApplicationSource.ApplicantUser ||
    source === ApplicationSource.RecruiterUpload
  ) {
    return source;
  }
  if (createdByUserId) return ApplicationSource.RecruiterUpload;
  if (userId) return ApplicationSource.ApplicantUser;
  return ApplicationSource.Guest;
}

function getApplicationSourceLabel(source: ApplicationSource) {
  return APPLICATION_SOURCE_LABELS[source];
}

async function uploadResumeFile(
  file: Express.Multer.File | undefined,
  folder: string
): Promise<ResumeUploadResult | null> {
  if (!file) return null;

  const storagePath = `${folder}/${file.filename}`;
  const buffer = await fs.readFile(file.path);

  const detectedMime = await detectMime(buffer);
  const allowedMimeTypes = [
    "application/pdf", 
    "application/msword", 
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ];
  
  const mimeType = detectedMime ?? file.mimetype;
  if (!allowedMimeTypes.includes(mimeType)) {
    await cleanupTempFile(file.path);
    throw new Error("SECURITY_ERROR: Invalid file type. Only PDF and Word documents are allowed.");
  }

  await uploadStorageObject(storagePath, buffer, mimeType);
  await cleanupTempFile(file.path);

  return {
    storagePath,
    originalName: file.originalname,
    mimeType,
    sizeBytes: file.size,
  };
}

function normalizeEmail(email: string) {
  return (email || "").toLowerCase().trim();
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );
}

const PIPELINE_STATUSES = [
  "Applied",
  "Screened",
  "Assessment",
  "Interview",
  "Offer",
  "Waitlist",
  "Rejected",
] as const;

/**
 * Map a target pipeline status to its candidate-facing notification milestone.
 * Offer/Rejected get dedicated events (and email templates); everything else is
 * a generic status update.
 */
function statusChangeEventType(status: string): string {
  if (status === "Offer") return "offer_extended";
  if (status === "Rejected") return "rejected";
  return "status_changed";
}

async function toSubmissionDto(row: any, opts: { forApplicant?: boolean } = {}) {
  let resumeUrl: string | null = null;
  if (row.resume_storage_path) {
    try {
      resumeUrl = await createSignedUrl(row.resume_storage_path);
    } catch {
      resumeUrl = null;
    }
  }

  const applicationSource = normalizeApplicationSource(
    row.application_source,
    row.user_id,
    row.created_by_user_id
  );
  const finalScore =
    row.screening_final_score === null || row.screening_final_score === undefined
      ? null
      : Number(row.screening_final_score);

  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    phone: row.phone,
    githubUrl: row.github_url,
    title: row.title,
    location: row.location,
    linkedinUrl: row.linkedin_url,
    portfolioUrl: row.portfolio_url,
    resumeStoragePath: row.resume_storage_path,
    resumeOriginalName: row.resume_original_name,
    resumeMimeType: row.resume_mime_type,
    resumeSizeBytes: row.resume_size_bytes,
    resumeUrl,
    gender: row.gender ?? null,
    degree: row.degree ?? null,
    status: row.status,
    pipelineStatus: row.status,
    createdAt: row.created_at,
    jobPostId: row.job_post_id,
    jobTitle: row.job_title,
    companyName: row.company_name,
    jobAssessmentTask: opts.forApplicant
      ? sanitizeQuizForApplicant(row.job_assessment_task || null)
      : row.job_assessment_task || null,
    jobQuizAssessment: opts.forApplicant
      ? sanitizeQuizForApplicant(row.job_quiz_assessment || null)
      : row.job_quiz_assessment || null,
    jobInterviewQuestions: row.job_interview_questions || null,
    jobInterviewPrompt: row.job_interview_prompt || null,
    jobInterviewConfig: row.job_interview_config || null,
    applicationSource,
    sourceLabel: getApplicationSourceLabel(applicationSource),
    createdByUserId: row.created_by_user_id,
    aiScreened: row.ai_screened,
    // Applicants get a friendly feedback view instead of raw numbers: never
    // leak the screening score / internal recommendation or the assessment
    // score to the applicant-facing client. Recruiter views keep them.
    screeningSummary: row.latest_run_id
      ? opts.forApplicant
        ? {
            runId: row.latest_run_id,
            aiStatus: row.screening_ai_status || null,
          }
        : {
            runId: row.latest_run_id,
            aiStatus: row.screening_ai_status || null,
            finalScore,
            recommendation: row.screening_recommendation || null,
          }
      : null,
    assessment: row.assessment_id
      ? {
          id: row.assessment_id,
          type: row.assessment_type,
          status: row.assessment_status,
          externalLink: row.assessment_external_link,
          dueAt: row.assessment_due_at,
          updatedAt: row.assessment_updated_at,
          completedAt: row.assessment_completed_at,
          ...(opts.forApplicant
            ? {}
            : {
                score: row.assessment_score === null || row.assessment_score === undefined ? null : Number(row.assessment_score),
                maxScore: row.assessment_max_score === null || row.assessment_max_score === undefined ? null : Number(row.assessment_max_score),
              }),
        }
      : null,
    interview: row.interview_id
      ? {
          id: row.interview_id,
          format: row.interview_format,
          status: row.interview_status,
          scheduledAt: row.interview_scheduled_at,
          durationMinutes: row.interview_duration_minutes,
          meetingLink: row.interview_meeting_link,
          location: row.interview_location,
        }
      : null,
    aiInterviewJobId: row.ai_interview_job_id ?? null,
    aiCandidateId: row.ai_candidate_id ?? null,
  };
}

export async function createApplicantPublic(req: Request, res: Response) {
  const file = (req as any).file as Express.Multer.File | undefined;
  let uploadedPath: string | null = null;
  let uploadedForThisSubmission = false;

  try {
    const {
      firstName,
      lastName,
      email,
      phone,
      githubUrl,
      title,
      location,
      linkedinUrl,
      portfolioUrl,
      gender,
      degree,
      jobPostId,
    } = req.body as {
      firstName: string;
      lastName: string;
      email: string;
      phone?: string;
      githubUrl?: string;
      title?: string;
      location?: string;
      linkedinUrl?: string;
      portfolioUrl?: string;
      gender?: string;
      degree?: string;
      jobPostId?: string;
    };
    const user = req.user;
    const userId = user?.role === "applicant" ? user.userId || null : null;
    const applicationSource = userId
      ? ApplicationSource.ApplicantUser
      : ApplicationSource.Guest;

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
      return res.status(400).json({ message: "Email is required" });
    }
    if (jobPostId) {
      if (!isUuid(jobPostId)) {
        return res.status(400).json({ message: "jobPostId must be a valid UUID" });
      }
      const jobResult = await pool.query(
        "SELECT status, application_deadline FROM job_posts WHERE id = $1 AND deleted_at IS NULL",
        [jobPostId]
      );
      const job = jobResult.rows[0];
      if (!job || job.status !== "active") {
        return res.status(400).json({ message: "This job is not accepting applications." });
      }
      if (job.application_deadline && new Date(job.application_deadline).getTime() <= Date.now()) {
        return res.status(400).json({ message: "The application deadline has passed." });
      }
    }
    let resumeMeta: ResumeUploadResult | null = null;
    if (file) {
      resumeMeta = await uploadResumeFile(
        file,
        "applicant-submissions"
      );
      uploadedForThisSubmission = true;
    } else if (userId) {
      const profileResume = await pool.query(
        `SELECT resume_storage_path, resume_original_name, resume_mime_type, resume_size_bytes
         FROM applicants
         WHERE user_id = $1`,
        [userId]
      );
      const profile = profileResume.rows[0];
      if (profile?.resume_storage_path) {
        resumeMeta = {
          storagePath: profile.resume_storage_path,
          originalName: profile.resume_original_name || "Profile CV",
          mimeType: profile.resume_mime_type || "application/pdf",
          sizeBytes: Number(profile.resume_size_bytes || 0),
        };
      }
    }
    if (!resumeMeta) {
      return res.status(400).json({ message: "Attach a CV or upload a profile CV before applying." });
    }
    uploadedPath = resumeMeta?.storagePath || null;

    const result = await pool.query(
      `INSERT INTO applicant_submissions (
        user_id,
        first_name,
        last_name,
        email,
        phone,
        github_url,
        title,
        location,
        linkedin_url,
        portfolio_url,
        gender,
        degree,
        resume_storage_path,
        resume_original_name,
        resume_mime_type,
        resume_size_bytes,
        job_post_id,
        application_source,
        created_at
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,NOW())
       RETURNING
        id,
        user_id,
        first_name,
        last_name,
        email,
        phone,
        github_url,
        title,
        location,
        linkedin_url,
        portfolio_url,
        gender,
        degree,
        resume_storage_path,
        resume_original_name,
        resume_mime_type,
        resume_size_bytes,
        job_post_id,
        application_source,
        status,
        created_at`,
      [
        userId,
        firstName,
        lastName,
        normalizedEmail,
        phone || null,
        githubUrl || null,
        title || null,
        location || null,
        linkedinUrl || null,
        portfolioUrl || null,
        gender || null,
        degree || null,
        resumeMeta?.storagePath || null,
        resumeMeta?.originalName || null,
        resumeMeta?.mimeType || null,
        resumeMeta?.sizeBytes || null,
        jobPostId || null,
        applicationSource,
      ]
    );

    uploadedPath = null;
    const candidateName = `${firstName || ""} ${lastName || ""}`.trim() || normalizedEmail;
    await logNotification({
      submissionId: result.rows[0].id,
      eventType: "application_received",
      recipientEmail: normalizedEmail,
      recipientName: candidateName,
      payload: { jobPostId: jobPostId || null, source: applicationSource },
    });

    // Alert the recruiter who owns this role that a new candidate applied.
    await notifyJobRecruiter(jobPostId, {
      eventType: "new_application",
      submissionId: result.rows[0].id,
      payload: { jobPostId: jobPostId || null, candidateName },
    });

    const submission = await toSubmissionDto(result.rows[0]);
    return res.status(201).json({ success: true, submission });
  } catch (err: any) {
    if (uploadedPath && uploadedForThisSubmission) {
      try {
        await removeStorageObjects([uploadedPath]);
      } catch {
        // Ignore cleanup errors.
      }
    }
    console.error("createApplicantPublic error:", err);
    if (err instanceof Error && err.message.startsWith("SECURITY_ERROR:")) {
      return res.status(400).json({ message: err.message.replace("SECURITY_ERROR: ", "") });
    }
    return res.status(500).json({ message: "Server error" });
  } finally {
    await cleanupTempFile(file?.path);
  }
}

export async function listApplicantSubmissions(req: Request, res: Response) {
  const limit = Math.min(
    Math.max(Number(req.query.limit) || 25, 1),
    100
  );
  const offset = Math.max(Number(req.query.offset) || 0, 0);
  const jobPostId = typeof req.query.jobPostId === "string" ? req.query.jobPostId : null;

  if (jobPostId && !isUuid(jobPostId)) {
    return res.status(400).json({ message: "jobPostId must be a valid UUID" });
  }

  try {
    // Get recruiter ID from authenticated user
    const user = req.user;
    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const recruiterRes = await pool.query(
      "SELECT id FROM recruiters WHERE user_id = $1",
      [user.userId]
    );

    if (recruiterRes.rows.length === 0) {
      return res.status(404).json({ message: "Recruiter profile not found" });
    }
    const recruiterId = recruiterRes.rows[0].id;

    // Get submissions for jobs posted by this recruiter plus manual recruiter uploads.
    const baseParams: any[] = [recruiterId, user.userId];
    const whereClauses = ["(jp.recruiter_id = $1 OR s.created_by_user_id = $2)"];
    if (jobPostId) {
      baseParams.push(jobPostId);
      whereClauses.push(`s.job_post_id = $${baseParams.length}`);
    }
    const whereSql = whereClauses.join(" AND ");

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM applicant_submissions s
       LEFT JOIN job_posts jp ON s.job_post_id = jp.id
       WHERE ${whereSql}`,
      baseParams
    );

    const queryParams = [...baseParams, limit, offset];
    const limitIndex = queryParams.length - 1;
    const offsetIndex = queryParams.length;

    const result = await pool.query(
      `SELECT
        s.id,
        s.user_id,
        s.first_name,
        s.last_name,
        s.email,
        s.phone,
        s.github_url,
        s.title,
        s.location,
        s.linkedin_url,
        s.portfolio_url,
        s.resume_storage_path,
        s.resume_original_name,
        s.resume_mime_type,
        s.resume_size_bytes,
        s.gender,
        s.degree,
        s.status,
        s.created_at,
        s.job_post_id,
        s.application_source,
        s.created_by_user_id,
        jp.title as job_title,
        screening.latest_run_id,
        screening.screening_final_score,
        screening.screening_ai_status,
        screening.screening_recommendation,
        assessment.id AS assessment_id,
        assessment.type AS assessment_type,
        assessment.status AS assessment_status,
        assessment.external_link AS assessment_external_link,
        assessment.due_at AS assessment_due_at,
        assessment.updated_at AS assessment_updated_at,
        assessment.completed_at AS assessment_completed_at,
        assessment.score AS assessment_score,
        assessment.max_score AS assessment_max_score,
        interview.id AS interview_id,
        interview.format AS interview_format,
        interview.status AS interview_status,
        interview.scheduled_at AS interview_scheduled_at,
        interview.duration_minutes AS interview_duration_minutes,
        interview.meeting_link AS interview_meeting_link,
        interview.location AS interview_location,
        EXISTS (
          SELECT 1
          FROM screening_run_items sri
          INNER JOIN screening_results sr ON sr.item_id = sri.id
          WHERE sri.stored_path = ('submission:' || s.id::text)
            AND sr.ai_status IN ('ok', 'done', 'failed', 'stub')
        ) AS ai_screened
      FROM applicant_submissions s
      LEFT JOIN job_posts jp ON s.job_post_id = jp.id
      LEFT JOIN LATERAL (
        SELECT
          runs.id AS latest_run_id,
          results.final_score AS screening_final_score,
          results.ai_status AS screening_ai_status,
          results.ai_summary ->> 'recommendation' AS screening_recommendation
        FROM screening_run_items items
        INNER JOIN screening_runs runs ON runs.id = items.run_id
        LEFT JOIN screening_results results ON results.item_id = items.id
        WHERE items.stored_path = ('submission:' || s.id::text)
        ORDER BY runs.created_at DESC, items.created_at DESC
        LIMIT 1
      ) screening ON TRUE
      LEFT JOIN LATERAL (
        SELECT id, type, status, external_link, due_at, updated_at, completed_at, score, max_score
        FROM assessment_runs
        WHERE submission_id = s.id
        ORDER BY created_at DESC
        LIMIT 1
      ) assessment ON TRUE
      LEFT JOIN LATERAL (
        SELECT id, format, status, scheduled_at, duration_minutes, meeting_link, location
        FROM interview_slots
        WHERE submission_id = s.id
        ORDER BY scheduled_at DESC, created_at DESC
        LIMIT 1
      ) interview ON TRUE
      WHERE ${whereSql}
      ORDER BY s.created_at DESC
      LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
      queryParams
    );

    const submissions = await Promise.all(
      result.rows.map((row) => toSubmissionDto(row))
    );

    return res.json({ submissions, total: countResult.rows[0]?.total || 0, limit, offset });
  } catch (err: any) {
    console.error("listApplicantSubmissions error:", err);
    const detail =
      err?.code === "42P01"
        ? `Missing DB table: ${err.message}. Run the latest migrations.`
        : "Server error";
    return res.status(500).json({ message: detail });
  }
}

export async function listMyApplicantSubmissions(req: Request, res: Response) {
  const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
  const offset = Math.max(Number(req.query.offset) || 0, 0);

  try {
    const user = req.user;
    if (!user?.userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const result = await pool.query(
      `SELECT
        s.id,
        s.user_id,
        s.first_name,
        s.last_name,
        s.email,
        s.phone,
        s.github_url,
        s.title,
        s.location,
        s.linkedin_url,
        s.portfolio_url,
        s.resume_storage_path,
        s.resume_original_name,
        s.resume_mime_type,
        s.resume_size_bytes,
        s.gender,
        s.degree,
        s.status,
        s.created_at,
        s.job_post_id,
        s.application_source,
        s.created_by_user_id,
        jp.title as job_title,
        jp.assessment_task AS job_assessment_task,
        jp.quiz_assessment AS job_quiz_assessment,
        jp.interview_questions AS job_interview_questions,
        jp.interview_prompt AS job_interview_prompt,
        jp.interview_config AS job_interview_config,
        jp.ai_interview_job_id,
        s.ai_candidate_id,
        r.company_name as company_name,
        screening.latest_run_id,
        screening.screening_final_score,
        screening.screening_ai_status,
        screening.screening_recommendation,
        assessment.id AS assessment_id,
        assessment.type AS assessment_type,
        assessment.status AS assessment_status,
        assessment.external_link AS assessment_external_link,
        assessment.due_at AS assessment_due_at,
        assessment.updated_at AS assessment_updated_at,
        assessment.completed_at AS assessment_completed_at,
        assessment.score AS assessment_score,
        assessment.max_score AS assessment_max_score,
        interview.id AS interview_id,
        interview.format AS interview_format,
        interview.status AS interview_status,
        interview.scheduled_at AS interview_scheduled_at,
        interview.duration_minutes AS interview_duration_minutes,
        interview.meeting_link AS interview_meeting_link,
        interview.location AS interview_location,
        EXISTS (
          SELECT 1
          FROM screening_run_items sri
          INNER JOIN screening_results sr ON sr.item_id = sri.id
          WHERE sri.stored_path = ('submission:' || s.id::text)
            AND sr.ai_status IN ('ok', 'done', 'failed', 'stub')
        ) AS ai_screened
      FROM applicant_submissions s
      LEFT JOIN job_posts jp ON s.job_post_id = jp.id
      LEFT JOIN recruiters r ON jp.recruiter_id = r.id
      LEFT JOIN LATERAL (
        SELECT
          runs.id AS latest_run_id,
          results.final_score AS screening_final_score,
          results.ai_status AS screening_ai_status,
          results.ai_summary ->> 'recommendation' AS screening_recommendation
        FROM screening_run_items items
        INNER JOIN screening_runs runs ON runs.id = items.run_id
        LEFT JOIN screening_results results ON results.item_id = items.id
        WHERE items.stored_path = ('submission:' || s.id::text)
        ORDER BY runs.created_at DESC, items.created_at DESC
        LIMIT 1
      ) screening ON TRUE
      LEFT JOIN LATERAL (
        SELECT id, type, status, external_link, due_at, updated_at, completed_at, score, max_score
        FROM assessment_runs
        WHERE submission_id = s.id
        ORDER BY created_at DESC
        LIMIT 1
      ) assessment ON TRUE
      LEFT JOIN LATERAL (
        SELECT id, format, status, scheduled_at, duration_minutes, meeting_link, location
        FROM interview_slots
        WHERE submission_id = s.id
        ORDER BY scheduled_at DESC, created_at DESC
        LIMIT 1
      ) interview ON TRUE
      WHERE s.user_id = $1
      ORDER BY s.created_at DESC
      LIMIT $2 OFFSET $3`,
      [user.userId, limit, offset]
    );

    const submissions = await Promise.all(
      result.rows.map((row) => toSubmissionDto(row, { forApplicant: true }))
    );

    return res.json({ submissions, limit, offset });
  } catch (error) {
    console.error("listMyApplicantSubmissions error:", error);
    return res.status(500).json({ message: "Server error" });
  }
}

export async function createRecruiterApplicantUpload(req: Request, res: Response) {
  const file = (req as any).file as Express.Multer.File | undefined;
  let uploadedPath: string | null = null;

  try {
    const {
      firstName,
      lastName,
      email,
      phone,
      githubUrl,
      title,
      location,
      linkedinUrl,
      portfolioUrl,
      gender,
      degree,
      jobPostId,
    } = req.body as {
      firstName: string;
      lastName: string;
      email: string;
      phone?: string;
      githubUrl?: string;
      title?: string;
      location?: string;
      linkedinUrl?: string;
      portfolioUrl?: string;
      gender?: string;
      degree?: string;
      jobPostId?: string;
    };

    const user = req.user;
    if (!user?.userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
      return res.status(400).json({ message: "Email is required" });
    }
    if (!file) {
      return res.status(400).json({ message: "CV file is required" });
    }
    if (jobPostId && !isUuid(jobPostId)) {
      return res.status(400).json({ message: "jobPostId must be a valid UUID" });
    }

    const recruiterRes = await pool.query(
      "SELECT id FROM recruiters WHERE user_id = $1",
      [user.userId]
    );
    if (recruiterRes.rows.length === 0) {
      return res.status(404).json({ message: "Recruiter profile not found" });
    }
    const recruiterId = recruiterRes.rows[0].id;

    if (jobPostId) {
      const jobRes = await pool.query(
        "SELECT 1 FROM job_posts WHERE id = $1 AND recruiter_id = $2",
        [jobPostId, recruiterId]
      );
      if (jobRes.rows.length === 0) {
        return res.status(403).json({ message: "You can only upload CVs for your jobs" });
      }
    }

    const resumeMeta = await uploadResumeFile(file, "applicant-submissions");
    uploadedPath = resumeMeta?.storagePath || null;

    const result = await pool.query(
      `INSERT INTO applicant_submissions (
        first_name,
        last_name,
        email,
        phone,
        github_url,
        title,
        location,
        linkedin_url,
        portfolio_url,
        resume_storage_path,
        resume_original_name,
        resume_mime_type,
        resume_size_bytes,
        job_post_id,
        application_source,
        created_by_user_id,
        created_at
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,NOW())
       RETURNING
        id,
        user_id,
        first_name,
        last_name,
        email,
        phone,
        github_url,
        title,
        location,
        linkedin_url,
        portfolio_url,
        resume_storage_path,
        resume_original_name,
        resume_mime_type,
        resume_size_bytes,
        job_post_id,
        application_source,
        created_by_user_id,
        status,
        created_at`,
      [
        firstName,
        lastName,
        normalizedEmail,
        phone || null,
        githubUrl || null,
        title || null,
        location || null,
        linkedinUrl || null,
        portfolioUrl || null,
        resumeMeta?.storagePath || null,
        resumeMeta?.originalName || null,
        resumeMeta?.mimeType || null,
        resumeMeta?.sizeBytes || null,
        jobPostId || null,
        ApplicationSource.RecruiterUpload,
        user.userId,
      ]
    );

    const submission = await toSubmissionDto(result.rows[0]);
    return res.status(201).json({ success: true, submission });
  } catch (err: any) {
    if (uploadedPath) {
      try {
        await removeStorageObjects([uploadedPath]);
      } catch {
        // Ignore cleanup errors.
      }
    }
    console.error("createRecruiterApplicantUpload error:", err);
    if (err instanceof Error && err.message.startsWith("SECURITY_ERROR:")) {
      return res.status(400).json({ message: err.message.replace("SECURITY_ERROR: ", "") });
    }
    return res.status(500).json({ message: "Server error" });
  } finally {
    await cleanupTempFile(file?.path);
  }
}

export async function createApplicant(req: Request, res: Response) {
  const file = (req as any).file as Express.Multer.File | undefined;
  let uploadedPath: string | null = null;

  try {
    const {
      firstName,
      lastName,
      title,
      phone,
      location,
      linkedinUrl,
      portfolioUrl,
      jobPostId,
    } = req.body as {
      firstName: string;
      lastName: string;
      title?: string;
      phone?: string;
      location?: string;
      linkedinUrl?: string;
      portfolioUrl?: string;
      jobPostId?: string;
    };

    const user = req.user;
    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const userResult = await pool.query(
      "SELECT email FROM users WHERE id = $1",
      [user.userId]
    );
    const normalizedEmail = normalizeEmail(userResult.rows[0]?.email || "");
    if (!normalizedEmail) {
      return res.status(400).json({ message: "Applicant email is required" });
    }

    const resumeMeta = await uploadResumeFile(file, "applicant-submissions");
    uploadedPath = resumeMeta?.storagePath || null;

    const result = await pool.query(
      `INSERT INTO applicant_submissions (
        user_id,
        first_name,
        last_name,
        email,
        title,
        phone,
        location,
        linkedin_url,
        portfolio_url,
        resume_storage_path,
        resume_original_name,
        resume_mime_type,
        resume_size_bytes,
        job_post_id,
        application_source,
        created_at
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,NOW())
       RETURNING
        id,
        user_id,
        first_name,
        last_name,
        email,
        title,
        phone,
        location,
        linkedin_url,
        portfolio_url,
        resume_storage_path,
        resume_original_name,
        resume_mime_type,
        resume_size_bytes,
        job_post_id,
        application_source,
        status,
        created_at`,
      [
        user.userId,
        firstName,
        lastName,
        normalizedEmail,
        title || null,
        phone || null,
        location || null,
        linkedinUrl || null,
        portfolioUrl || null,
        resumeMeta?.storagePath || null,
        resumeMeta?.originalName || null,
        resumeMeta?.mimeType || null,
        resumeMeta?.sizeBytes || null,
        jobPostId || null,
        ApplicationSource.ApplicantUser,
      ]
    );

    const submission = await toSubmissionDto(result.rows[0]);
    return res
      .status(201)
      .json({ success: true, submission });
  } catch (err: any) {
    if (uploadedPath) {
      try {
        await removeStorageObjects([uploadedPath]);
      } catch {
        // Ignore cleanup errors.
      }
    }
    console.error("createApplicant error:", err);
    if (err instanceof Error && err.message.startsWith("SECURITY_ERROR:")) {
      return res.status(400).json({ message: err.message.replace("SECURITY_ERROR: ", "") });
    }
    return res.status(500).json({ message: "Server error" });
  } finally {
    await cleanupTempFile(file?.path);
  }
}

// Valid pipeline stage transitions. Any move not in this map is rejected with 422.
// *→Rejected and *→Waitlist are always allowed (listed under every source status).
const VALID_TRANSITIONS: Record<string, string[]> = {
  Applied:    ["Screened", "Assessment", "Interview", "Offer", "Waitlist", "Rejected"],
  Screened:   ["Assessment", "Interview", "Offer", "Waitlist", "Rejected"],
  Assessment: ["Interview", "Offer", "Waitlist", "Rejected"],
  Interview:  ["Offer", "Waitlist", "Rejected"],
  Offer:      ["Waitlist", "Rejected"],
  Waitlist:   ["Applied", "Screened", "Assessment", "Interview", "Offer", "Rejected"],
  Rejected:   ["Waitlist"],
};

export async function updateApplicantStatus(req: Request, res: Response) {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Unauthorized" });

  const submissionId = typeof req.params.id === "string" ? req.params.id : "";
  const { status } = req.body as { status?: string };

  if (!submissionId || !isUuid(submissionId)) {
    return res.status(400).json({ message: "submissionId must be a valid UUID" });
  }
  if (!status || !PIPELINE_STATUSES.includes(status as any)) {
    return res.status(400).json({
      message: `status must be one of: ${PIPELINE_STATUSES.join(", ")}`,
    });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const recruiterRes = await client.query(
      "SELECT id FROM recruiters WHERE user_id = $1",
      [user.userId]
    );
    if (recruiterRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Recruiter profile not found" });
    }
    const recruiterId = recruiterRes.rows[0].id;

    // Lock the row to prevent concurrent status races.
    const currentRes = await client.query(
      `SELECT s.id, s.status, s.email, s.first_name, s.last_name, s.job_post_id
       FROM applicant_submissions s
       LEFT JOIN job_posts jp ON s.job_post_id = jp.id
       WHERE s.id = $1
         AND (jp.recruiter_id = $2 OR s.created_by_user_id = $3)
       FOR UPDATE`,
      [submissionId, recruiterId, user.userId]
    );

    if (currentRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Applicant not found" });
    }

    const current = currentRes.rows[0];
    const currentStatus: string = String(current.status || "Applied");
    const allowed = VALID_TRANSITIONS[currentStatus] ?? [];

    if (!allowed.includes(status)) {
      await client.query("ROLLBACK");
      return res.status(422).json({
        message: `Cannot transition from '${currentStatus}' to '${status}'. Allowed: ${allowed.join(", ") || "none"}.`,
      });
    }

    await client.query(
      `UPDATE applicant_submissions SET status = $1, updated_at = NOW() WHERE id = $2`,
      [status, submissionId]
    );

    await client.query("COMMIT");

    await logNotification({
      submissionId: current.id,
      eventType: statusChangeEventType(String(status)),
      recipientEmail: current.email,
      recipientName: `${current.first_name || ""} ${current.last_name || ""}`.trim() || current.email,
      payload: { newStatus: status, jobPostId: current.job_post_id },
    });

    return res.json({ success: true, status });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("updateApplicantStatus error:", err);
    return res.status(500).json({ message: "Server error" });
  } finally {
    client.release();
  }
}

export async function batchUpdateStatus(req: Request, res: Response) {
  const user = req.user;
  if (!user) return res.status(401).json({ message: "Unauthorized" });

  const { submissionIds, status } = req.body;

  if (!Array.isArray(submissionIds) || !status) {
    return res.status(400).json({ message: "submissionIds array and status are required" });
  }
  if (!PIPELINE_STATUSES.includes(status as any)) {
    return res.status(400).json({
      message: `status must be one of: ${PIPELINE_STATUSES.join(", ")}`,
    });
  }

  if (submissionIds.length === 0) {
    return res.json({ success: true });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const recruiterRes = await client.query(
      "SELECT id FROM recruiters WHERE user_id = $1",
      [user.userId]
    );
    if (recruiterRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Recruiter profile not found" });
    }
    const recruiterId = recruiterRes.rows[0].id;

    // Fetch current statuses with ownership check (inside transaction for consistency).
    const currentRes = await client.query(
      `SELECT s2.id, s2.status
       FROM applicant_submissions s2
       LEFT JOIN job_posts jp ON s2.job_post_id = jp.id
       WHERE s2.id = ANY($1::uuid[])
         AND (jp.recruiter_id = $2 OR s2.created_by_user_id = $3)
       FOR UPDATE`,
      [submissionIds, recruiterId, user.userId]
    );

    // Enforce VALID_TRANSITIONS for each submission.
    const allowed: string[] = [];
    const skipped: Array<{ id: string; reason: string }> = [];
    for (const row of currentRes.rows) {
      const currentStatus = String(row.status || "Applied");
      const validNext = VALID_TRANSITIONS[currentStatus] ?? [];
      if (validNext.includes(status)) {
        allowed.push(row.id);
      } else {
        skipped.push({
          id: row.id,
          reason: `Cannot transition from '${currentStatus}' to '${status}'`,
        });
      }
    }

    if (allowed.length === 0) {
      await client.query("ROLLBACK");
      return res.status(422).json({
        message: `No submissions can transition to '${status}'. Check current statuses.`,
        skipped,
      });
    }

    const result = await client.query(
      `UPDATE applicant_submissions s
       SET status = $1, updated_at = NOW()
       WHERE s.id = ANY($2::uuid[])
       RETURNING s.id, s.email, s.first_name, s.last_name, s.job_post_id`,
      [status, allowed]
    );

    for (const applicant of result.rows) {
      await logNotification({
        submissionId: applicant.id,
        eventType: statusChangeEventType(String(status)),
        recipientEmail: applicant.email,
        recipientName: `${applicant.first_name || ""} ${applicant.last_name || ""}`.trim() || applicant.email,
        payload: { newStatus: status, jobPostId: applicant.job_post_id },
      });
    }

    await client.query("COMMIT");
    return res.json({
      success: true,
      updatedCount: result.rows.length,
      skipped,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("batchUpdateStatus error:", err);
    return res.status(500).json({ message: "Server error" });
  } finally {
    client.release();
  }
}

// Start (or resume) the AI video interview for a logged-in applicant.
//
// This is the heart of the integrated pipeline: the candidate never re-enters
// their identity or re-uploads a CV.  The server reads everything from their
// existing submission, creates the AI engine candidate, and forwards the resume
// they already uploaded at application time.  Idempotent — calling it again
// returns the existing AI candidate ID instead of creating a duplicate.
/**
 * GET /api/applicants/mine/:submissionId/feedback
 * Authenticated applicant reads a FRIENDLY screening summary for their OWN
 * submission — match level + strengths + growth areas. Deliberately omits the
 * raw numeric score and internal recommendation. Reuses the same rewriting
 * helpers as the recruiter-shared token feedback page.
 */
export async function getMyScreeningFeedback(req: Request, res: Response) {
  try {
    const user = req.user;
    if (!user?.userId) return res.status(401).json({ message: "Unauthorized" });
    const { submissionId } = req.params;

    const result = await pool.query(
      `SELECT jp.title AS job_title, sr.ai_status, sr.ai_summary, sr.skills_json
         FROM applicant_submissions s
         LEFT JOIN job_posts jp ON jp.id = s.job_post_id
         INNER JOIN screening_run_items sri ON sri.stored_path = ('submission:' || s.id::text)
         INNER JOIN screening_results sr ON sr.item_id = sri.id
        WHERE s.id = $1 AND s.user_id = $2
        ORDER BY sr.created_at DESC
        LIMIT 1`,
      [submissionId, user.userId]
    );

    const row = result.rows[0];
    if (!row || !row.ai_status || !["ok", "done"].includes(String(row.ai_status))) {
      return res.status(404).json({ message: "Feedback is not available yet." });
    }

    const aiSummary = (row.ai_summary || {}) as Record<string, unknown>;
    const skillsJson = (row.skills_json || {}) as Record<string, unknown>;
    const rating = typeof aiSummary.rating === "string" ? aiSummary.rating : null;

    return res.json({
      jobTitle: row.job_title || "this role",
      matchLevel: mapRatingToMatchLevel(rating),
      skillsFound: Array.isArray(skillsJson.found)
        ? skillsJson.found.filter((s: unknown): s is string => typeof s === "string")
        : [],
      skillsToImprove: Array.isArray(skillsJson.missing)
        ? skillsJson.missing.filter((s: unknown): s is string => typeof s === "string")
        : [],
      strengths: rewordProsAsStrengths(aiSummary.pros),
      suggestions: rewordConsAsSuggestions(aiSummary.cons),
    });
  } catch (err: any) {
    console.error("getMyScreeningFeedback error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
}

/**
 * POST /api/applicants/mine/:submissionId/ensure-ai-interview
 * Applicant-triggered, on-demand provisioning of the AI interview job for their
 * OWN submission once they reach the Interview stage. The recruiter-save-time
 * auto-provision is best-effort and silently fails when the interview engine is
 * down, which left passed candidates with no way into the room. This lazily
 * creates the AI interview job (recruiter stays the owner) and returns its id so
 * the client can open /interview-room/:aiInterviewJobId.
 */
export async function ensureAiInterview(req: Request, res: Response) {
  try {
    const user = req.user;
    if (!user?.userId) return res.status(401).json({ message: "Unauthorized" });
    const { submissionId } = req.params;

    const subRes = await pool.query(
      `SELECT s.status,
              jp.id AS job_post_id, jp.ai_interview_job_id, jp.automated_interview,
              jp.interview_questions, jp.title, jp.description,
              jp.salary_min, jp.salary_max, jp.job_type,
              jp.skills, jp.requirements,
              r.company_name, r.user_id AS recruiter_user_id
         FROM applicant_submissions s
         INNER JOIN job_posts jp ON jp.id = s.job_post_id
         LEFT JOIN recruiters r ON r.id = jp.recruiter_id
        WHERE s.id = $1 AND s.user_id = $2`,
      [submissionId, user.userId]
    );
    const row = subRes.rows[0];
    if (!row) return res.status(404).json({ message: "Submission not found." });

    if (String(row.status || "") !== "Interview") {
      return res.status(403).json({
        message:
          "The interview is not available yet. You'll be invited once you advance to the interview stage.",
      });
    }

    // Already provisioned → just hand back the id.
    if (row.ai_interview_job_id) {
      return res.json({ aiInterviewJobId: row.ai_interview_job_id });
    }

    const questions: any[] = Array.isArray(row.interview_questions) ? row.interview_questions : [];
    if (!row.automated_interview || questions.length === 0) {
      return res.status(400).json({
        message: "No AI interview is configured for this role yet. Please check back soon.",
      });
    }

    // Provision the AI interview job on demand. Requires the interview engine.
    try {
      // The interview engine's JobCreate schema requires skills/requirements as
      // strings; our job_posts stores them as JSONB arrays. Flatten to text.
      const toText = (v: any): string =>
        Array.isArray(v) ? v.map((x) => String(x)).join(", ") : v == null ? "" : String(v);

      const aiJob = (await interviewAiCreateJob({
        title: row.title || "Interview",
        description: row.description || "",
        salary: Number(row.salary_min || row.salary_max || 0),
        company: row.company_name || "Company",
        job_type: row.job_type || "Full-time",
        skills: toText(row.skills),
        requirements: toText(row.requirements),
        questions: questions.map((q: any) => ({ question: q.question || String(q) })),
      })) as any;
      const aiJobId = Number(aiJob?.id);
      if (!Number.isFinite(aiJobId)) {
        return res
          .status(502)
          .json({ message: "The interview service did not return a job id. Please try again." });
      }
      // job_posts.ai_interview_job_id has a FK to interview_ai_job_owners(ai_job_id),
      // so the owner row must exist before we point job_posts at it.
      if (!row.recruiter_user_id) {
        return res.status(409).json({
          message: "This role has no owning recruiter, so an AI interview cannot be provisioned.",
        });
      }
      await pool.query(
        `INSERT INTO interview_ai_job_owners (ai_job_id, recruiter_user_id)
         VALUES ($1, $2) ON CONFLICT (ai_job_id) DO NOTHING`,
        [aiJobId, row.recruiter_user_id]
      );
      await pool.query(`UPDATE job_posts SET ai_interview_job_id = $1 WHERE id = $2`, [
        aiJobId,
        row.job_post_id,
      ]);
      return res.json({ aiInterviewJobId: aiJobId });
    } catch (aiErr) {
      console.error("ensureAiInterview provisioning failed:", aiErr);
      return res.status(503).json({
        message: "The interview service is unavailable right now. Please try again shortly.",
      });
    }
  } catch (err: any) {
    console.error("ensureAiInterview error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
}

export async function startAiInterview(req: Request, res: Response) {
  try {
    const user = req.user;
    if (!user?.userId) return res.status(401).json({ message: "Unauthorized" });

    const { submissionId } = req.params;

    // Ownership + gather everything needed to provision the AI candidate.
    const subRes = await pool.query(
      `SELECT s.id, s.first_name, s.last_name, s.email, s.phone, s.gender, s.degree,
              s.ai_candidate_id, s.resume_storage_path, s.resume_original_name,
              s.resume_mime_type, s.status,
              jp.ai_interview_job_id
       FROM applicant_submissions s
       INNER JOIN job_posts jp ON jp.id = s.job_post_id
       WHERE s.id = $1 AND s.user_id = $2`,
      [submissionId, user.userId]
    );
    const sub = subRes.rows[0];
    if (!sub) {
      return res.status(404).json({ message: "Submission not found." });
    }
    const aiJobId: number | null = sub.ai_interview_job_id ?? null;
    if (!aiJobId) {
      return res.status(400).json({ message: "This job has no AI interview configured." });
    }

    // Gate: only candidates who reached the interview stage may start the AI
    // interview. Reaching 'Interview' happens by passing the assessment
    // (auto-advance) or a recruiter invite — both are the "accepted" signal.
    if (String(sub.status || "") !== "Interview") {
      return res.status(403).json({
        message:
          "The AI interview is not available yet. You'll be invited once you advance to the interview stage.",
      });
    }

    // Idempotent: already provisioned → return the existing candidate.
    if (sub.ai_candidate_id) {
      return res.json({ aiCandidateId: sub.ai_candidate_id, jobId: aiJobId, alreadyStarted: true });
    }

    // Create the candidate in the AI engine from the submission's own data.
    const created = (await interviewAiCreateUser({
      first_name: sub.first_name || "",
      last_name: sub.last_name || "",
      email: sub.email || "",
      phone: sub.phone || "",
      gender: sub.gender || "",
      degree: sub.degree || "",
      jobId: aiJobId,
    })) as any;
    const aiCandidateId = Number(created?.id);
    if (!Number.isFinite(aiCandidateId)) {
      return res.status(502).json({ message: "AI engine did not return a candidate id." });
    }

    // Reuse the resume already on file — the candidate never re-uploads (best effort).
    if (sub.resume_storage_path) {
      try {
        const { buffer, contentType } = await downloadStorageObject(sub.resume_storage_path);
        await interviewAiUploadCv(
          aiCandidateId,
          aiJobId,
          buffer,
          sub.resume_original_name || "resume.pdf",
          sub.resume_mime_type || contentType || "application/pdf"
        );
      } catch (cvErr) {
        // Non-fatal — recruiter can still review video answers; log for visibility.
        console.error("Resume reuse to AI engine failed:", cvErr);
      }
    }

    await pool.query(
      `UPDATE applicant_submissions
       SET ai_candidate_id = $1,
           status = CASE WHEN status NOT IN ('Offer', 'Rejected') THEN 'Interview' ELSE status END,
           updated_at = NOW()
       WHERE id = $2`,
      [aiCandidateId, submissionId]
    );

    return res.json({ aiCandidateId, jobId: aiJobId, alreadyStarted: false });
  } catch (err) {
    console.error("startAiInterview error:", err);
    return res.status(500).json({ message: "Failed to start AI interview." });
  }
}

/**
 * Finalizes a candidate's live AI interview: triggers score computation in the
 * interview engine. The engine's /hr/compute_scores endpoint is recruiter-gated,
 * so the candidate cannot call it directly — this applicant-owned endpoint
 * resolves the AI candidate/job from the candidate's *own* submission and
 * triggers scoring server-to-engine. Idempotent and safe to retry.
 */
export async function submitAiInterview(req: Request, res: Response) {
  try {
    const user = req.user;
    if (!user?.userId) return res.status(401).json({ message: "Unauthorized" });

    const { submissionId } = req.params;
    const subRes = await pool.query(
      `SELECT s.ai_candidate_id, jp.ai_interview_job_id, s.first_name, s.last_name
         FROM applicant_submissions s
         INNER JOIN job_posts jp ON jp.id = s.job_post_id
        WHERE s.id = $1 AND s.user_id = $2`,
      [submissionId, user.userId]
    );
    const sub = subRes.rows[0];
    if (!sub) {
      return res.status(404).json({ message: "Submission not found." });
    }
    const aiCandidateId: number | null = sub.ai_candidate_id ?? null;
    const aiJobId: number | null = sub.ai_interview_job_id ?? null;
    if (!aiCandidateId || !aiJobId) {
      return res.status(400).json({
        message: "The interview hasn't been started yet, so it can't be submitted.",
      });
    }

    try {
      const result = await interviewAiComputeScores({
        user_id: aiCandidateId,
        job_id: aiJobId,
      });
      const candidateName =
        `${sub.first_name ?? ""} ${sub.last_name ?? ""}`.trim() || "A candidate";
      await notifyRecruiterBySubmission(submissionId as string, {
        eventType: "candidate_interview_completed",
        payload: { candidateName },
      });
      return res.status(202).json({ submitted: true, ...((result as object) || {}) });
    } catch (engineErr: any) {
      // Answers are already saved on the engine; scoring can be retried by the
      // recruiter. Surface a soft error so the candidate isn't blocked.
      console.error("submitAiInterview compute error:", engineErr);
      return res.status(502).json({
        message: "Your answers were saved, but scoring couldn't start right now.",
      });
    }
  } catch (err) {
    console.error("submitAiInterview error:", err);
    return res.status(500).json({ message: "Failed to submit AI interview." });
  }
}
