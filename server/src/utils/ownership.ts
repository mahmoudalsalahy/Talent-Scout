import pool from "../config/db";

export async function verifySubmissionOwnership(
  submissionId: string,
  userId: string,
  role: string,
): Promise<boolean> {
  if (role === "admin") return true;

  const result = await pool.query(
    `SELECT 1 FROM applicant_submissions s
     LEFT JOIN job_posts jp ON jp.id = s.job_post_id
     LEFT JOIN recruiters r ON r.id = jp.recruiter_id
     WHERE s.id = $1
       AND r.user_id = $2`,
    [submissionId, userId],
  );
  return result.rows.length > 0;
}
