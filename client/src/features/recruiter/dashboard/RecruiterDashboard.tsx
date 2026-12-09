import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FeedbackNotice, LoadingState } from "../../../components/Feedback";
import { authStorage } from "../../../config/authStorage";
import { apiFetch } from "../../../services/api";

type DashboardData = {
  stats: {
    totalOpenings: number;
    newApplicants: number;
    reviewed: number;
    shortlisted: number;
  };
  roles: Array<{
    id?: string;
    title: string;
    jobType?: string | null;
    experienceLevel?: string | null;
    applied: number;
    reviewed: number;
    shortlisted: number;
    hired: number;
  }>;
  recentActivity: Array<{ name: string; action: string; time: string }>;
  schedule: Array<{ time?: string; title: string; transparent?: boolean }>;
};

type AnalyticsPayload = {
  range: string;
  activeJobs: number;
  kpis: {
    totalApplicants: { value: number; deltaPct: number | null };
    conversionRate: { value: number; deltaPoints: number };
    aiAccuracy: { value: number; deltaPoints: number; sampleSize: number };
    timeToHire: { value: number; deltaDays: number };
  };
  funnel: { label: string; value: number }[];
  trend: { label: string; applied: number; screened: number; hires: number }[];
};

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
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
function UpIcon() {
  return (
    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 17 10 10 14 14 21 6" /><polyline points="14 6 21 6 21 13" />
    </svg>
  );
}
function DownIcon() {
  return (
    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 7 10 14 14 10 21 17" /><polyline points="14 17 21 17 21 10" />
    </svg>
  );
}
function BriefcaseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
    </svg>
  );
}
function UsersIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1" />
      <circle cx="9.5" cy="8" r="3.5" />
      <path d="M20 20v-1a3.5 3.5 0 0 0-2.5-3.36" />
    </svg>
  );
}
function TargetIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" />
    </svg>
  );
}
function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
    </svg>
  );
}
function SparkIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2 13.9 8.1 20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9L12 2Z" />
    </svg>
  );
}
function ChartIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 3v18h18" />
      <rect x="7" y="12" width="3" height="6" rx="1" />
      <rect x="12" y="8" width="3" height="10" rx="1" />
      <rect x="17" y="4" width="3" height="14" rx="1" />
    </svg>
  );
}

function formatDelta(n: number | null, suffix: string, digits = 0): {
  text: string;
  tone: "up" | "down" | "neutral";
} {
  if (n === null || !Number.isFinite(n) || n === 0) return { text: `0${suffix}`, tone: "neutral" };
  const sign = n > 0 ? "+" : "";
  return {
    text: `${sign}${n.toFixed(digits)}${suffix}`,
    tone: n > 0 ? "up" : "down",
  };
}

function MiniFunnel({ data }: { data: { label: string; value: number }[] }) {
  const w = 320;
  const h = 140;
  const padL = 6;
  const padR = 6;
  const padT = 14;
  const padB = 26;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const max = Math.max(1, ...data.map((d) => d.value));
  const slot = innerW / Math.max(1, data.length);
  const barW = slot * 0.6;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" role="img" aria-label="Hiring funnel mini chart">
      {data.map((d, i) => {
        const x = padL + slot * i + (slot - barW) / 2;
        const barH = (d.value / max) * innerH;
        const y = padT + innerH - barH;
        return (
          <g key={d.label}>
            <rect x={x} y={y} width={barW} height={Math.max(2, barH)} rx="3" fill="var(--mts-primary)" opacity="0.85" />
            <text x={x + barW / 2} y={y - 4} textAnchor="middle" fontSize="10" fill="var(--mts-text-strong)" fontWeight="600">{d.value}</text>
            <text x={x + barW / 2} y={h - 8} textAnchor="middle" fontSize="9" fill="var(--mts-text-muted)">{d.label}</text>
          </g>
        );
      })}
    </svg>
  );
}

function MiniSpark({ values }: { values: number[] }) {
  const w = 320;
  const h = 90;
  const padX = 4;
  const padY = 8;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;
  const max = Math.max(1, ...values);
  const stepCount = Math.max(1, values.length - 1);
  const xs = values.map((_, i) => padX + (innerW / stepCount) * i);
  const ys = values.map((v) => padY + innerH - (v / max) * innerH);
  const path = values.map((_, i) => `${i === 0 ? "M" : "L"} ${xs[i]} ${ys[i]}`).join(" ");
  const area = `${path} L ${xs[xs.length - 1]} ${padY + innerH} L ${xs[0]} ${padY + innerH} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" role="img" aria-label="Application volume sparkline">
      <path d={area} fill="var(--mts-primary)" opacity="0.12" />
      <path d={path} fill="none" stroke="var(--mts-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      {values.map((v, i) => (
        <circle key={i} cx={xs[i]} cy={ys[i]} r="3" fill="var(--mts-surface)" stroke="var(--mts-primary)" strokeWidth="1.8">
          <title>{`Week ${i + 1}: ${v}`}</title>
        </circle>
      ))}
    </svg>
  );
}

function getDisplayName(): string {
  const u = authStorage.getUser?.() ?? null;
  if (!u) return "there";
  const applicant = `${u?.applicant?.first_name || ""} ${u?.applicant?.last_name || ""}`.trim();
  return (
    u?.full_name ||
    u?.username ||
    applicant ||
    (u?.email ? String(u.email).split("@")[0] : "there")
  );
}

export default function RecruiterDashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [name] = useState<string>(getDisplayName());
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      apiFetch("/api/analytics/recruiter?range=month"),
      apiFetch("/api/auth/dashboard-data"),
    ]).then(([a, d]) => {
      if (cancelled) return;
      if (a.status === "fulfilled") setAnalytics(a.value as AnalyticsPayload);
      if (d.status === "fulfilled") setDashboard(d.value as DashboardData);
      if (a.status === "rejected" && d.status === "rejected") {
        setError(
          (a.reason as Error)?.message ||
            (d.reason as Error)?.message ||
            t("dash.errorTitle"),
        );
      }
      setLoadingAnalytics(false);
      setLoadingDashboard(false);
    });
    return () => {
      cancelled = true;
    };
  }, [t]);

  const greetingKey = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return "dash.greeting.morning";
    if (h < 18) return "dash.greeting.afternoon";
    return "dash.greeting.evening";
  }, []);

  const greeting = useMemo(() => `${t(greetingKey)}, ${name}`, [t, greetingKey, name]);

  const kpis = useMemo(() => {
    const a = analytics?.kpis;
    const stats = dashboard?.stats;
    const openRoles = analytics?.activeJobs ?? stats?.totalOpenings ?? 0;
    const totalApplicants = a?.totalApplicants?.value ?? stats?.newApplicants ?? 0;
    const applicantsDelta = formatDelta(a?.totalApplicants?.deltaPct ?? null, "%", 0);
    const conversion = a?.conversionRate?.value ?? 0;
    const conversionDelta = formatDelta(a?.conversionRate?.deltaPoints ?? null, "%", 1);
    const tth = a?.timeToHire?.value ?? 0;
    const tthRaw = a?.timeToHire?.deltaDays ?? 0;
    const tthDelta =
      tthRaw === 0
        ? { text: "0 days", tone: "neutral" as const }
        : {
            text: `${tthRaw > 0 ? "+" : ""}${Math.round(tthRaw)} day${Math.abs(Math.round(tthRaw)) === 1 ? "" : "s"}`,
            tone: (tthRaw < 0 ? "up" : "down") as "up" | "down",
          };

    return [
      {
        id: "open",
        label: t("dash.kpi.openRoles"),
        value: String(openRoles),
        sub: openRoles === 0 ? t("dash.kpi.noActiveRoles") : t("dash.kpi.currentlyAccepting"),
        delta: { text: "", tone: "neutral" as const },
        icon: <BriefcaseIcon />,
      },
      {
        id: "applicants",
        label: t("dash.kpi.totalApplicants"),
        value: String(totalApplicants),
        sub: t("dash.kpi.last30Days"),
        delta: applicantsDelta,
        icon: <UsersIcon />,
      },
      {
        id: "conv",
        label: t("dash.kpi.conversionRate"),
        value: `${conversion.toFixed(1)}%`,
        sub: t("dash.kpi.appliedOffer"),
        delta: conversionDelta,
        icon: <TargetIcon />,
      },
      {
        id: "tth",
        label: t("dash.kpi.timeToHire"),
        value: tth > 0 ? `${Math.round(tth)} days` : "—",
        sub: t("dash.kpi.avgAcrossOffers"),
        delta: tthDelta,
        icon: <ClockIcon />,
      },
    ];
  }, [analytics, dashboard, t]);

  const trendValues = useMemo(
    () => (analytics?.trend?.length ? analytics.trend.map((tr) => tr.applied) : [0, 0, 0, 0]),
    [analytics],
  );
  const trendTotal = trendValues.reduce((s, v) => s + v, 0);
  const trendAvg = trendValues.length ? Math.round(trendTotal / trendValues.length) : 0;

  return (
    <section className="page rec-dashboard">
      <header className="rec-dash-hero">
        <div className="rec-dash-hero-copy">
          <p className="rec-dash-eyebrow">{t("dash.eyebrow")}</p>
          <h1 className="rec-dash-title">{greeting}</h1>
          <p className="rec-dash-subtitle">{t("dash.subtitle")}</p>
        </div>
        <div className="rec-dash-hero-actions">
          <button
            type="button"
            className="rec-dash-btn rec-dash-btn--ghost"
            onClick={() => navigate("/hr/analytics")}
          >
            <ChartIcon />
            <span>{t("dash.viewAnalytics")}</span>
          </button>
          <button
            type="button"
            className="rec-dash-btn rec-dash-btn--primary"
            onClick={() => navigate("/hr/jobs")}
          >
            <PlusIcon />
            <span>{t("dash.postJob")}</span>
          </button>
        </div>
      </header>

      {error && (
        <FeedbackNotice tone="error" title={t("dash.errorTitle")}>
          {error}
        </FeedbackNotice>
      )}

      <div className="rec-dash-kpi-grid">
        {kpis.map((k) => (
          <article key={k.id} className="rec-dash-kpi">
            <div className="rec-dash-kpi-top">
              <span className="rec-dash-kpi-icon" aria-hidden="true">{k.icon}</span>
              {k.delta.text && (
                <span className={`rec-dash-kpi-delta rec-dash-kpi-delta--${k.delta.tone}`}>
                  {k.delta.tone === "down" ? <DownIcon /> : <UpIcon />}
                  <span>{k.delta.text}</span>
                </span>
              )}
            </div>
            <div className="rec-dash-kpi-value">
              {loadingAnalytics && !analytics ? "—" : k.value}
            </div>
            <div className="rec-dash-kpi-label">{k.label}</div>
            <div className="rec-dash-kpi-sub">{k.sub}</div>
          </article>
        ))}
      </div>

      <div className="rec-dash-bento">
        <article className="rec-dash-card rec-dash-card--span2">
          <header className="rec-dash-card-head">
            <div>
              <span className="rec-dash-kicker">{t("dash.pipeline.kicker")}</span>
              <h2>{t("dash.pipeline.title")}</h2>
            </div>
            <button type="button" className="rec-dash-link" onClick={() => navigate("/hr/jobs")}>
              {t("dash.pipeline.allRoles")} <ArrowRightIcon />
            </button>
          </header>
          {loadingDashboard ? (
            <LoadingState label={t("dash.pipeline.loading")} compact />
          ) : (dashboard?.roles?.length ?? 0) === 0 ? (
            <div className="rec-dash-empty rec-dash-empty--cta">
              <p>{t("dash.pipeline.empty")}</p>
              <button
                type="button"
                className="rec-dash-btn rec-dash-btn--primary rec-dash-btn--sm"
                onClick={() => navigate("/hr/jobs")}
              >
                <PlusIcon /> <span>{t("dash.pipeline.postFirstJob")}</span>
              </button>
            </div>
          ) : (
            <div className="rec-dash-table" role="table" aria-label={t("dash.pipeline.kicker")}>
              <div className="rec-dash-table-head" role="row">
                <span role="columnheader">{t("dash.pipeline.role")}</span>
                <span role="columnheader" className="num">{t("dash.pipeline.applied")}</span>
                <span role="columnheader" className="num">{t("dash.pipeline.reviewed")}</span>
                <span role="columnheader" className="num">{t("dash.pipeline.shortlist")}</span>
                <span role="columnheader" className="num">{t("dash.pipeline.hired")}</span>
              </div>
              {dashboard!.roles.slice(0, 6).map((r, i) => {
                const meta = [r.jobType, r.experienceLevel].filter(Boolean).join(" · ") || "Role";
                return (
                  <div key={r.id || i} className="rec-dash-table-row" role="row">
                    <span role="cell">
                      <span className="rec-dash-role-title">{r.title}</span>
                      <span className="rec-dash-role-meta">{meta}</span>
                    </span>
                    <span role="cell" className="num">{r.applied}</span>
                    <span role="cell" className="num">{r.reviewed}</span>
                    <span role="cell" className="num">{r.shortlisted}</span>
                    <span role="cell" className="num">{r.hired}</span>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        <article className="rec-dash-card">
          <header className="rec-dash-card-head">
            <div>
              <span className="rec-dash-kicker">{t("dash.funnel.kicker")}</span>
              <h2>{t("dash.funnel.title")}</h2>
            </div>
            <button type="button" className="rec-dash-link" onClick={() => navigate("/hr/analytics")}>
              {t("dash.funnel.details")} <ArrowRightIcon />
            </button>
          </header>
          {analytics?.funnel?.length ? (
            <>
              <div className="rec-dash-mini-chart">
                <MiniFunnel data={analytics.funnel} />
              </div>
              <div className="rec-dash-funnel-foot">
                {analytics.funnel[0].value > 0
                  ? `${Math.round(
                      (analytics.funnel[analytics.funnel.length - 1].value /
                        analytics.funnel[0].value) *
                        100,
                    )}% ${t("dash.funnel.pct")}`
                  : t("dash.funnel.awaiting")}
              </div>
            </>
          ) : (
            <div className="rec-dash-empty">{t("dash.funnel.empty")}</div>
          )}
        </article>

        <article className="rec-dash-card">
          <header className="rec-dash-card-head">
            <div>
              <span className="rec-dash-kicker">{t("dash.trend.kicker")}</span>
              <h2>{t("dash.trend.title")}</h2>
            </div>
            <span className="rec-dash-trend-total">
              <strong>{trendTotal}</strong> {t("dash.trend.total")} · ~{trendAvg}{t("dash.trend.perWeek")}
            </span>
          </header>
          <div className="rec-dash-mini-chart rec-dash-mini-chart--spark">
            <MiniSpark values={trendValues} />
          </div>
          <div className="rec-dash-trend-axis" aria-hidden="true">
            {(analytics?.trend?.length
              ? analytics.trend
              : [{ label: "W1" }, { label: "W2" }, { label: "W3" }, { label: "W4" }]
            ).map((tr: { label: string }, i: number) => (
              <span key={i}>{tr.label}</span>
            ))}
          </div>
        </article>

        <article className="rec-dash-card rec-dash-card--span2">
          <header className="rec-dash-card-head">
            <div>
              <span className="rec-dash-kicker">{t("dash.actions.kicker")}</span>
              <h2>{t("dash.actions.title")}</h2>
            </div>
          </header>
          <div className="rec-dash-actions-grid">
            <button type="button" className="rec-dash-action" onClick={() => navigate("/hr/applicants")}>
              <span className="rec-dash-action-icon" aria-hidden="true"><SparkIcon /></span>
              <span className="rec-dash-action-text">
                <strong>{t("dash.actions.aiScreening")}</strong>
                <span>{t("dash.actions.aiScreeningDesc")}</span>
              </span>
              <ArrowRightIcon />
            </button>
            <button type="button" className="rec-dash-action" onClick={() => navigate("/hr/applicants")}>
              <span className="rec-dash-action-icon" aria-hidden="true"><UsersIcon /></span>
              <span className="rec-dash-action-text">
                <strong>{t("dash.actions.reviewApplicants")}</strong>
                <span>{t("dash.actions.reviewApplicantsDesc")}</span>
              </span>
              <ArrowRightIcon />
            </button>
            <button type="button" className="rec-dash-action" onClick={() => navigate("/hr/jobs")}>
              <span className="rec-dash-action-icon" aria-hidden="true"><BriefcaseIcon /></span>
              <span className="rec-dash-action-text">
                <strong>{t("dash.actions.manageRoles")}</strong>
                <span>{t("dash.actions.manageRolesDesc")}</span>
              </span>
              <ArrowRightIcon />
            </button>
            <button type="button" className="rec-dash-action" onClick={() => navigate("/hr/analytics")}>
              <span className="rec-dash-action-icon" aria-hidden="true"><ChartIcon /></span>
              <span className="rec-dash-action-text">
                <strong>{t("dash.actions.openAnalytics")}</strong>
                <span>{t("dash.actions.openAnalyticsDesc")}</span>
              </span>
              <ArrowRightIcon />
            </button>
          </div>
        </article>

        <article className="rec-dash-card rec-dash-cal-card">
          <header className="rec-dash-card-head">
            <div>
              <span className="rec-dash-kicker">{t("dash.schedule.kicker")}</span>
              <h2>{t("dash.schedule.title")}</h2>
            </div>
            <button type="button" className="rec-dash-link" onClick={() => navigate("/hr/schedule")}>
              {t("dash.schedule.openCalendar")} <ArrowRightIcon />
            </button>
          </header>
          {loadingDashboard ? (
            <LoadingState label={t("dash.schedule.loading")} compact />
          ) : (dashboard?.schedule?.length ?? 0) === 0 ? (
            <div className="rec-dash-empty">{t("dash.schedule.empty")}</div>
          ) : (
            <ul className="rec-dash-cal-list">
              {dashboard!.schedule.slice(0, 6).map((e, i) => (
                <li key={i} className="rec-dash-cal-row rec-dash-cal-row--simple">
                  <span className="rec-dash-cal-time">{e.time || ""}</span>
                  <span className="rec-dash-cal-title">{e.title}</span>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="rec-dash-card">
          <header className="rec-dash-card-head">
            <div>
              <span className="rec-dash-kicker">{t("dash.activity.kicker")}</span>
              <h2>{t("dash.activity.title")}</h2>
            </div>
          </header>
          {(dashboard?.recentActivity?.length ?? 0) === 0 ? (
            <div className="rec-dash-empty">{t("dash.activity.empty")}</div>
          ) : (
            <ul className="rec-dash-activity">
              {dashboard!.recentActivity.slice(0, 5).map((a, i) => (
                <li key={i}>
                  <span className="rec-dash-activity-dot" aria-hidden="true" />
                  <div>
                    <p><strong>{a.name}</strong> {a.action}</p>
                    <span className="rec-dash-activity-time">{a.time}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>
    </section>
  );
}
