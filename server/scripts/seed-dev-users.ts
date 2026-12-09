import argon2 from "argon2";
import { Client } from "pg";

type SeedRole = "admin" | "recruiter" | "applicant";

type DevUserSeed = {
  email: string;
  password: string;
  role: SeedRole;
  fullName: string;
};

const DEFAULT_SHARED_PASSWORD = "DevPass@123";

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function loadDevUsersFromEnv(): DevUserSeed[] {
  const sharedPassword = process.env.DEV_USERS_PASSWORD || DEFAULT_SHARED_PASSWORD;

  return [
    {
      email: normalizeEmail(process.env.DEV_ADMIN_EMAIL || "admin@talentscout.dev"),
      password: process.env.DEV_ADMIN_PASSWORD || sharedPassword,
      role: "admin",
      fullName: "Dev Admin",
    },
    {
      email: normalizeEmail(process.env.DEV_RECRUITER_EMAIL || "recruiter@talentscout.dev"),
      password: process.env.DEV_RECRUITER_PASSWORD || sharedPassword,
      role: "recruiter",
      fullName: "Dev Recruiter",
    },
    {
      email: normalizeEmail(process.env.DEV_APPLICANT_EMAIL || "applicant@talentscout.dev"),
      password: process.env.DEV_APPLICANT_PASSWORD || sharedPassword,
      role: "applicant",
      fullName: "Dev Applicant",
    },
  ];
}

async function upsertUser(client: Client, user: DevUserSeed) {
  const passwordHash = await argon2.hash(user.password);

  const userResult = await client.query<{
    id: string;
    role: SeedRole;
  }>(
    `INSERT INTO users (
       email,
       password_hash,
       role,
       full_name,
       is_verified,
       auth_provider,
       created_at,
       updated_at
     )
     VALUES ($1, $2, $3, $4, true, 'email', NOW(), NOW())
     ON CONFLICT (email) DO UPDATE SET
       password_hash = EXCLUDED.password_hash,
       role = EXCLUDED.role,
       full_name = EXCLUDED.full_name,
       is_verified = true,
       auth_provider = 'email',
       updated_at = NOW()
     RETURNING id, role`,
    [user.email, passwordHash, user.role, user.fullName]
  );

  return userResult.rows[0];
}

async function ensureRecruiterProfile(client: Client, userId: string) {
  await client.query(
    `INSERT INTO recruiters (
       user_id,
       company_name,
       company_website,
       phone,
       position,
       location,
       created_at,
       updated_at
     )
     VALUES (
       $1,
       'Talent Scout Dev Company',
       'https://talentscout.dev',
       '+201000000000',
       'Lead Recruiter',
       'Cairo',
       NOW(),
       NOW()
     )
     ON CONFLICT (user_id) DO UPDATE SET
       company_name = EXCLUDED.company_name,
       company_website = EXCLUDED.company_website,
       phone = EXCLUDED.phone,
       position = EXCLUDED.position,
       location = EXCLUDED.location,
       updated_at = NOW()`,
    [userId]
  );
}

async function ensureApplicantProfile(client: Client, userId: string) {
  await client.query(
    `INSERT INTO applicants (
       user_id,
       first_name,
       last_name,
       title,
       phone,
       location,
       linkedin_url,
       portfolio_url,
       created_at,
       updated_at
     )
     VALUES (
       $1,
       'Dev',
       'Applicant',
       'Frontend Developer',
       '+201111111111',
       'Cairo',
       'https://linkedin.com/in/dev-applicant',
       'https://portfolio.dev-applicant.local',
       NOW(),
       NOW()
     )
     ON CONFLICT (user_id) DO UPDATE SET
       first_name = EXCLUDED.first_name,
       last_name = EXCLUDED.last_name,
       title = EXCLUDED.title,
       phone = EXCLUDED.phone,
       location = EXCLUDED.location,
       linkedin_url = EXCLUDED.linkedin_url,
       portfolio_url = EXCLUDED.portfolio_url,
       updated_at = NOW()`,
    [userId]
  );
}

export async function seedDevUsers(client: Client) {
  const users = loadDevUsersFromEnv();

  await client.query("BEGIN");
  try {
    for (const user of users) {
      const seeded = await upsertUser(client, user);

      if (seeded.role === "recruiter") {
        await ensureRecruiterProfile(client, seeded.id);
      }

      if (seeded.role === "applicant") {
        await ensureApplicantProfile(client, seeded.id);
      }
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

