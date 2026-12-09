import { UserRole } from "@talentscout/shared";

/**
 * JWT payload shape issued by AuthService.issueToken().
 * This extends the Express Request interface so that `req.user`
 * is properly typed throughout the codebase, eliminating
 * all `(req as any).user` casts.
 */
export interface JwtUserPayload {
  userId: string;
  email: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: JwtUserPayload;
    }
  }
}
