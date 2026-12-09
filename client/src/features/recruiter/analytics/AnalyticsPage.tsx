import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FeedbackNotice, LoadingState } from "../../../components/Feedback";
import { apiFetch } from "../../../services/api";

type Range = "week" | "month" | "quarter";

type AnalyticsPayload = {
  range: Range;
  rangeLabel: string;
  days: number;
  activeJobs: number;
  kpis: {
    totalApplicants: { value: number; previous: number; deltaPct: number | null };
    conversionRate: { value: number; previous: number; deltaPoints: number };
    aiAccuracy: {
      value: number;
      previous: number;
      deltaPoints: number;
      sampleSize: number;
    };
    timeToHire: { value: number; previous: number; deltaDays: number };
  };
  funnel: { label: string; value: number }[];
  funnelRates: { label: string; value: number }[];
  experience: { label: string; pct: number; count: number }[];
  scores: { label: string; value: number }[];
  trend: { label: string; applied: number; screened: number; hires: number }[];
};

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 9h18M8 3v4M16 3v4" />
    </svg>
  );
}
function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M5 21h14" />
    </svg>
  );
}
function TrendUpIcon() {
  return (
    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 17 10 10 14 14 21 6" /><polyline points="14 6 21 6 21 13" />
    </svg>
  );
}
function TrendDownIcon() {
  return (
    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 7 10 14 14 10 21 17" /><polyline points="14 17 21 17 21 10" />
    </svg>
  );
}

function formatPct(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return "—";
  return `${n.toFixed(digits)}%`;
}
function formatDelta(n: number | null, suffix: string, digits = 1): {
  text: string;
  tone: "up" | "down" | "neutral";
} {
  if (n === null || !Number.isFinite(n) || n === 0) {
    return { text: `0${suffix}`, tone: "neutral" };
  }
  const sign = n > 0 ? "+" : "";
  return {
    text: `${sign}${n.toFixed(digits)}${suffix}`,
    tone: n > 0 ? "up" : "down",
  };
}
function formatDays(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "—";
  return `${Math.round(n)} day${Math.round(n) === 1 ? "" : "s"}`;
}

function niceTopTick(max: number): number {
  if (max <= 0) return 10;
  const pow = Math.pow(10, Math.floor(Math.log10(max)));
  const m = max / pow;
  const stepMul = m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10;
  return stepMul * pow;
}
function buildYTicks(max: number, count = 5): number[] {
  const top = niceTopTick(Math.max(1, max));
  return Array.from({ length: count }, (_, i) =>
    Math.round((top * i) / (count - 1)),
  );
}

function HrAnalyticsBarChart({
  data,
  ariaLabel,
}: {
  data: { label: string; value: number }[];
  ariaLabel: string;
}) {
  const w = 720;
  const h = 280;
  const padL = 44;
  const padR = 12;
  const padT = 12;
  const padB = 32;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const peak = Math.max(1, ...data.map((d) => d.value));
  const yTicks = buildYTicks(peak);
  const max = yTicks[yTicks.length - 1];
  const barW = (innerW / Math.max(1, data.length)) * 0.55;
  const slot = innerW / Math.max(1, data.length);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" role="img" aria-label={ariaLabel}>
      {yTicks.map((t) => {
        const y = padT + innerH - (t / max) * innerH;
        return (
          <g key={t}>
            <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="var(--mts-border)" strokeDasharray="3 4" />
            <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="var(--mts-text-muted)">
              {t}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const x = padL + slot * i + (slot - barW) / 2;
        const barH = (d.value / max) * innerH;
        const y = padT + innerH - barH;
        return (
          <g key={d.label}>
            <rect x={x} y={y} width={barW} height={Math.max(1, barH)} rx="4" fill="var(--mts-primary)" opacity="0.85" />
            <text x={x + barW / 2} y={y - 6} textAnchor="middle" fontSize="11" fill="var(--mts-text-strong)" fontWeight="600">
              {d.value}
            </text>
            <text x={x + barW / 2} y={h - 10} textAnchor="middle" fontSize="11" fill="var(--mts-text-muted)">
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function HrAnalyticsHistogram({ data, ariaLabel }: { data: { label: string; value: number }[]; ariaLabel: string }) {
  const w = 640;
  const h = 240;
  const padL = 36;
  const padR = 12;
  const padT = 12;
  const padB = 30;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const peak = Math.max(1, ...data.map((d) => d.value));
  const ticks = buildYTicks(peak);
  const max = ticks[ticks.length - 1];
  const barW = (innerW / Math.max(1, data.length)) * 0.6;
  const slot = innerW / Math.max(1, data.length);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" role="img" aria-label={ariaLabel}>
      {ticks.map((t) => {
        const y = padT + innerH - (t / max) * innerH;
        return (
          <g key={t}>
            <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="var(--mts-border)" strokeDasharray="3 4" />
            <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="var(--mts-text-muted)">
              {t}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const x = padL + slot * i + (slot - barW) / 2;
        const barH = (d.value / max) * innerH;
        const y = padT + innerH - barH;
        return (
          <g key={d.label}>
            <rect x={x} y={y} width={barW} height={Math.max(1, barH)} rx="4" fill="var(--mts-text-muted)" opacity="0.55" />
            <text x={x + barW / 2} y={h - 10} textAnchor="middle" fontSize="11" fill="var(--mts-text-muted)">
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function HrAnalyticsLineChart({
  trend,
  ariaLabel,
}: {
  trend: { label: string; applied: number; screened: number; hires: number }[];
  ariaLabel: string;
}) {
  const w = 640;
  const h = 240;
  const padL = 36;
  const padR = 14;
  const padT = 14;
  const padB = 30;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const peak = Math.max(
    1,
    ...trend.map((t) => Math.max(t.applied, t.screened, t.hires)),
  );
  const ticks = buildYTicks(peak);
  const max = ticks[ticks.length - 1];
  const stepCount = Math.max(1, trend.length - 1);
  const xs = trend.map((_, i) => padL + (innerW / stepCount) * i);

  const buildPath = (vals: number[]) =>
    vals
      .map((v, i) => {
        const y = padT + innerH - (v / max) * innerH;
        return `${i === 0 ? "M" : "L"} ${xs[i]} ${y}`;
      })
      .join(" ");

  const series: { name: string; values: number[]; color: string }[] = [
    { name: "Applied", values: trend.map((t) => t.applied), color: "var(--mts-primary)" },
    { name: "Screened", values: trend.map((t) => t.screened), color: "var(--mts-text-muted)" },
    { name: "Hires", values: trend.map((t) => t.hires), color: "var(--mts-text-strong)" },
  ];

  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" role="img" aria-label={ariaLabel}>
      {ticks.map((t) => {
        const y = padT + innerH - (t / max) * innerH;
        return (
          <g key={t}>
            <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="var(--mts-border)" strokeDasharray="3 4" />
            <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="var(--mts-text-muted)">
              {t}
            </text>
          </g>
        );
      })}
      {series.map((s) => (
        <g key={s.name}>
          <path d={buildPath(s.values)} fill="none" stroke={s.color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          {s.values.map((v, i) => {
            const y = padT + innerH - (v / max) * innerH;
            return <circle key={i} cx={xs[i]} cy={y} r="3.5" fill="var(--mts-surface)" stroke={s.color} strokeWidth="2" />;
          })}
        </g>
      ))}
      {trend.map((t, i) => (
        <text key={t.label} x={xs[i]} y={h - 10} textAnchor="middle" fontSize="11" fill="var(--mts-text-muted)">
          {t.label}
        </text>
      ))}
    </svg>
  );
}

function ExperienceDonut({
  data,
  palette,
  ariaLabel,
}: {
  data: { label: string; pct: number }[];
  palette: string[];
  ariaLabel: string;
}) {
  const size = 200;
  const r = 70;
  const stroke = 22;
  const cx = size / 2;
  const cy = size / 2;
  const circ = 2 * Math.PI * r;
  let acc = 0;
  const total = data.reduce((s, d) => s + d.pct, 0);

  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={ariaLabel}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--mts-border)" strokeWidth={stroke} />
      {total > 0 &&
        data.map((d, i) => {
          const len = (d.pct / 100) * circ;
          const dasharray = `${len} ${circ - len}`;
          const dashoffset = -((acc / 100) * circ);
          acc += d.pct;
          return (
            <circle
              key={d.label}
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={palette[i % palette.length]}
              strokeWidth={stroke}
              strokeDasharray={dasharray}
              strokeDashoffset={dashoffset}
              transform={`rotate(-90 ${cx} ${cy})`}
              strokeLinecap="butt"
            />
          );
        })}
    </svg>
  );
}

export default function AnalyticsPage() {
  const { t } = useTranslation();
  const [range, setRange] = useState<Range>("month");
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [activities, setActivities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const palette = useMemo(
    () => ["var(--mts-primary)", "var(--mts-text-strong)", "var(--mts-text-muted)", "var(--mts-border-strong)"],
    [],
  );

  const RANGE_LABEL: Record<Range, string> = useMemo(() => ({
    week: t("analytics.rangeWeek"),
    month: t("analytics.rangeMonth"),
    quarter: t("analytics.rangeLast90"),
  }), [t]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiFetch(`/api/analytics/recruiter?range=${range}`)
      .then((res: any) => {
        if (cancelled) return;
        const payload: AnalyticsPayload = res?.data ?? res;
        setData(payload);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setError(err?.message || t("analytics.errorTitle"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [range, t]);

  useEffect(() => {
    let cancelled = false;
    apiFetch(`/api/analytics/activity?limit=10`)
      .then((res: any) => {
        if (!cancelled) setActivities(res.activities || []);
      })
      .catch(() => { /* silent */ });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleExport = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `analytics-${range}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const kpiCards = useMemo(() => {
    if (!data) return [];
    const k = data.kpis;
    const applicantsDelta = formatDelta(k.totalApplicants.deltaPct, "%", 0);
    const conversionDelta = formatDelta(k.conversionRate.deltaPoints, "%", 1);
    const aiDelta = formatDelta(k.aiAccuracy.deltaPoints, "%", 1);
    const tthDeltaRaw = k.timeToHire.deltaDays;
    const tthDelta =
      Number.isFinite(tthDeltaRaw) && tthDeltaRaw !== 0
        ? {
            text: `${tthDeltaRaw > 0 ? "+" : ""}${Math.round(tthDeltaRaw)} day${Math.abs(Math.round(tthDeltaRaw)) === 1 ? "" : "s"}`,
            tone: (tthDeltaRaw < 0 ? "up" : "down") as "up" | "down" | "neutral",
          }
        : { text: "0 days", tone: "neutral" as const };

    return [
      {
        label: t("analytics.kpiApplicants"),
        value: String(k.totalApplicants.value),
        delta: applicantsDelta.text,
        deltaTone: applicantsDelta.tone,
        icon: (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1" />
            <circle cx="9.5" cy="8" r="3.5" />
            <path d="M20 20v-1a3.5 3.5 0 0 0-2.5-3.36" />
            <path d="M16.5 4.8a3.5 3.5 0 0 1 0 6.4" />
          </svg>
        ),
      },
      {
        label: t("analytics.kpiConversion"),
        value: formatPct(k.conversionRate.value, 1),
        delta: conversionDelta.text,
        deltaTone: conversionDelta.tone,
        icon: (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" />
          </svg>
        ),
      },
      {
        label: `${t("analytics.kpiAccuracy")}${k.aiAccuracy.sampleSize ? ` (n=${k.aiAccuracy.sampleSize})` : ""}`,
        value: formatPct(k.aiAccuracy.value, 0),
        delta: aiDelta.text,
        deltaTone: aiDelta.tone,
        icon: (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 2 13.9 8.1 20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9L12 2Z" />
          </svg>
        ),
      },
      {
        label: t("analytics.kpiTime"),
        value: formatDays(k.timeToHire.value),
        delta: tthDelta.text,
        deltaTone: tthDelta.tone,
        icon: (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="3 17 10 10 14 14 21 6" />
          </svg>
        ),
      },
    ];
  }, [data, t]);

  return (
    <section className="page analytics-page">
      <header className="analytics-toolbar">
        <div className="analytics-range" role="tablist" aria-label={t("analytics.timeRange")}>
          {(Object.keys(RANGE_LABEL) as Range[]).map((r) => (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={range === r}
              className={`analytics-range-tab${range === r ? " is-active" : ""}`}
              onClick={() => setRange(r)}
            >
              <CalendarIcon />
              <span>{RANGE_LABEL[r]}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="analytics-export"
          onClick={handleExport}
          disabled={!data}
        >
          <DownloadIcon />
          <span>{t("analytics.exportReport")}</span>
        </button>
      </header>

      {error && (
        <FeedbackNotice tone="error" title={t("analytics.errorTitle")}>
          {error}
        </FeedbackNotice>
      )}

      {loading && !data && (
        <LoadingState label={t("analytics.loading")} />
      )}

      {data && (
        <>
          <div className="analytics-kpi-grid">
            {kpiCards.map((k) => (
              <article key={k.label} className="analytics-kpi-card">
                <div className="analytics-kpi-top">
                  <span className="analytics-kpi-icon" aria-hidden="true">
                    {k.icon}
                  </span>
                  <span
                    className={`analytics-kpi-delta analytics-kpi-delta--${k.deltaTone}`}
                    aria-label={`Change ${k.delta}`}
                  >
                    {k.deltaTone === "down" ? <TrendDownIcon /> : <TrendUpIcon />}
                    <span>{k.delta}</span>
                  </span>
                </div>
                <div className="analytics-kpi-value">{k.value}</div>
                <div className="analytics-kpi-label">{k.label}</div>
              </article>
            ))}
          </div>

          <div className="analytics-grid">
            <article className="analytics-card analytics-card--wide">
              <header className="analytics-card-head">
                <h2>{t("analytics.funnelTitle")}</h2>
                <p>{t("analytics.funnelSub")}</p>
              </header>
              <div className="analytics-chart">
                <HrAnalyticsBarChart data={data.funnel} ariaLabel={t("analytics.ariaFunnel")} />
              </div>
              <ul className="analytics-funnel-rates" aria-label={t("analytics.funnelStages")}>
                {data.funnelRates.map((r) => (
                  <li key={r.label}>
                    <span className="analytics-funnel-rate-value">
                      {formatPct(r.value * 100, 0)}
                    </span>
                    <span className="analytics-funnel-rate-label">{r.label}</span>
                  </li>
                ))}
              </ul>
            </article>

            <article className="analytics-card">
              <header className="analytics-card-head">
                <h2>{t("analytics.expTitle")}</h2>
                <p>{t("analytics.expSub")}</p>
              </header>
              <div className="analytics-donut-wrap">
                <ExperienceDonut data={data.experience} palette={palette} ariaLabel={t("analytics.ariaExp")} />
              </div>
              <ul className="analytics-legend" aria-label={t("analytics.expLegend")}>
                {data.experience.map((d, i) => (
                  <li key={d.label}>
                    <span
                      className="analytics-legend-dot"
                      style={{ background: palette[i % palette.length] }}
                      aria-hidden="true"
                    />
                    <span className="analytics-legend-label">{d.label}</span>
                    <span className="analytics-legend-value">{d.pct}%</span>
                  </li>
                ))}
              </ul>
            </article>

            <article className="analytics-card">
              <header className="analytics-card-head">
                <h2>{t("analytics.scoreTitle")}</h2>
                <p>{t("analytics.scoreSub")}</p>
              </header>
              <div className="analytics-chart">
                <HrAnalyticsHistogram data={data.scores} ariaLabel={t("analytics.ariaScore")} />
              </div>
            </article>

            <article className="analytics-card">
              <header className="analytics-card-head">
                <h2>{t("analytics.trendTitle")}</h2>
                <p>{t("analytics.trendSub")}</p>
              </header>
              <div className="analytics-chart">
                <HrAnalyticsLineChart trend={data.trend} ariaLabel={t("analytics.ariaTrend")} />
              </div>
              <ul className="analytics-legend analytics-legend--inline" aria-label={t("analytics.trendLegend")}>
                <li>
                  <span className="analytics-legend-dot" style={{ background: "var(--mts-primary)" }} aria-hidden="true" />
                  <span className="analytics-legend-label">{t("analytics.trendApplied")}</span>
                </li>
                <li>
                  <span className="analytics-legend-dot" style={{ background: "var(--mts-text-muted)" }} aria-hidden="true" />
                  <span className="analytics-legend-label">{t("analytics.trendScreened")}</span>
                </li>
                <li>
                  <span className="analytics-legend-dot" style={{ background: "var(--mts-text-strong)" }} aria-hidden="true" />
                  <span className="analytics-legend-label">{t("analytics.trendHires")}</span>
                </li>
              </ul>
            </article>

            <article className="analytics-card analytics-card--wide" style={{ gridColumn: "1 / -1" }}>
              <header className="analytics-card-head">
                <h2>{t("analytics.activityTitle")}</h2>
                <p>{t("analytics.activitySub")}</p>
              </header>
              <div className="analytics-activity-feed" style={{ marginTop: "16px" }}>
                {activities.length === 0 ? (
                  <p style={{ color: "var(--mts-text-muted)" }}>{t("analytics.activityEmpty")}</p>
                ) : (
                  <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "12px" }}>
                    {activities.map((act) => (
                      <li key={act.id} style={{ display: "flex", flexDirection: "column", gap: "4px", padding: "12px", background: "var(--mts-surface)", borderRadius: "6px", border: "1px solid var(--mts-border)" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ fontWeight: 600, fontSize: "14px", color: "var(--mts-text-strong)" }}>
                            {act.type === "status_changed" ? t("analytics.activityStatus") : act.type}
                          </span>
                          <span style={{ fontSize: "12px", color: "var(--mts-text-muted)" }}>
                            {new Date(act.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <div style={{ fontSize: "13px", color: "var(--mts-text)" }}>
                          <strong>{act.applicant.name}</strong> - <em>{act.job.title}</em>
                        </div>
                        {act.type === "status_changed" && act.payload?.newStatus && (
                          <div style={{ fontSize: "12px", color: "var(--mts-text-muted)", marginTop: "4px" }}>
                            Moved to: <strong>{act.payload.newStatus}</strong>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </article>
          </div>
        </>
      )}
    </section>
  );
}
