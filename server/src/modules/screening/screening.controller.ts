import { Request, Response } from "express";
import fs from "fs/promises";
import { randomUUID } from "crypto";
import pool from "../../config/db";
import {
  cleanupTempFile,
  createSignedUrl,
  removeStorageObjects,
  uploadStorageObject,
} from "../../config/storage";
import { AiEngineUnavailableError, dispatchScreeningJob } from "../../services/aiBridge";

type WeightPayload = {
  semantic_weight?: number;
  skills_weight?: number;
  experience_weight?: number;
  semantic?: number;
  skills?: number;
  experience?: number;
};

const DEFAULT_WEIGHTS = {
  semantic_weight: 0.6,
  skills_weight: 0.25,
  experience_weight: 0.15,
};

const MAX_SCREEN_ALL_LIMIT = 500;

type JobOwnershipRow = {
  id: string;
  title: string;
  description: string;
  requirements: unknown;
  responsibilities: unknown;
  skills: unknown;
  experience_level: string | null;
};

type SubmissionResumeRow = {
  id: string;
  resume_storage_path: string | null;
  resume_original_name: string | null;
};

function toNumber(value: unknown, fallback: number) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function normalizeWeights(raw: WeightPayload | null | undefined) {
  const merged = {
    semantic_weight: toNumber(
      raw?.semantic_weight ?? raw?.semantic,
      DEFAULT_WEIGHTS.semantic_weight
    ),
    skills_weight: toNumber(
      raw?.skills_weight ?? raw?.skills,
      DEFAULT_WEIGHTS.skills_weight
    ),
    experience_weight: toNumber(
      raw?.experience_weight ?? raw?.experience,
      DEFAULT_WEIGHTS.experience_weight
    ),
  };

  const values = [merged.semantic_weight, merged.skills_weight, merged.experience_weight];
  const looksLikePercent = values.some((value) => value > 1);
  if (looksLikePercent) {
    merged.semantic_weight = merged.semantic_weight / 100;
    merged.skills_weight = merged.skills_weight / 100;
    merged.experience_weight = merged.experience_weight / 100;
  }

  const sum = merged.semantic_weight + merged.skills_weight + merged.experience_weight;
  if (sum <= 0) {
    return { ...DEFAULT_WEIGHTS };
  }

  return {
    semantic_weight: merged.semantic_weight / sum,
    skills_weight: merged.skills_weight / sum,
    experience_weight: merged.experience_weight / sum,
  };
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );
}

function parseWeightsPayload(req: Request) {
  const rawWeights = (req.body as any).weights;
  if (!rawWeights) {
    return {
      weights: {
        semantic_weight: toNumber((req.body as any).semantic_weight, DEFAULT_WEIGHTS.semantic_weight),
        skills_weight: toNumber((req.body as any).skills_weight, DEFAULT_WEIGHTS.skills_weight),
        experience_weight: toNumber((req.body as any).experience_weight, DEFAULT_WEIGHTS.experience_weight),
      } as WeightPayload,
      error: null as string | null,
    };
  }

  if (typeof rawWeights === "string") {
    try {
      return { weights: JSON.parse(rawWeights) as WeightPayload, error: null as string | null };
    } catch {
      return { weights: null as WeightPayload | null, error: "weights must be valid JSON" };
    }
  }

  if (typeof rawWeights === "object" && !Array.isArray(rawWeights)) {
    return { weights: rawWeights as WeightPayload, error: null as string | null };
  }

  return { weights: null as WeightPayload | null, error: "weights must be a JSON object" };
}

function parseSubmissionIds(raw: unknown) {
  if (!raw) return { ids: [] as string[], error: null as string | null };

  if (Array.isArray(raw)) {
    const values = raw.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
    return { ids: Array.from(new Set(values)), error: null as string | null };
  }

  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return { ids: [] as string[], error: null as string | null };

    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== "string")) {
          return { ids: [] as string[], error: "submissionIds must be an array of strings" };
        }
        const values = parsed.map((item: string) => item.trim()).filter(Boolean);
        return { ids: Array.from(new Set(values)), error: null as string | null };
      } catch {
        return { ids: [] as string[], error: "submissionIds must be valid JSON" };
      }
    }

    return { ids: [trimmed], error: null as string | null };
  }

  return { ids: [] as string[], error: "submissionIds must be an array of strings" };
}

function parseOptionalLimit(raw: unknown) {
  if (raw === null || raw === undefined || raw === "") {
    return { value: null as number | null, error: null as string | null };
  }

  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return {
      value: null as number | null,
      error: "limit must be a positive integer",
    };
  }

  if (parsed > MAX_SCREEN_ALL_LIMIT) {
    return {
      value: null as number | null,
      error: `limit must be less than or equal to ${MAX_SCREEN_ALL_LIMIT}`,
    };
  }

  return { value: parsed, error: null as string | null };
}

function normalizeTextInput(value: unknown) {
  if (typeof value !== "string") return "";
  return value.trim();
}

function asStringList(value: unknown) {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter(Boolean);
      }
    } catch {
      return [];
    }
  }

  return [];
}

function mapExperienceLevelToRoleProfile(experienceLevel: string | null | undefined) {
  switch ((experienceLevel || "").trim()) {
    case "Entry Level":
      return "fresh_grad";
    case "Mid-Senior Level":
      return "junior";
    case "Senior Level":
      return "senior";
    case "Director":
      return "lead";
    case "Executive":
      return "manager";
    default:
      return "custom";
  }
}

function enrichJobDescription(
  baseDescription: string,
  requirements: unknown,
  responsibilities: unknown,
  skills: unknown
) {
  const reqList = asStringList(requirements);
  const respList = asStringList(responsibilities);
  const skillList = asStringList(skills);
  const sections: string[] = [];

  if (reqList.length) {
    sections.push(`Requirements:\n${reqList.map((item) => `- ${item}`).join("\n")}`);
  }
  if (respList.length) {
    sections.push(`Responsibilities:\n${respList.map((item) => `- ${item}`).join("\n")}`);
  }
  if (skillList.length) {
    sections.push(`Required Skills:\n${skillList.map((item) => `- ${item}`).join("\n")}`);
  }

  if (!sections.length) return baseDescription;
  if (!baseDescription) return sections.join("\n\n");
  return `${baseDescription}\n\n${sections.join("\n\n")}`;
}

export async function createScreeningRun(req: Request, res: Response) {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const { error: weightsError, weights } = parseWeightsPayload(req);
  if (weightsError) {
    return res.status(400).json({ message: weightsError });
  }

  const { error: submissionIdsError, ids: submissionIds } = parseSubmissionIds(
    (req.body as any).submissionIds
  );
  if (submissionIdsError) {
    return res.status(400).json({ message: submissionIdsError });
  }

  const normalizedWeights = normalizeWeights(weights || DEFAULT_WEIGHTS);
  const uploadedPaths: string[] = [];
  const files = (req as any).files as Express.Multer.File[] | undefined;
  const incomingJobTitle = normalizeTextInput((req.body as any).jobTitle);
  const incomingJobDescription = normalizeTextInput((req.body as any).jobDescription);
  const incomingJobPostId = normalizeTextInput((req.body as any).jobPostId);
  const { value: requestedLimit, error: limitError } = parseOptionalLimit((req.body as any).limit);
  if (limitError) {
    return res.status(400).json({ message: limitError });
  }

  const hasSubmissionIds = submissionIds.length > 0;
  const hasUploadedFiles = Boolean(files?.length);
  const wantsScreenAllFromJob =
    !hasSubmissionIds && Boolean(incomingJobPostId) && !hasUploadedFiles;

  if (hasSubmissionIds && hasUploadedFiles) {
    return res.status(400).json({
      message: "Choose either submissionIds or file uploads, not both",
    });
  }

  let resolvedJobTitle = incomingJobTitle;
  let resolvedJobDescription = incomingJobDescription;
  let resolvedJobPostId: string | null = incomingJobPostId || null;
  let submissionRows: SubmissionResumeRow[] = [];
  let ownedJobPost: JobOwnershipRow | null = null;
  let roleProfile = "custom";

  if (resolvedJobPostId) {
    if (!isUuid(resolvedJobPostId)) {
      return res.status(400).json({ message: "jobPostId must be a valid UUID" });
    }

    const jobCheck = await pool.query<JobOwnershipRow>(
      `SELECT jp.id, jp.title, jp.description, jp.requirements, jp.responsibilities, jp.skills, jp.experience_level
       FROM job_posts jp
       INNER JOIN recruiters r ON r.id = jp.recruiter_id
       WHERE jp.id = $1
         AND r.user_id = $2
         AND jp.deleted_at IS NULL`,
      [resolvedJobPostId, user.userId]
    );
    if (jobCheck.rows.length === 0) {
      return res.status(403).json({
        message: "You don't have permission to screen applicants for this job",
      });
    }
    ownedJobPost = jobCheck.rows[0];
  } else if (hasSubmissionIds) {
    return res.status(400).json({ message: "jobPostId is required when using submissionIds" });
  } else if (requestedLimit !== null) {
    return res.status(400).json({ message: "jobPostId is required when using limit" });
  }

  if (hasSubmissionIds) {
    if (!resolvedJobPostId) {
      return res.status(400).json({ message: "jobPostId is required when using submissionIds" });
    }
    if (submissionIds.some((id) => !isUuid(id))) {
      return res.status(400).json({ message: "submissionIds must contain valid UUID values" });
    }

    const submissionsCheck = await pool.query<SubmissionResumeRow>(
      `SELECT id, resume_storage_path, resume_original_name
       FROM applicant_submissions
       WHERE id = ANY($1::uuid[])
         AND job_post_id = $2`,
      [submissionIds, resolvedJobPostId]
    );

    if (submissionsCheck.rows.length !== submissionIds.length) {
      return res.status(400).json({
        message: "Some submissions don't belong to this job post",
      });
    }

    const missingResume = submissionsCheck.rows.find((row) => !row.resume_storage_path);
    if (missingResume) {
      return res.status(400).json({
        message: "Some selected submissions do not have an uploaded CV",
      });
    }

    resolvedJobTitle = resolvedJobTitle || ownedJobPost?.title || "";
    resolvedJobDescription = resolvedJobDescription || ownedJobPost?.description || "";
    submissionRows = submissionsCheck.rows;
  } else if (wantsScreenAllFromJob) {
    if (!resolvedJobPostId) {
      return res.status(400).json({ message: "jobPostId is required to screen submitted applicants" });
    }

    const params: Array<string | number> = [resolvedJobPostId];
    let limitClause = "";
    if (requestedLimit !== null) {
      params.push(requestedLimit);
      limitClause = `LIMIT $${params.length}`;
    }

    const submissionsForRun = await pool.query<SubmissionResumeRow>(
      `SELECT
          s.id,
          s.resume_storage_path,
          s.resume_original_name
       FROM applicant_submissions s
       WHERE s.job_post_id = $1
         AND s.resume_storage_path IS NOT NULL
         AND NOT EXISTS (
           SELECT 1
           FROM screening_run_items sri
           INNER JOIN screening_results sr ON sr.item_id = sri.id
           WHERE sri.stored_path = ('submission:' || s.id::text)
             AND sr.ai_status IN ('ok', 'done', 'failed', 'stub')
         )
       ORDER BY s.created_at ASC
       ${limitClause}`,
      params
    );

    if (!submissionsForRun.rows.length) {
      return res.status(400).json({
        message: "No unscreened applicants with uploaded CVs were found for this job",
      });
    }

    resolvedJobTitle = ownedJobPost?.title || resolvedJobTitle;
    resolvedJobDescription = ownedJobPost?.description || resolvedJobDescription;
    submissionRows = submissionsForRun.rows;
  } else {
    if (ownedJobPost) {
      resolvedJobTitle = resolvedJobTitle || ownedJobPost.title;
      resolvedJobDescription = resolvedJobDescription || ownedJobPost.description;
    }
    if (!resolvedJobTitle || !resolvedJobDescription) {
      return res.status(400).json({ message: "jobTitle and jobDescription are required" });
    }
    if (!files || !files.length) {
      return res.status(400).json({ message: "At least one CV file is required" });
    }
  }

  if (ownedJobPost) {
    resolvedJobDescription = enrichJobDescription(
      resolvedJobDescription,
      ownedJobPost.requirements,
      ownedJobPost.responsibilities,
      ownedJobPost.skills
    );
    roleProfile = mapExperienceLevelToRoleProfile(ownedJobPost.experience_level);
  }

  const shouldCreateSubmissionItems = hasSubmissionIds || wantsScreenAllFromJob;

  // Pre-generate the run UUID so uploaded files are stored under the final
  // screening-runs/{runId}/... path from the start. This avoids the
  // pending-{userId}-{ts} prefix mismatch introduced when we moved the upload
  // outside the transaction.
  const runId = randomUUID();

  // Upload files before opening the DB transaction so slow/failing uploads
  // do not hold a pool connection for the duration of the upload.
  type UploadedFile = { originalname: string; storagePath: string };
  const preUploadedFiles: UploadedFile[] = [];
  if (!shouldCreateSubmissionItems && files && files.length > 0) {
    const tempPrefix = `screening-runs/${runId}`;
    try {
      for (const file of files) {
        const storagePath = `${tempPrefix}/${file.filename}`;
        try {
          const buffer = await fs.readFile(file.path);
          await uploadStorageObject(storagePath, buffer, file.mimetype);
          uploadedPaths.push(storagePath);
          preUploadedFiles.push({ originalname: file.originalname, storagePath });
        } finally {
          await cleanupTempFile(file.path);
        }
      }
    } catch (uploadError) {
      // Clean up any files that were successfully uploaded before the failure
      if (uploadedPaths.length) {
        try { await removeStorageObjects(uploadedPaths); } catch { /* best effort */ }
      }
      console.error("createScreeningRun upload error:", uploadError);
      return res.status(500).json({ message: "Failed to upload CV files" });
    }
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const runResult = await client.query(
      `INSERT INTO screening_runs (id, recruiter_user_id, job_post_id, job_title, job_description, role_profile, weights, status, progress, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'queued', 0, NOW(), NOW())
       RETURNING id, status, progress`,
      [
        runId,
        user.userId,
        resolvedJobPostId,
        resolvedJobTitle,
        resolvedJobDescription,
        roleProfile,
        normalizedWeights,
      ]
    );

    const run = runResult.rows[0];

    if (shouldCreateSubmissionItems) {
      for (const submission of submissionRows) {
        await client.query(
          `INSERT INTO screening_run_items (run_id, original_filename, stored_path, created_at)
           VALUES ($1, $2, $3, NOW())`,
          [
            run.id,
            submission.resume_original_name || submission.id,
            `submission:${submission.id}`,
          ]
        );
      }
    } else if (preUploadedFiles.length > 0) {
      for (const uploaded of preUploadedFiles) {
        await client.query(
          `INSERT INTO screening_run_items (run_id, original_filename, stored_path, created_at)
           VALUES ($1, $2, $3, NOW())`,
          [run.id, uploaded.originalname, uploaded.storagePath]
        );
      }
    }

    await client.query("COMMIT");

    try {
      await dispatchScreeningJob({ runId: run.id });
    } catch (dispatchError) {
      const dispatchMessage =
        dispatchError instanceof Error
          ? dispatchError.message
          : "Unknown queue dispatch error";
      await pool.query(
        `UPDATE screening_runs
         SET status = 'failed',
             error = $2,
             finished_at = NOW()
         WHERE id = $1`,
        [run.id, dispatchMessage]
      );
      console.error("dispatchScreeningJob error:", dispatchError);
      if (dispatchError instanceof AiEngineUnavailableError) {
        return res.status(503).json({
          message: "AI Engine unavailable. Please try again later.",
          retryable: true,
        });
      }
      return res.status(500).json({ message: "Failed to enqueue screening run" });
    }

    return res.status(202).json({
      message: "Screening run queued successfully",
      runId: run.id,
      status: run.status,
      progress: run.progress,
      itemCount: shouldCreateSubmissionItems ? submissionRows.length : files?.length || 0,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    if (uploadedPaths.length) {
      try {
        await removeStorageObjects(uploadedPaths);
      } catch {
        // Ignore cleanup errors.
      }
    }
    console.error("createScreeningRun error:", error);
    return res.status(500).json({ message: "Failed to create screening run" });
  } finally {
    client.release();
  }
}

export async function getLatestScreeningRun(req: Request, res: Response) {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const jobPostId = normalizeTextInput(req.query.jobPostId);
  if (!jobPostId) {
    return res.status(400).json({ message: "jobPostId is required" });
  }
  if (!isUuid(jobPostId)) {
    return res.status(400).json({ message: "jobPostId must be a valid UUID" });
  }

  try {
    const result = await pool.query(
      `SELECT id, status, progress, created_at, started_at, finished_at
       FROM screening_runs
       WHERE recruiter_user_id = $1
         AND job_post_id = $2
         AND status IN ('queued', 'processing', 'done')
       ORDER BY created_at DESC
       LIMIT 1`,
      [user.userId, jobPostId]
    );

    const run = result.rows[0];
    if (!run) {
      return res.status(404).json({ message: "No screening run found for this job yet" });
    }

    return res.json({
      runId: run.id,
      status: run.status,
      progress: Number(run.progress || 0),
      createdAt: run.created_at,
      startedAt: run.started_at,
      finishedAt: run.finished_at,
    });
  } catch (error) {
    console.error("getLatestScreeningRun error:", error);
    return res.status(500).json({ message: "Failed to fetch latest screening run" });
  }
}

export async function getSubmissionScreeningSummary(req: Request, res: Response) {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const submissionId = String(req.params.id || "").trim();
  if (!submissionId) {
    return res.status(400).json({ message: "Submission id is required" });
  }
  if (!isUuid(submissionId)) {
    return res.status(400).json({ message: "submissionId must be a valid UUID" });
  }

  try {
    const submissionResult = await pool.query(
      `SELECT
          s.id,
          s.first_name,
          s.last_name,
          s.email,
          s.phone,
          s.title,
          s.location,
          s.resume_storage_path,
          s.resume_original_name,
          s.status,
          s.ai_candidate_id,
          s.created_at,
          jp.id AS job_post_id,
          jp.title AS job_title,
          jp.description AS job_description,
          jp.ai_interview_job_id
       FROM applicant_submissions s
       INNER JOIN job_posts jp ON s.job_post_id = jp.id
       INNER JOIN recruiters r ON jp.recruiter_id = r.id
       WHERE s.id = $1
         AND r.user_id = $2`,
      [submissionId, user.userId]
    );

    const submission = submissionResult.rows[0];
    if (!submission) {
      return res.status(404).json({ message: "Applicant submission not found" });
    }

    let resumeUrl: string | null = null;
    if (submission.resume_storage_path) {
      try {
        resumeUrl = await createSignedUrl(submission.resume_storage_path);
      } catch {
        resumeUrl = null;
      }
    }

    const runResult = await pool.query(
      `SELECT
          sri.id AS item_id,
          sri.run_id,
          sri.original_filename,
          sri.created_at AS item_created_at,
          runs.status AS run_status,
          runs.progress,
          runs.weights,
          runs.role_profile,
          runs.job_title AS run_job_title,
          runs.job_description AS run_job_description,
          runs.created_at AS run_created_at,
          runs.started_at,
          runs.finished_at,
          results.semantic_score,
          results.skills_score,
          results.experience_years,
          results.experience_score,
          results.final_score,
          results.skills_json,
          results.ai_status,
          results.ai_summary
       FROM screening_run_items sri
       INNER JOIN screening_runs runs ON runs.id = sri.run_id
       LEFT JOIN screening_results results ON results.item_id = sri.id
       WHERE sri.stored_path = $1
         AND runs.recruiter_user_id = $2
       ORDER BY runs.created_at DESC, sri.created_at DESC
       LIMIT 1`,
      [`submission:${submissionId}`, user.userId]
    );

    const runRow = runResult.rows[0] || null;

    return res.json({
      submission: {
        id: submission.id,
        firstName: submission.first_name,
        lastName: submission.last_name,
        email: submission.email,
        phone: submission.phone,
        title: submission.title,
        location: submission.location,
        resumeOriginalName: submission.resume_original_name,
        resumeUrl,
        status: submission.status,
        createdAt: submission.created_at,
        jobPostId: submission.job_post_id,
        jobTitle: submission.job_title,
        jobDescription: submission.job_description,
        aiInterviewJobId: submission.ai_interview_job_id ?? null,
        aiCandidateId: submission.ai_candidate_id ?? null,
      },
      run: runRow
        ? {
            runId: runRow.run_id,
            itemId: runRow.item_id,
            status: runRow.run_status,
            progress: Number(runRow.progress || 0),
            roleProfile: runRow.role_profile,
            jobTitle: runRow.run_job_title,
            jobDescription: runRow.run_job_description,
            weights: runRow.weights,
            createdAt: runRow.run_created_at,
            startedAt: runRow.started_at,
            finishedAt: runRow.finished_at,
          }
        : null,
      result: runRow
        ? {
            semanticScore: runRow.semantic_score,
            skillsScore: runRow.skills_score,
            experienceYears: runRow.experience_years,
            experienceScore: runRow.experience_score,
            finalScore: runRow.final_score,
            skills: runRow.skills_json,
            aiStatus: runRow.ai_status || "pending",
            aiSummary: runRow.ai_summary,
            itemCreatedAt: runRow.item_created_at,
            originalFilename: runRow.original_filename,
          }
        : null,
    });
  } catch (error) {
    console.error("getSubmissionScreeningSummary error:", error);
    return res.status(500).json({ message: "Failed to fetch applicant screening summary" });
  }
}

export async function getScreeningRunStatus(req: Request, res: Response) {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const runId = req.params.id;
  if (!runId) {
    return res.status(400).json({ message: "Run id is required" });
  }

  try {
    const result = await pool.query(
      `SELECT id, recruiter_user_id, job_post_id, role_profile, status, progress, error, created_at, updated_at, started_at, finished_at
       FROM screening_runs
       WHERE id = $1
         AND recruiter_user_id = $2`,
      [runId, user.userId]
    );
    const run = result.rows[0];
    if (!run) {
      return res.status(404).json({ message: "Screening run not found" });
    }

    return res.json({
      runId: run.id,
      jobPostId: run.job_post_id,
      roleProfile: run.role_profile,
      status: run.status,
      progress: Number(run.progress || 0),
      error: run.error,
      createdAt: run.created_at,
      updatedAt: run.updated_at,
      startedAt: run.started_at,
      finishedAt: run.finished_at,
    });
  } catch (error) {
    console.error("getScreeningRunStatus error:", error);
    return res.status(500).json({ message: "Failed to fetch run status" });
  }
}

export async function updateScreeningDecision(req: Request, res: Response) {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const submissionId = String(req.params.id || "").trim();
  if (!submissionId || !isUuid(submissionId)) {
    return res.status(400).json({ message: "submissionId must be a valid UUID" });
  }

  const rawDecision = normalizeTextInput((req.body as any)?.decision);
  const validDecisions = ["accept", "reject", "review", ""];
  if (!validDecisions.includes(rawDecision)) {
    return res.status(400).json({ message: "decision must be 'accept', 'reject', or 'review'" });
  }

  const feedback = normalizeTextInput((req.body as any)?.feedback);

  try {
    const result = await pool.query(
      `UPDATE applicant_submissions sub
       SET hr_decision = $3,
           hr_feedback = $4,
           status = CASE
             WHEN $3 = 'accept' AND sub.status = 'Applied' THEN 'Screened'
             ELSE sub.status
           END
       FROM job_posts jp
       INNER JOIN recruiters r ON r.id = jp.recruiter_id
       WHERE sub.id = $1
         AND sub.job_post_id = jp.id
         AND r.user_id = $2
       RETURNING sub.id, sub.status`,
      [submissionId, user.userId, rawDecision || null, feedback || null]
    );

    if (!result.rows.length) {
      return res.status(404).json({ message: "Submission not found or access denied" });
    }

    return res.json({
      submissionId,
      decision: rawDecision || null,
      feedback: feedback || null,
    });
  } catch (error) {
    console.error("updateScreeningDecision error:", error);
    return res.status(500).json({ message: "Failed to save decision" });
  }
}

export async function batchApproveScreeningDecisions(req: Request, res: Response) {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const jobPostId = normalizeTextInput((req.body as any)?.jobPostId);
  if (!jobPostId || !isUuid(jobPostId)) {
    return res.status(400).json({ message: "jobPostId must be a valid UUID" });
  }

  try {
    // Verify the recruiter owns this job and get the latest run.
    const runResult = await pool.query(
      `SELECT runs.id
       FROM screening_runs runs
       INNER JOIN job_posts jp ON jp.id = runs.job_post_id
       INNER JOIN recruiters r ON r.id = jp.recruiter_id
       WHERE runs.job_post_id = $1
         AND r.user_id = $2
       ORDER BY runs.created_at DESC
       LIMIT 1`,
      [jobPostId, user.userId]
    );

    if (!runResult.rows.length) {
      return res.status(404).json({ message: "No screening run found for this job" });
    }

    const latestRunId = runResult.rows[0].id;

    const updateResult = await pool.query(
      `UPDATE applicant_submissions sub
       SET hr_decision = 'accept',
           status = CASE WHEN sub.status = 'Applied' THEN 'Screened' ELSE sub.status END
       WHERE sub.id IN (
         SELECT (REPLACE(sri.stored_path, 'submission:', ''))::uuid
         FROM screening_run_items sri
         INNER JOIN screening_results sr ON sr.item_id = sri.id
         WHERE sri.run_id = $1
           AND sri.stored_path LIKE 'submission:%'
           AND (
             sr.ai_summary ->> 'recommendation' ILIKE '%shortlist%'
             OR sr.ai_summary ->> 'recommendation' ILIKE '%accept%'
           )
       )
       AND sub.hr_decision IS NULL
       AND sub.job_post_id = $2`,
      [latestRunId, jobPostId]
    );

    return res.json({ approved: updateResult.rowCount ?? 0 });
  } catch (error) {
    console.error("batchApproveScreeningDecisions error:", error);
    return res.status(500).json({ message: "Batch approve failed" });
  }
}

export async function getScreeningRunResults(req: Request, res: Response) {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const runId = req.params.id;
  if (!runId) {
    return res.status(400).json({ message: "Run id is required" });
  }

  const pageSize = Math.min(Math.max(Number(req.query.pageSize) || 50, 1), 200);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const offset = (page - 1) * pageSize;

  try {
    const runResult = await pool.query(
      `SELECT id, recruiter_user_id, job_post_id, role_profile, job_title, job_description, weights, status, progress, created_at, started_at, finished_at
       FROM screening_runs
       WHERE id = $1`,
      [runId]
    );
    const run = runResult.rows[0];
    if (!run) {
      return res.status(404).json({ message: "Screening run not found" });
    }
    if (run.recruiter_user_id !== user.userId) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total FROM screening_run_items WHERE run_id = $1`,
      [runId]
    );
    const total = countResult.rows[0]?.total ?? 0;

    const results = await pool.query(
      `SELECT
          items.id AS item_id,
          items.original_filename,
          items.extracted_email,
          items.extracted_phone,
          submissions.id AS submission_id,
          submissions.first_name AS applicant_first_name,
          submissions.last_name AS applicant_last_name,
          submissions.email AS applicant_email,
          submissions.phone AS applicant_phone,
          submissions.hr_decision,
          submissions.hr_feedback,
          results.semantic_score,
          results.skills_score,
          results.experience_years,
          results.experience_score,
          results.final_score,
          results.skills_json,
          results.ai_status,
          results.ai_summary
        FROM screening_run_items items
        LEFT JOIN applicant_submissions submissions
          ON items.stored_path LIKE 'submission:%'
         AND submissions.id::text = REPLACE(items.stored_path, 'submission:', '')
        LEFT JOIN screening_results results
          ON results.item_id = items.id
        WHERE items.run_id = $1
        ORDER BY results.final_score DESC NULLS LAST, items.created_at ASC
        LIMIT $2 OFFSET $3`,
      [runId, pageSize, offset]
    );

    const formatted = results.rows.map((row: any) => ({
      itemId: row.item_id,
      filename: row.original_filename,
      email: row.extracted_email,
      phone: row.extracted_phone,
      submissionId: row.submission_id,
      applicantFirstName: row.applicant_first_name,
      applicantLastName: row.applicant_last_name,
      applicantEmail: row.applicant_email,
      applicantPhone: row.applicant_phone,
      hrDecision: row.hr_decision,
      hrFeedback: row.hr_feedback,
      semanticScore: row.semantic_score,
      skillsScore: row.skills_score,
      experienceYears: row.experience_years,
      experienceScore: row.experience_score,
      finalScore: row.final_score,
      skills: row.skills_json,
      aiStatus: row.ai_status,
      aiSummary: row.ai_summary,
    }));

    return res.json({
      run: {
        id: run.id,
        jobPostId: run.job_post_id,
        roleProfile: run.role_profile,
        status: run.status,
        progress: Number(run.progress || 0),
        jobTitle: run.job_title,
        jobDescription: run.job_description,
        weights: run.weights,
        createdAt: run.created_at,
        startedAt: run.started_at,
        finishedAt: run.finished_at,
      },
      results: formatted,
      top3: page === 1 ? formatted.slice(0, 3) : [],
      total,
      page,
      pageSize,
    });
  } catch (error) {
    console.error("getScreeningRunResults error:", error);
    return res.status(500).json({ message: "Failed to fetch run results" });
  }
}
