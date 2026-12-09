import { Request, Response } from "express";
import pool from "../../config/db";
import { notifyAdmins } from "../notifications/notifications.controller";

const normalizeDomain = (value: string) => {
  const clean = value.trim().toLowerCase();
  if (!clean) return "";

  const withoutProtocol = clean.replace(/^https?:\/\//, "");
  const host = withoutProtocol.split("/")[0].split(":")[0];
  return host.replace(/^@/, "").replace(/^www\./, "");
};

const parseDomains = (input: unknown): string[] => {
  let values: string[] = [];

  if (Array.isArray(input)) {
    values = input.filter((item): item is string => typeof item === "string");
  } else if (typeof input === "string") {
    values = input
      .split(/[\n,;]+/)
      .map((chunk) => chunk.trim())
      .filter(Boolean);
  }

  const normalized = values
    .map((value) => normalizeDomain(value))
    .filter(Boolean);

  return Array.from(new Set(normalized));
};

export async function createCompanyRequest(req: Request, res: Response) {
  const {
    companyName,
    website,
    industry,
    requesterName,
    requesterEmail,
    domains,
  } = req.body as {
    companyName: string;
    website?: string;
    industry?: string;
    requesterName: string;
    requesterEmail: string;
    domains: string[] | string;
  };

  const requestedDomains = parseDomains(domains);

  if (!requestedDomains.length) {
    return res.status(400).json({ message: "At least one valid domain is required" });
  }

  try {
    const result = await pool.query(
      `INSERT INTO company_requests (
         company_name,
         website,
         industry,
         requester_name,
         requester_email,
         requested_domains,
         status,
         created_at,
         updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'pending', NOW(), NOW())
       RETURNING id, status, created_at`,
      [
        companyName.trim(),
        website?.trim() || null,
        industry?.trim() || null,
        requesterName.trim(),
        requesterEmail.toLowerCase().trim(),
        requestedDomains,
      ]
    );

    // Surface the new onboarding request in every admin's notification bell.
    await notifyAdmins({
      eventType: "company_request_submitted",
      payload: {
        requestId: result.rows[0].id,
        companyName: companyName.trim(),
        requesterName: requesterName.trim(),
        requesterEmail: requesterEmail.toLowerCase().trim(),
      },
    });

    return res.status(201).json({
      requestId: result.rows[0].id,
      status: result.rows[0].status,
      createdAt: result.rows[0].created_at,
      message: "Company request submitted successfully",
    });
  } catch (error) {
    console.error("createCompanyRequest error:", error);
    return res.status(500).json({ message: "Failed to submit company request" });
  }
}
