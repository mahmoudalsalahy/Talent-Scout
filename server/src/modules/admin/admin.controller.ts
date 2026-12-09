import { Request, Response } from "express";
import pool from "../../config/db";

const normalizeDomain = (value: string) => {
  const clean = value.trim().toLowerCase();
  if (!clean) return "";
  const withoutProtocol = clean.replace(/^https?:\/\//, "");
  const host = withoutProtocol.split("/")[0].split(":")[0];
  return host.replace(/^@/, "").replace(/^www\./, "");
};

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const allowedStatuses = new Set(["pending", "approved", "rejected"]);

export async function listCompanyRequests(req: Request, res: Response) {
  const status =
    typeof req.query.status === "string" && allowedStatuses.has(req.query.status)
      ? req.query.status
      : undefined;

  try {
    const result = await pool.query(
      `SELECT
         cr.id,
         cr.company_name,
         cr.website,
         cr.industry,
         cr.requester_name,
         cr.requester_email,
         cr.requested_domains,
         cr.status,
         cr.review_notes,
         cr.reviewed_at,
         cr.created_at,
         u.id AS reviewer_id,
         u.email AS reviewer_email,
         u.full_name AS reviewer_name
       FROM company_requests cr
       LEFT JOIN users u ON u.id = cr.reviewed_by
       WHERE ($1::text IS NULL OR cr.status = $1)
       ORDER BY cr.created_at DESC`,
      [status || null]
    );

    return res.json({ requests: result.rows });
  } catch (error) {
    console.error("listCompanyRequests error:", error);
    return res.status(500).json({ message: "Failed to fetch company requests" });
  }
}

export async function approveCompanyRequest(req: Request, res: Response) {
  const requestId = req.params.id;
  const reviewNotes = typeof req.body?.reviewNotes === "string" ? req.body.reviewNotes.trim() : null;
  const adminUser = req.user;
  if (!adminUser) return res.status(401).json({ message: "Unauthorized" });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const requestResult = await client.query(
      `SELECT *
       FROM company_requests
       WHERE id = $1
       FOR UPDATE`,
      [requestId]
    );

    const companyRequest = requestResult.rows[0];
    if (!companyRequest) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Company request not found" });
    }

    if (companyRequest.status !== "pending") {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "Only pending requests can be approved" });
    }

    const requestedDomains = Array.isArray(companyRequest.requested_domains)
      ? (companyRequest.requested_domains as string[])
          .map((value) => normalizeDomain(String(value || "")))
          .filter(Boolean)
      : [];

    if (!requestedDomains.length) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "Request has no valid domains" });
    }

    const existingCompany = await client.query(
      `SELECT id, name
       FROM companies
       WHERE LOWER(name) = LOWER($1)
       LIMIT 1`,
      [companyRequest.company_name]
    );

    let companyId: string;

    if (existingCompany.rows.length) {
      companyId = existingCompany.rows[0].id;
      await client.query(
        `UPDATE companies
         SET industry = COALESCE($2, industry),
             is_approved = TRUE,
             updated_at = NOW()
         WHERE id = $1`,
        [companyId, companyRequest.industry || null]
      );
    } else {
      const baseSlug = slugify(companyRequest.company_name) || `company-${requestId.slice(0, 8)}`;
      let inserted = false;
      let attempt = 0;

      while (!inserted) {
        const slug = attempt === 0 ? baseSlug : `${baseSlug}-${attempt}`;
        try {
          const createCompanyResult = await client.query(
            `INSERT INTO companies (name, slug, industry, is_approved, created_by, created_at, updated_at)
             VALUES ($1, $2, $3, TRUE, $4, NOW(), NOW())
             RETURNING id`,
            [
              companyRequest.company_name,
              slug,
              companyRequest.industry || null,
              adminUser.userId,
            ]
          );
          companyId = createCompanyResult.rows[0].id;
          inserted = true;
        } catch (error: any) {
          if (error.code !== "23505") {
            throw error;
          }
          attempt += 1;
        }
      }
    }

    await client.query("UPDATE company_domains SET is_primary = FALSE WHERE company_id = $1", [
      companyId!,
    ]);

    for (let index = 0; index < requestedDomains.length; index += 1) {
      const domain = requestedDomains[index];
      const isPrimary = index === 0;

      await client.query(
        `INSERT INTO company_domains (company_id, domain, is_primary, created_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (company_id, domain)
         DO UPDATE SET is_primary = EXCLUDED.is_primary`,
        [companyId!, domain, isPrimary]
      );
    }

    await client.query(
      `UPDATE company_requests
       SET status = 'approved',
           review_notes = $2,
           reviewed_by = $3,
           reviewed_at = NOW(),
           updated_at = NOW()
       WHERE id = $1`,
      [requestId, reviewNotes, adminUser.userId]
    );

    const companyResult = await client.query(
      `SELECT
         c.id,
         c.name,
         c.slug,
         c.industry,
         c.is_approved,
         COALESCE(
           ARRAY_AGG(cd.domain::text ORDER BY cd.is_primary DESC, cd.domain)
             FILTER (WHERE cd.domain IS NOT NULL),
           '{}'::text[]
         ) AS domains
       FROM companies c
       LEFT JOIN company_domains cd ON cd.company_id = c.id
       WHERE c.id = $1
       GROUP BY c.id`,
      [companyId!]
    );

    await client.query("COMMIT");

    return res.json({
      message: "Company request approved",
      company: companyResult.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("approveCompanyRequest error:", error);
    return res.status(500).json({ message: "Failed to approve company request" });
  } finally {
    client.release();
  }
}

export async function rejectCompanyRequest(req: Request, res: Response) {
  const requestId = req.params.id;
  const reviewNotes = typeof req.body?.reviewNotes === "string" ? req.body.reviewNotes.trim() : null;
  const adminUser = req.user;
  if (!adminUser) return res.status(401).json({ message: "Unauthorized" });

  try {
    const result = await pool.query(
      `UPDATE company_requests
       SET status = 'rejected',
           review_notes = $2,
           reviewed_by = $3,
           reviewed_at = NOW(),
           updated_at = NOW()
       WHERE id = $1
         AND status = 'pending'
       RETURNING id, status, review_notes, reviewed_at`,
      [requestId, reviewNotes, adminUser.userId]
    );

    if (!result.rows.length) {
      return res.status(404).json({ message: "Pending company request not found" });
    }

    return res.json({
      message: "Company request rejected",
      request: result.rows[0],
    });
  } catch (error) {
    console.error("rejectCompanyRequest error:", error);
    return res.status(500).json({ message: "Failed to reject company request" });
  }
}

export async function listCompanies(req: Request, res: Response) {
  try {
    const result = await pool.query(
      `SELECT
         c.id,
         c.name,
         c.slug,
         c.industry,
         c.is_approved,
         c.created_at,
         c.updated_at,
         COALESCE(
           ARRAY_AGG(cd.domain::text ORDER BY cd.is_primary DESC, cd.domain)
             FILTER (WHERE cd.domain IS NOT NULL),
           '{}'::text[]
         ) AS domains
       FROM companies c
       LEFT JOIN company_domains cd ON cd.company_id = c.id
       GROUP BY c.id
       ORDER BY c.created_at DESC`
    );

    return res.json({ companies: result.rows });
  } catch (error) {
    console.error("listCompanies error:", error);
    return res.status(500).json({ message: "Failed to fetch companies" });
  }
}

export async function addCompanyDomain(req: Request, res: Response) {
  const companyId = req.params.id;
  const domain = normalizeDomain(String(req.body?.domain || ""));
  const isPrimary = Boolean(req.body?.isPrimary);

  if (!domain) {
    return res.status(400).json({ message: "domain is required" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const companyResult = await client.query("SELECT id FROM companies WHERE id = $1", [companyId]);
    if (!companyResult.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Company not found" });
    }

    if (isPrimary) {
      await client.query("UPDATE company_domains SET is_primary = FALSE WHERE company_id = $1", [
        companyId,
      ]);
    }

    const result = await client.query(
      `INSERT INTO company_domains (company_id, domain, is_primary, created_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (company_id, domain)
       DO UPDATE SET is_primary = EXCLUDED.is_primary
       RETURNING id, company_id, domain, is_primary, created_at`,
      [companyId, domain, isPrimary]
    );

    await client.query("COMMIT");

    return res.status(201).json({ domain: result.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("addCompanyDomain error:", error);
    return res.status(500).json({ message: "Failed to add company domain" });
  } finally {
    client.release();
  }
}

export async function deleteCompanyDomain(req: Request, res: Response) {
  const companyId = req.params.id;
  const domainParam = decodeURIComponent(String(req.params.domain || ""));
  const domain = normalizeDomain(domainParam);

  if (!domain) {
    return res.status(400).json({ message: "domain is required" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const deleted = await client.query(
      `DELETE FROM company_domains
       WHERE company_id = $1
         AND domain = $2
       RETURNING id, is_primary`,
      [companyId, domain]
    );

    if (!deleted.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Domain not found" });
    }

    if (deleted.rows[0].is_primary) {
      const nextDomain = await client.query(
        `SELECT id
         FROM company_domains
         WHERE company_id = $1
         ORDER BY created_at ASC
         LIMIT 1`,
        [companyId]
      );

      if (nextDomain.rows.length) {
        await client.query(
          `UPDATE company_domains
           SET is_primary = TRUE
           WHERE id = $1`,
          [nextDomain.rows[0].id]
        );
      }
    }

    await client.query("COMMIT");

    return res.json({ message: "Domain removed successfully" });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("deleteCompanyDomain error:", error);
    return res.status(500).json({ message: "Failed to remove company domain" });
  } finally {
    client.release();
  }
}
