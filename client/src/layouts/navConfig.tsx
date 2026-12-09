import React from "react";
import type { TFunction } from "i18next";

// Shared sidebar navigation for the recruiter and admin workspaces.
//
// Admins are superusers that operate their own recruiter workspace *and* keep
// every admin function. To make sure they never lose either set when moving
// between /admin/* and /hr/* pages, both layouts render the combined nav for
// admins (built with the helpers at the bottom). Regular recruiters/admins-only
// behaviour is unchanged.

export type WorkspaceNavItem = {
  to: string;
  label: string;
  meta: string;
  icon: React.ReactNode;
};

export type WorkspaceNavGroup = {
  heading?: string;
  items: WorkspaceNavItem[];
};

// ── Icons ─────────────────────────────────────────────────────────────────────
function DashboardIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="2" />
      <rect x="14" y="3" width="7" height="7" rx="2" />
      <rect x="3" y="14" width="7" height="7" rx="2" />
      <rect x="14" y="14" width="7" height="7" rx="2" />
    </svg>
  );
}

function JobsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 8h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z" />
      <path d="M9 8V6a3 3 0 0 1 3-3h0a3 3 0 0 1 3 3v2" />
    </svg>
  );
}

function PipelineIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 6h18M3 12h18M3 18h18" />
      <circle cx="6" cy="6" r="2" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
      <circle cx="18" cy="18" r="2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function ApplicantsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1" />
      <circle cx="9.5" cy="8" r="3.5" />
      <path d="M20 20v-1a3.5 3.5 0 0 0-2.5-3.36" />
      <path d="M16.5 4.8a3.5 3.5 0 0 1 0 6.4" />
    </svg>
  );
}

function ReviewIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 9h18" />
      <path d="M8 3v4M16 3v4" />
    </svg>
  );
}

function AnalyticsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 3v18h18" />
      <rect x="7" y="12" width="3" height="6" rx="1" />
      <rect x="12" y="8" width="3" height="10" rx="1" />
      <rect x="17" y="4" width="3" height="14" rx="1" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function RequestsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
      <path d="M8 9h8M8 13h8M8 17h5" />
    </svg>
  );
}

function CompaniesIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 21V7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v14" />
      <path d="M16 21v-8a2 2 0 0 1 2-2h2v10" />
      <path d="M8 9h2M8 13h2M12 9h2M12 13h2" />
    </svg>
  );
}

function ScreeningIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2 13.9 8.1 20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9L12 2Z" />
    </svg>
  );
}

function PipelineTestIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 6h18M3 12h18M3 18h18" />
      <circle cx="6" cy="6" r="2" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
      <circle cx="18" cy="18" r="2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function NotificationsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 2 6H4c.5-.5 2-2 2-6Z" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </svg>
  );
}

// ── i18n-aware grouped nav factories ─────────────────────────────────────────

export function getRecruiterNavItems(t: TFunction): WorkspaceNavItem[] {
  return getRecruiterNavGroups(t).flatMap((g) => g.items);
}

export function getAdminNavItems(t: TFunction): WorkspaceNavItem[] {
  return getAdminNavGroups(t).flatMap((g) => g.items);
}

export function getApplicantNavItems(t: TFunction): WorkspaceNavItem[] {
  return getApplicantNavGroups(t).flatMap((g) => g.items);
}

export function getRecruiterNavGroups(t: TFunction): WorkspaceNavGroup[] {
  return [
    {
      items: [
        { to: "/hr/dashboard", label: t("recruiterNav.dashboard"), meta: t("recruiterNav.dashboardMeta"), icon: <DashboardIcon /> },
      ],
    },
    {
      heading: t("navGroup.recruitment"),
      items: [
        { to: "/hr/jobs", label: t("recruiterNav.jobs"), meta: t("recruiterNav.jobsMeta"), icon: <JobsIcon /> },
        { to: "/hr/pipeline", label: t("recruiterNav.pipeline"), meta: t("recruiterNav.pipelineMeta"), icon: <PipelineIcon /> },
        { to: "/hr/applicants", label: t("recruiterNav.applicants"), meta: t("recruiterNav.applicantsMeta"), icon: <ApplicantsIcon /> },
        { to: "/hr/assessment-review", label: t("recruiterNav.assessmentReview"), meta: t("recruiterNav.assessmentReviewMeta"), icon: <ReviewIcon /> },
      ],
    },
    {
      heading: t("navGroup.insights"),
      items: [
        { to: "/hr/analytics", label: t("recruiterNav.analytics"), meta: t("recruiterNav.analyticsMeta"), icon: <AnalyticsIcon /> },
      ],
    },
    {
      heading: t("navGroup.workspace"),
      items: [
        { to: "/hr/schedule", label: t("recruiterNav.schedule"), meta: t("recruiterNav.scheduleMeta"), icon: <CalendarIcon /> },
        { to: "/hr/notifications", label: t("recruiterNav.notifications"), meta: t("recruiterNav.notificationsMeta"), icon: <NotificationsIcon /> },
        { to: "/hr/settings", label: t("recruiterNav.settings"), meta: t("recruiterNav.settingsMeta"), icon: <SettingsIcon /> },
      ],
    },
  ];
}

export function getAdminNavGroups(t: TFunction): WorkspaceNavGroup[] {
  return [
    {
      heading: t("navGroup.administration"),
      items: [
        { to: "/admin/company-requests", label: t("adminNav.companyRequests"), meta: t("adminNav.companyRequestsMeta"), icon: <RequestsIcon /> },
        { to: "/admin/companies", label: t("adminNav.companies"), meta: t("adminNav.companiesMeta"), icon: <CompaniesIcon /> },
      ],
    },
    {
      heading: t("navGroup.aiTools"),
      items: [
        { to: "/admin/screening", label: t("adminNav.aiScreening"), meta: t("adminNav.aiScreeningMeta"), icon: <ScreeningIcon /> },
        { to: "/admin/screening-review", label: t("adminNav.screeningReview"), meta: t("adminNav.screeningReviewMeta"), icon: <ReviewIcon /> },
        { to: "/admin/pipeline-test", label: t("adminNav.pipelineTesting"), meta: t("adminNav.pipelineTestingMeta"), icon: <PipelineTestIcon /> },
      ],
    },
    {
      heading: t("navGroup.workspace"),
      items: [
        { to: "/admin/notifications", label: t("adminNav.notifications"), meta: t("adminNav.notificationsMeta"), icon: <NotificationsIcon /> },
        { to: "/admin/settings", label: t("adminNav.settings"), meta: t("adminNav.settingsMeta"), icon: <SettingsIcon /> },
      ],
    },
  ];
}

export function getApplicantNavGroups(t: TFunction): WorkspaceNavGroup[] {
  return [
    {
      items: [
        { to: "/applicant/dashboard", label: t("applicantNav.dashboard"), meta: t("applicantNav.dashboardMeta"), icon: <HomeIcon /> },
      ],
    },
    {
      heading: t("navGroup.career"),
      items: [
        { to: "/applicant/jobs", label: t("applicantNav.jobDiscovery"), meta: t("applicantNav.jobDiscoveryMeta"), icon: <DiscoverIcon /> },
        { to: "/applicant/applications", label: t("applicantNav.myApplications"), meta: t("applicantNav.myApplicationsMeta"), icon: <ApplicationsIcon /> },
      ],
    },
    {
      heading: t("navGroup.workspace"),
      items: [
        { to: "/applicant/notifications", label: t("applicantNav.notifications"), meta: t("applicantNav.notificationsMeta"), icon: <NotificationsIcon /> },
        { to: "/applicant/settings", label: t("applicantNav.settings"), meta: t("applicantNav.settingsMeta"), icon: <SettingsIcon /> },
      ],
    },
  ];
}

// ── Legacy static arrays (kept for any remaining direct consumers) ─────────────
// These fall back to English. Prefer the getX functions above where i18n matters.

export const recruiterNavItems: WorkspaceNavItem[] = [
  { to: "/hr/dashboard", label: "Dashboard", meta: "Track hiring activity and pipeline health.", icon: <DashboardIcon /> },
  { to: "/hr/jobs", label: "Jobs", meta: "Create roles and manage active openings.", icon: <JobsIcon /> },
  { to: "/hr/pipeline", label: "Pipeline", meta: "Inspect hiring stages and candidate flow per role.", icon: <PipelineIcon /> },
  { to: "/hr/applicants", label: "Applicants", meta: "Review submissions, CVs, and analysis.", icon: <ApplicantsIcon /> },
  { to: "/hr/assessment-review", label: "Assessment Review", meta: "Invite top assessment performers to the AI interview.", icon: <ReviewIcon /> },
  { to: "/hr/schedule", label: "Schedule", meta: "Calendar of interviews, meetings, and deadlines.", icon: <CalendarIcon /> },
  { to: "/hr/analytics", label: "Analytics", meta: "Funnel, accuracy, and time-to-hire insights.", icon: <AnalyticsIcon /> },
  { to: "/hr/settings", label: "Settings", meta: "Profile, integrations, and workspace preferences.", icon: <SettingsIcon /> },
];

export const adminNavItems: WorkspaceNavItem[] = [
  { to: "/admin/company-requests", label: "Company Requests", meta: "Review, approve, or reject onboarding requests.", icon: <RequestsIcon /> },
  { to: "/admin/companies", label: "Companies", meta: "Manage approved organizations and domains.", icon: <CompaniesIcon /> },
  { to: "/admin/screening", label: "AI Screening", meta: "Run weighted CV screening for any role.", icon: <ScreeningIcon /> },
  { to: "/admin/screening-review", label: "Screening Review", meta: "HITL feedback, approve or override AI decisions.", icon: <ReviewIcon /> },
  { to: "/admin/pipeline-test", label: "Pipeline Testing", meta: "Test all hiring pipeline phases end-to-end.", icon: <PipelineTestIcon /> },
  { to: "/admin/settings", label: "Settings", meta: "Profile, integrations, and workspace preferences.", icon: <SettingsIcon /> },
];

// ── Applicant icons (needed by getApplicantNavItems and legacy array) ─────────
function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
    </svg>
  );
}

function DiscoverIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function ApplicationsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M9 8h6M9 12h6M9 16h4" />
    </svg>
  );
}

// Admins keep every admin function AND gain the full recruiter workspace. We
// drop the recruiter "Settings" entry to avoid a duplicate (admins use
// /admin/settings as their canonical settings page).
const recruiterItemsForAdmin = recruiterNavItems.filter((item) => item.to !== "/hr/settings");

/** Combined nav shown to admins on /admin/* pages: admin first, then recruiter. */
export const adminCombinedNavItems: WorkspaceNavItem[] = [
  ...adminNavItems,
  ...recruiterItemsForAdmin,
];

/** Combined nav shown to admins on /hr/* pages: recruiter first, then admin. */
export const recruiterCombinedNavItemsForAdmin: WorkspaceNavItem[] = [
  ...recruiterItemsForAdmin,
  ...adminNavItems,
];

/** i18n-aware combined nav for admins on /admin/* pages */
export function getAdminCombinedNavItems(t: TFunction): WorkspaceNavItem[] {
  return getAdminCombinedNavGroups(t).flatMap((g) => g.items);
}

/** i18n-aware combined nav for admins on /hr/* pages */
export function getRecruiterCombinedNavItemsForAdmin(t: TFunction): WorkspaceNavItem[] {
  return getRecruiterCombinedNavGroupsForAdmin(t).flatMap((g) => g.items);
}

/** i18n-aware grouped combined nav for admins on /admin/* pages */
export function getAdminCombinedNavGroups(t: TFunction): WorkspaceNavGroup[] {
  const workspaceHeading = t("navGroup.workspace");
  const recruiterGroups = getRecruiterNavGroups(t).map((g) => ({
    ...g,
    heading: g.heading === workspaceHeading ? t("navGroup.recruiterWorkspace") : g.heading,
    items: g.items.filter((item) => item.to !== "/hr/settings"),
  }));
  return [...getAdminNavGroups(t), ...recruiterGroups];
}

/** i18n-aware grouped combined nav for admins on /hr/* pages */
export function getRecruiterCombinedNavGroupsForAdmin(t: TFunction): WorkspaceNavGroup[] {
  const workspaceHeading = t("navGroup.workspace");
  const recruiterGroups = getRecruiterNavGroups(t).map((g) => ({
    ...g,
    heading: g.heading === workspaceHeading ? t("navGroup.recruiterWorkspace") : g.heading,
    items: g.items.filter((item) => item.to !== "/hr/settings"),
  }));
  return [...recruiterGroups, ...getAdminNavGroups(t)];
}
