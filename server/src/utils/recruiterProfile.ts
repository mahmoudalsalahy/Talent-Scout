import pool from "../config/db";

/**
 * Resolves the recruiter profile id for a user, creating one on demand.
 *
 * Normal recruiters always have a profile (created at signup). Admins operate
 * their own recruiter workspace (own-workspace model) but have no profile by
 * default, so we lazily create a minimal one the first time they perform a
 * recruiter action — keeping every recruiter-scoped query working unchanged.
 *
 * Returns the recruiter id, or null if the user row no longer exists.
 */
export async function ensureRecruiterProfile(
  userId: string,
  companyName = "Administrator"
): Promise<string | null> {
  const existing = await pool.query("SELECT id FROM recruiters WHERE user_id = $1", [userId]);
  if (existing.rows.length > 0) {
    return existing.rows[0].id;
  }

  const inserted = await pool.query(
    `INSERT INTO recruiters (user_id, company_name)
     VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET updated_at = NOW()
     RETURNING id`,
    [userId, companyName]
  );
  return inserted.rows[0]?.id ?? null;
}
