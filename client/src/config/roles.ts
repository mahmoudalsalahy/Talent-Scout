import { UserRole } from "@talentscout/shared";

export const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.Recruiter]: "HR",
  [UserRole.Applicant]: "Applicant",
  [UserRole.Admin]: "Admin",
};

export const ROLE_DEFAULT_ROUTE: Record<UserRole, string> = {
  [UserRole.Admin]: "/admin/company-requests",
  [UserRole.Recruiter]: "/hr/dashboard",
  [UserRole.Applicant]: "/applicant/dashboard",
};

export const ROLE_ROUTE_PREFIX: Record<UserRole, string> = {
  [UserRole.Admin]: "/admin/",
  [UserRole.Recruiter]: "/hr/",
  [UserRole.Applicant]: "/applicant/",
};

const ROLE_ALIASES: Record<string, UserRole> = {
  admin: UserRole.Admin,
  Admin: UserRole.Admin,
  recruiter: UserRole.Recruiter,
  Recruiter: UserRole.Recruiter,
  applicant: UserRole.Applicant,
  Applicant: UserRole.Applicant,
  Candidate: UserRole.Applicant,
};

type LegacyRouteTargets = Partial<Record<UserRole, string>>;

export const LEGACY_ROUTE_REDIRECTS: Record<string, LegacyRouteTargets> = {
  "/profile": {
    [UserRole.Recruiter]: "/hr/dashboard",
    [UserRole.Applicant]: "/applicant/settings",
  },
  "/active-roles": {
    [UserRole.Recruiter]: "/hr/jobs",
  },
  "/create-job-post": {
    [UserRole.Recruiter]: "/hr/jobs/new",
  },
  "/applicants": {
    [UserRole.Recruiter]: "/hr/applicants",
  },
  "/screening": {
    [UserRole.Recruiter]: "/hr/applicants",
  },
  "/profile-settings": {
    [UserRole.Recruiter]: "/hr/settings",
    [UserRole.Applicant]: "/applicant/settings",
  },
  "/jobs": {
    [UserRole.Recruiter]: "/hr/jobs",
    [UserRole.Applicant]: "/applicant/jobs",
  },
  "/applicant-screening": {
    [UserRole.Applicant]: "/applicant/apply",
  },
};

export function normalizeRole(value: unknown): UserRole | null {
  if (typeof value !== "string") {
    return null;
  }

  return ROLE_ALIASES[value] || null;
}

function normalizePathname(path: string) {
  const [pathname] = path.split(/[?#]/);
  if (!pathname?.startsWith("/")) return "";
  return pathname;
}

export function isPathAllowedForRole(path: unknown, roleValue: unknown): boolean {
  if (typeof path !== "string") return false;

  const role = normalizeRole(roleValue);
  if (!role) return false;

  const pathname = normalizePathname(path.trim());
  if (!pathname) return false;

  // Admin is a superuser: it may use its own /admin/* pages and the recruiter
  // /hr/* workspace (post jobs, manage candidates).
  if (role === UserRole.Admin) {
    const recruiterPrefix = ROLE_ROUTE_PREFIX[UserRole.Recruiter];
    if (pathname === recruiterPrefix.slice(0, -1) || pathname.startsWith(recruiterPrefix)) {
      return true;
    }
  }

  const prefix = ROLE_ROUTE_PREFIX[role];
  return pathname === prefix.slice(0, -1) || pathname.startsWith(prefix);
}

export function getDefaultRouteForRole(value: unknown): string {
  const role = normalizeRole(value);
  return role ? ROLE_DEFAULT_ROUTE[role] : "/";
}

export function getLegacyRedirectTarget(
  legacyPath: string,
  roleValue: unknown
): string {
  const role = normalizeRole(roleValue);
  if (!role) return "/";

  const targets = LEGACY_ROUTE_REDIRECTS[legacyPath];
  return targets?.[role] || getDefaultRouteForRole(role);
}
