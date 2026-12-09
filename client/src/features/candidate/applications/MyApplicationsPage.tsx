import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { FeedbackNotice, LoadingState, TalentScoutLoader } from "../../../components/Feedback";
import { apiFetch } from "../../../services/api";

function FileIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8M8 17h6" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function formatSubmissionDate(value: string, lng: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(lng === "ar" ? "ar-EG" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function toStatusLabel(status: string | null | undefined) {
  if (!status) return "";
  return status
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function statusClass(status: string | null | undefined) {
  const normalized = String(status || "unknown").toLowerCase();
  if (["offer", "accepted", "hired"].includes(normalized)) return "my-applications-status--success";
  if (["rejected", "cancelled"].includes(normalized)) return "my-applications-status--danger";
  if (["assessment", "interview", "screened"].includes(normalized)) return "my-applications-status--active";
  return "my-applications-status--pending";
}

function formatDateTime(value: string | null | undefined, lng: string, fallback: string) {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleString(lng === "ar" ? "ar-EG" : "en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function MyApplicationsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [startingInterview, setStartingInterview] = useState<string | null>(null);
  const [interviewError, setInterviewError] = useState<{ id: string; message: string } | null>(null);

  const lng = i18n.language;

  const startConfiguredInterview = async (submissionId: string) => {
    setStartingInterview(submissionId);
    setInterviewError(null);
    try {
      const res = await apiFetch(`/api/applicants/mine/${submissionId}/ensure-ai-interview`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      const aiJobId = res?.aiInterviewJobId;
      if (!aiJobId) throw new Error("The interview isn't ready yet. Please try again shortly.");
      navigate(`/interview-room/${aiJobId}?submissionId=${submissionId}`);
    } catch (err: any) {
      setInterviewError({ id: submissionId, message: err?.message || t("myApps.interviewError") });
    } finally {
      setStartingInterview(null);
    }
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const data = await apiFetch("/api/applicants/mine?limit=100");
        if (active) setSubmissions(data.submissions || []);
      } catch (err: any) {
        if (active) setError(err.message || t("myApps.errorTitle"));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [t]);

  const stats = useMemo(() => {
    const activeCount = submissions.filter((s) =>
      ["applied", "screened", "assessment", "interview", "waitlist"].includes(
        String(s.status || "").toLowerCase()
      )
    ).length;
    const interviewCount = submissions.filter((s) =>
      String(s.status || "").toLowerCase() === "interview"
    ).length;
    const withCv = submissions.filter((s) => s.resumeUrl).length;
    return { total: submissions.length, active: activeCount, interviews: interviewCount, withCv };
  }, [submissions]);

  return (
    <section className="page rec-jobs my-applications-page my-applications-page-v2">
      <header className="rec-jobs-hero my-applications-hero">
        <div className="rec-jobs-hero-copy">
          <p className="rec-jobs-eyebrow">{t("myApps.pageTitle")}</p>
          <h1 className="rec-jobs-title">{t("myApps.pageSubtitle")}</h1>
          <p className="rec-jobs-subtitle">{t("myApps.pageDesc")}</p>
        </div>
        <div className="rec-jobs-hero-actions my-applications-actions">
          <Link className="rec-jobs-btn rec-jobs-btn--primary" to="/applicant/jobs">
            <SearchIcon />
            <span>{t("myApps.findJobs")}</span>
          </Link>
        </div>
      </header>

      <div className="rec-jobs-kpi-grid my-applications-kpis" aria-label={t("myApps.tableTitle")}>
        <article className="rec-jobs-kpi">
          <span className="rec-jobs-kpi-label">{t("myApps.statsTotal")}</span>
          <strong className="rec-jobs-kpi-value">{stats.total}</strong>
          <span className="rec-jobs-kpi-sub">{t("myApps.statsTotalSub")}</span>
        </article>
        <article className="rec-jobs-kpi">
          <span className="rec-jobs-kpi-label">{t("myApps.statsActive")}</span>
          <strong className="rec-jobs-kpi-value">{stats.active}</strong>
          <span className="rec-jobs-kpi-sub">{t("myApps.statsActiveSub")}</span>
        </article>
        <article className="rec-jobs-kpi">
          <span className="rec-jobs-kpi-label">{t("myApps.statsInterviews")}</span>
          <strong className="rec-jobs-kpi-value">{stats.interviews}</strong>
          <span className="rec-jobs-kpi-sub">{t("myApps.statsInterviewsSub")}</span>
        </article>
        <article className="rec-jobs-kpi">
          <span className="rec-jobs-kpi-label">{t("myApps.statsCV")}</span>
          <strong className="rec-jobs-kpi-value">{stats.withCv}</strong>
          <span className="rec-jobs-kpi-sub">{t("myApps.statsCVSub")}</span>
        </article>
      </div>

      {loading && <LoadingState label={t("myApps.loading")} />}

      {error && (
        <FeedbackNotice tone="error" title={t("myApps.errorTitle")}>
          {error}
        </FeedbackNotice>
      )}

      {!loading && !error && submissions.length === 0 && (
        <div className="rec-jobs-empty my-applications-empty">
          <span className="rec-jobs-empty-icon" aria-hidden="true">
            <FileIcon />
          </span>
          <h2 className="rec-jobs-empty-title">{t("myApps.emptyTitle")}</h2>
          <p className="rec-jobs-empty-text">{t("myApps.emptyDesc")}</p>
          <Link className="rec-jobs-btn rec-jobs-btn--primary" to="/applicant/jobs">
            <SearchIcon />
            <span>{t("myApps.discoverJobs")}</span>
          </Link>
        </div>
      )}

      {!loading && submissions.length > 0 && (
        <div className="my-applications-list" aria-label={t("myApps.tableTitle")}>
          {submissions.map((submission, index) => (
            <motion.article
              key={submission.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.025, duration: 0.18 }}
              className="my-applications-card"
            >
              <div className="my-applications-card-top">
                <div className="my-applications-card-title-group">
                  <h2 className="my-applications-job-title">
                    {submission.jobTitle || t("myApps.untitledJob")}
                  </h2>
                  <p className="my-applications-company-name">
                    {submission.companyName || t("myApps.companyNA")}
                  </p>
                </div>
                <span className={`my-applications-status ${statusClass(submission.status)}`}>
                  {toStatusLabel(submission.status) || t("myApps.unknownStatus")}
                </span>
              </div>

              <dl className="my-applications-meta">
                <div>
                  <dt>{t("myApps.submitted")}</dt>
                  <dd>{formatSubmissionDate(submission.createdAt, lng)}</dd>
                </div>
                <div>
                  <dt>{t("myApps.appId")}</dt>
                  <dd>{submission.id}</dd>
                </div>
                {submission.assessment?.dueAt && (
                  <div>
                    <dt>{t("myApps.assessmentDue")}</dt>
                    <dd>{formatDateTime(submission.assessment.dueAt, lng, t("myApps.pendingStatus"))}</dd>
                  </div>
                )}
                {submission.interview?.scheduledAt && (
                  <div>
                    <dt>{t("myApps.interview")}</dt>
                    <dd>{formatDateTime(submission.interview.scheduledAt, lng, t("myApps.pendingStatus"))}</dd>
                  </div>
                )}
              </dl>

              <div className="my-applications-actions">
                {String(submission.status || "").toLowerCase() === "assessment" && (
                  <FeedbackNotice tone="success" title={t("myApps.cvAccepted")}>
                    {t("myApps.cvPassedMsg")}
                  </FeedbackNotice>
                )}
                {(submission.assessment || submission.jobQuizAssessment || submission.jobAssessmentTask) && String(submission.status || "").toLowerCase() === "assessment" && (
                  submission.assessment?.externalLink ? (
                    <a href={submission.assessment.externalLink} target="_blank" rel="noreferrer" className="rec-jobs-btn rec-jobs-btn--primary">
                      <span>{t("myApps.openAssessment")}</span>
                    </a>
                  ) : (
                    <Link to={`/applicant/applications/${submission.id}/assessment`} className="rec-jobs-btn rec-jobs-btn--primary">
                      <span>{t("myApps.openAssessment")}</span>
                    </Link>
                  )
                )}
                {String(submission.status || "").toLowerCase() === "interview" && (
                  submission.interview?.meetingLink ? (
                    <a href={submission.interview.meetingLink} target="_blank" rel="noreferrer" className="rec-jobs-btn rec-jobs-btn--primary">
                      <span>{t("myApps.joinInterview")}</span>
                    </a>
                  ) : submission.aiInterviewJobId ? (
                    <Link to={`/interview-room/${submission.aiInterviewJobId}?submissionId=${submission.id}`} className="rec-jobs-btn rec-jobs-btn--primary">
                      <span>{t("myApps.openInterviewRoom")}</span>
                    </Link>
                  ) : Array.isArray(submission.jobInterviewQuestions) && submission.jobInterviewQuestions.length > 0 ? (
                    <button
                      type="button"
                      className="rec-jobs-btn rec-jobs-btn--primary"
                      onClick={() => startConfiguredInterview(submission.id)}
                      disabled={startingInterview === submission.id}
                    >
                      {startingInterview === submission.id ? (
                        <>
                          <TalentScoutLoader label={t("myApps.preparingInterview")} size="sm" inline />
                          <span>{t("myApps.preparingLabel")}</span>
                        </>
                      ) : (
                        <span>{t("myApps.startAIInterview")}</span>
                      )}
                    </button>
                  ) : submission.interview ? (
                    <span className="my-applications-no-cv">{t("myApps.interviewPending")}</span>
                  ) : (
                    <span className="my-applications-no-cv">{t("myApps.interviewPendingMsg")}</span>
                  )
                )}
                {interviewError?.id === submission.id && (
                  <FeedbackNotice tone="error" title={t("myApps.interviewError")}>
                    {interviewError.message}
                  </FeedbackNotice>
                )}
                {submission.screeningSummary &&
                  ["ok", "done"].includes(
                    String(submission.screeningSummary.aiStatus || "").toLowerCase()
                  ) && (
                    <Link to={`/applicant/applications/${submission.id}/feedback`} className="rec-jobs-btn rec-jobs-btn--ghost">
                      <span>{t("myApps.viewFeedback")}</span>
                    </Link>
                  )}
                {submission.resumeUrl ? (
                  <a href={submission.resumeUrl} target="_blank" rel="noreferrer" className="rec-jobs-btn rec-jobs-btn--ghost">
                    <FileIcon />
                    <span>{t("myApps.viewCV")}</span>
                  </a>
                ) : (
                  <span className="my-applications-no-cv">{t("myApps.cvUnavailable")}</span>
                )}
              </div>
            </motion.article>
          ))}
        </div>
      )}
    </section>
  );
}
