import { RequestHandler } from "express";
import pool from "../../config/db";
import { config } from "../../config/env";
import {
  logNotification,
  notifyRecruiterBySubmission,
} from "../notifications/notifications.controller";
import { toCamelRow, toCamelRows } from "../../utils/caseHelpers";
import { verifySubmissionOwnership } from "../../utils/ownership";
import { gradeQuiz, didPassAssessment } from "./grading";

type QuizQuestionType = "mcq" | "writing_code" | "use_case";

function clampNumber(value: unknown, fallback: number, min: number, max: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(Math.round(parsed), min), max);
}

function extractBalancedJsonArray(text: string) {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidates = [trimmed, fenced?.[1]?.trim() || ""].filter(Boolean);

  for (const candidate of candidates) {
    const start = candidate.indexOf("[");
    const end = candidate.lastIndexOf("]");
    if (start >= 0 && end > start) {
      return candidate.slice(start, end + 1);
    }
  }

  return "";
}

function normalizeQuizQuestionType(value: unknown): QuizQuestionType | "" {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (raw === "mcq") return "mcq";
  if (raw === "writing_code" || raw === "coding" || raw === "short_answer") return "writing_code";
  if (raw === "use_case" || raw === "case") return "use_case";
  return "";
}

function expandQuestionTypes(counts: Record<QuizQuestionType, number>) {
  return [
    ...Array.from({ length: counts.mcq }, () => "mcq" as const),
    ...Array.from({ length: counts.writing_code }, () => "writing_code" as const),
    ...Array.from({ length: counts.use_case }, () => "use_case" as const),
  ];
}

function normalizeGeneratedQuestions(value: unknown, requestedTypes: QuizQuestionType[], fallbackDifficulty: string) {
  const rows = Array.isArray(value) ? value : [];
  return rows
    .map((row, index) => {
      const item = row && typeof row === "object" ? row as Record<string, unknown> : {};
      const type: QuizQuestionType = normalizeQuizQuestionType(item.type) || requestedTypes[index] || "mcq";
      const text = typeof item.text === "string" ? item.text.trim() : typeof item.question === "string" ? item.question.trim() : "";
      const options = Array.isArray(item.options)
        ? item.options.filter((option): option is string => typeof option === "string").map(option => option.trim()).filter(Boolean).slice(0, 4)
        : [];
      const correctAnswer =
        typeof item.correctAnswer === "string"
          ? item.correctAnswer.trim()
          : typeof item.answer === "string"
            ? item.answer.trim()
            : "";
      const difficulty = typeof item.difficulty === "string" ? item.difficulty.trim().toLowerCase() : fallbackDifficulty;

      if (!text) return null;

      return {
        id: `q-${Date.now()}-${index}`,
        text,
        type,
        options: type === "mcq" ? options : undefined,
        correctAnswer,
        difficulty: difficulty === "easy" || difficulty === "hard" ? difficulty : "medium",
      };
    })
    .filter(Boolean);
}

function buildFallbackQuizQuestions(
  prompt: string,
  requestedTypes: QuizQuestionType[],
  difficulty: string,
  skills: string[]
) {
  const usableSkills = skills.length ? skills : ["the core role requirements"];
  return requestedTypes.map((type, index) => {
    const skill = usableSkills[index % usableSkills.length] || "the role";
    const isMcq = type === "mcq";
    const isUseCase = type === "use_case";
    return {
      id: `q-${Date.now()}-${index}`,
      text: isMcq
        ? `Which option best demonstrates practical understanding of ${skill} for this role?`
        : isUseCase
          ? `Analyze a realistic use case that requires ${skill}: ${prompt.slice(0, 140)}`
          : `Write code or pseudocode that applies ${skill} to a realistic scenario from this assessment prompt: ${prompt.slice(0, 140)}`,
      type,
      options: isMcq
        ? [
            `Applies ${skill} to solve the business problem with clear tradeoffs`,
            `Mentions ${skill} without connecting it to the role outcome`,
            `Avoids using ${skill} and relies only on generic process`,
            `Focuses only on theory without implementation details`,
          ]
        : undefined,
      correctAnswer: isMcq
        ? `Applies ${skill} to solve the business problem with clear tradeoffs`
        : isUseCase
          ? `A strong answer should identify the problem, stakeholders, constraints, success metrics, risks, and a practical approach using ${skill}.`
          : `A complete answer should include clear code or pseudocode, handle edge cases, explain tradeoffs, and apply ${skill} to the scenario.`,
      difficulty: difficulty === "easy" || difficulty === "hard" ? difficulty : "medium",
    };
  });
}

export const generateQuizQuestions: RequestHandler = async (req, res) => {
  try {
    const groqApiKey = config.groqApiKey.trim();
    if (!groqApiKey) {
      return res.status(500).json({ message: "GROQ_API_KEY is not configured." });
    }

    const {
      prompt,
      count,
      questionCounts,
      durationMinutes,
      difficulty,
      skills,
    } = req.body ?? {};

    const cleanPrompt = typeof prompt === "string" ? prompt.trim() : "";
    if (!cleanPrompt) {
      return res.status(400).json({ message: "prompt is required." });
    }

    const countsInput = questionCounts && typeof questionCounts === "object" ? questionCounts as Record<string, unknown> : {};
    const counts: Record<QuizQuestionType, number> = {
      mcq: clampNumber(countsInput.mcq, 4, 0, 20),
      writing_code: clampNumber(countsInput.writingCode ?? countsInput.writing_code ?? countsInput.coding, 3, 0, 20),
      use_case: clampNumber(countsInput.useCase ?? countsInput.use_case, 3, 0, 20),
    };
    let requestedTypes = expandQuestionTypes(counts).slice(0, 20);
    if (!requestedTypes.length) {
      const fallbackCount = clampNumber(count, 10, 1, 20);
      requestedTypes = expandQuestionTypes({ mcq: fallbackCount, writing_code: 0, use_case: 0 });
      counts.mcq = fallbackCount;
    }
    const questionCount = requestedTypes.length;
    const duration = clampNumber(durationMinutes, 20, 10, 30);
    const cleanDifficulty = difficulty === "easy" || difficulty === "hard" ? difficulty : "medium";
    const skillList = Array.isArray(skills)
      ? skills.filter((skill): skill is string => typeof skill === "string").map(skill => skill.trim()).filter(Boolean).slice(0, 12)
      : [];

    const systemPrompt = [
      "You are a senior technical assessment designer.",
      "Generate candidate assessment questions for a hiring workflow.",
      "Return ONLY a JSON object with one key: questions.",
      "questions must be an array. No markdown, no explanation, no extra keys.",
      "Each question item must have: text, type, options, correctAnswer, difficulty.",
      "type must be mcq, writing_code, or use_case.",
      "For mcq: provide exactly 4 plausible options and one correctAnswer matching an option exactly.",
      "For writing_code: options must be omitted or empty, and correctAnswer must be a concise expected code solution or scoring rubric.",
      "For use_case: options must be omitted or empty, and correctAnswer must be a concise expected case-analysis rubric.",
      "Questions must be practical, role-relevant, and answerable within the provided duration.",
    ].join("\n");

    const userPrompt = [
      `Assessment prompt: ${cleanPrompt}`,
      `Question counts: ${counts.mcq} mcq, ${counts.writing_code} writing_code, ${counts.use_case} use_case`,
      `Total number of questions: ${questionCount}`,
      `Duration: ${duration} minutes`,
      `Difficulty: ${cleanDifficulty}`,
      `Skills: ${skillList.length ? skillList.join(", ") : "Not specified"}`,
    ].join("\n");

    const models = Array.from(new Set([
      config.groqModel.trim(),
      config.groqFallbackModel.trim(),
      ...config.groqFallbackModels,
    ].filter(Boolean)));

    let responseBody: any = null;
    let lastStatus = 502;
    let lastMessage = "";

    for (const model of models) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), config.jobPostGenerationTimeoutMs);
      const response = await fetch(config.groqApiBaseUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqApiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: 0.35,
          response_format: { type: "json_object" },
          ...(model.includes("qwen") ? { reasoning_effort: "none" } : {}),
        }),
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));

      responseBody = await response.json().catch(() => null);
      if (response.ok) {
        break;
      }

      const upstreamMessage =
        responseBody && typeof responseBody === "object" && "error" in responseBody
          ? (responseBody as any).error?.message
          : "";
      lastStatus = response.status;
      lastMessage = upstreamMessage || `Groq quiz generation failed with status ${response.status}.`;

      if (!(response.status === 403 && /blocked|enable this model|project/i.test(lastMessage))) {
        return res.status(response.status === 401 || response.status === 403 ? response.status : 502).json({
          message: lastMessage,
        });
      }
    }

    if (!responseBody?.choices && /blocked|enable this model|project/i.test(lastMessage)) {
      return res.json({
        questions: buildFallbackQuizQuestions(
          cleanPrompt,
          requestedTypes,
          cleanDifficulty,
          skillList
        ),
        provider: "template",
        warning:
          "All configured Groq chat models are blocked for this project. Enable a chat model in Groq project limits to use AI generation.",
      });
    }

    if (!responseBody?.choices) {
      return res.status(lastStatus === 401 || lastStatus === 403 ? lastStatus : 502).json({
        message: lastMessage || "Groq quiz generation failed.",
      });
    }

    const content = responseBody?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      return res.status(502).json({ message: "Groq returned an empty quiz response." });
    }

    let parsed: unknown = [];
    try {
      const jsonText = extractBalancedJsonArray(content);
      parsed = JSON.parse(jsonText || content);
      if (!Array.isArray(parsed) && parsed && typeof parsed === "object") {
        parsed = (parsed as { questions?: unknown }).questions;
      }
    } catch {
      return res.status(502).json({ message: "Groq quiz response was not valid JSON." });
    }

    const questions = normalizeGeneratedQuestions(parsed, requestedTypes, cleanDifficulty);
    if (!questions.length) {
      return res.status(502).json({ message: "Groq did not return usable quiz questions." });
    }

    return res.json({ questions });
  } catch (err: any) {
    if (err?.name === "AbortError") {
      return res.status(504).json({ message: "Groq quiz generation timed out." });
    }
    console.error("generateQuizQuestions error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

export const createAssessment: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { submissionId, type, externalLink, dueAt, notes } = req.body;

    if (!submissionId) {
      return res.status(400).json({ message: "submissionId is required." });
    }

    const sub = await pool.query(
      "SELECT id, email, first_name, last_name, status, job_post_id FROM applicant_submissions WHERE id = $1",
      [submissionId]
    );
    if (!sub.rows.length) {
      return res.status(404).json({ message: "Submission not found." });
    }

    if (!(await verifySubmissionOwnership(submissionId, user.userId, user.role))) {
      return res.status(403).json({ message: "Access denied." });
    }

    const subStatus = String(sub.rows[0].status || "").toLowerCase();
    if (subStatus === "rejected" || subStatus === "waitlist") {
      return res.status(422).json({
        message: `Cannot send an assessment to a candidate with status '${sub.rows[0].status}'.`,
      });
    }

    let hasConfiguredJobAssessment = false;
    if (sub.rows[0].job_post_id) {
      const jobAssessment = await pool.query(
        `SELECT
           CASE
             WHEN assessment_task IS NOT NULL OR quiz_assessment IS NOT NULL THEN TRUE
             ELSE FALSE
           END AS has_assessment
         FROM job_posts
         WHERE id = $1`,
        [sub.rows[0].job_post_id]
      );
      hasConfiguredJobAssessment = Boolean(jobAssessment.rows[0]?.has_assessment);
    }

    if (hasConfiguredJobAssessment && externalLink) {
      return res.status(400).json({
        message: "This job uses the saved quiz assessment. Remove the external link and send the in-app assessment only.",
      });
    }

    const result = await pool.query(
      `INSERT INTO assessment_runs (submission_id, type, status, external_link, due_at, notes)
       VALUES ($1, $2, 'sent', $3, $4, $5)
       RETURNING *`,
      [
        submissionId,
        type || "technical",
        hasConfiguredJobAssessment ? null : externalLink || null,
        dueAt || null,
        notes || null,
      ]
    );

    await pool.query(
      `UPDATE applicant_submissions SET status = 'Assessment' WHERE id = $1 AND status NOT IN ('Offer', 'Rejected')`,
      [submissionId]
    );

    const submission = sub.rows[0];
    let delivery = "pending_details";
    if (externalLink && !hasConfiguredJobAssessment) {
      delivery = "external_link";
    } else if (hasConfiguredJobAssessment) {
      delivery = "in_app";
    }

    await logNotification({
      submissionId,
      eventType: "assessment_invited",
      recipientEmail: submission.email,
      recipientName: `${submission.first_name} ${submission.last_name}`.trim(),
      channel: "email",
      payload: {
        assessmentId: result.rows[0].id,
        type: type || "technical",
        dueAt: dueAt || null,
        jobPostId: submission.job_post_id || null,
        delivery,
      },
    });

    return res.status(201).json(toCamelRow(result.rows[0]));
  } catch (err: any) {
    console.error("createAssessment error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

export const getAssessmentsBySubmission: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const submissionId = req.params.submissionId as string;

    if (!(await verifySubmissionOwnership(submissionId, user.userId, user.role))) {
      return res.status(403).json({ message: "Access denied." });
    }

    const result = await pool.query(
      "SELECT * FROM assessment_runs WHERE submission_id = $1 ORDER BY created_at DESC",
      [submissionId]
    );
    return res.json(toCamelRows(result.rows));
  } catch (err: any) {
    console.error("getAssessmentsBySubmission error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

export const getAssessmentById: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { id } = req.params;
    const result = await pool.query("SELECT * FROM assessment_runs WHERE id = $1", [id]);
    if (!result.rows.length) {
      return res.status(404).json({ message: "Assessment not found." });
    }

    if (!(await verifySubmissionOwnership(result.rows[0].submission_id, user.userId, user.role))) {
      return res.status(403).json({ message: "Access denied." });
    }

    return res.json(toCamelRow(result.rows[0]));
  } catch (err: any) {
    console.error("getAssessmentById error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

export const updateAssessmentStatus: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { id } = req.params;
    const { status, score, maxScore, notes } = req.body;

    if (!status) {
      return res.status(400).json({ message: "status is required." });
    }

    const existing = await pool.query("SELECT submission_id FROM assessment_runs WHERE id = $1", [id]);
    if (!existing.rows.length) {
      return res.status(404).json({ message: "Assessment not found." });
    }
    if (!(await verifySubmissionOwnership(existing.rows[0].submission_id, user.userId, user.role))) {
      return res.status(403).json({ message: "Access denied." });
    }

    const setClauses: string[] = ["status = $2"];
    const values: any[] = [id, status];
    let idx = 3;

    if (score !== undefined) {
      setClauses.push(`score = $${idx++}`);
      values.push(score);
    }
    if (maxScore !== undefined) {
      setClauses.push(`max_score = $${idx++}`);
      values.push(maxScore);
    }
    if (notes !== undefined) {
      setClauses.push(`notes = $${idx++}`);
      values.push(notes);
    }
    if (status === "completed") {
      setClauses.push(`completed_at = NOW()`);
    }

    const result = await pool.query(
      `UPDATE assessment_runs SET ${setClauses.join(", ")} WHERE id = $1 RETURNING *`,
      values
    );

    if (!result.rows.length) {
      return res.status(404).json({ message: "Assessment not found." });
    }

    const assessment = result.rows[0];

    const sub = await pool.query(
      "SELECT id, email, first_name, last_name FROM applicant_submissions WHERE id = $1",
      [assessment.submission_id]
    );
    if (sub.rows.length) {
      const submission = sub.rows[0];
      const eventType = status === "completed" ? "assessment_completed" : "status_changed";
      await logNotification({
        submissionId: assessment.submission_id,
        eventType,
        recipientEmail: submission.email,
        recipientName: `${submission.first_name} ${submission.last_name}`.trim(),
        channel: "email",
        payload: { assessmentId: id, newStatus: status, score, maxScore },
      });
    }

    return res.json(toCamelRow(assessment));
  } catch (err: any) {
    console.error("updateAssessmentStatus error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

export const deleteAssessment: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { id } = req.params;

    const existing = await pool.query("SELECT submission_id FROM assessment_runs WHERE id = $1", [id]);
    if (!existing.rows.length) {
      return res.status(404).json({ message: "Assessment not found." });
    }
    if (!(await verifySubmissionOwnership(existing.rows[0].submission_id, user.userId, user.role))) {
      return res.status(403).json({ message: "Access denied." });
    }

    await pool.query("DELETE FROM assessment_runs WHERE id = $1", [id]);
    return res.json({ success: true, message: "Assessment deleted." });
  } catch (err: any) {
    console.error("deleteAssessment error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

export const startAssessmentAsApplicant: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { id } = req.params;

    const existing = await pool.query(
      `SELECT ar.id, ar.submission_id, ar.status, ar.updated_at
       FROM assessment_runs ar
       INNER JOIN applicant_submissions s ON s.id = ar.submission_id
       WHERE ar.id = $1 AND s.user_id = $2`,
      [id, user.userId]
    );
    if (!existing.rows.length) {
      return res.status(404).json({ message: "Assessment not found." });
    }

    const assessment = existing.rows[0];
    const status = String(assessment.status || "").toLowerCase();

    if (status === "completed") {
      return res.status(409).json({ message: "This assessment has already been completed." });
    }

    if (status === "in_progress") {
      return res.json({
        success: true,
        alreadyStarted: true,
        assessment: toCamelRow(assessment),
        startedAt: assessment.updated_at,
      });
    }

    if (status !== "sent" && status !== "pending") {
      return res.status(409).json({ message: "This assessment is not available to start." });
    }

    const result = await pool.query(
      `UPDATE assessment_runs
       SET status = 'in_progress',
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, submission_id, status, updated_at`,
      [id]
    );

    return res.json({
      success: true,
      alreadyStarted: false,
      assessment: toCamelRow(result.rows[0]),
      startedAt: result.rows[0].updated_at,
    });
  } catch (err: any) {
    console.error("startAssessmentAsApplicant error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};

export const submitAssessmentAsApplicant: RequestHandler = async (req, res) => {
  try {
    const user = req.user!;
    const { id } = req.params;
    const { answers, submitReason } = req.body ?? {};

    const existing = await pool.query(
      `SELECT ar.id, ar.submission_id, ar.status, ar.due_at,
              jp.quiz_assessment AS quiz_assessment,
              jp.assessment_task AS assessment_task
       FROM assessment_runs ar
       INNER JOIN applicant_submissions s ON s.id = ar.submission_id
       LEFT JOIN job_posts jp ON jp.id = s.job_post_id
       WHERE ar.id = $1 AND s.user_id = $2`,
      [id, user.userId]
    );
    if (!existing.rows.length) {
      return res.status(404).json({ message: "Assessment not found." });
    }

    const currentStatus = String(existing.rows[0].status || "").toLowerCase();
    if (currentStatus === "completed") {
      return res.status(409).json({ message: "This assessment has already been submitted." });
    }
    if (currentStatus !== "in_progress" && currentStatus !== "sent" && currentStatus !== "pending") {
      return res.status(409).json({ message: "This assessment cannot be submitted in its current state." });
    }

    if (existing.rows[0].due_at && new Date(existing.rows[0].due_at) < new Date()) {
      return res.status(410).json({ message: "The submission deadline for this assessment has passed." });
    }

    // Auto-grade MCQ answers against the recruiter-configured quiz. Open-ended
    // (writing_code / use_case) answers are left for recruiter review.
    const quizSource = existing.rows[0].quiz_assessment || existing.rows[0].assessment_task || null;
    const quizQuestions =
      quizSource && typeof quizSource === "object" ? (quizSource as any).questions : null;
    const grade = gradeQuiz(quizQuestions, answers);

    const notesPayload = JSON.stringify({
      applicantAnswers: answers ?? null,
      submitReason: typeof submitReason === "string" ? submitReason : null,
      grading: grade,
    });

    const result = await pool.query(
      `UPDATE assessment_runs
       SET status = 'completed',
           completed_at = NOW(),
           notes = $2,
           score = $3,
           max_score = $4,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, notesPayload, grade.score, grade.maxScore]
    );

    // Auto-advance to the interview stage when the candidate passes the
    // auto-graded (MCQ) portion. The recruiter "invite to AI interview" flow
    // stays as a manual override (and is the only path when a quiz is entirely
    // open-ended, where didPassAssessment returns false). Never override a
    // terminal/ahead status.
    const passed = didPassAssessment(grade, config.assessmentPassThreshold);
    let advancedToInterview = false;
    if (passed) {
      const advance = await pool.query(
        `UPDATE applicant_submissions
            SET status = 'Interview', updated_at = NOW()
          WHERE id = $1
            AND status IN ('Applied', 'Screened', 'Assessment')
          RETURNING id`,
        [existing.rows[0].submission_id]
      );
      advancedToInterview = advance.rows.length > 0;
    }

    const submission = await pool.query(
      "SELECT email, first_name, last_name FROM applicant_submissions WHERE id = $1",
      [existing.rows[0].submission_id]
    );
    const row = submission.rows[0];
    if (row) {
      await logNotification({
        submissionId: existing.rows[0].submission_id,
        eventType: "assessment_completed",
        recipientEmail: row.email,
        recipientName: `${row.first_name || ""} ${row.last_name || ""}`.trim() || row.email,
        payload: { assessmentId: id },
      });

      // Let the owning recruiter know the candidate submitted their assessment.
      await notifyRecruiterBySubmission(existing.rows[0].submission_id, {
        eventType: "candidate_assessment_completed",
        payload: {
          assessmentId: id,
          candidateName:
            `${row.first_name || ""} ${row.last_name || ""}`.trim() || row.email,
          advancedToInterview,
        },
      });

      if (advancedToInterview) {
        await logNotification({
          submissionId: existing.rows[0].submission_id,
          eventType: "status_changed",
          recipientEmail: row.email,
          recipientName: `${row.first_name || ""} ${row.last_name || ""}`.trim() || row.email,
          payload: { newStatus: "Interview", reason: "assessment_passed" },
        });
      }
    }

    return res.json(toCamelRow(result.rows[0]));
  } catch (err: any) {
    console.error("submitAssessmentAsApplicant error:", err);
    return res.status(500).json({ message: err.message || "Internal server error." });
  }
};
