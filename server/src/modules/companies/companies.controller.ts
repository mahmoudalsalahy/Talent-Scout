import { Request, Response } from "express";
import pool from "../../config/db";

export async function listApprovedCompanies(req: Request, res: Response) {
  const rawQuery = typeof req.query.query === "string" ? req.query.query.trim() : "";
  const queryTerm = `%${rawQuery}%`;

  try {
    const result = await pool.query(
      `SELECT
         c.id,
         c.name,
         c.slug,
         c.industry,
         COALESCE(
           ARRAY_AGG(cd.domain::text ORDER BY cd.is_primary DESC, cd.domain)
             FILTER (WHERE cd.domain IS NOT NULL),
           '{}'::text[]
         ) AS domains
       FROM companies c
       LEFT JOIN company_domains cd ON cd.company_id = c.id
       WHERE c.is_approved = TRUE
         AND (
           $1 = '' OR
           c.name ILIKE $2 OR
           EXISTS (
             SELECT 1
             FROM company_domains cd2
             WHERE cd2.company_id = c.id
               AND cd2.domain ILIKE $2
           )
         )
       GROUP BY c.id
       ORDER BY c.name ASC
       LIMIT 50`,
      [rawQuery, queryTerm]
    );

    const companies = result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      industry: row.industry,
      domains: (row.domains || []).map((domain: string) => String(domain)),
    }));

    return res.json({ companies });
  } catch (error) {
    console.error("listApprovedCompanies error:", error);
    return res.status(500).json({ message: "Failed to fetch approved companies" });
  }
}
