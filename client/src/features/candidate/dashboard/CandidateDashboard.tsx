import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { authStorage } from "../../../config/authStorage";
import { apiFetch } from "../../../services/api";

// ── Types ────────────────────────────────────────────────────────────────────

type SubmissionStatus =
  | "applied"
  | "screened"
  | "assessment"
  | "interview"
  | "offer"
  | "rejected"
  | "waitlist";

interface Submission {
  id: string;
  status: string;
  jobTitle?: string | null;
  companyName?: string | null;
  createdAt: string;
  screeningSummary?: { finalScore?: number | null } | null;
  aiInterviewJobId?: string | null;
}

interface DashboardData {
  recentActivity?: Array<{ name: string; action: string; time: string }>;
  schedule?: Array<{ time?: string; title: string }>;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatRelative(dateStr: string | undefined, lng: string): string {
  if (!dateStr) return "—";
  const created = new Date(dateStr).getTime();
  if (Number.isNaN(created)) return "—";
  const diffMin = Math.max(0, (Date.now() - created) / 60000);
  const locale = lng === "ar" ? "ar-EG" : "en-US";
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (diffMin < 1) return rtf.format(0, "minute");
  if (diffMin < 60) return rtf.format(-Math.round(diffMin), "minute");
  const h = diffMin / 60;
  if (h < 24) return rtf.format(-Math.round(h), "hour");
  const d = h / 24;
  if (d < 30) return rtf.format(-Math.round(d), "day");
  return new Date(dateStr).toLocaleDateString(locale);
}

function formatActivityTime(value?: string | null, lng = "en-US"): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(lng, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function statusClass(status: string | null | undefined): string {
  const s = String(status || "").toLowerCase();
  if (["offer", "accepted", "hired"].includes(s)) return "my-applications-status--success";
  if (["rejected", "cancelled"].includes(s)) return "my-applications-status--danger";
  if (["assessment", "interview", "screened"].includes(s)) return "my-applications-status--active";
  return "my-applications-status--pending";
}

// ── useCountUp hook ───────────────────────────────────────────────────────────

function useCountUp(target: number, duration = 900): number {
  const [current, setCurrent] = useState(0);
  const startRef = useRef<number | null>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (target === 0) {
      setCurrent(0);
      return;
    }
    startRef.current = null;
    const step = (timestamp: number) => {
      if (startRef.current === null) startRef.current = timestamp;
      const elapsed = timestamp - startRef.current;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCurrent(Math.round(eased * target));
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(step);
      }
    };
    rafRef.current = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafRef.current);
    };
  }, [target, duration]);

  return current;
}

// ── MiniFunnel SVG ────────────────────────────────────────────────────────────

interface MiniFunnelProps {
  data: { label: string; value: number }[];
}

function MiniFunnel({ data }: MiniFunnelProps) {
  const w = 320, h = 140;
  const padL = 6, padR = 6, padT = 14, padB = 26;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const max = Math.max(1, ...data.map((d) => d.value));
  const slot = innerW / Math.max(1, data.length);
  const barW = slot * 0.6;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width="100%"
      height="100%"
      role="img"
      aria-label="Application funnel"
    >
      {data.map((d, i) => {
        const x = padL + slot * i + (slot - barW) / 2;
        const barH = (d.value / max) * innerH;
        const y = padT + innerH - barH;
        return (
          <g key={d.label}>
            <rect
              x={x}
              y={y}
              width={barW}
              height={Math.max(2, barH)}
              rx="3"
              fill="var(--ts-accent,#18b6ad)"
              opacity="0.85"
            />
            <text
              x={x + barW / 2}
              y={y - 4}
              textAnchor="middle"
              fontSize="10"
              fill="var(--mts-text-strong)"
              fontWeight="600"
            >
              {d.value}
            </text>
            <text
              x={x + barW / 2}
              y={h - 8}
              textAnchor="middle"
              fontSize="9"
              fill="var(--mts-text-muted)"
            >
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ── KpiTile ───────────────────────────────────────────────────────────────────

interface KpiTileProps {
  label: string;
  value: number;
  icon: React.ReactNode;
  sub: string;
  deltaUp?: boolean;
}

function KpiTile({ label, value, icon, sub }: KpiTileProps) {
  const animated = useCountUp(value);
  return (
    <article className="rec-dash-kpi">
      <div className="rec-dash-kpi-top">
        <span className="rec-dash-kpi-icon" aria-hidden="true">{icon}</span>
      </div>
      <div className="rec-dash-kpi-value" aria-label={`${label}: ${value}`}>
        {animated}
      </div>
      <div className="rec-dash-kpi-label">{label}</div>
      <div className="rec-dash-kpi-sub">{sub}</div>
    </article>
  );
}

// ── AppsTable ─────────────────────────────────────────────────────────────────

interface AppsTableProps {
  submissions: Submission[];
  totalCount: number;
  lng: string;
}

function AppsTable({ submissions, totalCount, lng }: AppsTableProps) {
  const { t } = useTranslation();
  const recent = submissions.slice(0, 5);

  return (
    <>
      <div className="rec-dash-table" role="table" aria-label={t("candidateDash.recentAppsTitle")}>
        <div className="rec-dash-table-head" role="row">
          <span role="columnheader">{t("myApps.pageTitle")}</span>
          <span role="columnheader">{t("common.status")}</span>
          <span role="columnheader">{t("common.date")}</span>
          <span role="columnheader">{t("common.actions")}</span>
        </div>
        {recent.map((sub) => {
          const title = sub.jobTitle || t("myApps.untitledJob");
          const company = sub.companyName;
          const canJoin =
            String(sub.status || "").toLowerCase() === "interview" &&
            !!sub.aiInterviewJobId;

          return (
            <div key={sub.id} className="rec-dash-table-row" role="row">
              <span role="cell">
                <span className="rec-dash-role-title" dir="auto">{title}</span>
                {company && (
                  <span className="rec-dash-role-meta" dir="auto">{company}</span>
                )}
              </span>
              <span role="cell">
                <span className={`my-applications-status ${statusClass(sub.status)}`}>
                  {String(sub.status || "").charAt(0).toUpperCase() +
                    String(sub.status || "").slice(1).toLowerCase()}
                </span>
              </span>
              <span role="cell">
                {formatRelative(sub.createdAt, lng)}
              </span>
              <span role="cell">
                {canJoin ? (
                  <Link to="/applicant/applications" className="rec-dash-link">
                    {t("candidateDash.joinInterview")}
                  </Link>
                ) : (
                  <Link to="/applicant/applications" className="rec-dash-link">
                    {t("common.view")}
                  </Link>
                )}
              </span>
            </div>
          );
        })}
      </div>
      {totalCount > 5 && (
        <div style={{ marginTop: "10px", textAlign: "end" }}>
          <Link to="/applicant/applications" className="rec-dash-link">
            {t("candidateDash.viewAllApps", { count: totalCount })}
          </Link>
        </div>
      )}
    </>
  );
}

// ── Icons ─────────────────────────────────────────────────────────────────────

function FileIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

function CheckCircleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <polyline points="9 12 11 14 15 10" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="23" />
      <line x1="8" y1="23" x2="16" y2="23" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function CandidateDashboard() {
  const { t, i18n } = useTranslation();
  const user = authStorage.getUser();
  const name =
    user?.applicant?.first_name ||
    user?.full_name ||
    user?.email?.split("@")[0] ||
    "Applicant";

  const lng = i18n.language;
  const locale = lng === "ar" ? "ar-EG" : "en-US";

  const today = new Date().toLocaleDateString(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const greetingKey = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return "dash.greeting.morning";
    if (h < 18) return "dash.greeting.afternoon";
    return "dash.greeting.evening";
  }, []);

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);

    Promise.allSettled([
      apiFetch("/api/applicants/mine?limit=100"),
      apiFetch("/api/auth/dashboard-data"),
    ]).then(([submissionsResult, dashboardResult]) => {
      if (!active) return;
      if (
        submissionsResult.status === "rejected" &&
        dashboardResult.status === "rejected"
      ) {
        setError(true);
        setLoading(false);
        return;
      }
      if (submissionsResult.status === "fulfilled") {
        const data = submissionsResult.value as { submissions?: Submission[] };
        setSubmissions(data?.submissions ?? []);
      }
      if (dashboardResult.status === "fulfilled") {
        setDashboard(dashboardResult.value as DashboardData);
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  // KPI derivations — normalise status to lowercase to handle mixed-case DB values
  const normalizeStatus = (s: Submission) => String(s.status || "").toLowerCase();
  const ns = normalizeStatus;

  const totalApplied = submissions.length;
  const activeApps = submissions.filter((s) =>
    ["applied", "screened", "assessment", "interview", "waitlist"].includes(ns(s))
  ).length;
  const interviewCount = submissions.filter((s) => ns(s) === "interview").length;
  const offerCount = submissions.filter((s) => ns(s) === "offer").length;
  const hasInterviewReady = submissions.some(
    (s) => ns(s) === "interview" && !!s.aiInterviewJobId
  );

  // Funnel — cumulative counts showing candidate's progression through stages
  const funnelData = [
    { label: t("candidateDash.statusApplied"), value: submissions.length },
    {
      label: t("candidateDash.statusScreened"),
      value: submissions.filter((s) =>
        ["screened", "assessment", "interview", "offer", "waitlist"].includes(ns(s))
      ).length,
    },
    {
      label: t("candidateDash.statusAssessment"),
      value: submissions.filter((s) =>
        ["assessment", "interview", "offer"].includes(ns(s))
      ).length,
    },
    {
      label: t("candidateDash.statusInterview"),
      value: submissions.filter((s) => ["interview", "offer"].includes(ns(s))).length,
    },
    { label: t("candidateDash.statusOffer"), value: offerCount },
  ];
  const conversionPct =
    totalApplied > 0 ? Math.round((offerCount / totalApplied) * 100) : 0;

  // ── Loading state ──────────────────────────────────────────────────────────
  if (loading) {
    return (
      <section className="page rec-dashboard">
        <div className="rec-dash-kpi-grid">
          {[1, 2, 3, 4].map((k) => (
            <article key={k} className="rec-dash-kpi ts-skeleton" style={{ minHeight: 100 }} />
          ))}
        </div>
        <div className="rec-dash-bento">
          <article className="rec-dash-card ts-skeleton" style={{ minHeight: 200 }} />
          <article
            className="rec-dash-card rec-dash-card--span2 ts-skeleton"
            style={{ minHeight: 200 }}
          />
        </div>
      </section>
    );
  }

  // ── Error state ────────────────────────────────────────────────────────────
  if (error) {
    return (
      <section className="page rec-dashboard">
        <div className="rec-dash-empty" role="alert" style={{ padding: "40px 0" }}>
          <p style={{ marginBottom: "12px" }}>{t("candidateDash.errorMsg")}</p>
          <button
            type="button"
            className="rec-dash-btn rec-dash-btn--primary"
            onClick={() => window.location.reload()}
          >
            {t("common.retry")}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="page rec-dashboard">

      {/* ── 1. Hero header ─────────────────────────────────────────────────── */}
      <header className="rec-dash-hero">
        <div className="rec-dash-hero-copy">
          {/* <p className="rec-dash-eyebrow">{t("candidateDash.eyebrow")}</p> */}
          <h1 className="rec-dash-title">
            {t(greetingKey)}, {name}
          </h1>
          <p className="rec-dash-subtitle" aria-label={today}>{today}</p>
          <p className="rec-dash-subtitle">{t("candidateDash.subtitle")}</p>
        </div>
        <div className="rec-dash-hero-actions">
          <Link to="/applicant/applications" className="rec-dash-btn rec-dash-btn--ghost">
            {t("candidateDash.applicationsTitle")}
          </Link>
          <Link to="/applicant/jobs" className="rec-dash-btn rec-dash-btn--primary">
            {t("candidateDash.browseRoles")}
          </Link>
        </div>
      </header>

      {/* ── Profile nudge (kept as cand-dash-nudge — the one custom class) ── */}
      {!user?.applicant?.cv_url && (
        <div className="cand-dash-nudge" role="note">
          <InfoIcon />
          <span>{t("candidateDash.profileNudge")}</span>
          <Link to="/applicant/settings" className="cand-dash-nudge-link">
            {t("candidateDash.completeProfile")}
          </Link>
        </div>
      )}

      {/* ── 2. KPI grid ────────────────────────────────────────────────────── */}
      <div className="rec-dash-kpi-grid" aria-label="Key metrics">
        <KpiTile
          label={t("candidateDash.totalApplied")}
          value={totalApplied}
          icon={<FileIcon />}
          sub={t("candidateDash.subAllJobs")}
        />
        <KpiTile
          label={t("candidateDash.activeApps")}
          value={activeApps}
          icon={<CheckCircleIcon />}
          sub={t("candidateDash.subInProgress")}
        />
        <KpiTile
          label={t("candidateDash.interviews")}
          value={interviewCount}
          icon={<MicIcon />}
          sub={t("candidateDash.subCurrentStage")}
        />
        <KpiTile
          label={t("candidateDash.offers")}
          value={offerCount}
          icon={<StarIcon />}
          sub={t("candidateDash.subReceived")}
        />
      </div>

      {/* ── 3. Bento grid ──────────────────────────────────────────────────── */}
      <div className="rec-dash-bento">

        {/* Row 1: Quick actions — full width (span3) */}
        <article className="rec-dash-card rec-dash-card--span3">
          <header className="rec-dash-card-head">
            <div>
              <span className="rec-dash-kicker">
                {t("candidateDash.actionsTitle").toUpperCase()}
              </span>
              <h2>{t("candidateDash.actionsTitle")}</h2>
            </div>
          </header>
          <div className="rec-dash-actions-grid">
            <Link to="/applicant/jobs" className="rec-dash-action">
              <span className="rec-dash-action-icon" aria-hidden="true">
                <SearchIcon />
              </span>
              <span className="rec-dash-action-text">
                <strong>{t("candidateDash.browseRoles")}</strong>
                <span>{t("candidateDash.browseRolesDesc")}</span>
              </span>
              <ArrowRightIcon />
            </Link>

            {hasInterviewReady && (
              <Link to="/applicant/applications" className="rec-dash-action">
                <span className="rec-dash-action-icon" aria-hidden="true">
                  <MicIcon />
                </span>
                <span className="rec-dash-action-text">
                  <strong>{t("candidateDash.startInterview")}</strong>
                  <span>{t("candidateDash.startInterviewDesc")}</span>
                </span>
                <ArrowRightIcon />
              </Link>
            )}

            <Link to="/applicant/settings" className="rec-dash-action">
              <span className="rec-dash-action-icon" aria-hidden="true">
                <UserIcon />
              </span>
              <span className="rec-dash-action-text">
                <strong>{t("candidateDash.updateProfile")}</strong>
                <span>{t("candidateDash.updateProfileDesc")}</span>
              </span>
              <ArrowRightIcon />
            </Link>
          </div>
        </article>

        {/* Row 2, col 1: Application funnel */}
        {/* <article className="rec-dash-card">
          <header className="rec-dash-card-head">
            <div>
              <span className="rec-dash-kicker">
                {t("candidateDash.funnelTitle").toUpperCase()}
              </span>
              <h2>{t("candidateDash.funnelTitle")}</h2>
            </div>
          </header>
          {submissions.length === 0 ? (
            <div className="rec-dash-empty">{t("candidateDash.milestonesEmpty")}</div>
          ) : (
            <>
              <div className="rec-dash-mini-chart">
                <MiniFunnel data={funnelData} />
              </div>
              <div className="rec-dash-funnel-foot">
                {conversionPct}% {t("candidateDash.statusApplied").toLowerCase()} &rarr;{" "}
                {t("candidateDash.statusOffer").toLowerCase()}
              </div>
            </>
          )}
        </article> */}

        {/* Row 2, col 2–3: Recent applications table */}
        <article className="rec-dash-card rec-dash-card--span2">
          <header className="rec-dash-card-head">
            <div>
              <span className="rec-dash-kicker">
                {t("candidateDash.myApplicationsTitle").toUpperCase()}
              </span>
              <h2>{t("candidateDash.myApplicationsTitle")}</h2>
            </div>
            <Link to="/applicant/applications" className="rec-dash-link">
              {t("candidateDash.viewAllApps", { count: totalApplied })} <ArrowRightIcon />
            </Link>
          </header>
          {submissions.length === 0 ? (
            <div className="rec-dash-empty">{t("myApps.emptyDesc")}</div>
          ) : (
            <AppsTable
              submissions={submissions}
              totalCount={totalApplied}
              lng={lng}
            />
          )}
        </article>

        {/* Row 3, col 1: Recent activity feed */}
        {/* <article className="rec-dash-card">
          <header className="rec-dash-card-head">
            <div>
              <span className="rec-dash-kicker">
                {t("candidateDash.milestonesKicker").toUpperCase()}
              </span>
              <h2>{t("candidateDash.milestonesTitle")}</h2>
            </div>
          </header>
          {(dashboard?.recentActivity?.length ?? 0) === 0 ? (
            <div className="rec-dash-empty">{t("candidateDash.milestonesEmpty")}</div>
          ) : (
            <ul className="rec-dash-activity">
              {dashboard!.recentActivity!.slice(0, 4).map((activity, index) => (
                <li key={`${activity.name}-${index}`}>
                  <span className="rec-dash-activity-dot" aria-hidden="true" />
                  <div>
                    <p dir="auto">
                      <strong>{activity.name}</strong> {activity.action}
                    </p>
                    <span className="rec-dash-activity-time">
                      {formatActivityTime(
                        activity.time,
                        lng === "ar" ? "ar-EG" : "en-US"
                      )}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article> */}

      </div>
    </section>
  );
}
