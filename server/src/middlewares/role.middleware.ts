import { Request, Response, NextFunction } from "express";
import { UserRole } from "@talentscout/shared";

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    // Admin is a superuser: it may perform every recruiter (and applicant)
    // action, so it satisfies any role requirement. Admin-only routes still work
    // because they list Admin in allowedRoles anyway.
    if (user.role === UserRole.Admin) {
      return next();
    }

    if (!allowedRoles.includes(user.role)) {
      return res.status(403).json({
        message: `Access denied. Required role: ${allowedRoles.join(", ")}`,
      });
    }

    return next();
  };
}

export const requireRecruiter = requireRole(UserRole.Recruiter);
export const requireApplicant = requireRole(UserRole.Applicant);
export const requireAdmin = requireRole(UserRole.Admin);
