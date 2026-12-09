import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { SelectNative } from "@/components/ui/select-native";
import {
  FeedbackNotice,
  LoadingState,
  TalentScoutLoader,
} from "../../../components/Feedback";
import { useJobs } from "../../../context/JobsContext";
import { apiFetch } from "../../../services/api";
import KanbanBoard from "./KanbanBoard";

const BackIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M19 12H5M12 19l-7-7 7-7" />
  </svg>
);

const PipelineIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M3 6h18M3 12h18M3 18h18" />
    <circle cx="6" cy="6" r="2" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
    <circle cx="18" cy="18" r="2" fill="currentColor" stroke="none" />
  </svg>
);

const CheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const ChevronIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <polyline points="9 18 15 12 9 6" />
  </svg>
);

const UsersIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1" />
    <circle cx="9.5" cy="8" r="3.5" />
    <path d="M20 20v-1a3.5 3.5 0 0 0-2.5-3.36" />
    <path d="M16.5 4.8a3.5 3.5 0 0 1 0 6.4" />
  </svg>
);

const SparkIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 2 13.9 8.1 20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9L12 2Z" />
  </svg>
);

const ClipboardIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M9 5h6" />
    <path d="M9 12h6" />
    <path d="M9 16h4" />
    <rect x="5" y="3" width="14" height="18" rx="2" />
  </svg>
);

const SettingsIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="3" />
    <path d="M4 12h2M18 12h2M12 4v2M12 18v2M6.34 6.34l1.42 1.42M16.24 16.24l1.42 1.42M17.66 6.34l-1.42 1.42M7.76 16.24l-1.42 1.42" />
  </svg>
);

const AlertIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 9v4" />
    <path d="M12 17h.01" />
    <path d="M10.3 4.3 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z" />
  </svg>
);

const OverviewTabIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </svg>
);

const BoardTabIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="3" y="3" width="5" height="18" rx="1" />
    <rect x="10" y="3" width="5" height="13" rx="1" />
    <rect x="17" y="3" width="5" height="16" rx="1" />
  </svg>
);

type StageStatus = "complete" | "active" | "pending" | "skipped" | "needs-setup";

type StageAction = {
  label: string;
  to: string;
  variant?: "primary" | "secondary";
};

type Stage = {
  key: string;
  title: string;
  description: string;
  status: StageStatus;
  metric?: string;
  icon: React.ReactNode;
  primaryAction?: StageAction;
  secondaryAction?: StageAction;
};

type PipelineCounts = {
  total: number;
  screened: number;
  applied: number;
  assessment: number;
  interview: number;
  offer: number;
  rejected: number;
};

const stageRank: Record<StageStatus, number> = {
  "needs-setup": 0,
  active: 1,
  pending: 2,
  complete: 3,
  skipped: 4,
};

export type PipelineViewMode = "route" | "hub";

type Props = {
  jobId: string | undefined;
  onJobChange: (nextJobId: string) => void;
  mode: PipelineViewMode;
};

type PipelineTabView = "overview" | "board";

export default function PipelineView({ jobId, onJobChange, mode }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const { getJobById, jobs } = useJobs();
  const job = jobId ? getJobById(jobId) : null;
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [activeTab, setActiveTab] = useState<PipelineTabView>("overview");

  const statusLabel = useMemo<Record<StageStatus, string>>(
    () => ({
      complete: t("pipeline.statusReady"),
      active: t("pipeline.statusInProgress"),
      pending: t("pipeline.statusWaiting"),
      skipped: t("pipeline.statusOff"),
      "needs-setup": t("pipeline.statusActionNeeded"),
    }),
    [t]
  );

  const statusHelp = useMemo<Record<StageStatus, string>>(
    () => ({
      complete: t("pipeline.helpReady"),
      active: t("pipeline.helpInProgress"),
      pending: t("pipeline.helpWaiting"),
      skipped: t("pipeline.helpOff"),
      "needs-setup": t("pipeline.helpActionNeeded"),
    }),
    [t]
  );

  const pickerJobs = useMemo(() => {
    const arr = Array.isArray(jobs) ? [...jobs] : [];
    const rank = (s: string | undefined) => {
      switch ((s || "").toLowerCase()) {
        case "active": return 0;
        case "pending": return 1;
        case "draft": return 2;
        case "closed": return 3;
        default: return 4;
      }
    };
    arr.sort((a: any, b: any) => {
      const r = rank(a?.status) - rank(b?.status);
      if (r !== 0) return r;
      const ad = new Date(a?.createdAt || 0).getTime();
      const bd = new Date(b?.createdAt || 0).getTime();
      return bd - ad;
    });
    return arr;
  }, [jobs]);

  useEffect(() => {
    let alive = true;
    const fetchAll = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const limit = 100;
        let offset = 0;
        let all: any[] = [];
        while (true) {
          const data = await apiFetch(`/api/applicants?limit=${limit}&offset=${offset}`);
          const batch = Array.isArray(data?.submissions) ? data.submissions : [];
          all = all.concat(batch);
          if (batch.length < limit) break;
          offset += limit;
        }
        if (alive) setSubmissions(all);
      } catch (err: any) {
        console.error("Pipeline: failed to load submissions", err);
        if (alive) setLoadError(err?.message || t("pipeline.errorTitle"));
      } finally {
        if (alive) setLoading(false);
      }
    };
    fetchAll();
    return () => { alive = false; };
  }, [reloadKey, t]);

  const counts: PipelineCounts = useMemo(() => {
    const forJob = submissions.filter((s) => s?.jobPostId === jobId);
    const byStatus = (s: string) =>
      forJob.filter((x) => (x?.status || "").toLowerCase() === s.toLowerCase()).length;
    return {
      total: forJob.length,
      screened: forJob.filter((s) => s?.aiScreened).length,
      applied: byStatus("applied"),
      assessment: byStatus("assessment"),
      interview: byStatus("interview"),
      offer: byStatus("offer"),
      rejected: byStatus("rejected"),
    };
  }, [submissions, jobId]);

  const onPickJob = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value;
    if (next && next !== jobId) onJobChange(next);
  };

  if (!job) {
    return (
      <section className="page rec-jobs pipeline-page-v2">
        <div className="rec-jobs-empty pipeline-empty" role="status">
          <span className="rec-jobs-empty-icon" aria-hidden="true">
            <PipelineIcon />
          </span>
          <h1 className="rec-jobs-empty-title">
            {mode === "hub" ? t("pipeline.noRolesTitle") : t("pipeline.notFoundTitle")}
          </h1>
          <p className="rec-jobs-empty-text">
            {mode === "hub" ? t("pipeline.noRolesDesc") : t("pipeline.notFoundDesc")}
          </p>
          <button
            type="button"
            className="rec-jobs-btn rec-jobs-btn--primary"
            onClick={() => navigate(mode === "hub" ? "/hr/jobs/new" : "/hr/jobs")}
          >
            {mode === "hub" ? (
              <>
                <ClipboardIcon />
                <span>{t("pipeline.postNewJob")}</span>
              </>
            ) : (
              <>
                <BackIcon />
                <span>{t("pipeline.backToJobs")}</span>
              </>
            )}
          </button>
        </div>
      </section>
    );
  }

  const automatedAssessment = Boolean(job.automatedAssessment);
  const automatedInterview = Boolean(job.automatedInterview);
  const assessmentConfigured = Boolean(job.assessmentTask?.brief || job.quizAssessment?.prompt);
  const interviewConfigured =
    (Array.isArray(job.interviewQuestions) && job.interviewQuestions.length > 0) ||
    Boolean(job.interviewPrompt);
  const hasUnscreened = counts.total > 0 && counts.screened < counts.total;
  const noneScreenedYet = counts.total > 0 && counts.screened === 0;

  const stages: Stage[] = [
    {
      key: "apply",
      title: t("pipeline.stageApplyTitle"),
      description: counts.total > 0
        ? t("pipeline.stageApplyDescActive")
        : t("pipeline.stageApplyDescPending"),
      status: counts.total > 0 ? "active" : "pending",
      metric: t("pipeline.metricApplicants", { count: counts.total }),
      icon: <UsersIcon />,
      primaryAction: { label: t("pipeline.actionViewApplicants"), to: `/hr/applicants?jobPostId=${jobId}` },
      secondaryAction: { label: t("pipeline.actionViewRole"), to: `/hr/jobs/${jobId}`, variant: "secondary" },
    },
    {
      key: "screening",
      title: t("pipeline.stageScreenTitle"),
      description: noneScreenedYet
        ? t("pipeline.stageScreenDescNone")
        : hasUnscreened
          ? t("pipeline.stageScreenDescPartial")
          : t("pipeline.stageScreenDescDone"),
      status: counts.screened > 0
        ? hasUnscreened ? "active" : "complete"
        : counts.total > 0 ? "needs-setup" : "pending",
      metric: t("pipeline.metricScreened", { screened: counts.screened, total: counts.total }),
      icon: <SparkIcon />,
      primaryAction: counts.total > 0 && counts.screened === 0
        ? { label: t("pipeline.actionRunScreening"), to: `/hr/applicants?jobPostId=${jobId}` }
        : { label: t("pipeline.actionOpenAIResults"), to: `/hr/jobs/${jobId}/ai-results` },
      secondaryAction: counts.total > 0 && counts.screened > 0
        ? {
            label: hasUnscreened ? t("pipeline.actionRunScreening") : t("pipeline.actionReRunScreening"),
            to: `/hr/applicants?jobPostId=${jobId}`,
            variant: "secondary",
          }
        : undefined,
    },
    {
      key: "assessment",
      title: t("pipeline.stageAssessTitle"),
      description: automatedAssessment
        ? t("pipeline.stageAssessDescOn")
        : t("pipeline.stageAssessDescOff"),
      status: !automatedAssessment
        ? "skipped"
        : assessmentConfigured
          ? counts.assessment > 0 ? "active" : "complete"
          : "needs-setup",
      metric: automatedAssessment
        ? assessmentConfigured
          ? t("pipeline.metricTaskType", {
              type: prettyType(job.assessmentTask?.type, t),
              count: counts.assessment,
            })
          : t("pipeline.metricBriefNotSet")
        : t("pipeline.metricDisabled"),
      icon: <ClipboardIcon />,
      primaryAction: automatedAssessment
        ? {
            label: assessmentConfigured ? t("pipeline.actionEditQuiz") : t("pipeline.actionSetupQuiz"),
            to: `/hr/jobs/${jobId}/setup/quiz-assessment`,
          }
        : {
            label: t("pipeline.actionEditSetup"),
            to: `/hr/jobs/new?edit=${jobId}`,
            variant: "secondary",
          },
    },
    {
      key: "interview",
      title: t("pipeline.stageInterviewTitle"),
      description: automatedInterview
        ? t("pipeline.stageInterviewDescOn")
        : t("pipeline.stageInterviewDescOff"),
      status: !automatedInterview
        ? "skipped"
        : interviewConfigured
          ? counts.interview > 0 ? "active" : "complete"
          : "needs-setup",
      metric: automatedInterview
        ? interviewConfigured
          ? t("pipeline.metricQuestions", {
              count: (job.interviewQuestions || []).length,
              inStage: counts.interview,
            })
          : t("pipeline.metricQuestionsNotSet")
        : t("pipeline.metricDisabled"),
      icon: <SettingsIcon />,
      primaryAction: automatedInterview
        ? {
            label: interviewConfigured ? t("pipeline.actionEditInterview") : t("pipeline.actionSetupInterview"),
            to: `/hr/jobs/${jobId}/setup/video-interview`,
          }
        : {
            label: t("pipeline.actionEditSetup"),
            to: `/hr/jobs/new?edit=${jobId}`,
            variant: "secondary",
          },
    },
    {
      key: "decision",
      title: t("pipeline.stageDecisionTitle"),
      description: t("pipeline.stageDecisionDesc"),
      status: counts.offer > 0 ? "complete" : counts.total > 0 ? "active" : "pending",
      metric: t("pipeline.metricDecision", { offers: counts.offer, rejected: counts.rejected }),
      icon: <CheckIcon />,
      primaryAction: { label: t("pipeline.actionOpenApplicants"), to: `/hr/applicants?jobPostId=${jobId}` },
    },
  ];

  const activeStages = stages.filter((stage) => stage.status !== "skipped");
  const completedCount = activeStages.filter(
    (stage) => stage.status === "complete" || stage.status === "active"
  ).length;
  const completion = Math.round((completedCount / Math.max(activeStages.length, 1)) * 100);
  const configuredAutomations = [
    automatedAssessment && assessmentConfigured ? t("pipeline.stageAssessTitle") : null,
    automatedInterview && interviewConfigured ? t("pipeline.stageInterviewTitle") : null,
  ].filter(Boolean);
  const nextStage =
    stages
      .filter((stage) => stage.status !== "complete" && stage.status !== "skipped")
      .sort((a, b) => stageRank[a.status] - stageRank[b.status])[0] || stages[0];
  const nextAction = getNextAction(jobId, counts, automatedAssessment, assessmentConfigured, automatedInterview, interviewConfigured, t);
  const screeningCoverage = counts.total > 0 ? Math.round((counts.screened / counts.total) * 100) : 0;

  return (
    <section className="page rec-jobs pipeline-page-v2">
      <header className="rec-jobs-hero pipeline-hero">
        <div className="rec-jobs-hero-copy">
          <p className="rec-jobs-eyebrow">{t("pipeline.eyebrow")}</p>
          <h1 className="rec-jobs-title">{mode === "hub" ? t("pipeline.titleHub") : job.title}</h1>
          <p className="rec-jobs-subtitle">
            {t("pipeline.subtitleTrack", { title: job.title || "" })}
          </p>
        </div>
        <div className="rec-jobs-hero-actions pipeline-hero-actions">
          {mode === "route" && (
            <button
              type="button"
              className="rec-jobs-btn rec-jobs-btn--ghost"
              onClick={() => navigate(`/hr/jobs/${jobId}`)}
            >
              <BackIcon />
              <span>{t("pipeline.backToJob")}</span>
            </button>
          )}
          <button
            type="button"
            className="rec-jobs-btn rec-jobs-btn--ghost"
            onClick={() => navigate(`/hr/jobs/new?edit=${jobId}`)}
          >
            <SettingsIcon />
            <span>{t("pipeline.editSetup")}</span>
          </button>
          <button
            type="button"
            className="rec-jobs-btn rec-jobs-btn--primary"
            onClick={() => navigate(nextAction.to)}
          >
            {nextAction.icon}
            <span>{nextAction.label}</span>
          </button>
        </div>
      </header>

      <div className="rec-jobs-kpi-grid pipeline-kpi-grid" aria-label={t("pipeline.pipelineControls")}>
        <article className="rec-jobs-kpi pipeline-kpi">
          <span className="rec-jobs-kpi-label">{t("pipeline.kpiApplicants")}</span>
          <strong className="rec-jobs-kpi-value">{loading ? "-" : counts.total}</strong>
          <span className="rec-jobs-kpi-sub">{t("pipeline.kpiTotalSubs")}</span>
        </article>
        <article className="rec-jobs-kpi pipeline-kpi">
          <span className="rec-jobs-kpi-label">{t("pipeline.kpiAICoverage")}</span>
          <strong className="rec-jobs-kpi-value">{loading ? "-" : `${screeningCoverage}%`}</strong>
          <span className="rec-jobs-kpi-sub">
            {loading ? t("pipeline.kpiLoading") : t("pipeline.kpiScreened", { n: counts.screened })}
          </span>
        </article>
        <article className="rec-jobs-kpi pipeline-kpi">
          <span className="rec-jobs-kpi-label">{t("pipeline.kpiAutomations")}</span>
          <strong className="rec-jobs-kpi-value pipeline-kpi-value--text">
            {configuredAutomations.length ? configuredAutomations.join(", ") : t("pipeline.kpiManual")}
          </strong>
          <span className="rec-jobs-kpi-sub">{t("pipeline.kpiConfiguredStages")}</span>
        </article>
        <article className="rec-jobs-kpi pipeline-kpi">
          <span className="rec-jobs-kpi-label">{t("pipeline.kpiReady")}</span>
          <strong className="rec-jobs-kpi-value">{completion}%</strong>
          <span className="rec-jobs-kpi-sub">
            {t("pipeline.kpiStagesReady", { done: completedCount, total: activeStages.length })}
          </span>
        </article>
      </div>

      <div className="rec-jobs-toolbar pipeline-toolbar" role="region" aria-label={t("pipeline.pipelineControls")}>
        <label className="pipeline-job-picker" htmlFor="pipeline-job-picker">
          <span>{t("pipeline.viewFor")}</span>
          <SelectNative id="pipeline-job-picker" value={jobId || ""} onChange={onPickJob}>
            {pickerJobs.length === 0 && <option value="">{t("pipeline.noJobsAvailable")}</option>}
            {pickerJobs.map((j: any) => (
              <option key={j.id} value={j.id}>
                {j.title}
                {j.status ? ` - ${j.status}` : ""}
              </option>
            ))}
          </SelectNative>
        </label>
        <div className="pipeline-toolbar-meta" aria-label={t("pipeline.selectedRoleDetails")}>
          <span>{job.company || t("pipeline.yourCompany")}</span>
          {job.level && <span>{job.level}</span>}
          {job.type && <span>{job.type}</span>}
          {job.status && <span>{capitalize(job.status)}</span>}
        </div>
      </div>

      {loadError && (
        <FeedbackNotice
          tone="error"
          title={t("pipeline.errorTitle")}
          action={
            <button
              type="button"
              className="rec-jobs-btn rec-jobs-btn--primary"
              onClick={() => setReloadKey((key) => key + 1)}
              disabled={loading}
            >
              {loading ? (
                <>
                  <TalentScoutLoader label={t("pipeline.retrying")} size="sm" inline />
                  <span>{t("pipeline.retrying")}</span>
                </>
              ) : (
                <span>{t("pipeline.retry")}</span>
              )}
            </button>
          }
        >
          {loadError}
        </FeedbackNotice>
      )}

      {/* ── View tab switcher ── */}
      <div className="pipeline-tab-bar" role="tablist" aria-label={t("pipeline.tabLabel")}>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "overview"}
          className={`pipeline-tab${activeTab === "overview" ? " pipeline-tab--active" : ""}`}
          onClick={() => setActiveTab("overview")}
        >
          <OverviewTabIcon />
          <span>{t("pipeline.tabOverview")}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "board"}
          className={`pipeline-tab${activeTab === "board" ? " pipeline-tab--active" : ""}`}
          onClick={() => setActiveTab("board")}
        >
          <BoardTabIcon />
          <span>{t("pipeline.tabBoard")}</span>
        </button>
      </div>

      {/* ── Overview tab — original stage-progress layout ── */}
      {activeTab === "overview" && (
        <div className="pipeline-layout">
          <main className="pipeline-main">
            <section className="pipeline-next-card" aria-labelledby="pipeline-next-title">
              <div className="pipeline-next-icon" aria-hidden="true">
                {nextAction.icon}
              </div>
              <div className="pipeline-next-copy">
                <span className="pipeline-card-kicker">{t("pipeline.nextKicker")}</span>
                <h2 id="pipeline-next-title">{nextAction.label}</h2>
                <p>{nextAction.description}</p>
              </div>
              <button
                type="button"
                className="rec-jobs-btn rec-jobs-btn--primary pipeline-next-button"
                onClick={() => navigate(nextAction.to)}
              >
                <span>{nextAction.label}</span>
                <ChevronIcon />
              </button>
            </section>

            {loading && submissions.length === 0 ? (
              <LoadingState label={t("pipeline.loading")} />
            ) : (
              <ol className="pipeline-stage-list" aria-label={t("pipeline.hiringStages")}>
                {stages.map((stage, index) => (
                  <motion.li
                    key={stage.key}
                    className={`pipeline-stage pipeline-stage--${stage.status}`}
                    initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                    animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                    transition={
                      reduceMotion
                        ? { duration: 0 }
                        : { delay: index * 0.035, duration: 0.2, ease: "easeOut" }
                    }
                  >
                    <div className="pipeline-stage-index" aria-hidden="true">
                      {stage.status === "complete" || stage.status === "active" ? (
                        <CheckIcon />
                      ) : (
                        <span>{index + 1}</span>
                      )}
                    </div>
                    <article className="pipeline-stage-card">
                      <div className="pipeline-stage-head">
                        <div className="pipeline-stage-title-group">
                          <span className="pipeline-stage-icon" aria-hidden="true">
                            {stage.icon}
                          </span>
                          <div>
                            <h2 className="pipeline-stage-title">{stage.title}</h2>
                            <p className="pipeline-stage-status-help">{statusHelp[stage.status]}</p>
                          </div>
                        </div>
                        <span className={`rec-jobs-pill pipeline-status pipeline-status--${stage.status}`}>
                          {statusLabel[stage.status]}
                        </span>
                      </div>
                      <p className="pipeline-stage-desc">{stage.description}</p>
                      {stage.metric && <p className="pipeline-stage-metric">{stage.metric}</p>}
                      {(stage.primaryAction || stage.secondaryAction) && (
                        <div className="pipeline-stage-actions">
                          {stage.primaryAction && (
                            <button
                              type="button"
                              className={`rec-jobs-btn ${
                                stage.primaryAction.variant === "secondary"
                                  ? "rec-jobs-btn--ghost"
                                  : "rec-jobs-btn--primary"
                              }`}
                              onClick={() => navigate(stage.primaryAction!.to)}
                            >
                              <span>{stage.primaryAction.label}</span>
                              <ChevronIcon />
                            </button>
                          )}
                          {stage.secondaryAction && (
                            <button
                              type="button"
                              className="rec-jobs-btn rec-jobs-btn--ghost"
                              onClick={() => navigate(stage.secondaryAction!.to)}
                            >
                              <span>{stage.secondaryAction.label}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </article>
                  </motion.li>
                ))}
              </ol>
            )}
          </main>

          <aside className="pipeline-side-panel" aria-label={t("pipeline.sidebarLabel")}>
            <div className="pipeline-progress-card">
              <span className="pipeline-card-kicker">{t("pipeline.readinessKicker")}</span>
              <div
                className="pipeline-progress-ring"
                role="progressbar"
                aria-label={`${t("pipeline.readinessKicker")} ${completion}%`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={completion}
                style={{ "--pipeline-progress": `${completion}%` } as React.CSSProperties}
              >
                <strong>{completion}%</strong>
                <span>{t("pipeline.readySuffix")}</span>
              </div>
              <p>
                {nextStage.status === "needs-setup"
                  ? t("pipeline.needsSetupDesc", { title: nextStage.title })
                  : nextAction.description}
              </p>
            </div>

            <div className="pipeline-checklist-card">
              <span className="pipeline-card-kicker">{t("pipeline.checksKicker")}</span>
              <ul>
                <li className={counts.total > 0 ? "is-ok" : "is-warning"}>
                  <span aria-hidden="true">{counts.total > 0 ? <CheckIcon /> : <AlertIcon />}</span>
                  <p>
                    <strong>{t("pipeline.checkFlowTitle")}</strong>
                    <small>
                      {counts.total > 0
                        ? t("pipeline.checkFlowOk", { n: counts.total })
                        : t("pipeline.checkFlowEmpty")}
                    </small>
                  </p>
                </li>
                <li className={!hasUnscreened && counts.total > 0 ? "is-ok" : "is-warning"}>
                  <span aria-hidden="true">{!hasUnscreened && counts.total > 0 ? <CheckIcon /> : <AlertIcon />}</span>
                  <p>
                    <strong>{t("pipeline.checkCoverageTitle")}</strong>
                    <small>
                      {counts.total === 0
                        ? t("pipeline.checkCoverageNone")
                        : hasUnscreened
                          ? t("pipeline.checkCoverageNeed", { count: counts.total - counts.screened })
                          : t("pipeline.checkCoverageAllDone")}
                    </small>
                  </p>
                </li>
                <li className={nextStage.status !== "needs-setup" ? "is-ok" : "is-warning"}>
                  <span aria-hidden="true">{nextStage.status !== "needs-setup" ? <CheckIcon /> : <AlertIcon />}</span>
                  <p>
                    <strong>{t("pipeline.checkReadinessTitle")}</strong>
                    <small>
                      {nextStage.status !== "needs-setup"
                        ? t("pipeline.checkReadinessOk")
                        : t("pipeline.checkReadinessBlocked", { stage: nextStage.title })}
                    </small>
                  </p>
                </li>
              </ul>
            </div>
          </aside>
        </div>
      )}

      {/* ── Board tab — kanban drag-and-drop view ── */}
      {activeTab === "board" && <KanbanBoard jobId={jobId} />}
    </section>
  );
}

function getNextAction(
  jobId: string | undefined,
  counts: PipelineCounts,
  automatedAssessment: boolean,
  assessmentConfigured: boolean,
  automatedInterview: boolean,
  interviewConfigured: boolean,
  t: (key: string, opts?: Record<string, unknown>) => string
) {
  if (!jobId) {
    return {
      label: t("pipeline.nextBackToJobs"),
      to: "/hr/jobs",
      description: t("pipeline.nextBackToJobsDesc"),
      icon: <BackIcon />,
    };
  }

  if (counts.total === 0) {
    return {
      label: t("pipeline.nextReviewRole"),
      to: `/hr/jobs/${jobId}`,
      description: t("pipeline.nextReviewRoleDesc"),
      icon: <UsersIcon />,
    };
  }

  if (counts.screened < counts.total) {
    return {
      label: t("pipeline.nextRunAI"),
      to: `/hr/applicants?jobPostId=${jobId}`,
      description: t("pipeline.nextRunAIDesc"),
      icon: <SparkIcon />,
    };
  }

  if (automatedAssessment && !assessmentConfigured) {
    return {
      label: t("pipeline.nextSetupTask"),
      to: `/hr/jobs/${jobId}/setup/assessment`,
      description: t("pipeline.nextSetupTaskDesc"),
      icon: <ClipboardIcon />,
    };
  }

  if (automatedInterview && !interviewConfigured) {
    return {
      label: t("pipeline.nextSetupInterview"),
      to: `/hr/jobs/${jobId}/setup/interview`,
      description: t("pipeline.nextSetupInterviewDesc"),
      icon: <SettingsIcon />,
    };
  }

  return {
    label: t("pipeline.nextOpenApplicants"),
    to: `/hr/applicants?jobPostId=${jobId}`,
    description: t("pipeline.nextOpenApplicantsDesc"),
    icon: <CheckIcon />,
  };
}

function prettyType(type: string | undefined, t: (key: string) => string): string {
  if (!type) return t("pipeline.typeNotSelected");
  if (type === "knowledge") return t("pipeline.typeKnowledge");
  if (type === "technical") return t("pipeline.typeTechnical");
  if (type === "use_case") return t("pipeline.typeUseCase");
  return capitalize(type.replace(/_/g, " "));
}

function capitalize(value?: string): string {
  if (!value) return "";
  return value.charAt(0).toUpperCase() + value.slice(1);
}
