import { Fragment, useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useJobs } from "../context/JobsContext";

const ChevronRightIcon = ({ size = 12 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polyline points="9 18 15 12 9 6" />
  </svg>
);

const HomeIcon = ({ size = 12 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V9.5Z" />
  </svg>
);

type Crumb = { label: string; to?: string };

const ROOT_HOMES: Record<string, string> = {
  hr: "/hr/dashboard",
  applicant: "/applicant/dashboard",
  candidate: "/applicant/dashboard",
  admin: "/admin",
};

function isUuidLike(seg: string): boolean {
  return (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seg) ||
    /^[0-9a-f]{16,}$/i.test(seg) ||
    /^\d{4,}$/.test(seg)
  );
}

export default function WorkspaceBreadcrumb() {
  const { t } = useTranslation();
  const location = useLocation();
  const { jobs } = useJobs();

  const crumbLabels = useMemo<Record<string, string>>(
    () => ({
      hr: t("nav.crumb.hr"),
      applicant: t("nav.crumb.applicant"),
      candidate: t("nav.crumb.candidate"),
      admin: t("nav.crumb.admin"),
      dashboard: t("nav.crumb.dashboard"),
      jobs: t("nav.crumb.jobs"),
      new: t("nav.crumb.new"),
      pipeline: t("nav.crumb.pipeline"),
      setup: t("nav.crumb.setup"),
      assessment: t("nav.crumb.assessment"),
      interview: t("nav.crumb.interview"),
      "ai-results": t("nav.crumb.ai-results"),
      analysis: t("nav.crumb.analysis"),
      applicants: t("nav.crumb.applicants"),
      screening: t("nav.crumb.screening"),
      schedule: t("nav.crumb.schedule"),
      analytics: t("nav.crumb.analytics"),
      profile: t("nav.crumb.profile"),
      settings: t("nav.crumb.settings"),
      applications: t("nav.crumb.applications"),
      search: t("nav.crumb.search"),
      companies: t("nav.crumb.companies"),
      "company-requests": t("nav.crumb.company-requests"),
    }),
    [t]
  );

  const segments = location.pathname.split("/").filter(Boolean);
  if (segments.length === 0) return null;

  const root = segments[0];
  const crumbs: Crumb[] = [];

  const homeLabel = crumbLabels[root];
  if (homeLabel) {
    crumbs.push({ label: homeLabel, to: ROOT_HOMES[root] });
  }

  let acc = `/${root}`;
  for (let i = 1; i < segments.length; i++) {
    const seg = segments[i];
    const prev = segments[i - 1];
    acc += `/${seg}`;

    let label: string;
    if (isUuidLike(seg)) {
      if (prev === "jobs") {
        const job = jobs.find((j: any) => String(j?.id) === seg);
        label = job?.title || t("nav.crumb.jobDetails");
      } else {
        label = t("nav.crumb.details");
      }
    } else {
      const known = crumbLabels[seg];
      label = known || seg
        .split("-")
        .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
        .join(" ");
    }

    const isLast = i === segments.length - 1;
    crumbs.push({ label, to: isLast ? undefined : acc });
  }

  if (crumbs.length < 2) return null;

  return (
    <nav className="mts-topbar-breadcrumb" aria-label={t("common.breadcrumb")}>
      <ol>
        {crumbs.map((c, i) => {
          const isLast = i === crumbs.length - 1;
          return (
            <Fragment key={`${c.label}-${i}`}>
              <li className="mts-topbar-breadcrumb-item">
                {i === 0 && (
                  <span className="mts-topbar-breadcrumb-home" aria-hidden="true">
                    <HomeIcon size={12} />
                  </span>
                )}
                {c.to && !isLast ? (
                  <Link to={c.to} className="mts-topbar-breadcrumb-link">
                    {c.label}
                  </Link>
                ) : (
                  <span
                    className="mts-topbar-breadcrumb-current"
                    aria-current={isLast ? "page" : undefined}
                  >
                    {c.label}
                  </span>
                )}
              </li>
              {!isLast && (
                <li className="mts-topbar-breadcrumb-sep" aria-hidden="true">
                  <ChevronRightIcon size={12} />
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
