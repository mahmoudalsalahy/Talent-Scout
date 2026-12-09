import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FeedbackNotice, LoadingState } from "../../../components/Feedback";
import { apiFetch } from "../../../services/api";
import { fetchInterviewScoreReport, type InterviewAiScoreReport } from "../../../services/interviewAi.service";

type ScreeningSummary = {
  submission: {
    id: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    title?: string;
    location?: string;
    resumeOriginalName?: string;
    resumeUrl?: string | null;
    status?: string;
    createdAt?: string;
    jobPostId?: string;
    jobTitle?: string;
    jobDescription?: string;
    aiInterviewJobId?: number | null;
    aiCandidateId?: number | null;
  };
  run: {
    runId: string;
    itemId: string;
    status: string;
    progress: number;
    roleProfile?: string | null;
    jobTitle?: string;
    jobDescription?: string;
    weights?: Record<string, number>;
    createdAt?: string;
    startedAt?: string;
    finishedAt?: string;
  } | null;
  result: {
    semanticScore?: number;
    skillsScore?: number;
    experienceYears?: number;
    experienceScore?: number;
    finalScore?: number;
    skills?: unknown;
    aiStatus?: string;
    aiSummary?: any;
    itemCreatedAt?: string;
    originalFilename?: string;
  } | null;
};

function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M19 12H5M12 19l-7-7 7-7" />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8M8 17h6" />
    </svg>
  );
}

function ClipboardIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M9 5h6" />
      <path d="M9 12h6" />
      <path d="M9 16h4" />
      <rect x="5" y="3" width="14" height="18" rx="2" />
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

function PipelineIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 6h16M4 12h16M4 18h16" />
      <circle cx="7" cy="6" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="17" cy="18" r="1.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16 }}>
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16 }}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function formatDate(value: string | undefined, lng: string, fallback: string) {
  if (!value) return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString(lng === "ar" ? "ar-EG" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatScore(value: number | null | undefined, notScored: string) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return notScored;
  return `${Math.round(numeric)}%`;
}

function formatNumber(value: number | null | undefined, fallback: string) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return `${numeric}`;
}

function statusLabel(value: string | undefined, noRun: string) {
  if (!value) return noRun;
  return value
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default function ApplicantAnalysisPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { submissionId } = useParams();
  const [searchParams] = useSearchParams();
  const jobPostId = searchParams.get("jobPostId");
  const lng = i18n.language;

  const [data, setData] = useState<ScreeningSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [aiInterviewScores, setAiInterviewScores] = useState<InterviewAiScoreReport | null>(null);

  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [feedbackStep, setFeedbackStep] = useState<"preview" | "link">("preview");
  const [feedbackUrl, setFeedbackUrl] = useState("");
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState("");
  const [copied, setCopied] = useState(false);

  const notAvailable = t("analysis.notAvailable");
  const notScored = t("analysis.notScored");
  const noRun = t("analysis.noRun");

  const feedbackPreview = useMemo(() => {
    if (!data?.result) return null;
    const skills = data.result.skills as any;
    const aiSummary = data.result.aiSummary as any;
    const rating = aiSummary?.rating || "";
    const matchLevel =
      rating === "High" ? "Strong Match" :
      rating === "Medium" ? "Moderate Match" : "Needs Development";
    const matchColor =
      rating === "High" ? "#22c55e" :
      rating === "Medium" ? "#f59e0b" : "#3b82f6";
    const matchBg =
      rating === "High" ? "rgba(34,197,94,0.12)" :
      rating === "Medium" ? "rgba(245,158,11,0.12)" : "rgba(59,130,246,0.12)";
    const skillsFound: string[] = (skills?.found || []).map((s: any) => String(s)).filter(Boolean);
    const skillsMissing: string[] = (skills?.missing || []).map((s: any) => String(s)).filter(Boolean);

    const humanize = (s: string) =>
      s.replace(/^[-•*]\s*/, "").trim()
        .replace(/Strong semantic match to the JD \(cosine similarity ~[\d.]+\)\.?/i,
          "Your profile is an excellent match for what this role is looking for.")
        .replace(/Decent semantic alignment to the JD \(similarity ~[\d.]+\)\.?/i,
          "Your background aligns well with this role's requirements.")
        .replace(/Good skills match \(~\d+%\)\.?/i,
          "You bring a strong set of the skills this position requires.")
        .replace(/Moderate skills match \(~\d+%\)\.?/i,
          "You have a solid foundation of relevant skills for this role.")
        .replace(/Matched skills:\s*(.+?)\.?\s*$/i,
          (_: string, sk: string) => `Key skills that stood out: ${sk}.`)
        .replace(/Solid experience level \(~([\d.]+) years\)\.?/i,
          (_: string, y: string) => `You bring ${Math.round(parseFloat(y))}+ years of valuable professional experience.`)
        .replace(/Some relevant experience \(~([\d.]+) years\)\.?/i,
          (_: string, y: string) => `You're building solid experience with ${Math.round(parseFloat(y))}+ years in the field.`);

    const pros: string[] = (aiSummary?.pros || [])
      .map((s: any) => String(s)).filter(Boolean)
      .map(humanize)
      .filter((s: string) => s.length > 0 && !s.toLowerCase().includes("resume processed") && !s.toLowerCase().includes("candidate information captured"));

    const cons: string[] = (aiSummary?.cons || []).map((s: any) => String(s)).filter(Boolean);
    const suggestions = cons.map((c: string) => {
      let s = c.replace(/^[-•*]\s*/, "").trim();
      s = s.replace(
        /^Weak semantic alignment to the JD \(similarity ~[\d.]+\)\.?/i,
        "Try tailoring your resume more closely to the role — mirror the keywords and terminology used in the job description, and highlight projects or achievements that directly relate to what the role requires."
      );
      s = s.replace(
        /^Low skills match \(~\d+%\)\.?/i,
        "Focus on building the core technical skills this role requires. Online courses, personal projects, and certifications are great ways to demonstrate your capabilities."
      );
      s = s.replace(
        /^Missing\/unclear skills?:\s*(.+?)\.?\s*$/i,
        (_: string, sk: string) =>
          `Consider picking up ${sk} — free platforms like Coursera, freeCodeCamp, and YouTube tutorials are great places to start. Even a small side project using these skills can make a real difference.`
      );
      s = s.replace(
        /^Limited experience \(~[\d.]+ years?\)\.?/i,
        "Look for ways to build hands-on experience — internships, freelance work, open-source contributions, or personal projects all count. Focus on quality over quantity, and make sure each experience tells a story on your resume."
      );
      s = s.replace(/^Weak /i, "Consider strengthening your ")
           .replace(/^Low /i, "Look into improving your ")
           .replace(/^No major concerns.*$/i, "");
      return s;
    }).filter(Boolean);
    return { matchLevel, matchColor, matchBg, skillsFound, skillsMissing, pros, suggestions };
  }, [data]);

  const applicantName = useMemo(() => {
    const first = data?.submission?.firstName || "";
    const last = data?.submission?.lastName || "";
    const full = `${first} ${last}`.trim();
    return full || t("analysis.applicantFallback");
  }, [data, t]);

  const analysisBackUrl = `/hr/applicants${jobPostId ? `?jobPostId=${encodeURIComponent(jobPostId)}` : ""}`;
  const assessmentUrl = `/hr/applicants/${submissionId}/assessment${jobPostId ? `?jobPostId=${encodeURIComponent(jobPostId)}` : ""}`;
  const interviewUrl = `/hr/applicants/${submissionId}/interview${jobPostId ? `?jobPostId=${encodeURIComponent(jobPostId)}` : ""}`;
  const pipelineUrl = data?.submission?.jobPostId
    ? `/hr/jobs/${data.submission.jobPostId}/pipeline`
    : jobPostId
      ? `/hr/jobs/${jobPostId}/pipeline`
      : "/hr/pipeline";

  const aiSummaryText =
    data?.result?.aiSummary?.summary ||
    data?.result?.aiSummary?.error ||
    (data?.result?.aiStatus === "pending"
      ? t("analysis.summaryPending")
      : t("analysis.summaryUnavailable"));

  const skillList = useMemo(() => {
    const skills = data?.result?.skills;
    if (!skills) return [];
    if (Array.isArray(skills)) return skills.map((s) => String(s)).filter(Boolean);
    if (typeof skills === "object") {
      const maybeList = (skills as any).found || (skills as any).skills;
      if (Array.isArray(maybeList)) return maybeList.map((s) => String(s)).filter(Boolean);
    }
    return [];
  }, [data]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!submissionId) {
        setError(t("analysis.missingId"));
        setLoading(false);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const response = (await apiFetch(
          `/api/screening/submissions/${encodeURIComponent(submissionId)}/latest`
        )) as ScreeningSummary;
        if (active) setData(response);
      } catch (err: any) {
        if (active) setError(err?.message || t("analysis.loadFailed"));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [submissionId, t]);

  useEffect(() => {
    const aiJobId = data?.submission?.aiInterviewJobId;
    const aiCandidateId = data?.submission?.aiCandidateId;
    if (!aiJobId || !aiCandidateId) return;
    let active = true;
    fetchInterviewScoreReport({ user_id: aiCandidateId, job_id: aiJobId })
      .then((report) => { if (active) setAiInterviewScores(report); })
      .catch(() => { /* no scores yet */ });
    return () => { active = false; };
  }, [data?.submission?.aiInterviewJobId, data?.submission?.aiCandidateId]);

  const handleShareFeedback = () => {
    setFeedbackStep("preview");
    setFeedbackUrl("");
    setFeedbackError("");
    setFeedbackLoading(false);
    setCopied(false);
    setFeedbackModalOpen(true);
  };

  const handleGenerateLink = async () => {
    const itemId = data?.run?.itemId;
    if (!itemId) return;
    setFeedbackLoading(true);
    setFeedbackError("");
    try {
      const res = (await apiFetch("/api/feedback/generate", {
        method: "POST",
        body: JSON.stringify({ itemId }),
      })) as { url?: string; feedbackUrl?: string; link?: string };
      const url = res.url || res.feedbackUrl || res.link || "";
      if (!url) throw new Error(t("analysis.feedbackGenerateFailed"));
      const fullUrl = url.startsWith("http")
        ? url
        : `${window.location.origin}${url.startsWith("/") ? "" : "/"}${url}`;
      setFeedbackUrl(fullUrl);
      setFeedbackStep("link");
    } catch (err: any) {
      setFeedbackError(err?.message || t("analysis.feedbackGenerateFailed"));
    } finally {
      setFeedbackLoading(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(feedbackUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = feedbackUrl;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <section className="page rec-jobs applicant-workflow-page applicant-analysis-page applicant-analysis-page-v3">
      <header className="rec-jobs-hero applicant-workflow-hero">
        <div className="rec-jobs-hero-copy">
          <p className="rec-jobs-eyebrow">{t("analysis.eyebrow")}</p>
          <h1 className="rec-jobs-title">{applicantName}</h1>
          <p className="rec-jobs-subtitle">
            {data?.submission?.jobTitle || t("analysis.selectedRole")} -{" "}
            {data?.submission?.title || t("analysis.applicantProfile")}
          </p>
          {data?.submission?.status && (
            <span className={`pipeline-badge pipeline-badge--${(data.submission.status || "applied").toLowerCase()}`}>
              {statusLabel(data.submission.status, noRun)}
            </span>
          )}
        </div>
        <div className="rec-jobs-hero-actions applicant-workflow-actions">
          <button type="button" className="rec-jobs-btn rec-jobs-btn--ghost" onClick={() => navigate(analysisBackUrl)}>
            <BackIcon />
            <span>{t("analysis.backToApplicants")}</span>
          </button>
          {data?.submission?.resumeUrl && (
            <a className="rec-jobs-btn rec-jobs-btn--ghost" href={data.submission.resumeUrl} target="_blank" rel="noreferrer">
              <FileIcon />
              <span>{t("analysis.viewCV")}</span>
            </a>
          )}
          <button
            type="button"
            className="rec-jobs-btn rec-jobs-btn--ghost"
            onClick={() => navigate(assessmentUrl)}
            disabled={loading}
          >
            <ClipboardIcon />
            <span>{t("analysis.sendAssessment")}</span>
          </button>
          {data?.run?.itemId && (
            <button type="button" className="rec-jobs-btn rec-jobs-btn--ghost" onClick={handleShareFeedback}>
              <ShareIcon />
              <span>{t("analysis.shareFeedback")}</span>
            </button>
          )}
          <button type="button" className="rec-jobs-btn rec-jobs-btn--primary" onClick={() => navigate(interviewUrl)}>
            <CalendarIcon />
            <span>{t("analysis.scheduleInterview")}</span>
          </button>
        </div>
      </header>

      {loading && <LoadingState label={t("analysis.loading")} />}

      {error && !loading && (
        <FeedbackNotice tone="error" title={t("analysis.errorTitle")}>
          {error}
        </FeedbackNotice>
      )}

      {!loading && !error && (
        <>
          <div className="rec-jobs-kpi-grid applicant-workflow-kpis" aria-label={t("analysis.kpiScreeningScores")}>
            <article className="rec-jobs-kpi">
              <span className="rec-jobs-kpi-label">{t("analysis.kpiFinalScore")}</span>
              <strong className="rec-jobs-kpi-value">{formatScore(data?.result?.finalScore, notScored)}</strong>
              <span className="rec-jobs-kpi-sub">{t("analysis.kpiFinalSub")}</span>
            </article>
            <article className="rec-jobs-kpi">
              <span className="rec-jobs-kpi-label">{t("analysis.kpiSemantic")}</span>
              <strong className="rec-jobs-kpi-value">{formatScore(data?.result?.semanticScore, notScored)}</strong>
              <span className="rec-jobs-kpi-sub">{t("analysis.kpiSemanticSub")}</span>
            </article>
            <article className="rec-jobs-kpi">
              <span className="rec-jobs-kpi-label">{t("analysis.kpiSkills")}</span>
              <strong className="rec-jobs-kpi-value">{formatScore(data?.result?.skillsScore, notScored)}</strong>
              <span className="rec-jobs-kpi-sub">{t("analysis.kpiSkillsSub")}</span>
            </article>
            <article className="rec-jobs-kpi">
              <span className="rec-jobs-kpi-label">{t("analysis.kpiExperience")}</span>
              <strong className="rec-jobs-kpi-value">{formatScore(data?.result?.experienceScore, notScored)}</strong>
              <span className="rec-jobs-kpi-sub">
                {t("analysis.kpiExperienceSub", { n: formatNumber(data?.result?.experienceYears, notAvailable) })}
              </span>
            </article>
          </div>

          <div className="applicant-workflow-layout">
            <main className="applicant-workflow-main">
              <section className="applicant-workflow-card">
                <div className="applicant-workflow-card-head">
                  <span className="applicant-workflow-kicker">{t("analysis.summaryKicker")}</span>
                  <h2>{t("analysis.summaryTitle")}</h2>
                </div>
                <p className="applicant-workflow-summary">{aiSummaryText}</p>
              </section>

              <section className="applicant-workflow-card">
                <div className="applicant-workflow-card-head">
                  <span className="applicant-workflow-kicker">{t("analysis.skillsKicker")}</span>
                  <h2>{t("analysis.skillsTitle")}</h2>
                </div>
                {skillList.length > 0 ? (
                  <div className="applicant-workflow-tags">
                    {skillList.map((skill) => (
                      <span key={skill}>{skill}</span>
                    ))}
                  </div>
                ) : (
                  <div className="applicant-workflow-empty">{t("analysis.skillsEmpty")}</div>
                )}
              </section>

              {/* AI Video Interview scores — shown when the candidate completed the room */}
              {aiInterviewScores && (
                <section className="applicant-workflow-card">
                  <div className="applicant-workflow-card-head">
                    <span className="applicant-workflow-kicker">{t("analysis.interviewKicker")}</span>
                    <h2>{t("analysis.interviewTitle")}</h2>
                  </div>
                  <div className="rec-jobs-kpi-grid" style={{ marginBottom: "1rem" }}>
                    <article className="rec-jobs-kpi">
                      <span className="rec-jobs-kpi-label">{t("analysis.interviewOverall")}</span>
                      <strong className="rec-jobs-kpi-value">
                        {Math.round((aiInterviewScores.total_score ?? 0) * 100)}%
                      </strong>
                      <span className="rec-jobs-kpi-sub">{t("analysis.interviewOverallSub")}</span>
                    </article>
                    <article className="rec-jobs-kpi">
                      <span className="rec-jobs-kpi-label">{t("analysis.interviewEnglish")}</span>
                      <strong className="rec-jobs-kpi-value">
                        {Math.round((aiInterviewScores.total_english_score ?? 0) * 100)}%
                      </strong>
                      <span className="rec-jobs-kpi-sub">{t("analysis.interviewEnglishSub")}</span>
                    </article>
                  </div>
                  {(aiInterviewScores.trait1 || aiInterviewScores.trait2 || aiInterviewScores.trait3) && (
                    <div style={{ marginBottom: "0.75rem" }}>
                      <span style={{ fontSize: "0.8rem", opacity: 0.6 }}>{t("analysis.interviewTraitsLabel")}: </span>
                      <span>
                        {[aiInterviewScores.trait1, aiInterviewScores.trait2, aiInterviewScores.trait3]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                  )}
                  {aiInterviewScores.questions?.map((q, i) => (
                    <div key={i} style={{
                      padding: "0.75rem",
                      background: "rgba(255,255,255,0.03)",
                      borderRadius: "0.4rem",
                      marginBottom: "0.5rem",
                    }}>
                      <div style={{ fontWeight: 600, fontSize: "0.85rem", marginBottom: "0.3rem" }}>
                        Q{i + 1}: {q.question}
                      </div>
                      {q.summary && (
                        <div style={{ fontSize: "0.8rem", opacity: 0.75, marginBottom: "0.25rem" }}>
                          {q.summary}
                        </div>
                      )}
                      {q.justification && (
                        <div style={{ fontSize: "0.8rem", opacity: 0.75, marginBottom: "0.25rem" }}>
                          <strong>{t("analysis.interviewWhyRelevance")}</strong> {q.justification}
                        </div>
                      )}
                      <div style={{ display: "flex", gap: "0.75rem", fontSize: "0.78rem", opacity: 0.65 }}>
                        {q.relevance != null && (
                          <span>{t("analysis.interviewRelevance", { n: Math.round(q.relevance * 100) })}</span>
                        )}
                        {q.emotion && (
                          <span>{t("analysis.interviewEmotion", { emotion: q.emotion })}</span>
                        )}
                      </div>
                    </div>
                  ))}
                  {aiInterviewScores.result_quality && (
                    <div style={{ fontSize: "0.8rem", opacity: 0.6, marginTop: "0.5rem" }}>
                      {t("analysis.interviewQuality", { q: aiInterviewScores.result_quality })}
                    </div>
                  )}
                </section>
              )}
            </main>

            <aside className="applicant-workflow-side" aria-label={t("analysis.contactTitle")}>
              <section className="applicant-workflow-card">
                <div className="applicant-workflow-card-head">
                  <span className="applicant-workflow-kicker">{t("analysis.contactKicker")}</span>
                  <h2>{t("analysis.contactTitle")}</h2>
                </div>
                <dl className="applicant-workflow-detail-list">
                  <div>
                    <dt>{t("analysis.contactEmail")}</dt>
                    <dd>{data?.submission?.email || notAvailable}</dd>
                  </div>
                  <div>
                    <dt>{t("analysis.contactPhone")}</dt>
                    <dd>{data?.submission?.phone || notAvailable}</dd>
                  </div>
                  <div>
                    <dt>{t("analysis.contactLocation")}</dt>
                    <dd>{data?.submission?.location || notAvailable}</dd>
                  </div>
                  <div>
                    <dt>{t("analysis.contactSubmitted")}</dt>
                    <dd>{formatDate(data?.submission?.createdAt, lng, notAvailable)}</dd>
                  </div>
                </dl>
              </section>

              <section className="applicant-workflow-card">
                <div className="applicant-workflow-card-head">
                  <span className="applicant-workflow-kicker">{t("analysis.runKicker")}</span>
                  <h2>{statusLabel(data?.run?.status, noRun)}</h2>
                </div>
                <dl className="applicant-workflow-detail-list">
                  <div>
                    <dt>{t("analysis.runId")}</dt>
                    <dd>{data?.run?.runId || notAvailable}</dd>
                  </div>
                  <div>
                    <dt>{t("analysis.runStarted")}</dt>
                    <dd>{formatDate(data?.run?.startedAt, lng, notAvailable)}</dd>
                  </div>
                  <div>
                    <dt>{t("analysis.runFinished")}</dt>
                    <dd>{formatDate(data?.run?.finishedAt, lng, notAvailable)}</dd>
                  </div>
                  <div>
                    <dt>{t("analysis.runWeights")}</dt>
                    <dd>
                      {data?.run?.weights
                        ? `${Math.round((data.run.weights.semantic_weight || 0) * 100)} / ${Math.round(
                            (data.run.weights.skills_weight || 0) * 100
                          )} / ${Math.round((data.run.weights.experience_weight || 0) * 100)}`
                        : notAvailable}
                    </dd>
                  </div>
                </dl>
                <button
                  type="button"
                  className="rec-jobs-btn rec-jobs-btn--ghost applicant-workflow-full-btn"
                  onClick={() => navigate(pipelineUrl)}
                >
                  <PipelineIcon />
                  <span>{t("analysis.openPipeline")}</span>
                </button>
              </section>
            </aside>
          </div>
        </>
      )}

      {/* ── Share Feedback Modal ── */}
      {feedbackModalOpen && (
        <div
          className="applicant-workflow-modal-overlay"
          onClick={() => setFeedbackModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.55)",
            backdropFilter: "blur(4px)",
          }}
        >
          <div
            className="applicant-workflow-card"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 520,
              margin: "0 16px",
              padding: "28px 24px",
              borderRadius: 18,
              background: "rgba(15,23,42,0.92)",
              border: "1px solid rgba(148,163,184,0.28)",
              boxShadow: "0 24px 64px rgba(0,0,0,0.6)",
              maxHeight: "85vh",
              overflowY: "auto",
            }}
          >
            {/* Step 1: Preview */}
            {feedbackStep === "preview" && feedbackPreview && (
              <>
                <div className="applicant-workflow-card-head" style={{ marginBottom: 16 }}>
                  <span className="applicant-workflow-kicker">{t("analysis.feedbackPreviewKicker")}</span>
                  <h2>{t("analysis.feedbackPreviewTitle")}</h2>
                </div>

                <div style={{ marginBottom: 18 }}>
                  <span style={{
                    display: "inline-block",
                    padding: "6px 16px",
                    borderRadius: 20,
                    fontSize: 13,
                    fontWeight: 600,
                    color: feedbackPreview.matchColor,
                    background: feedbackPreview.matchBg,
                    border: `1px solid ${feedbackPreview.matchColor}33`,
                  }}>
                    {feedbackPreview.matchLevel}
                  </span>
                </div>

                {feedbackPreview.skillsFound.length > 0 && (
                  <div style={{ marginBottom: 16 }}>
                    <p style={{ color: "#9ca3af", fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
                      ✅ {t("analysis.feedbackSkillsFound")}
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {feedbackPreview.skillsFound.map((s) => (
                        <span key={s} style={{
                          padding: "4px 12px",
                          borderRadius: 14,
                          fontSize: 12,
                          fontWeight: 500,
                          background: "rgba(34,197,94,0.12)",
                          color: "#4ade80",
                          border: "1px solid rgba(34,197,94,0.2)",
                        }}>{s}</span>
                      ))}
                    </div>
                  </div>
                )}

                {feedbackPreview.pros.length > 0 && (
                  <div style={{ marginBottom: 16 }}>
                    <p style={{ color: "#9ca3af", fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
                      ⭐ {t("analysis.feedbackHighlights")}
                    </p>
                    <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
                      {feedbackPreview.pros.map((s, i) => (
                        <li key={i} style={{
                          display: "flex",
                          alignItems: "flex-start",
                          gap: 8,
                          padding: "6px 12px",
                          borderRadius: 8,
                          fontSize: 12.5,
                          lineHeight: 1.6,
                          color: "#d1d5db",
                          background: "rgba(34,197,94,0.06)",
                          border: "1px solid rgba(34,197,94,0.15)",
                        }}>
                          <span style={{ color: "#4ade80", flexShrink: 0 }}>✦</span>
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {feedbackPreview.skillsMissing.length > 0 && (
                  <div style={{ marginBottom: 16 }}>
                    <p style={{ color: "#9ca3af", fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
                      📈 {t("analysis.feedbackSkillsToDevelop")}
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {feedbackPreview.skillsMissing.map((s) => (
                        <span key={s} style={{
                          padding: "4px 12px",
                          borderRadius: 14,
                          fontSize: 12,
                          fontWeight: 500,
                          background: "rgba(148,163,184,0.1)",
                          color: "#94a3b8",
                          border: "1px solid rgba(148,163,184,0.18)",
                        }}>{s}</span>
                      ))}
                    </div>
                  </div>
                )}

                {feedbackPreview.suggestions.length > 0 && (
                  <div style={{ marginBottom: 16 }}>
                    <p style={{ color: "#9ca3af", fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
                      💡 {t("analysis.feedbackSuggestions")}
                    </p>
                    <ul style={{ margin: 0, paddingLeft: 18, color: "#cbd5e1", fontSize: 13, lineHeight: 1.7 }}>
                      {feedbackPreview.suggestions.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {feedbackError && (
                  <p style={{ color: "#f87171", fontSize: 13, marginBottom: 8 }}>{feedbackError}</p>
                )}

                <div style={{ marginTop: 20, display: "flex", justifyContent: "flex-end", gap: 10 }}>
                  <button
                    type="button"
                    className="rec-jobs-btn rec-jobs-btn--ghost rec-jobs-btn--sm"
                    onClick={() => setFeedbackModalOpen(false)}
                  >
                    <span>{t("analysis.feedbackCancel")}</span>
                  </button>
                  <button
                    type="button"
                    className="rec-jobs-btn rec-jobs-btn--primary rec-jobs-btn--sm"
                    onClick={handleGenerateLink}
                    disabled={feedbackLoading}
                    style={{ gap: 6 }}
                  >
                    <ShareIcon />
                    <span>{feedbackLoading ? t("analysis.feedbackGenerating") : t("analysis.feedbackGenerateLink")}</span>
                  </button>
                </div>
              </>
            )}

            {/* Step 2: Link */}
            {feedbackStep === "link" && (
              <>
                <div className="applicant-workflow-card-head" style={{ marginBottom: 16 }}>
                  <span className="applicant-workflow-kicker">{t("analysis.feedbackLinkKicker")}</span>
                  <h2>{t("analysis.feedbackLinkTitle")}</h2>
                </div>

                <p style={{ color: "#9ca3af", fontSize: 13, marginBottom: 12, lineHeight: 1.5 }}>
                  {t("analysis.feedbackLinkDesc")}
                </p>

                <div style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  background: "rgba(15,23,42,0.6)",
                  border: "1px solid rgba(148,163,184,0.22)",
                  borderRadius: 10,
                  padding: "10px 12px",
                }}>
                  <input
                    readOnly
                    value={feedbackUrl}
                    style={{
                      flex: 1,
                      background: "transparent",
                      border: "none",
                      outline: "none",
                      color: "#e5e7eb",
                      fontSize: 13,
                      fontFamily: "inherit",
                      direction: "ltr",
                    }}
                    onFocus={(e) => e.target.select()}
                  />
                  <button
                    type="button"
                    className="rec-jobs-btn rec-jobs-btn--primary rec-jobs-btn--sm"
                    onClick={handleCopy}
                    style={{ flexShrink: 0, gap: 5, minWidth: 80 }}
                  >
                    {copied ? <CheckIcon /> : <CopyIcon />}
                    <span>{copied ? t("analysis.feedbackCopied") : t("analysis.feedbackCopy")}</span>
                  </button>
                </div>

                <div style={{ marginTop: 18, display: "flex", justifyContent: "flex-end" }}>
                  <button
                    type="button"
                    className="rec-jobs-btn rec-jobs-btn--ghost rec-jobs-btn--sm"
                    onClick={() => setFeedbackModalOpen(false)}
                  >
                    <span>{t("analysis.feedbackClose")}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
