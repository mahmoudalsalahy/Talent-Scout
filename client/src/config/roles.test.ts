import { describe, it, expect } from "vitest";
import { UserRole } from "@talentscout/shared";
import {
  normalizeRole,
  isPathAllowedForRole,
  getDefaultRouteForRole,
  getLegacyRedirectTarget,
} from "./roles";

describe("normalizeRole", () => {
  it("maps known role strings and aliases", () => {
    expect(normalizeRole("admin")).toBe(UserRole.Admin);
    expect(normalizeRole("recruiter")).toBe(UserRole.Recruiter);
    expect(normalizeRole("applicant")).toBe(UserRole.Applicant);
    expect(normalizeRole("Candidate")).toBe(UserRole.Applicant);
  });
  it("returns null for unknown / non-string input", () => {
    expect(normalizeRole("ceo")).toBeNull();
    expect(normalizeRole(null)).toBeNull();
    expect(normalizeRole(42)).toBeNull();
  });
});

describe("isPathAllowedForRole", () => {
  it("allows a role only within its route prefix", () => {
    expect(isPathAllowedForRole("/hr/jobs", "recruiter")).toBe(true);
    expect(isPathAllowedForRole("/admin/company-requests", "admin")).toBe(true);
    expect(isPathAllowedForRole("/applicant/dashboard", "applicant")).toBe(true);
  });
  it("blocks cross-role access (recruiter cannot enter admin area)", () => {
    expect(isPathAllowedForRole("/admin/screening", "recruiter")).toBe(false);
    expect(isPathAllowedForRole("/hr/jobs", "applicant")).toBe(false);
  });
  it("ignores query string and hash when matching", () => {
    expect(isPathAllowedForRole("/hr/jobs?tab=open#top", "recruiter")).toBe(true);
  });
  it("rejects invalid path or role", () => {
    expect(isPathAllowedForRole("", "recruiter")).toBe(false);
    expect(isPathAllowedForRole("/hr/jobs", "nope")).toBe(false);
    expect(isPathAllowedForRole(123, "recruiter")).toBe(false);
  });
});

describe("getDefaultRouteForRole", () => {
  it("returns the role landing route", () => {
    expect(getDefaultRouteForRole("admin")).toBe("/admin/company-requests");
    expect(getDefaultRouteForRole("recruiter")).toBe("/hr/dashboard");
    expect(getDefaultRouteForRole("applicant")).toBe("/applicant/dashboard");
  });
  it("returns root for an unknown role", () => {
    expect(getDefaultRouteForRole("ghost")).toBe("/");
  });
});

describe("getLegacyRedirectTarget", () => {
  it("redirects a legacy path per role", () => {
    expect(getLegacyRedirectTarget("/jobs", "recruiter")).toBe("/hr/jobs");
    expect(getLegacyRedirectTarget("/jobs", "applicant")).toBe("/applicant/jobs");
  });
  it("falls back to the role default when the legacy path has no mapping for that role", () => {
    // /active-roles only maps for recruiter; an applicant gets their default route.
    expect(getLegacyRedirectTarget("/active-roles", "applicant")).toBe("/applicant/dashboard");
  });
  it("returns root for an unknown role", () => {
    expect(getLegacyRedirectTarget("/jobs", "alien")).toBe("/");
  });
});
