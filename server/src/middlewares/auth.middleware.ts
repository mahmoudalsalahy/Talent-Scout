import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config/env";
import pool from "../config/db";
import type { JwtUserPayload } from "../types/express";

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;

const buildIdentifier = (ip: string, email: string | null, path: string) => {
  if (path.includes("register")) {
    return ip;
  }

  if (email) {
    return `${ip}|${email}`;
  }

  return ip;
};

export const authenticateToken = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ message: "Access Denied: No Token Provided" });

  jwt.verify(token, config.jwtSecret, (err: any, decoded: any) => {
    if (err) return res.status(403).json({ message: "Invalid Token" });
    req.user = decoded as JwtUserPayload;
    next();
  });
};

export const optionalAuth = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    req.user = undefined;
    return next();
  }

  jwt.verify(token, config.jwtSecret, (err: any, decoded: any) => {
    if (err) {
      req.user = undefined;
    } else {
      req.user = decoded as JwtUserPayload;
    }
    next();
  });
};

export const authRateLimiter = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const ip =
    req.ip ||
    (req.connection && "remoteAddress" in req.connection
      ? req.connection.remoteAddress
      : "") ||
    "unknown";

  const rawEmail =
    typeof req.body?.email === "string" ? req.body.email.toLowerCase().trim() : null;

  const identifier = buildIdentifier(ip, rawEmail, req.path);
  const now = new Date();

  try {
    const existing = await pool.query(
      "SELECT attempts, window_start, blocked_until FROM login_rate_limits WHERE identifier = $1",
      [identifier]
    );

    if (existing.rows.length) {
      const row = existing.rows[0];
      const windowStart = new Date(row.window_start);
      const blockedUntil = row.blocked_until ? new Date(row.blocked_until) : null;

      if (blockedUntil && blockedUntil > now) {
        const retryAfterSeconds = Math.ceil(
          (blockedUntil.getTime() - now.getTime()) / 1000
        );
        res.set("Retry-After", String(retryAfterSeconds));
        return res.status(429).json({
          message: "Too many attempts, please try again later.",
        });
      }

      const windowAgeMs = now.getTime() - windowStart.getTime();
      if (windowAgeMs > RATE_LIMIT_WINDOW_MS) {
        await pool.query(
          `UPDATE login_rate_limits
           SET attempts = 1,
               window_start = NOW(),
               blocked_until = NULL,
               ip = $2,
               email = $3,
               updated_at = NOW()
           WHERE identifier = $1`,
          [identifier, ip, rawEmail]
        );
        return next();
      }

      const nextAttempts = row.attempts + 1;
      if (nextAttempts > MAX_ATTEMPTS) {
        const blockUntil = new Date(now.getTime() + RATE_LIMIT_WINDOW_MS);
        await pool.query(
          `UPDATE login_rate_limits
           SET attempts = $2,
               blocked_until = $3,
               ip = $4,
               email = $5,
               updated_at = NOW()
           WHERE identifier = $1`,
          [identifier, nextAttempts, blockUntil, ip, rawEmail]
        );
        res.set("Retry-After", String(Math.ceil(RATE_LIMIT_WINDOW_MS / 1000)));
        return res.status(429).json({
          message: "Too many attempts, please try again later.",
        });
      }

      await pool.query(
        `UPDATE login_rate_limits
         SET attempts = $2,
             ip = $3,
             email = $4,
             updated_at = NOW()
         WHERE identifier = $1`,
        [identifier, nextAttempts, ip, rawEmail]
      );
      return next();
    }

    await pool.query(
      `INSERT INTO login_rate_limits
        (identifier, ip, email, attempts, window_start, blocked_until, created_at, updated_at)
       VALUES ($1, $2, $3, 1, NOW(), NULL, NOW(), NOW())`,
      [identifier, ip, rawEmail]
    );
    return next();
  } catch (error) {
    console.error("authRateLimiter error:", error);
    return next();
  }
};
