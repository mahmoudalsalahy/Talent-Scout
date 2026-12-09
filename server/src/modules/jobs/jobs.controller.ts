import { Request, Response } from "express";
import pool from "../../config/db";
import { generateJobPostDraft } from "../../services/jobPostGenerator";
import { parsePagination, paginatedResponse } from "../../utils/pagination";
import { interviewAiCreateJob, interviewAiSyncQuestions } from "../../services/interviewAiClient";
import { logNotification } from "../notifications/notifications.controller";
import { ensureRecruiterProfile } from "../../utils/recruiterProfile";

const ALLOWED_JOB_STATUSES = new Set(["draft", "active", "paused", "closed"]);

function normalizeOptionalDate(value: unknown, fieldName: string) {
    if (value === null || value === undefined || value === "") {
        return { value: null as Date | null, error: null as string | null };
    }

    if (typeof value !== "string") {
        return { value: null as Date | null, error: `${fieldName} must be a date string` };
    }

    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
        return { value: null as Date | null, error: `${fieldName} must be a valid date` };
    }

    return { value: parsed, error: null as string | null };
}

function parseSalaryValue(value: unknown, fieldName: string) {
    if (value === null || value === undefined || value === "") {
        return { value: null as number | null, error: null as string | null };
    }

    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
        return { value: null as number | null, error: `${fieldName} must be a valid number` };
    }
    if (parsed < 0) {
        return { value: null as number | null, error: `${fieldName} must be greater than or equal to 0` };
    }

    return { value: parsed, error: null as string | null };
}

function normalizeJobStatus(value: unknown) {
    if (value === null || value === undefined || value === "") {
        return { value: "active", error: null as string | null };
    }

    if (typeof value !== "string") {
        return { value: null as string | null, error: "status must be a string" };
    }

    const normalized = value.trim().toLowerCase();
    if (!ALLOWED_JOB_STATUSES.has(normalized)) {
        return { value: null as string | null, error: "status is invalid" };
    }

    return { value: normalized, error: null as string | null };
}

function normalizeOptionalJobStatus(value: unknown) {
    if (value === null || value === undefined || value === "") {
        return { value: null as string | null, error: null as string | null };
    }

    if (typeof value !== "string") {
        return { value: null as string | null, error: "status must be a string" };
    }

    const normalized = value.trim().toLowerCase();
    if (!ALLOWED_JOB_STATUSES.has(normalized)) {
        return { value: null as string | null, error: "status is invalid" };
    }

    return { value: normalized, error: null as string | null };
}

function normalizeSkills(value: unknown) {
    if (value === null || value === undefined) {
        return { value: [] as string[], error: null as string | null };
    }

    let parsedValue: unknown = value;
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (!trimmed) {
            return { value: [] as string[], error: null as string | null };
        }
        try {
            parsedValue = JSON.parse(trimmed);
        } catch {
            return { value: [] as string[], error: "skills must be an array of strings" };
        }
    }

    if (!Array.isArray(parsedValue)) {
        return { value: [] as string[], error: "skills must be an array of strings" };
    }

    const normalized: string[] = [];
    for (const item of parsedValue) {
        if (typeof item !== "string") {
            return { value: [] as string[], error: "skills must be an array of strings" };
        }
        const trimmed = item.trim();
        if (trimmed) {
            normalized.push(trimmed);
        }
    }

    return { value: Array.from(new Set(normalized)), error: null as string | null };
}

function valueToInterviewAiText(value: unknown): string {
    if (value === null || value === undefined) return "";

    if (Array.isArray(value)) {
        return value
            .map((item) => valueToInterviewAiText(item))
            .map((item) => item.trim())
            .filter(Boolean)
            .join(", ");
    }

    if (typeof value === "string") {
        const trimmed = value.trim();
        if (!trimmed) return "";
        try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) return valueToInterviewAiText(parsed);
        } catch {
            // Plain text is already the target shape.
        }
        return trimmed;
    }

    if (typeof value === "number" || typeof value === "boolean") {
        return String(value);
    }

    try {
        return JSON.stringify(value);
    } catch {
        return String(value);
    }
}

function normalizeOptionalObject(value: unknown, fieldName: string) {
    if (value === null || value === undefined) {
        return { value: null as Record<string, unknown> | null, error: null as string | null };
    }
    if (typeof value !== "object" || Array.isArray(value)) {
        return { value: null, error: `${fieldName} must be an object` };
    }
    return { value: value as Record<string, unknown>, error: null as string | null };
}

const ALLOWED_TASK_TYPES = new Set(["knowledge", "technical", "use_case"]);

function normalizeAssessmentTask(value: unknown) {
    if (value === null || value === undefined) {
        return { value: null as any, error: null as string | null };
    }
    if (typeof value !== "object" || Array.isArray(value)) {
        return { value: null as any, error: "assessmentTask must be an object" };
    }
    const obj = value as { type?: unknown; brief?: unknown };
    const type = typeof obj.type === "string" ? obj.type.trim().toLowerCase() : "";
    const brief = typeof obj.brief === "string" ? obj.brief.trim() : "";
    if (!type || !ALLOWED_TASK_TYPES.has(type)) {
        return { value: null as any, error: "assessmentTask.type must be one of knowledge, technical, use_case" };
    }
    if (!brief) {
        return { value: null as any, error: "assessmentTask.brief is required" };
    }
    return { value: { ...(value as Record<string, unknown>), type, brief }, error: null as string | null };
}

function normalizeInterviewQuestions(value: unknown) {
    if (value === null || value === undefined) {
        return { value: null as any, error: null as string | null };
    }
    if (!Array.isArray(value)) {
        return { value: null as any, error: "interviewQuestions must be an array" };
    }
    const normalized: Array<{ question: string; timeLimitSec: number }> = [];
    for (const item of value) {
        if (!item || typeof item !== "object") {
            return { value: null as any, error: "interviewQuestions items must be objects" };
        }
        const q = (item as any).question;
        const t = Number((item as any).timeLimitSec);
        if (typeof q !== "string" || !q.trim()) {
            return { value: null as any, error: "interviewQuestions[].question must be a non-empty string" };
        }
        if (!Number.isFinite(t) || t < 10 || t > 1800) {
            return { value: null as any, error: "interviewQuestions[].timeLimitSec must be 10-1800 seconds" };
        }
        normalized.push({ question: q.trim(), timeLimitSec: Math.round(t) });
    }
    return { value: normalized, error: null as string | null };
}

function normalizeBoolFlag(value: unknown, fieldName: string) {
    if (value === undefined || value === null) {
        return { value: false, error: null as string | null };
    }
    if (typeof value === "boolean") return { value, error: null as string | null };
    if (value === "true") return { value: true, error: null as string | null };
    if (value === "false") return { value: false, error: null as string | null };
    return { value: false, error: `${fieldName} must be a boolean` };
}

export class JobsController {

    // Generate job post draft with AI
    async generateJobDraft(req: Request, res: Response) {
        let generationInput: {
            prompt: string;
            jobLevel?: string;
            employmentType?: string;
            industry?: string;
            locationHint?: string;
            salaryMinHint?: number | null;
            salaryMaxHint?: number | null;
        } | null = null;

        try {
            const { prompt, jobLevel, employmentType, industry, locationHint, salaryMinHint, salaryMaxHint } = req.body as {
                prompt?: unknown;
                jobLevel?: unknown;
                employmentType?: unknown;
                industry?: unknown;
                locationHint?: unknown;
                salaryMinHint?: unknown;
                salaryMaxHint?: unknown;
            };

            if (typeof prompt !== "string" || !prompt.trim()) {
                return res.status(400).json({ message: "prompt is required" });
            }

            generationInput = {
                prompt: prompt.trim(),
                jobLevel: typeof jobLevel === "string" ? jobLevel.trim() : undefined,
                employmentType:
                    typeof employmentType === "string" ? employmentType.trim() : undefined,
                industry: typeof industry === "string" ? industry.trim() : undefined,
                locationHint: typeof locationHint === "string" ? locationHint.trim() : undefined,
                salaryMinHint:
                    typeof salaryMinHint === "number" && Number.isFinite(salaryMinHint)
                        ? salaryMinHint
                        : null,
                salaryMaxHint:
                    typeof salaryMaxHint === "number" && Number.isFinite(salaryMaxHint)
                        ? salaryMaxHint
                        : null,
            };

            const draft = await generateJobPostDraft(generationInput);

            res.status(200).json(draft);
        } catch (error: any) {
            console.error("Generate Job Draft Error:", error);
            const statusCode = error.statusCode || 500;
            const message = error.message || "Error generating job post";
            res.status(statusCode).json({ message });
        }
    }

    // Create a new job post
    async createJob(req: Request, res: Response) {
        try {
            const {
                title,
                description,
                requirements,
                responsibilities,
                skills,
                location,
                industry,
                type,
                level,
                salaryMin,
                salaryMax,
                status,
                automatedAssessment,
                automatedInterview,
                assessmentTask,
                interviewQuestions,
                applicationDeadline,
                quizAssessment,
                interviewPrompt,
                interviewConfig,
            } = req.body;

            const automatedAssessmentNorm = normalizeBoolFlag(automatedAssessment, "automatedAssessment");
            if (automatedAssessmentNorm.error) {
                return res.status(400).json({ message: automatedAssessmentNorm.error });
            }
            const automatedInterviewNorm = normalizeBoolFlag(automatedInterview, "automatedInterview");
            if (automatedInterviewNorm.error) {
                return res.status(400).json({ message: automatedInterviewNorm.error });
            }
            const assessmentTaskNorm = normalizeAssessmentTask(assessmentTask);
            if (assessmentTaskNorm.error) {
                return res.status(400).json({ message: assessmentTaskNorm.error });
            }
            const interviewQuestionsNorm = normalizeInterviewQuestions(interviewQuestions);
            if (interviewQuestionsNorm.error) {
                return res.status(400).json({ message: interviewQuestionsNorm.error });
            }
            const applicationDeadlineNorm = normalizeOptionalDate(applicationDeadline, "applicationDeadline");
            if (applicationDeadlineNorm.error) {
                return res.status(400).json({ message: applicationDeadlineNorm.error });
            }
            const quizAssessmentNorm = normalizeOptionalObject(quizAssessment, "quizAssessment");
            if (quizAssessmentNorm.error) return res.status(400).json({ message: quizAssessmentNorm.error });
            const interviewConfigNorm = normalizeOptionalObject(interviewConfig, "interviewConfig");
            if (interviewConfigNorm.error) return res.status(400).json({ message: interviewConfigNorm.error });

            const salaryMinParsed = parseSalaryValue(salaryMin, "salaryMin");
            if (salaryMinParsed.error) {
                return res.status(400).json({ message: salaryMinParsed.error });
            }

            const salaryMaxParsed = parseSalaryValue(salaryMax, "salaryMax");
            if (salaryMaxParsed.error) {
                return res.status(400).json({ message: salaryMaxParsed.error });
            }

            if (
                salaryMinParsed.value !== null &&
                salaryMaxParsed.value !== null &&
                salaryMinParsed.value > salaryMaxParsed.value
            ) {
                return res.status(400).json({ message: "salaryMin must be less than or equal to salaryMax" });
            }

            const normalizedStatus = normalizeJobStatus(status);
            if (normalizedStatus.error) {
                return res.status(400).json({ message: normalizedStatus.error });
            }

            const normalizedSkills = normalizeSkills(skills);
            if (normalizedSkills.error) {
                return res.status(400).json({ message: normalizedSkills.error });
            }

            if (!title || typeof title !== "string" || !title.trim()) {
                return res.status(400).json({ message: "title is required and must be a non-empty string" });
            }
            if (title.trim().length > 500) {
                return res.status(400).json({ message: "title must not exceed 500 characters" });
            }
            if (!description || typeof description !== "string" || !description.trim()) {
                return res.status(400).json({ message: "description is required and must be a non-empty string" });
            }
            if (description.trim().length > 20000) {
                return res.status(400).json({ message: "description must not exceed 20000 characters" });
            }

            const user = req.user;
            if (!user) return res.status(401).json({ message: "Unauthorized" });

            // Resolves (and, for admins acting as recruiters, lazily creates)
            // the recruiter profile so admins can post jobs into their own
            // workspace just like a recruiter.
            const recruiterId = await ensureRecruiterProfile(user.userId);
            if (!recruiterId) {
                return res.status(404).json({ message: "Recruiter profile not found" });
            }

            const query = `
        INSERT INTO job_posts (
          recruiter_id, title, description, requirements, responsibilities, skills,
          location, industry, job_type, experience_level,
          salary_min, salary_max, status,
          automated_assessment, automated_interview, assessment_task, interview_questions,
          application_deadline, pipeline_mode,
          quiz_assessment, interview_prompt, interview_config,
          created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, 'deadline', $19, $20, $21, NOW(), NOW())
        RETURNING *
      `;

            const values = [
                recruiterId,
                title,
                description,
                JSON.stringify(requirements || []),
                JSON.stringify(responsibilities || []),
                JSON.stringify(normalizedSkills.value),
                location,
                industry,
                type,
                level,
                salaryMinParsed.value,
                salaryMaxParsed.value,
                normalizedStatus.value,
                automatedAssessmentNorm.value,
                automatedInterviewNorm.value,
                assessmentTaskNorm.value ? JSON.stringify(assessmentTaskNorm.value) : null,
                interviewQuestionsNorm.value ? JSON.stringify(interviewQuestionsNorm.value) : null,
                applicationDeadlineNorm.value,
                quizAssessmentNorm.value ? JSON.stringify(quizAssessmentNorm.value) : null,
                typeof interviewPrompt === "string" ? interviewPrompt.trim() || null : null,
                interviewConfigNorm.value ? JSON.stringify(interviewConfigNorm.value) : null,
            ];

            const result = await pool.query(query, values);

            res.status(201).json({
                message: "Job created successfully",
                job: result.rows[0]
            });

        } catch (error: any) {
            console.error("Create Job Error:", error);
            res.status(500).json({ message: "Error creating job", error: error.message });
        }
    }

    // Get all active jobs (paginated, public)
    async getPublicJobs(req: Request, res: Response) {
        try {
            const pagination = parsePagination(req);

            const countResult = await pool.query(
                `SELECT COUNT(*) FROM job_posts jp
                 JOIN recruiters r ON jp.recruiter_id = r.id
                 WHERE jp.status = 'active'
                   AND jp.deleted_at IS NULL
                   AND (jp.application_deadline IS NULL OR jp.application_deadline > NOW())`
            );
            const total = Number(countResult.rows[0]?.count || 0);

            const query = `
        SELECT 
          jp.id, jp.title, jp.description, jp.requirements, jp.responsibilities,
          jp.skills, jp.location, jp.industry, jp.job_type, jp.experience_level,
          jp.salary_min, jp.salary_max, jp.status, jp.application_deadline, jp.pipeline_mode, jp.created_at,
          jp.automated_assessment, jp.automated_interview,
          jp.quiz_assessment, jp.interview_prompt, jp.interview_config,
          r.company_name as company,
          r.profile_image_url as company_logo
        FROM job_posts jp
        JOIN recruiters r ON jp.recruiter_id = r.id
        WHERE jp.status = 'active'
          AND jp.deleted_at IS NULL
          AND (jp.application_deadline IS NULL OR jp.application_deadline > NOW())
        ORDER BY jp.created_at DESC
        LIMIT $1 OFFSET $2
      `;

            const result = await pool.query(query, [pagination.pageSize, pagination.offset]);

            const jobs = result.rows.map(row => ({
                id: row.id,
                title: row.title,
                description: row.description,
                requirements: row.requirements,
                responsibilities: row.responsibilities,
                skills: row.skills || [],
                location: row.location,
                industry: row.industry,
                type: row.job_type,
                level: row.experience_level,
                salaryMin: row.salary_min,
                salaryMax: row.salary_max,
                company: row.company,
                companyLogo: row.company_logo,
                createdAt: row.created_at,
                status: row.status,
                applicationDeadline: row.application_deadline,
                pipelineMode: row.pipeline_mode,
                automatedAssessment: Boolean(row.automated_assessment),
                automatedInterview: Boolean(row.automated_interview),
                quizAssessment: row.quiz_assessment || null,
                interviewPrompt: row.interview_prompt || null,
                interviewConfig: row.interview_config || null,
            }));

            res.status(200).json(paginatedResponse(jobs, total, pagination));
        } catch (error: any) {
            console.error("Get Jobs Error:", error);
            res.status(500).json({ message: "Error fetching jobs" });
        }
    }

    // Get recruiter's own jobs (paginated)
    async getMyJobs(req: Request, res: Response) {
        try {
            const user = req.user;
            if (!user) return res.status(401).json({ message: "Unauthorized" });
            const pagination = parsePagination(req);

            const recruiterRes = await pool.query(
                "SELECT id, company_name FROM recruiters WHERE user_id = $1",
                [user.userId]
            );
            if (recruiterRes.rows.length === 0) return res.status(404).json({ message: "Recruiter not found" });
            const { id: recruiterId, company_name } = recruiterRes.rows[0];

            const countResult = await pool.query(
                "SELECT COUNT(*) FROM job_posts WHERE recruiter_id = $1 AND deleted_at IS NULL",
                [recruiterId]
            );
            const total = Number(countResult.rows[0]?.count || 0);

            const query = `
        SELECT id, title, description, requirements, responsibilities, skills,
               location, industry, job_type, experience_level,
               salary_min, salary_max, status, application_deadline, pipeline_mode, created_at,
               automated_assessment, automated_interview,
               assessment_task, interview_questions,
               quiz_assessment, interview_prompt, interview_config,
               ai_interview_job_id
        FROM job_posts
        WHERE recruiter_id = $1 AND deleted_at IS NULL
        ORDER BY created_at DESC
        LIMIT $2 OFFSET $3
      `;

            const result = await pool.query(query, [recruiterId, pagination.pageSize, pagination.offset]);

            const jobs = result.rows.map(row => ({
                id: row.id,
                title: row.title,
                description: row.description,
                requirements: row.requirements,
                responsibilities: row.responsibilities,
                skills: row.skills || [],
                location: row.location,
                industry: row.industry,
                type: row.job_type,
                level: row.experience_level,
                salaryMin: row.salary_min,
                salaryMax: row.salary_max,
                company: company_name,
                createdAt: row.created_at,
                status: row.status,
                applicationDeadline: row.application_deadline,
                pipelineMode: row.pipeline_mode,
                applicants: 0,
                automatedAssessment: Boolean(row.automated_assessment),
                automatedInterview: Boolean(row.automated_interview),
                assessmentTask: row.assessment_task || null,
                interviewQuestions: row.interview_questions || null,
                quizAssessment: row.quiz_assessment || null,
                interviewPrompt: row.interview_prompt || null,
                interviewConfig: row.interview_config || null,
                aiInterviewJobId: row.ai_interview_job_id ?? null,
            }));

            res.status(200).json(paginatedResponse(jobs, total, pagination));

        } catch (error: any) {
            console.error("Get My Jobs Error:", error);
            res.status(500).json({ message: "Error fetching your jobs" });
        }
    }

    // Get a single job post by ID (recruiter-owned)
    async getJobById(req: Request, res: Response) {
        try {
            const user = req.user;
            if (!user) return res.status(401).json({ message: "Unauthorized" });

            const { id } = req.params;
            if (!id) return res.status(400).json({ message: "Job ID is required" });

            const recruiterRes = await pool.query(
                "SELECT id FROM recruiters WHERE user_id = $1 AND deleted_at IS NULL",
                [user.userId]
            );
            if (!recruiterRes.rows.length) return res.status(404).json({ message: "Recruiter not found" });
            const recruiterId = recruiterRes.rows[0].id;

            const result = await pool.query(
                `SELECT id, title, description, requirements, responsibilities, skills,
                        location, industry, job_type, experience_level,
                        salary_min, salary_max, status, application_deadline, pipeline_mode, created_at,
                        automated_assessment, automated_interview,
                        assessment_task, interview_questions,
                        quiz_assessment, interview_prompt, interview_config,
                        ai_interview_job_id
                 FROM job_posts
                 WHERE id = $1 AND recruiter_id = $2 AND deleted_at IS NULL`,
                [id, recruiterId]
            );

            if (!result.rows.length) return res.status(404).json({ message: "Job not found" });

            const row = result.rows[0];
            res.status(200).json({
                id: row.id,
                title: row.title,
                description: row.description,
                requirements: row.requirements,
                responsibilities: row.responsibilities,
                skills: row.skills || [],
                location: row.location,
                industry: row.industry,
                type: row.job_type,
                level: row.experience_level,
                salaryMin: row.salary_min,
                salaryMax: row.salary_max,
                createdAt: row.created_at,
                status: row.status,
                applicationDeadline: row.application_deadline,
                pipelineMode: row.pipeline_mode,
                automatedAssessment: Boolean(row.automated_assessment),
                automatedInterview: Boolean(row.automated_interview),
                assessmentTask: row.assessment_task || null,
                interviewQuestions: row.interview_questions || null,
                quizAssessment: row.quiz_assessment || null,
                interviewPrompt: row.interview_prompt || null,
                interviewConfig: row.interview_config || null,
                aiInterviewJobId: row.ai_interview_job_id ?? null,
            });

        } catch (error: any) {
            console.error("[jobs] getJobById error:", error);
            res.status(500).json({ message: "Error fetching job" });
        }
    }

    // Update a job post
    async updateJob(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const user = req.user;
            if (!user) return res.status(401).json({ message: "Unauthorized" });
            const body = req.body ?? {};
            const has = (k: string) => Object.prototype.hasOwnProperty.call(body, k);
            const {
                title, description, requirements, responsibilities, skills,
                location, industry, type, level, salaryMin, salaryMax, status,
                automatedAssessment, automatedInterview, assessmentTask, interviewQuestions,
                applicationDeadline,
                quizAssessment, interviewPrompt, interviewConfig,
            } = body;

            let automatedAssessmentValue: boolean | null = null;
            if (has("automatedAssessment")) {
                const norm = normalizeBoolFlag(automatedAssessment, "automatedAssessment");
                if (norm.error) return res.status(400).json({ message: norm.error });
                automatedAssessmentValue = norm.value;
            }
            let automatedInterviewValue: boolean | null = null;
            if (has("automatedInterview")) {
                const norm = normalizeBoolFlag(automatedInterview, "automatedInterview");
                if (norm.error) return res.status(400).json({ message: norm.error });
                automatedInterviewValue = norm.value;
            }
            let assessmentTaskValue: any = null;
            if (has("assessmentTask")) {
                if (assessmentTask === null) {
                    assessmentTaskValue = null;
                } else {
                    const norm = normalizeAssessmentTask(assessmentTask);
                    if (norm.error) return res.status(400).json({ message: norm.error });
                    assessmentTaskValue = norm.value;
                }
            }
            let interviewQuestionsValue: any = null;
            if (has("interviewQuestions")) {
                if (interviewQuestions === null) {
                    interviewQuestionsValue = null;
                } else {
                    const norm = normalizeInterviewQuestions(interviewQuestions);
                    if (norm.error) return res.status(400).json({ message: norm.error });
                    interviewQuestionsValue = norm.value;
                }
            }

            let applicationDeadlineValue: Date | null = null;
            if (has("applicationDeadline")) {
                const norm = normalizeOptionalDate(applicationDeadline, "applicationDeadline");
                if (norm.error) return res.status(400).json({ message: norm.error });
                applicationDeadlineValue = norm.value;
            }
            let quizAssessmentValue: Record<string, unknown> | null = null;
            if (has("quizAssessment")) {
                if (quizAssessment === null) {
                    quizAssessmentValue = null;
                } else {
                    const norm = normalizeOptionalObject(quizAssessment, "quizAssessment");
                    if (norm.error) return res.status(400).json({ message: norm.error });
                    quizAssessmentValue = norm.value;
                }
            }
            let interviewConfigValue: Record<string, unknown> | null = null;
            if (has("interviewConfig")) {
                if (interviewConfig === null) {
                    interviewConfigValue = null;
                } else {
                    const norm = normalizeOptionalObject(interviewConfig, "interviewConfig");
                    if (norm.error) return res.status(400).json({ message: norm.error });
                    interviewConfigValue = norm.value;
                }
            }

            let salaryMinValue: number | null = null;
            if (has("salaryMin")) {
                const parsed = parseSalaryValue(salaryMin, "salaryMin");
                if (parsed.error) return res.status(400).json({ message: parsed.error });
                salaryMinValue = parsed.value;
            }

            let salaryMaxValue: number | null = null;
            if (has("salaryMax")) {
                const parsed = parseSalaryValue(salaryMax, "salaryMax");
                if (parsed.error) return res.status(400).json({ message: parsed.error });
                salaryMaxValue = parsed.value;
            }

            if (
                has("salaryMin") && has("salaryMax") &&
                salaryMinValue !== null && salaryMaxValue !== null &&
                salaryMinValue > salaryMaxValue
            ) {
                return res.status(400).json({ message: "salaryMin must be less than or equal to salaryMax" });
            }

            let statusValue: string | null = null;
            if (has("status")) {
                const normalized = normalizeOptionalJobStatus(status);
                if (normalized.error) return res.status(400).json({ message: normalized.error });
                statusValue = normalized.value;
            }

            let skillsValue: any[] = [];
            if (has("skills")) {
                const normalized = normalizeSkills(skills);
                if (normalized.error) return res.status(400).json({ message: normalized.error });
                skillsValue = normalized.value;
            }

            // Verify ownership
            const recruiterRes = await pool.query(
                "SELECT id FROM recruiters WHERE user_id = $1",
                [user.userId]
            );
            if (recruiterRes.rows.length === 0) return res.status(404).json({ message: "Recruiter not found" });
            const recruiterId = recruiterRes.rows[0].id;

            const sets: string[] = [];
            const values: any[] = [];
            const push = (col: string, val: any) => {
                values.push(val);
                sets.push(`${col} = $${values.length}`);
            };

            if (has("title")) push("title", title);
            if (has("description")) push("description", description);
            if (has("requirements")) push("requirements", JSON.stringify(requirements ?? []));
            if (has("responsibilities")) push("responsibilities", JSON.stringify(responsibilities ?? []));
            if (has("skills")) push("skills", JSON.stringify(skillsValue));
            if (has("location")) push("location", location);
            if (has("industry")) push("industry", industry);
            if (has("type")) push("job_type", type);
            if (has("level")) push("experience_level", level);
            if (has("salaryMin")) push("salary_min", salaryMinValue);
            if (has("salaryMax")) push("salary_max", salaryMaxValue);
            if (has("status") && statusValue !== null) push("status", statusValue);
            if (has("automatedAssessment")) push("automated_assessment", automatedAssessmentValue);
            if (has("automatedInterview")) push("automated_interview", automatedInterviewValue);
            if (has("assessmentTask")) push("assessment_task", assessmentTaskValue ? JSON.stringify(assessmentTaskValue) : null);
            if (has("interviewQuestions")) push("interview_questions", interviewQuestionsValue ? JSON.stringify(interviewQuestionsValue) : null);
            if (has("applicationDeadline")) push("application_deadline", applicationDeadlineValue);
            if (has("quizAssessment")) push("quiz_assessment", quizAssessmentValue ? JSON.stringify(quizAssessmentValue) : null);
            if (has("interviewPrompt")) push("interview_prompt", typeof interviewPrompt === "string" ? interviewPrompt.trim() || null : null);
            if (has("interviewConfig")) push("interview_config", interviewConfigValue ? JSON.stringify(interviewConfigValue) : null);

            if (sets.length === 0) {
                return res.status(400).json({ message: "No updatable fields provided" });
            }

            sets.push(`updated_at = NOW()`);

            values.push(id);
            const idIdx = values.length;
            values.push(recruiterId);
            const recIdx = values.length;

            const query = `
        UPDATE job_posts
        SET ${sets.join(", ")}
        WHERE id = $${idIdx} AND recruiter_id = $${recIdx} AND deleted_at IS NULL
        RETURNING *
      `;

            const result = await pool.query(query, values);

            if (result.rows.length === 0) {
                return res.status(404).json({ message: "Job not found or unauthorized" });
            }

            const updatedJob = result.rows[0];

            // Auto-create the AI engine interview job the first time interview questions
            // are saved for a job with automated_interview=true (pipeline integration).
            if (
                updatedJob.automated_interview &&
                updatedJob.interview_questions?.length &&
                !updatedJob.ai_interview_job_id
            ) {
                try {
                    const recRow = await pool.query(
                        `SELECT r.company_name, u.full_name
                         FROM recruiters r INNER JOIN users u ON u.id = r.user_id
                         WHERE r.user_id = $1`,
                        [user.userId]
                    );
                    const company =
                        recRow.rows[0]?.company_name ||
                        recRow.rows[0]?.full_name ||
                        "Company";
                    const questions: any[] = Array.isArray(updatedJob.interview_questions)
                        ? updatedJob.interview_questions
                        : [];
                    const aiJob = (await interviewAiCreateJob({
                        title: updatedJob.title || "Interview",
                        description: updatedJob.description || "",
                        salary: Number(updatedJob.salary_min || updatedJob.salary_max || 0),
                        company,
                        job_type: updatedJob.job_type || "Full-time",
                        skills: valueToInterviewAiText(updatedJob.skills),
                        requirements: valueToInterviewAiText(updatedJob.requirements),
                        questions: questions.map((q: any) => ({ question: q.question || String(q) })),
                    })) as any;
                    if (aiJob?.id) {
                        await pool.query(
                            `UPDATE job_posts SET ai_interview_job_id = $1 WHERE id = $2`,
                            [aiJob.id, id]
                        );
                        await pool.query(
                            `INSERT INTO interview_ai_job_owners (ai_job_id, recruiter_user_id)
                             VALUES ($1, $2) ON CONFLICT (ai_job_id) DO NOTHING`,
                            [aiJob.id, user.userId]
                        );
                        updatedJob.ai_interview_job_id = aiJob.id;
                    }
                } catch (aiErr) {
                    // Non-fatal — job is saved; recruiter can link manually from the AI jobs page.
                    console.error("AI interview job auto-creation failed:", aiErr);
                }
            } else if (
                updatedJob.ai_interview_job_id &&
                has("interviewQuestions") &&
                Array.isArray(updatedJob.interview_questions) &&
                updatedJob.interview_questions.length
            ) {
                // Questions were edited after the AI interview job already exists —
                // re-sync them so the engine's question set stays in sync (otherwise
                // the candidate's interview room keeps the original set).
                try {
                    const questions: any[] = updatedJob.interview_questions;
                    await interviewAiSyncQuestions({
                        job_id: Number(updatedJob.ai_interview_job_id),
                        questions: questions.map((q: any) => ({ question: q.question || String(q) })),
                    });
                } catch (aiErr) {
                    // Non-fatal — the job_post is the source of truth; the recruiter
                    // can re-save to retry the engine sync.
                    console.error("AI interview question re-sync failed:", aiErr);
                }
            }

            res.status(200).json({ message: "Job updated successfully", job: updatedJob });

        } catch (error: any) {
            console.error("Update Job Error:", error);
            res.status(500).json({ message: "Error updating job" });
        }
    }

    // Soft delete a job post — sets deleted_at timestamp instead of removing the row.
    // This preserves all associated data (submissions, screening runs, etc.) for audit.
    async deleteJob(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const user = req.user;
            if (!user) return res.status(401).json({ message: "Unauthorized" });

            const recruiterRes = await pool.query(
                "SELECT id FROM recruiters WHERE user_id = $1",
                [user.userId]
            );
            if (recruiterRes.rows.length === 0) return res.status(404).json({ message: "Recruiter not found" });
            const recruiterId = recruiterRes.rows[0].id;

            // Soft delete — mark as deleted instead of removing from database
            const query = `
        UPDATE job_posts
        SET deleted_at = NOW(), status = 'closed', updated_at = NOW()
        WHERE id = $1 AND recruiter_id = $2 AND deleted_at IS NULL
        RETURNING id
      `;

            const result = await pool.query(query, [id, recruiterId]);

            if (result.rows.length === 0) {
                return res.status(404).json({ message: "Job not found or unauthorized" });
            }

            res.status(200).json({ message: "Job deleted successfully" });

        } catch (error: any) {
            console.error("Delete Job Error:", error);
            res.status(500).json({ message: "Error deleting job", error: error.message });
        }
    }

    // Invite screened candidates to the AI video interview room.
    // Sets submission status to 'Interview' and logs a notification per candidate.
    async inviteToAiInterview(req: Request, res: Response) {
        try {
            const { id: jobId } = req.params;
            const user = req.user;
            if (!user) return res.status(401).json({ message: "Unauthorized" });

            // Verify ownership
            const jobRes = await pool.query(
                `SELECT jp.id, jp.ai_interview_job_id
                 FROM job_posts jp
                 INNER JOIN recruiters r ON r.id = jp.recruiter_id
                 WHERE jp.id = $1 AND r.user_id = $2 AND jp.deleted_at IS NULL`,
                [jobId, user.userId]
            );
            if (!jobRes.rows.length) {
                return res.status(404).json({ message: "Job not found or unauthorized" });
            }
            const aiInterviewJobId: number | null = jobRes.rows[0].ai_interview_job_id ?? null;
            if (!aiInterviewJobId) {
                return res.status(400).json({
                    message: "This job has no AI interview set up. Enable automated interview and save questions first.",
                });
            }

            // Resolve target submission IDs
            let submissionIds: string[] | null = null;
            if (Array.isArray(req.body?.submissionIds) && req.body.submissionIds.length > 0) {
                submissionIds = req.body.submissionIds.map(String);
            }

            let targetRows: { id: string; email: string; first_name: string; last_name: string }[];
            if (submissionIds) {
                const r = await pool.query(
                    `SELECT id, email, first_name, last_name FROM applicant_submissions
                     WHERE id = ANY($1::uuid[]) AND job_post_id = $2
                       AND status NOT IN ('Offer', 'Rejected')`,
                    [submissionIds, jobId]
                );
                targetRows = r.rows;
            } else {
                // Default: all candidates with hr_decision = 'accept'
                const r = await pool.query(
                    `SELECT id, email, first_name, last_name FROM applicant_submissions
                     WHERE job_post_id = $1 AND hr_decision = 'accept'
                       AND status NOT IN ('Offer', 'Rejected')`,
                    [jobId]
                );
                targetRows = r.rows;
            }

            if (targetRows.length === 0) {
                return res.status(400).json({
                    message: "No eligible candidates found. Ensure candidates have been accepted and are not already at Offer/Rejected stage.",
                });
            }

            const ids = targetRows.map((r) => r.id);
            await pool.query(
                `UPDATE applicant_submissions SET status = 'Interview', updated_at = NOW()
                 WHERE id = ANY($1::uuid[])`,
                [ids]
            );

            const interviewRoomUrl = `/interview-room/${aiInterviewJobId}`;

            for (const sub of targetRows) {
                await logNotification({
                    submissionId: sub.id,
                    eventType: "interview_scheduled",
                    recipientEmail: sub.email,
                    recipientName: `${sub.first_name} ${sub.last_name}`.trim(),
                    channel: "email",
                    payload: { aiInterviewJobId, interviewRoomUrl },
                }).catch((e) => console.error("Invite notification failed:", e));
            }

            return res.json({
                invited: targetRows.length,
                interviewRoomUrl,
            });
        } catch (error: any) {
            console.error("inviteToAiInterview Error:", error);
            return res.status(500).json({ message: "Error inviting candidates to interview" });
        }
    }
}
