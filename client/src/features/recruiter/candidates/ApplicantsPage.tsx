import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ApplicationSource, ApplicationStatus } from "@talentscout/shared";
import { SelectNative } from "@/components/ui/select-native";
import { FeedbackNotice, LoadingState } from "../../../components/Feedback";
import AnimatedNotification, { useNotification } from "../../../components/AnimatedNotification";
import { apiFetch } from "../../../services/api";
import { updateSubmissionStatus } from "../../../services/pipeline.service";
import { useJobs } from "../../../context/JobsContext";

type ScreeningSummary = {
  runId?: string | null;
  aiStatus?: string | null;
  finalScore?: number | string | null;
  recommendation?: string | null;
};

type ApplicantSubmission = {
  id: string;
  firstName?: string;
  lastName?: string;
  title?: string;
  email?: string;
  phone?: string;
  githubUrl?: string;
  linkedinUrl?: string;
  portfolioUrl?: string;
  location?: string;
  status?: string;
  pipelineStatus?: string;
  createdAt?: string;
  jobPostId?: string;
  jobTitle?: string;
  resumeOriginalName?: string;
  resumeStoragePath?: string;
  resumeUrl?: string;
  applicationSource?: string;
  sourceLabel?: string;
  aiScreened?: boolean;
  screeningSummary?: ScreeningSummary | null;
};

type ApplicantScreeningResponse = {
  submissions?: ApplicantSubmission[];
  limit?: number;
  offset?: number;
  total?: number;
};

type SortKey = "createdAt" | "applicant" | "jobTitle" | "source" | "status" | "screening";

type SortState = {
  key: SortKey;
  direction: "asc" | "desc";
};

const PAGE_LIMIT = 100;
const MAX_PAGES = 20;

const PIPELINE_STAGES = Object.values(ApplicationStatus);

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function SparkIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2 13.9 8.1 20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9L12 2Z" />
    </svg>
  );
}

function PipelineIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 6h16M4 12h16M4 18h16" />
      <circle cx="7" cy="6" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="17" cy="18" r="1.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

function DocumentIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8M8 17h6" />
    </svg>
  );
}

function pipelineBadgeClass(status?: string): string {
  switch (status) {
    case ApplicationStatus.Assessment: return "pipeline-badge--assessment";
    case ApplicationStatus.Interview: return "pipeline-badge--interview";
    case ApplicationStatus.Offer: return "pipeline-badge--offer";
    case ApplicationStatus.Rejected: return "pipeline-badge--rejected";
    case ApplicationStatus.Screened: return "pipeline-badge--screened";
    case ApplicationStatus.Waitlist: return "pipeline-badge--waitlist";
    default: return "pipeline-badge--applied";
  }
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "message" in error && typeof (error as any).message === "string") {
    return (error as any).message;
  }
  return fallback;
}

function getPipelineStatus(submission: ApplicantSubmission) {
  return submission.pipelineStatus || submission.status || ApplicationStatus.Applied;
}

function getApplicationSource(submission: ApplicantSubmission) {
  if (
    submission.applicationSource === ApplicationSource.Guest ||
    submission.applicationSource === ApplicationSource.ApplicantUser ||
    submission.applicationSource === ApplicationSource.RecruiterUpload
  ) {
    return submission.applicationSource;
  }
  return ApplicationSource.Guest;
}

function getScreeningState(submission: ApplicantSubmission) {
  return submission.aiScreened ? "screened" : "unscreened";
}

function formatDate(value: string | undefined, lng: string, fallback: string) {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleString(lng === "ar" ? "ar-EG" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function toDateInputTime(value: string) {
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
}

function formatScore(score: number | string | null | undefined) {
  if (score === null || score === undefined || score === "") return null;
  const numeric = Number(score);
  if (!Number.isFinite(numeric)) return null;
  return `${Math.round(numeric)}%`;
}

function getAriaSort(sort: SortState, key: SortKey): "ascending" | "descending" | undefined {
  if (sort.key !== key) return undefined;
  return sort.direction === "asc" ? "ascending" : "descending";
}

function getSortValue(submission: ApplicantSubmission, key: SortKey, talentPool: string) {
  switch (key) {
    case "createdAt":
      return submission.createdAt ? new Date(submission.createdAt).getTime() || 0 : 0;
    case "applicant":
      return (submission.firstName || submission.lastName
        ? `${submission.firstName || ""} ${submission.lastName || ""}`.trim()
        : ""
      ).toLowerCase();
    case "jobTitle":
      return (submission.jobTitle || talentPool).toLowerCase();
    case "source":
      return (submission.sourceLabel || getApplicationSource(submission)).toLowerCase();
    case "status":
      return getPipelineStatus(submission).toLowerCase();
    case "screening":
      return submission.aiScreened ? 1 : 0;
    default:
      return "";
  }
}

export default function ApplicantsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const jobFilter = searchParams.get("jobPostId") || searchParams.get("job");
  const { notification, notify, hideNotification } = useNotification();
  const { getJobById } = useJobs();

  const lng = i18n.language;

  const PIPELINE_STAGE_LABELS = useMemo<Record<string, string>>(() => ({
    [ApplicationStatus.Applied]: t("applicants.stageApplied"),
    [ApplicationStatus.Screened]: t("applicants.stageScreened"),
    [ApplicationStatus.Assessment]: t("applicants.stageAssessment"),
    [ApplicationStatus.Interview]: t("applicants.stageInterview"),
    [ApplicationStatus.Offer]: t("applicants.stageOffer"),
    [ApplicationStatus.Waitlist]: t("applicants.stageWaitlist"),
    [ApplicationStatus.Rejected]: t("applicants.stageRejected"),
  }), [t]);

  const SOURCE_LABELS = useMemo<Record<string, string>>(() => ({
    [ApplicationSource.Guest]: t("applicants.sourceGuest"),
    [ApplicationSource.ApplicantUser]: t("applicants.sourceAccount"),
    [ApplicationSource.RecruiterUpload]: t("applicants.sourceUpload"),
  }), [t]);

  const getApplicantName = (submission: ApplicantSubmission) => {
    const name = `${submission.firstName || ""} ${submission.lastName || ""}`.trim();
    return name || t("applicants.unnamedApplicant");
  };

  const getSourceLabel = (submission: ApplicantSubmission) =>
    submission.sourceLabel || SOURCE_LABELS[getApplicationSource(submission)] || "";

  const [submissions, setSubmissions] = useState<ApplicantSubmission[]>([]);
  const [jobTitle, setJobTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedSubmissionIds, setSelectedSubmissionIds] = useState<string[]>([]);
  const [screenAllLimit, setScreenAllLimit] = useState("");
  const [screeningRunning, setScreeningRunning] = useState(false);
  const screeningPollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [jobTableFilter, setJobTableFilter] = useState(jobFilter || "all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [screeningFilter, setScreeningFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState<SortState>({ key: "createdAt", direction: "desc" });

  const isSubmissionScreenable = useCallback(
    (submission: ApplicantSubmission) => Boolean(submission.resumeStoragePath || submission.resumeUrl),
    []
  );

  useEffect(() => { setJobTableFilter(jobFilter || "all"); }, [jobFilter]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        let offset = 0;
        const loadedSubmissions: ApplicantSubmission[] = [];
        for (let page = 0; page < MAX_PAGES; page += 1) {
          const params = new URLSearchParams({ limit: String(PAGE_LIMIT), offset: String(offset) });
          if (jobFilter) params.set("jobPostId", jobFilter);
          const data = (await apiFetch(`/api/applicants?${params.toString()}`)) as ApplicantScreeningResponse;
          const batch = Array.isArray(data.submissions) ? data.submissions : [];
          loadedSubmissions.push(...batch);
          if (batch.length < PAGE_LIMIT) break;
          offset += PAGE_LIMIT;
        }
        if (!active) return;
        setSubmissions(loadedSubmissions);
        const firstJobTitle = loadedSubmissions.find((s) => s.jobTitle)?.jobTitle || "";
        setJobTitle(firstJobTitle);
        setSelectedSubmissionIds((prev) =>
          prev.filter((id) =>
            loadedSubmissions.some((s) => s.id === id && isSubmissionScreenable(s))
          )
        );
      } catch (err) {
        if (active) setError(getErrorMessage(err, t("applicants.loading")));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [jobFilter, isSubmissionScreenable, t]);

  const jobOptions = useMemo(() => {
    const seen = new Map<string, string>();
    submissions.forEach((s) => {
      if (s.jobPostId) seen.set(s.jobPostId, s.jobTitle || t("applicants.untitledJob"));
    });
    return Array.from(seen.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [submissions, t]);

  const filteredSubmissions = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const fromTime = dateFrom ? toDateInputTime(dateFrom) : null;
    const toTime = dateTo ? toDateInputTime(dateTo) : null;
    const endOfToDay = toTime === null ? null : toTime + 24 * 60 * 60 * 1000 - 1;

    return submissions.filter((s) => {
      const source = getApplicationSource(s);
      const status = getPipelineStatus(s);
      const screeningState = getScreeningState(s);
      const createdTime = s.createdAt ? new Date(s.createdAt).getTime() : null;

      if (jobTableFilter !== "all" && s.jobPostId !== jobTableFilter) return false;
      if (sourceFilter !== "all" && source !== sourceFilter) return false;
      if (statusFilter !== "all" && status !== statusFilter) return false;
      if (screeningFilter !== "all" && screeningState !== screeningFilter) return false;
      if (fromTime !== null && (createdTime === null || createdTime < fromTime)) return false;
      if (endOfToDay !== null && (createdTime === null || createdTime > endOfToDay)) return false;

      if (!query) return true;
      const haystack = [
        getApplicantName(s),
        s.email,
        s.phone,
        s.title,
        s.jobTitle,
        getSourceLabel(s),
        status,
      ].filter(Boolean).join(" ").toLowerCase();
      return haystack.includes(query);
    });
  }, [submissions, searchTerm, jobTableFilter, sourceFilter, statusFilter, screeningFilter, dateFrom, dateTo]);

  const talentPoolLabel = t("applicants.pageSubtitleSingle");

  const sortedSubmissions = useMemo(() => {
    return [...filteredSubmissions].sort((a, b) => {
      const first = getSortValue(a, sort.key, talentPoolLabel);
      const second = getSortValue(b, sort.key, talentPoolLabel);
      const direction = sort.direction === "asc" ? 1 : -1;
      if (typeof first === "number" && typeof second === "number") return (first - second) * direction;
      return String(first).localeCompare(String(second)) * direction;
    });
  }, [filteredSubmissions, sort, talentPoolLabel]);

  const visibleScreenableSubmissionIds = useMemo(
    () => sortedSubmissions.filter((s) => isSubmissionScreenable(s)).map((s) => s.id),
    [sortedSubmissions, isSubmissionScreenable]
  );

  const activeBulkJobId = jobFilter || (jobTableFilter !== "all" ? jobTableFilter : null);
  const canBulkScreen = Boolean(activeBulkJobId);
  const allSelected =
    visibleScreenableSubmissionIds.length > 0 &&
    visibleScreenableSubmissionIds.every((id) => selectedSubmissionIds.includes(id));
  const visibleSelectedCount = selectedSubmissionIds.filter((id) =>
    visibleScreenableSubmissionIds.includes(id)
  ).length;

  const stats = useMemo(() => {
    const now = Date.now();
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    const newApplicants = submissions.filter((s) => {
      const ms = s.createdAt ? new Date(s.createdAt).getTime() : NaN;
      return Number.isFinite(ms) && now - ms <= weekMs;
    }).length;
    const unscreened = submissions.filter((s) => !s.aiScreened).length;
    const screened = submissions.filter((s) => s.aiScreened).length;
    return { total: submissions.length, newApplicants, unscreened, screened };
  }, [submissions]);

  const toggleSort = (key: SortKey) => {
    setSort((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === "asc" ? "desc" : "asc" }
        : { key, direction: key === "createdAt" ? "desc" : "asc" }
    );
  };

  const toggleSubmissionSelection = (submissionId: string) => {
    const s = submissions.find((item) => item.id === submissionId);
    if (!s || !isSubmissionScreenable(s)) return;
    setSelectedSubmissionIds((prev) =>
      prev.includes(submissionId) ? prev.filter((id) => id !== submissionId) : [...prev, submissionId]
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedSubmissionIds((prev) => prev.filter((id) => !visibleScreenableSubmissionIds.includes(id)));
      return;
    }
    setSelectedSubmissionIds((prev) => Array.from(new Set([...prev, ...visibleScreenableSubmissionIds])));
  };

  const clearFilters = () => {
    setSearchTerm("");
    setJobTableFilter(jobFilter || "all");
    setSourceFilter("all");
    setStatusFilter("all");
    setScreeningFilter("all");
    setDateFrom("");
    setDateTo("");
  };

  const reloadSubmissions = useCallback(async () => {
    try {
      let offset = 0;
      const loadedSubmissions: ApplicantSubmission[] = [];
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const params = new URLSearchParams({ limit: String(PAGE_LIMIT), offset: String(offset) });
        if (jobFilter) params.set("jobPostId", jobFilter);
        const data = (await apiFetch(`/api/applicants?${params.toString()}`)) as ApplicantScreeningResponse;
        const batch = Array.isArray(data.submissions) ? data.submissions : [];
        loadedSubmissions.push(...batch);
        if (batch.length < PAGE_LIMIT) break;
        offset += PAGE_LIMIT;
      }
      setSubmissions(loadedSubmissions);
    } catch { /* silent refresh */ }
  }, [jobFilter]);

  const pollScreeningRun = useCallback(async (runId: string | undefined | null) => {
    if (!runId) {
      if (isMountedRef.current) setScreeningRunning(false);
      if (isMountedRef.current) notify.error(t("applicants.msgNoRun"));
      return;
    }
    try {
      const status: any = await apiFetch(`/api/screening/runs/${runId}`);
      if (!isMountedRef.current) return;
      if (status.status === "done") {
        setScreeningRunning(false);
        notify.success(t("applicants.msgScreeningDone"));
        await reloadSubmissions();
        setSelectedSubmissionIds([]);
        return;
      }
      if (status.status === "failed") {
        setScreeningRunning(false);
        notify.error(status.error || t("applicants.msgScreeningFailed"));
        return;
      }
      screeningPollRef.current = setTimeout(() => pollScreeningRun(runId), 3000);
    } catch (err) {
      if (!isMountedRef.current) return;
      setScreeningRunning(false);
      notify.error(getErrorMessage(err, t("applicants.msgCheckFailed")));
    }
  }, [notify, reloadSubmissions, t]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (screeningPollRef.current) clearTimeout(screeningPollRef.current);
    };
  }, []);

  const runScreening = async (submissionIds: string[], fallbackJobId?: string) => {
    const targetJobId = fallbackJobId || activeBulkJobId;
    if (!targetJobId) { setError(t("applicants.msgNeedJobFilter")); return; }
    const validIds = submissionIds.filter((id) =>
      submissions.some((s) => s.id === id && s.jobPostId === targetJobId && isSubmissionScreenable(s))
    );
    if (!validIds.length) { setError(t("applicants.msgNeedCV")); return; }

    setError("");
    setScreeningRunning(true);
    notify.info(t("applicants.msgStarting"));

    try {
      const data: any = await apiFetch("/api/screening/runs", {
        method: "POST",
        body: JSON.stringify({ jobPostId: targetJobId, submissionIds: validIds }),
      });
      pollScreeningRun(data.runId);
    } catch (err: any) {
      setScreeningRunning(false);
      const msg = err?.status === 503
        ? t("applicants.msgUnavailable")
        : getErrorMessage(err, t("applicants.msgStartFailed"));
      notify.error(msg);
      setError(msg);
    }
  };

  const handleStatusChange = async (submissionId: string, newStatus: string) => {
    try {
      await updateSubmissionStatus(submissionId, newStatus as any);
      setSubmissions((prev) => prev.map((s) => (s.id === submissionId ? { ...s, pipelineStatus: newStatus } : s)));
      notify.success(t("applicants.msgStatusUpdated", { status: PIPELINE_STAGE_LABELS[newStatus] || newStatus }));
    } catch (err) {
      notify.error(getErrorMessage(err, t("applicants.msgUpdateFailed")));
    }
  };

  const runScreeningForAll = async () => {
    if (!activeBulkJobId) { setError(t("applicants.msgNeedJobVisible")); return; }
    if (!visibleScreenableSubmissionIds.length) { setError(t("applicants.msgNoCVs")); return; }

    let parsedLimit: number | undefined;
    if (screenAllLimit.trim()) {
      const numeric = Number(screenAllLimit);
      if (!Number.isInteger(numeric) || numeric <= 0) { setError(t("applicants.msgLimitInt")); return; }
      parsedLimit = numeric;
    }

    setError("");
    setScreeningRunning(true);
    notify.info(t("applicants.msgStartingAll"));

    try {
      const payload: Record<string, unknown> = { jobPostId: activeBulkJobId };
      if (parsedLimit) payload.limit = parsedLimit;
      const data: any = await apiFetch("/api/screening/runs", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      pollScreeningRun(data.runId);
    } catch (err: any) {
      setScreeningRunning(false);
      const msg = err?.status === 503
        ? t("applicants.msgUnavailable")
        : getErrorMessage(err, t("applicants.msgStartFailed"));
      notify.error(msg);
      setError(msg);
    }
  };

  const sortButton = (key: SortKey, label: string) => (
    <button
      type="button"
      className="applicants-sort-btn"
      onClick={() => toggleSort(key)}
      aria-label={label}
    >
      <span>{label}</span>
      <span className="applicants-sort-indicator" aria-hidden="true">
        {sort.key === key ? (sort.direction === "asc" ? "↑" : "↓") : ""}
      </span>
    </button>
  );

  const activeJob = (jobTableFilter && jobTableFilter !== "all") ? getJobById(jobTableFilter) : null;
  const unknownDate = t("applicants.unknownDate");

  return (
    <>
      <AnimatedNotification
        show={notification.show}
        type={notification.type}
        message={notification.message}
        onClose={hideNotification}
        duration={notification.duration}
      />
      <section className="page rec-jobs applicants-page-top applicants-page-v2 applicants-page-v3">
        <header className="rec-jobs-hero applicants-hero">
          <div className="rec-jobs-hero-copy applicants-hero-copy">
            <p className="rec-jobs-eyebrow applicants-eyebrow">{t("applicants.pageTitle")}</p>
            <h1 className="rec-jobs-title applicants-title">
              {jobFilter
                ? `${t("applicants.pageTitle")} "${jobTitle || t("applicants.untitledJob")}"`
                : t("applicants.pageSubtitleAll")}
            </h1>
            <p className="rec-jobs-subtitle applicants-subtitle">
              {jobFilter ? t("applicants.pageDescSingle") : t("applicants.pageDescAll")}
            </p>
          </div>
          <div className="rec-jobs-hero-actions applicants-hero-actions">
            <button type="button" className="rec-jobs-btn rec-jobs-btn--ghost" onClick={() => navigate("/hr/jobs")}>
              <PipelineIcon />
              <span>{t("applicants.statsOpenJobs")}</span>
            </button>
            {activeBulkJobId && (
              <button
                type="button"
                className="rec-jobs-btn rec-jobs-btn--primary"
                onClick={runScreeningForAll}
                disabled={!visibleScreenableSubmissionIds.length || screeningRunning}
              >
                <SparkIcon />
                <span>{screeningRunning ? t("applicants.statsScreening") : t("applicants.statsScreenVisible")}</span>
              </button>
            )}
          </div>
        </header>

        <div className="rec-jobs-kpi-grid applicants-stats" aria-label={t("applicants.tableAria")}>
          <article className="rec-jobs-kpi applicants-stat">
            <div className="rec-jobs-kpi-label applicants-stat-label">{t("applicants.statsTotal")}</div>
            <div className="rec-jobs-kpi-value applicants-stat-value">{stats.total}</div>
            <div className="rec-jobs-kpi-sub applicants-stat-sub">{t("applicants.statsAllSources")}</div>
          </article>
          <article className="rec-jobs-kpi applicants-stat">
            <div className="rec-jobs-kpi-label applicants-stat-label">{t("applicants.statsNew7")}</div>
            <div className="rec-jobs-kpi-value applicants-stat-value">{stats.newApplicants}</div>
            <div className="rec-jobs-kpi-sub applicants-stat-sub">{t("applicants.statsRecent")}</div>
          </article>
          <article className="rec-jobs-kpi applicants-stat">
            <div className="rec-jobs-kpi-label applicants-stat-label">{t("applicants.statsUnscreened")}</div>
            <div className="rec-jobs-kpi-value applicants-stat-value">{stats.unscreened}</div>
            <div className="rec-jobs-kpi-sub applicants-stat-sub">{t("applicants.statsUnscreenedSub")}</div>
          </article>
          <article className="rec-jobs-kpi applicants-stat">
            <div className="rec-jobs-kpi-label applicants-stat-label">{t("applicants.screened")}</div>
            <div className="rec-jobs-kpi-value applicants-stat-value">{stats.screened}</div>
            <div className="rec-jobs-kpi-sub applicants-stat-sub">{t("applicants.statsProcessed")}</div>
          </article>
        </div>

        {activeJob && (
          <div className="rec-jobs-kpi-grid applicants-stats" style={{ marginTop: "16px" }}>
            <article className="rec-jobs-kpi applicants-stat">
              <div className="rec-jobs-kpi-label applicants-stat-label">{t("applicants.deadlineLabel")}</div>
              <div className="rec-jobs-kpi-value applicants-stat-value" style={{ fontSize: "1.2rem", fontWeight: 600 }}>
                {(activeJob as any).applicationDeadline
                  ? formatDate((activeJob as any).applicationDeadline, lng, unknownDate)
                  : t("applicants.deadlineNone")}
              </div>
              <div className="rec-jobs-kpi-sub applicants-stat-sub">{t("applicants.deadlineAuto")}</div>
            </article>
            <article className="rec-jobs-kpi applicants-stat">
              <div className="rec-jobs-kpi-label applicants-stat-label">{t("applicants.milestoneLabel")}</div>
              <div className="rec-jobs-kpi-value applicants-stat-value" style={{ fontSize: "1.2rem", fontWeight: 600, textTransform: "capitalize" }}>
                {(activeJob as any).pipelineMode === "continuous"
                  ? t("applicants.modeContinuous")
                  : t("applicants.modeDeadline")}
              </div>
              <div className="rec-jobs-kpi-sub applicants-stat-sub">{t("applicants.modeLabel")}</div>
            </article>
          </div>
        )}

        <div className="rec-jobs-toolbar applicants-toolbar" aria-label={t("applicants.filterApplicants")}>
          <div className="applicants-toolbar-left">
            <label className="applicants-search">
              <span className="applicants-search-icon" aria-hidden="true"><SearchIcon /></span>
              <input
                className="applicants-search-input"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t("applicants.filterSearchPlaceholder")}
                aria-label={t("applicants.filterSearch")}
              />
            </label>
          </div>

          <div className="applicants-toolbar-right">
            <label className="applicants-select-control">
              <span>{t("applicants.filterJob")}</span>
              <SelectNative
                className="applicants-select"
                value={jobTableFilter}
                onChange={(e) => setJobTableFilter(e.target.value)}
                disabled={Boolean(jobFilter)}
              >
                <option value="all">{t("applicants.filterAllJobs")}</option>
                {jobFilter && !jobOptions.some(([id]) => id === jobFilter) && (
                  <option value={jobFilter}>{jobTitle || t("applicants.filterSelectedJob")}</option>
                )}
                {jobOptions.map(([id, title]) => (
                  <option key={id} value={id}>{title}</option>
                ))}
              </SelectNative>
            </label>

            <label className="applicants-select-control">
              <span>{t("applicants.filterSource")}</span>
              <SelectNative className="applicants-select" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
                <option value="all">{t("applicants.filterAllSources")}</option>
                <option value={ApplicationSource.Guest}>{t("applicants.sourceGuest")}</option>
                <option value={ApplicationSource.ApplicantUser}>{t("applicants.sourceAccount")}</option>
                <option value={ApplicationSource.RecruiterUpload}>{t("applicants.sourceUpload")}</option>
              </SelectNative>
            </label>

            <label className="applicants-select-control">
              <span>{t("applicants.filterStatus")}</span>
              <SelectNative className="applicants-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="all">{t("applicants.filterAllStatuses")}</option>
                {PIPELINE_STAGES.map((status) => (
                  <option key={status} value={status}>{PIPELINE_STAGE_LABELS[status] || status}</option>
                ))}
              </SelectNative>
            </label>

            <label className="applicants-select-control">
              <span>{t("applicants.filterScreening")}</span>
              <SelectNative className="applicants-select" value={screeningFilter} onChange={(e) => setScreeningFilter(e.target.value)}>
                <option value="all">{t("applicants.filterAllScreening")}</option>
                <option value="screened">{t("applicants.filterScreened")}</option>
                <option value="unscreened">{t("applicants.filterUnscreened")}</option>
              </SelectNative>
            </label>

            <label className="applicants-select-control applicants-date-control">
              <span>{t("applicants.filterFrom")}</span>
              <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} aria-label={t("applicants.filterFrom")} />
            </label>

            <label className="applicants-select-control applicants-date-control">
              <span>{t("applicants.filterTo")}</span>
              <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} aria-label={t("applicants.filterTo")} />
            </label>

            <button type="button" className="rec-jobs-btn rec-jobs-btn--ghost applicants-clear-btn" onClick={clearFilters}>
              {t("applicants.filterClear")}
            </button>
          </div>
        </div>

        {submissions.length > 0 && (
          <div className="applicants-screening-actions" aria-label={t("applicants.tableAria")}>
            <label className="applicants-select-all">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleSelectAll}
                disabled={!visibleScreenableSubmissionIds.length}
              />
              <span>
                {t("applicants.bulkSelected")} {visibleSelectedCount} {t("applicants.bulkOf")} {visibleScreenableSubmissionIds.length} {t("applicants.bulkScreenable")}
              </span>
            </label>
            <button
              type="button"
              className="rec-jobs-btn rec-jobs-btn--primary applicants-run-screening-btn"
              onClick={() => runScreening(selectedSubmissionIds)}
              disabled={!canBulkScreen || visibleSelectedCount === 0 || screeningRunning}
            >
              <SparkIcon />
              {t("applicants.bulkRunAI")}
            </button>
            <div className="applicants-screen-all-group">
              <input
                type="number"
                min={1}
                step={1}
                value={screenAllLimit}
                onChange={(e) => setScreenAllLimit(e.target.value)}
                placeholder="Limit"
                className="applicants-screen-limit-input"
                aria-label="Optional screening limit"
              />
              <button
                type="button"
                className="rec-jobs-btn rec-jobs-btn--ghost applicants-run-screening-btn"
                onClick={runScreeningForAll}
                disabled={!canBulkScreen || visibleScreenableSubmissionIds.length === 0 || screeningRunning}
              >
                <SparkIcon />
                {t("applicants.bulkScreenVisible")}
              </button>
            </div>
            {!canBulkScreen && (
              <span className="applicants-bulk-hint">{t("applicants.bulkNeedOneJob")}</span>
            )}
          </div>
        )}

        {loading && <LoadingState label={t("applicants.loading")} />}

        {error && <FeedbackNotice tone="error">{error}</FeedbackNotice>}

        {!loading && !error && submissions.length === 0 && (
          <div className="applicants-empty">
            {jobFilter ? t("applicants.emptyJob") : t("applicants.emptyAll")}
          </div>
        )}

        {!loading && !error && submissions.length > 0 && sortedSubmissions.length === 0 && (
          <div className="applicants-empty">{t("applicants.emptyFilter")}</div>
        )}

        {!loading && sortedSubmissions.length > 0 && (
          <div className="applicants-table-shell" role="region" aria-label={t("applicants.tableAria")}>
            <table className="applicants-table">
              <thead>
                <tr>
                  <th scope="col" className="applicants-select-col">
                    <span className="sr-only">{t("applicants.colSelect")}</span>
                  </th>
                  <th scope="col" aria-sort={getAriaSort(sort, "createdAt")}>
                    {sortButton("createdAt", t("applicants.colDate"))}
                  </th>
                  <th scope="col" aria-sort={getAriaSort(sort, "applicant")}>
                    {sortButton("applicant", t("applicants.colApplicant"))}
                  </th>
                  <th scope="col" aria-sort={getAriaSort(sort, "jobTitle")}>
                    {sortButton("jobTitle", t("applicants.filterJob"))}
                  </th>
                  <th scope="col" aria-sort={getAriaSort(sort, "source")}>
                    {sortButton("source", t("applicants.colSource"))}
                  </th>
                  <th scope="col" aria-sort={getAriaSort(sort, "status")}>
                    {sortButton("status", t("applicants.colStatus"))}
                  </th>
                  <th scope="col" aria-sort={getAriaSort(sort, "screening")}>
                    {sortButton("screening", t("applicants.filterScreening"))}
                  </th>
                  <th scope="col">{t("applicants.colCV")}</th>
                  <th scope="col">{t("applicants.colContact")}</th>
                  <th scope="col">{t("applicants.colActions")}</th>
                </tr>
              </thead>
              <tbody>
                {sortedSubmissions.map((item) => {
                  const applicantName = getApplicantName(item);
                  const status = getPipelineStatus(item);
                  const source = getApplicationSource(item);
                  const score = formatScore(item.screeningSummary?.finalScore);
                  const screeningLabel = item.aiScreened
                    ? score
                      ? t("applicants.screenedScore", { score })
                      : t("applicants.screened")
                    : t("applicants.filterUnscreened");
                  const recommendation = item.screeningSummary?.recommendation;
                  const canRunRowScreening = Boolean(item.jobPostId && isSubmissionScreenable(item));

                  return (
                    <tr key={item.id}>
                      <td data-label={t("applicants.colSelect")} className="applicants-select-col">
                        <input
                          type="checkbox"
                          aria-label={`${t("applicants.colSelect")} ${applicantName}`}
                          checked={selectedSubmissionIds.includes(item.id)}
                          onChange={() => toggleSubmissionSelection(item.id)}
                          disabled={!isSubmissionScreenable(item)}
                        />
                      </td>
                      <td data-label={t("applicants.colDate")}>
                        <time dateTime={item.createdAt || undefined}>{formatDate(item.createdAt, lng, unknownDate)}</time>
                      </td>
                      <td data-label={t("applicants.colApplicant")}>
                        <div className="applicants-person">
                          <strong>{applicantName}</strong>
                          <span>{item.title || item.location || t("applicants.noTitle")}</span>
                        </div>
                      </td>
                      <td data-label={t("applicants.filterJob")}>
                        {item.jobPostId ? (
                          <button
                            type="button"
                            className="applicants-link-btn"
                            onClick={() => navigate(`/hr/jobs/${item.jobPostId}/pipeline`)}
                          >
                            {item.jobTitle || t("applicants.untitledJob")}
                          </button>
                        ) : (
                          <span className="applicants-muted">{t("applicants.pageSubtitleSingle")}</span>
                        )}
                      </td>
                      <td data-label={t("applicants.colSource")}>
                        <span className={`applicants-source applicants-source--${source}`}>
                          {getSourceLabel(item)}
                        </span>
                      </td>
                      <td data-label={t("applicants.colStatus")}>
                        <SelectNative
                          className={`pipeline-badge ${pipelineBadgeClass(status)}`}
                          style={{ cursor: "pointer", border: "none" }}
                          value={status}
                          onChange={(e) => handleStatusChange(item.id, e.target.value)}
                        >
                          {PIPELINE_STAGES.map((s) => (
                            <option key={s} value={s}>{PIPELINE_STAGE_LABELS[s] || s}</option>
                          ))}
                        </SelectNative>
                      </td>
                      <td data-label={t("applicants.filterScreening")}>
                        <span className={`applicants-screening-badge applicants-screening-badge--${getScreeningState(item)}`}>
                          {screeningLabel}
                        </span>
                        {recommendation && <span className="applicants-recommendation">{recommendation}</span>}
                      </td>
                      <td data-label={t("applicants.colCV")}>
                        {item.resumeUrl ? (
                          <a href={item.resumeUrl} target="_blank" rel="noreferrer" className="applicants-table-link">
                            {t("applicants.viewCV")}
                          </a>
                        ) : (
                          <span className="applicants-muted">{t("applicants.noCV")}</span>
                        )}
                      </td>
                      <td data-label={t("applicants.colContact")}>
                        <div className="applicants-contact">
                          <span>{item.email || t("applicants.noEmail")}</span>
                          {item.phone && <span>{item.phone}</span>}
                        </div>
                      </td>
                      <td data-label={t("applicants.colActions")}>
                        <div className="applicants-row-actions">
                          <button
                            type="button"
                            className="rec-jobs-btn rec-jobs-btn--ghost rec-jobs-btn--sm applicants-row-btn"
                            onClick={() =>
                              navigate(
                                `/hr/applicants/${item.id}/analysis${
                                  item.jobPostId ? `?jobPostId=${encodeURIComponent(item.jobPostId)}` : ""
                                }`
                              )
                            }
                            disabled={!item.jobPostId}
                          >
                            <SparkIcon />
                            {t("applicants.actionAnalysis")}
                          </button>
                          <button
                            type="button"
                            className="rec-jobs-btn rec-jobs-btn--ghost rec-jobs-btn--sm applicants-row-btn"
                            onClick={() => runScreening([item.id], item.jobPostId)}
                            disabled={!canRunRowScreening || screeningRunning}
                          >
                            <DocumentIcon />
                            {item.aiScreened ? t("applicants.actionReRun") : t("applicants.actionRun")}
                          </button>
                          {item.jobPostId && (
                            <button
                              type="button"
                              className="rec-jobs-btn rec-jobs-btn--ghost rec-jobs-btn--sm applicants-row-btn"
                              onClick={() => navigate(`/hr/jobs/${item.jobPostId}/pipeline`)}
                            >
                              <PipelineIcon />
                              {t("applicants.actionPipeline")}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
