import pool from "../../config/db";
import { Pool, PoolClient } from "pg";
import argon2 from "argon2";
import jwt from "jsonwebtoken";
import { config } from "../../config/env";
import { createSignedUrl } from "../../config/storage";

const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;

async function signedAssetUrl(value?: string | null) {
  if (!value) return null;
  if (/^https?:\/\//i.test(value) || value.startsWith("data:")) return value;
  try {
    return await createSignedUrl(value);
  } catch {
    return null;
  }
}

type RegisterRole = "recruiter" | "applicant";

type ApplicantProfileInput = {
  firstName?: string;
  lastName?: string;
  title?: string;
  phone?: string;
  location?: string;
  linkedinUrl?: string;
  portfolioUrl?: string;
};

type RegisterInput = {
  email: string;
  password: string;
  role: RegisterRole;
  fullName?: string;
  companyId?: string;
  applicantProfile?: ApplicantProfileInput;
};

type GoogleAuthInput = {
  accessToken: string;
  role?: RegisterRole;
  companyId?: string;
  applicantProfile?: ApplicantProfileInput;
};

type Queryable = Pool | PoolClient;

const splitFullName = (value: string) => {
  const clean = value.trim().replace(/\s+/g, " ");
  if (!clean) {
    return { firstName: "", lastName: "" };
  }

  const parts = clean.split(" ");
  return {
    firstName: parts[0] || "",
    lastName: parts.slice(1).join(" ") || "",
  };
};

const normalizeDomain = (value: string) => {
  const clean = value.trim().toLowerCase();
  const withoutProtocol = clean.replace(/^https?:\/\//, "");
  const host = withoutProtocol.split("/")[0].split(":")[0];
  return host.replace(/^@/, "").replace(/^www\./, "");
};

const getEmailDomain = (email: string) => {
  const parts = email.toLowerCase().split("@");
  return parts.length === 2 ? normalizeDomain(parts[1]) : "";
};

async function verifyGoogleAccessToken(accessToken: string, googleClientId: string) {
  if (!googleClientId) {
    throw new Error("Google client ID is not configured");
  }

  const tokenInfoRes = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?access_token=${accessToken}`
  );

  if (!tokenInfoRes.ok) {
    throw new Error("Invalid Google access token");
  }

  const tokenInfo = await tokenInfoRes.json();

  const audienceCandidates = [
    tokenInfo.aud,
    tokenInfo.audience,
    tokenInfo.azp,
    tokenInfo.issued_to,
  ]
    .filter(
      (value: unknown): value is string =>
        typeof value === "string" && value.trim().length > 0
    )
    .flatMap((value: string) => value.split(/[,\s]+/))
    .filter(Boolean);

  if (audienceCandidates.length > 0 && !audienceCandidates.includes(googleClientId)) {
    throw new Error("Invalid Google token audience");
  }

  const emailVerified =
    tokenInfo.email_verified === true ||
    tokenInfo.email_verified === "true" ||
    tokenInfo.verified_email === true ||
    tokenInfo.verified_email === "true";

  if (!emailVerified) {
    throw new Error("Google account email is not verified");
  }

  return tokenInfo;
}

async function fetchGoogleUserInfo(accessToken: string) {
  const response = await fetch(
    `https://www.googleapis.com/oauth2/v3/userinfo?access_token=${accessToken}`
  );

  if (!response.ok) {
    throw new Error("Failed to fetch Google user profile");
  }

  return response.json();
}

export class AuthService {
  private issueToken(user: { id: string; email: string; role: string }) {
    return jwt.sign(
      { userId: user.id, email: user.email, role: user.role },
      config.jwtSecret,
      { expiresIn: "24h" }
    );
  }

  private async hydrateUser(user: any, db: Queryable = pool) {
    const safeUser = { ...user };
    safeUser.hasPassword = !!user.password_hash;
    delete safeUser.password_hash;

    if (safeUser.role === "recruiter") {
      const recruiterResult = await db.query(
        `SELECT
          r.id,
          r.company_id,
          r.company_name,
          r.company_website,
          r.phone,
          r.position,
          r.location,
          r.profile_image_url,
          c.is_approved
        FROM recruiters r
        LEFT JOIN companies c ON c.id = r.company_id
        WHERE r.user_id = $1`,
        [safeUser.id]
      );
      safeUser.recruiter = recruiterResult.rows[0] || null;
      if (safeUser.recruiter?.profile_image_url) {
        safeUser.recruiter.profile_image_url = await signedAssetUrl(safeUser.recruiter.profile_image_url);
      }
    } else if (safeUser.role === "applicant") {
      const applicantResult = await db.query(
        `SELECT
          id,
          first_name,
          last_name,
          title,
          phone,
          location,
          resume_url,
          resume_storage_path,
          resume_original_name,
          resume_mime_type,
          resume_size_bytes,
          linkedin_url,
          portfolio_url,
          profile_image_url
         FROM applicants
         WHERE user_id = $1`,
        [safeUser.id]
      );
      safeUser.applicant = applicantResult.rows[0] || null;
      if (safeUser.applicant) {
        safeUser.applicant.resume_url =
          safeUser.applicant.resume_url || await signedAssetUrl(safeUser.applicant.resume_storage_path);
        if (safeUser.applicant.profile_image_url) {
          safeUser.applicant.profile_image_url = await signedAssetUrl(safeUser.applicant.profile_image_url);
        }
      }
    }

    return safeUser;
  }

  private async getCompanyAndValidateDomain(
    client: PoolClient,
    companyId: string,
    email: string
  ) {
    const companyResult = await client.query(
      `SELECT id, name, is_approved
       FROM companies
       WHERE id = $1`,
      [companyId]
    );

    const company = companyResult.rows[0];
    if (!company) {
      throw new Error("Selected company does not exist");
    }

    if (!company.is_approved) {
      throw new Error("Selected company is not approved yet");
    }

    const domainsResult = await client.query(
      `SELECT domain
       FROM company_domains
       WHERE company_id = $1`,
      [companyId]
    );

    const domains = domainsResult.rows.map((row) => normalizeDomain(String(row.domain || "")));

    if (!domains.length) {
      throw new Error("Selected company has no approved domains");
    }

    const emailDomain = getEmailDomain(email);
    const matches = domains.some(
      (domain) => emailDomain === domain || emailDomain.endsWith(`.${domain}`)
    );

    if (!matches) {
      throw new Error("Work email domain does not match selected company");
    }

    return company;
  }

  async register(input: RegisterInput) {
    const { email, password, role, fullName, companyId, applicantProfile } = input;
    const normalizedEmail = (email || "").toLowerCase().trim();

    if (!normalizedEmail) {
      throw new Error("Email is required");
    }
    if (!password) {
      throw new Error("Password is required");
    }
    if (!passwordRegex.test(password)) {
      throw new Error(
        "Password is too weak. It must be at least 8 characters long and include uppercase, lowercase, number, and special character."
      );
    }
    if (role !== "recruiter" && role !== "applicant") {
      throw new Error("Invalid role");
    }

    let client: PoolClient | null = null;

    try {
      client = await pool.connect();
      await client.query("BEGIN");

      const hashedPassword = await argon2.hash(password);
      const normalizedFullName = fullName?.trim() || null;

      const userResult = await client.query(
        `INSERT INTO users (email, password_hash, role, full_name, is_verified, auth_provider, created_at, updated_at)
         VALUES ($1, $2, $3, $4, false, 'email', NOW(), NOW())
         RETURNING id, email, role, full_name, is_verified, auth_provider, created_at`,
        [normalizedEmail, hashedPassword, role, normalizedFullName]
      );

      const user = userResult.rows[0];

      if (role === "recruiter") {
        if (!companyId) {
          throw new Error("Company ID is required for recruiter registration");
        }

        const company = await this.getCompanyAndValidateDomain(
          client,
          companyId,
          normalizedEmail
        );

        await client.query(
          `INSERT INTO recruiters (user_id, company_id, company_name, created_at, updated_at)
           VALUES ($1, $2, $3, NOW(), NOW())`,
          [user.id, company.id, company.name]
        );
      }

      if (role === "applicant") {
        const firstName = applicantProfile?.firstName?.trim() || "";
        const lastName = applicantProfile?.lastName?.trim() || "";

        if (!firstName || !lastName) {
          throw new Error("Applicant firstName and lastName are required");
        }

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
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW(),NOW())`,
          [
            user.id,
            firstName,
            lastName,
            applicantProfile?.title?.trim() || null,
            applicantProfile?.phone?.trim() || null,
            applicantProfile?.location?.trim() || null,
            applicantProfile?.linkedinUrl?.trim() || null,
            applicantProfile?.portfolioUrl?.trim() || null,
          ]
        );
      }

      const hydratedUser = await this.hydrateUser(user, client);
      const token = this.issueToken(hydratedUser);

      await client.query("COMMIT");

      return { token, user: hydratedUser };
    } catch (error: any) {
      if (client) {
        await client.query("ROLLBACK");
      }

      if (error.code === "23505") {
        throw new Error("Email already exists");
      }

      throw error;
    } finally {
      client?.release();
    }
  }

  async login(email: string, password: string) {
    const normalizedEmail = (email || "").toLowerCase().trim();

    const userResult = await pool.query(
      `SELECT id, email, password_hash, role, full_name, is_verified, auth_provider,
              google_id, provider_user_id, created_at, updated_at, last_login
       FROM users WHERE email = $1`,
      [normalizedEmail]
    );
    const user = userResult.rows[0];

    if (!user) {
      throw new Error("User not found");
    }

    if (
      user.auth_provider &&
      !["email", "password"].includes(user.auth_provider) &&
      !user.password_hash
    ) {
      const providerLabel =
        user.auth_provider.charAt(0).toUpperCase() + user.auth_provider.slice(1);
      throw new Error(
        `This account uses ${providerLabel} Sign-In. Please login with ${providerLabel}.`
      );
    }

    if (!user.password_hash) {
      throw new Error("This account uses Google Sign-In. Please login with Google.");
    }

    const isMatch = await argon2.verify(user.password_hash, password);
    if (!isMatch) {
      throw new Error("Invalid password");
    }

    await pool.query("UPDATE users SET last_login = NOW() WHERE id = $1", [user.id]);

    const hydratedUser = await this.hydrateUser(user);
    const token = this.issueToken(hydratedUser);

    return { token, user: hydratedUser };
  }

  async googleAuth(input: GoogleAuthInput) {
    const { accessToken, role, companyId, applicantProfile } = input;

    try {
      const tokenInfo = await verifyGoogleAccessToken(accessToken, config.googleClientId);
      const profile = await fetchGoogleUserInfo(accessToken);

      const email = (profile.email || tokenInfo.email || "").toLowerCase().trim();
      if (!email) {
        throw new Error("Email not provided by Google");
      }

      const googleId = tokenInfo.sub || profile.sub;
      const name = profile.name || tokenInfo.name || email.split("@")[0];

      const existingUserResult = await pool.query(
        `SELECT id, email, password_hash, role, full_name, is_verified, auth_provider,
                google_id, provider_user_id, created_at, updated_at, last_login
         FROM users WHERE email = $1`,
        [email]
      );
      const existingUser = existingUserResult.rows[0];

      if (existingUser) {
        await pool.query(
          `UPDATE users
           SET last_login = NOW(),
               google_id = COALESCE(google_id, $1),
               provider_user_id = COALESCE(provider_user_id, $1)
           WHERE id = $2`,
          [googleId, existingUser.id]
        );

        const hydratedUser = await this.hydrateUser(existingUser);
        const token = this.issueToken(hydratedUser);

        return { token, user: hydratedUser };
      }

      if (role !== "recruiter" && role !== "applicant") {
        throw new Error("Role is required for new Google signup");
      }

      const firstNameFromGoogle =
        profile.given_name || tokenInfo.given_name || splitFullName(name).firstName;
      const lastNameFromGoogle =
        profile.family_name || tokenInfo.family_name || splitFullName(name).lastName;

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        const userResult = await client.query(
          `INSERT INTO users (
             email,
             password_hash,
             role,
             full_name,
             is_verified,
             auth_provider,
             google_id,
             provider_user_id,
             created_at,
             updated_at
           )
           VALUES ($1, NULL, $2, $3, true, 'google', $4, $5, NOW(), NOW())
           RETURNING id, email, role, full_name, is_verified, auth_provider, created_at`,
          [email, role, name, googleId, googleId]
        );

        const user = userResult.rows[0];

        if (role === "recruiter") {
          if (!companyId) {
            throw new Error("Company ID is required for recruiter registration");
          }

          const company = await this.getCompanyAndValidateDomain(client, companyId, email);

          await client.query(
            `INSERT INTO recruiters (user_id, company_id, company_name, profile_image_url, created_at, updated_at)
             VALUES ($1, $2, $3, $4, NOW(), NOW())`,
            [user.id, company.id, company.name, profile.picture || null]
          );
        }

        if (role === "applicant") {
          const firstName = applicantProfile?.firstName?.trim() || firstNameFromGoogle || "";
          const lastName = applicantProfile?.lastName?.trim() || lastNameFromGoogle || "";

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
              profile_image_url,
              created_at,
              updated_at
            )
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW(),NOW())`,
            [
              user.id,
              firstName || email.split("@")[0],
              lastName || "",
              applicantProfile?.title?.trim() || null,
              applicantProfile?.phone?.trim() || null,
              applicantProfile?.location?.trim() || null,
              applicantProfile?.linkedinUrl?.trim() || null,
              applicantProfile?.portfolioUrl?.trim() || null,
              profile.picture || null,
            ]
          );
        }

        const hydratedUser = await this.hydrateUser(user, client);
        const token = this.issueToken(hydratedUser);

        await client.query("COMMIT");

        return { token, user: hydratedUser };
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    } catch (error: any) {
      console.error("Google Auth Error:", error);
      throw new Error(error.message || "Google authentication failed");
    }
  }

  async updateProfile(
    userId: string,
    role: "admin" | "recruiter" | "applicant",
    data: {
      fullName?: string;
      title?: string;
      email?: string;
      phone?: string;
      location?: string;
      password?: string;
      currentPassword?: string;
    }
  ) {
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const existingUserResult = await client.query(
        "SELECT id, password_hash FROM users WHERE id = $1",
        [userId]
      );
      const existingUser = existingUserResult.rows[0];
      if (!existingUser) {
        throw new Error("User not found");
      }

      const normalizedEmail = data.email?.toLowerCase().trim();
      const normalizedFullName = data.fullName?.trim();

      if (data.password && typeof data.password === "string" && data.password.trim()) {
        if (!passwordRegex.test(data.password)) {
          throw new Error(
            "Password is too weak. It must be at least 8 characters long and include uppercase, lowercase, number, and special character."
          );
        }
        if (existingUser.password_hash) {
          if (!data.currentPassword) {
            throw new Error("Current password is required");
          }
          const matches = await argon2.verify(
            existingUser.password_hash,
            data.currentPassword
          );
          if (!matches) {
            throw new Error("Current password is incorrect");
          }
        }
        const hashedPassword = await argon2.hash(data.password);
        await client.query(
          "UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2",
          [hashedPassword, userId]
        );
      }

      if (normalizedEmail) {
        const existing = await client.query(
          "SELECT id FROM users WHERE email = $1 AND id <> $2",
          [normalizedEmail, userId]
        );
        if (existing.rows.length) {
          throw new Error("Email already exists");
        }

        if (role === "recruiter") {
          const recruiterResult = await client.query(
            "SELECT company_id FROM recruiters WHERE user_id = $1",
            [userId]
          );
          const companyId = recruiterResult.rows[0]?.company_id as string | undefined;

          if (companyId) {
            await this.getCompanyAndValidateDomain(client, companyId, normalizedEmail);
          }
        }

        await client.query(
          "UPDATE users SET email = $1, updated_at = NOW() WHERE id = $2",
          [normalizedEmail, userId]
        );
      }

      if (normalizedFullName) {
        await client.query(
          "UPDATE users SET full_name = $1, updated_at = NOW() WHERE id = $2",
          [normalizedFullName, userId]
        );
      }

      if (role === "recruiter") {
        await client.query(
          "UPDATE recruiters SET phone = $1, position = $2, location = $3, updated_at = NOW() WHERE user_id = $4",
          [data.phone || null, data.title || null, data.location || null, userId]
        );
      } else if (role === "applicant") {
        const trimmedFullName = data.fullName?.trim();
        if (trimmedFullName) {
          const name = splitFullName(trimmedFullName);
          await client.query(
            "UPDATE applicants SET first_name = $1, last_name = $2, title = $3, phone = $4, location = $5, updated_at = NOW() WHERE user_id = $6",
            [
              name.firstName || "",
              name.lastName || "",
              data.title || null,
              data.phone || null,
              data.location || null,
              userId,
            ]
          );
        } else {
          await client.query(
            "UPDATE applicants SET title = $1, phone = $2, location = $3, updated_at = NOW() WHERE user_id = $4",
            [data.title || null, data.phone || null, data.location || null, userId]
          );
        }
      }

      await client.query("COMMIT");

      const userResult = await pool.query(
        "SELECT id, email, full_name, role, is_verified, auth_provider, created_at FROM users WHERE id = $1",
        [userId]
      );
      const user = userResult.rows[0];
      if (!user) {
        throw new Error("User not found");
      }

      const hydratedUser = await this.hydrateUser(user);
      return { user: hydratedUser };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
