import { Request, Response } from "express";
import pool from "../../config/db";

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );
}

/**
 * Map the AI rating (High / Medium / Low) to a candidate-friendly match level.
 */
export function mapRatingToMatchLevel(rating: string | null | undefined): string {
  switch ((rating || "").trim()) {
    case "High":
      return "Strong Match";
    case "Medium":
      return "Moderate Match";
    default:
      return "Needs Development";
  }
}

/**
 * Reword the AI-generated "cons" into actionable, encouraging suggestions.
 * Strips all technical jargon and gives real career advice.
 */
export function rewordConsAsSuggestions(cons: unknown): string[] {
  if (!Array.isArray(cons)) return [];
  return cons
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .map((item) => {
      let cleaned = item.replace(/^[-•*]\s*/, "").trim();

      // Weak semantic match → resume tailoring advice
      cleaned = cleaned.replace(
        /^Weak semantic alignment to the JD \(similarity ~[\d.]+\)\.?/i,
        "Try tailoring your resume more closely to the role — mirror the keywords and terminology used in the job description, and highlight projects or achievements that directly relate to what the role requires."
      );

      // Low skills match → skill building guidance
      cleaned = cleaned.replace(
        /^Low skills match \(~\d+%\)\.?/i,
        "Focus on building the core technical skills this role requires. Online courses, personal projects, and certifications are great ways to demonstrate your capabilities."
      );

      // Missing skills → specific learning path
      cleaned = cleaned.replace(
        /^Missing\/unclear skills?:\s*(.+?)\.?\s*$/i,
        (_: string, skills: string) =>
          `Consider picking up ${skills} — free platforms like Coursera, freeCodeCamp, and YouTube tutorials are great places to start. Even a small side project using these skills can make a real difference.`
      );

      // Limited experience → how to build it
      cleaned = cleaned.replace(
        /^Limited experience \(~[\d.]+ years?\)\.?/i,
        "Look for ways to build hands-on experience — internships, freelance work, open-source contributions, or personal projects all count. Focus on quality over quantity, and make sure each experience tells a story on your resume."
      );

      // Catch any remaining generic negative phrasing
      cleaned = cleaned
        .replace(/^Weak /i, "Consider strengthening your ")
        .replace(/^Low /i, "Look into improving your ")
        .replace(/^No major concerns.*$/i, "");

      return cleaned;
    })
    .filter((item) => item.length > 0);
}

/**
 * Clean up AI-generated "pros" into warm, candidate-friendly strength statements.
 * Strips technical jargon (cosine similarity, percentages) and replaces with
 * encouraging, human-readable language.
 */
export function rewordProsAsStrengths(pros: unknown): string[] {
  if (!Array.isArray(pros)) return [];
  return pros
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .map((item) => {
      let cleaned = item.replace(/^[-•*]\s*/, "").trim();

      // Semantic match → plain-English fit description
      cleaned = cleaned
        .replace(
          /Strong semantic match to the JD \(cosine similarity ~[\d.]+\)\.?/i,
          "Your profile is an excellent match for what this role is looking for."
        )
        .replace(
          /Decent semantic alignment to the JD \(similarity ~[\d.]+\)\.?/i,
          "Your background aligns well with this role's requirements."
        );

      // Skills match rate → encouraging statement
      cleaned = cleaned
        .replace(
          /Good skills match \(~\d+%\)\.?/i,
          "You bring a strong set of the skills this position requires."
        )
        .replace(
          /Moderate skills match \(~\d+%\)\.?/i,
          "You have a solid foundation of relevant skills for this role."
        );

      // Matched skills list → friendlier intro
      cleaned = cleaned.replace(
        /Matched skills:\s*(.+?)\.?\s*$/i,
        (_: string, skills: string) => `Key skills that stood out: ${skills}.`
      );

      // Experience → warm phrasing with rounded years
      cleaned = cleaned
        .replace(
          /Solid experience level \(~([\d.]+) years\)\.?/i,
          (_: string, y: string) =>
            `You bring ${Math.round(parseFloat(y))}+ years of valuable professional experience.`
        )
        .replace(
          /Some relevant experience \(~([\d.]+) years\)\.?/i,
          (_: string, y: string) =>
            `You're building solid experience with ${Math.round(parseFloat(y))}+ years in the field.`
        );

      return cleaned;
    })
    // Drop generic filler lines the AI sometimes adds
    .filter((item) => {
      const lower = item.toLowerCase();
      return (
        !lower.includes("resume processed successfully") &&
        !lower.includes("candidate information captured") &&
        item.length > 0
      );
    });
}

type FeedbackTokenRow = {
  id: string;
  token: string;
  item_id: string;
  job_title: string;
  created_at: string;
  expires_at: string;
};

type ItemOwnershipRow = {
  item_id: string;
  run_id: string;
  ai_status: string | null;
  job_title: string;
};

type FeedbackDataRow = {
  job_title: string;
  created_at: string;
  expires_at: string;
  ai_summary: Record<string, unknown> | null;
  skills_json: Record<string, unknown> | null;
};

/**
 * POST /api/feedback/generate
 * HR generates a feedback link (authenticated, Recruiter role).
 */
export async function generateFeedbackToken(req: Request, res: Response) {
  const user = (req as any).user;
  if (!user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const itemId = String((req.body as any).itemId || "").trim();
  if (!itemId) {
    return res.status(400).json({ message: "itemId is required" });
  }
  if (!isUuid(itemId)) {
    return res.status(400).json({ message: "itemId must be a valid UUID" });
  }

  try {
    // Verify the item exists and belongs to a run owned by this recruiter
    const ownershipCheck = await pool.query<ItemOwnershipRow>(
      `SELECT
          sri.id AS item_id,
          sri.run_id,
          sr.ai_status,
          runs.job_title
       FROM screening_run_items sri
       INNER JOIN screening_runs runs ON runs.id = sri.run_id
       LEFT JOIN screening_results sr ON sr.item_id = sri.id
       WHERE sri.id = $1
         AND runs.recruiter_user_id = $2`,
      [itemId, user.userId]
    );

    if (ownershipCheck.rows.length === 0) {
      return res.status(404).json({ message: "Screening item not found" });
    }

    const item = ownershipCheck.rows[0];

    // Validate that a screening result exists and has a successful AI status
    if (!item.ai_status || !["ok", "done"].includes(item.ai_status)) {
      return res.status(400).json({
        message: "Screening result is not ready yet. AI status must be 'ok' or 'done'.",
      });
    }

    // Insert the feedback token
    const insertResult = await pool.query<FeedbackTokenRow>(
      `INSERT INTO feedback_tokens (item_id, job_title)
       VALUES ($1, $2)
       RETURNING id, token, item_id, job_title, created_at, expires_at`,
      [itemId, item.job_title]
    );

    const row = insertResult.rows[0];

    return res.status(201).json({
      token: row.token,
      url: `/feedback/${row.token}`,
      expiresAt: row.expires_at,
    });
  } catch (error) {
    console.error("generateFeedbackToken error:", error);
    return res.status(500).json({ message: "Failed to generate feedback token" });
  }
}

/**
 * GET /api/feedback/:token
 * Candidate views feedback (public, NO auth required).
 *
 * SECURITY MODEL (ACCEPTED-RISK — ISSUE-053):
 * This endpoint is intentionally public (no authentication middleware).
 * The token IS the credential — a UUID v4 generated by crypto.randomUUID(),
 * which provides 122 bits of entropy. Brute-forcing or guessing a valid token
 * is computationally infeasible under the standard external-attacker threat model.
 *
 * The response is strictly curated:
 *   - No raw numeric scores or internal AI percentages are returned.
 *   - No PII beyond what the recruiter chose to surface (job title, skills, prose summary).
 *   - Raw `ai_summary` and `skills_json` columns are never forwarded verbatim.
 *
 * Active token controls:
 *   - `is_active = false`  — recruiter can revoke a token at any time.
 *   - `expires_at`         — token auto-expires; expired tokens return 404.
 *
 * Do NOT add authentication to this route. The shareability (e.g. email link)
 * requires the endpoint to be accessible without a session cookie or Bearer token.
 */
export async function getFeedbackByToken(req: Request, res: Response) {
  const token = String(req.params.token || "").trim();
  if (!token) {
    return res.status(400).json({ message: "Token is required" });
  }
  if (!isUuid(token)) {
    return res.status(404).json({ message: "Feedback not found" });
  }

  try {
    const result = await pool.query<FeedbackDataRow>(
      `SELECT
          ft.job_title,
          ft.created_at,
          ft.expires_at,
          sr.ai_summary,
          sr.skills_json
       FROM feedback_tokens ft
       INNER JOIN screening_run_items sri ON sri.id = ft.item_id
       INNER JOIN screening_results sr ON sr.item_id = sri.id
       WHERE ft.token = $1
         AND ft.is_active = true
         AND ft.expires_at > NOW()`,
      [token]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Feedback not found" });
    }

    const row = result.rows[0];
    const aiSummary = (row.ai_summary || {}) as Record<string, unknown>;
    const skillsJson = (row.skills_json || {}) as Record<string, unknown>;

    // Extract curated data only — no raw scores, percentages, or internal data
    const rating = typeof aiSummary.rating === "string" ? aiSummary.rating : null;
    const matchLevel = mapRatingToMatchLevel(rating);

    const skillsFound = Array.isArray(skillsJson.found)
      ? skillsJson.found.filter((s): s is string => typeof s === "string")
      : [];

    const skillsToImprove = Array.isArray(skillsJson.missing)
      ? skillsJson.missing.filter((s): s is string => typeof s === "string")
      : [];

    const suggestions = rewordConsAsSuggestions(aiSummary.cons);
    const strengths = rewordProsAsStrengths(aiSummary.pros);

    return res.json({
      jobTitle: row.job_title,
      matchLevel,
      skillsFound,
      skillsToImprove,
      strengths,
      suggestions,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    });
  } catch (error) {
    console.error("getFeedbackByToken error:", error);
    return res.status(500).json({ message: "Failed to fetch feedback" });
  }
}
