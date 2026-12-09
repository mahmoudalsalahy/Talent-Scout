import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useJobs } from "../../../context/JobsContext";
import { SelectNative } from "@/components/ui/select-native";
import AnimatedNotification, { useNotification } from "../../../components/AnimatedNotification";
import { FeedbackNotice, LoadingState, TalentScoutLoader } from "../../../components/Feedback";
import { apiFetch } from "../../../services/api";

type JobStatus = "active" | "pending" | "draft" | string;
type JobItem = {
  id: string;
  title?: string;
  company?: string;
  location?: string;
  type?: string;
  level?: string;
  status?: JobStatus;
  description?: string;
  createdAt?: string;
  applicationDeadline?: string;
  applicants?: number;
  salaryMin?: number | string;
  salaryMax?: number | string;
};

type Submission = { jobPostId?: string; status?: string; aiScreened?: boolean };

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
function SparkIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2 13.9 8.1 20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9L12 2Z" />
    </svg>
  );
}
function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}
function LocationIcon() {
  return (
    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}
function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
    </svg>
  );
}
function LayersIcon() {
  return (
    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="12 2 22 8 12 14 2 8 12 2" />
      <polyline points="2 16 12 22 22 16" />
    </svg>
  );
}
function UsersIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1" />
      <circle cx="9.5" cy="8" r="3.5" />
      <path d="M20 20v-1a3.5 3.5 0 0 0-2.5-3.36" />
    </svg>
  );
}
function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function EditIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
    </svg>
  );
}
function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
    </svg>
  );
}
function KebabIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="5" r="1.7" />
      <circle cx="12" cy="12" r="1.7" />
      <circle cx="12" cy="19" r="1.7" />
    </svg>
  );
}
function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  );
}
function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
      <path d="M7 4.5v15a1 1 0 0 0 1.5.87l13-7.5a1 1 0 0 0 0-1.74l-13-7.5A1 1 0 0 0 7 4.5z" />
    </svg>
  );
}
function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </svg>
  );
}
function GridIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}
function ListIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="8" y1="6" x2="21" y2="6" />
      <line x1="8" y1="12" x2="21" y2="12" />
      <line x1="8" y1="18" x2="21" y2="18" />
      <circle cx="4" cy="6" r="1.2" />
      <circle cx="4" cy="12" r="1.2" />
      <circle cx="4" cy="18" r="1.2" />
    </svg>
  );
}
function ClipboardIcon() {
  return (
    <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <rect x="8" y="2" width="8" height="4" rx="1" />
    </svg>
  );
}
function XCircleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="m15 9-6 6M9 9l6 6" />
    </svg>
  );
}

function isNewJob(createdAt?: string): boolean {
  if (!createdAt) return false;
  const created = new Date(createdAt).getTime();
  if (Number.isNaN(created)) return false;
  return (Date.now() - created) / (1000 * 60 * 60) < 24;
}

function formatRelative(createdAt?: string, lng?: string): string {
  if (!createdAt) return "—";
  const created = new Date(createdAt).getTime();
  if (Number.isNaN(created)) return "—";
  const diffMin = Math.max(0, (Date.now() - created) / 60000);
  const locale = lng === "ar" ? "ar-EG" : "en-US";
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (diffMin < 1) return rtf.format(0, "minute");
  if (diffMin < 60) return rtf.format(-Math.round(diffMin), "minute");
  const h = diffMin / 60;
  if (h < 24) return rtf.format(-Math.round(h), "hour");
  const d = h / 24;
  if (d < 7) return rtf.format(-Math.round(d), "day");
  return new Date(createdAt).toLocaleDateString(locale);
}

function statusTone(status?: string): "success" | "warn" | "neutral" | "muted" {
  switch (status) {
    case "active": return "success";
    case "paused":
    case "pending": return "warn";
    case "draft": return "muted";
    case "closed": return "neutral";
    default: return "neutral";
  }
}

export default function ActiveRolesPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { jobs, deleteJob, updateJob, addJob, refreshJobs, error: jobsError, loading: jobsLoading } = useJobs();
  const { notification, notify, hideNotification } = useNotification();
  const [retrying, setRetrying] = useState(false);
  const lastErrorRef = useRef<string | null>(null);

  const lng = i18n.language;

  const FILTERS = useMemo(() => [
    { key: "all", label: t("jobs.filterAll") },
    { key: "active", label: t("jobs.filterActive") },
    { key: "paused", label: t("jobs.filterPaused") },
    { key: "draft", label: t("jobs.filterDrafts") },
    { key: "closed", label: t("jobs.filterClosed") },
  ], [t]);

  const SORTS = useMemo(() => [
    { key: "newest", label: t("jobs.sortNewest") },
    { key: "applicants", label: t("jobs.sortApplicants") },
    { key: "title", label: t("jobs.sortAlpha") },
  ], [t]);

  useEffect(() => {
    refreshJobs().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (jobsError && jobs.length > 0 && jobsError !== lastErrorRef.current) {
      lastErrorRef.current = jobsError;
      notify.warning(t("jobs.refreshError"), 4000);
    }
    if (!jobsError) lastErrorRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobsError, jobs.length]);

  const handleRetryLoad = async () => {
    setRetrying(true);
    try { await refreshJobs(); } catch { /* surfaced via context */ } finally { setRetrying(false); }
  };

  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortKey, setSortKey] = useState<string>("newest");

  const [deleteConfirm, setDeleteConfirm] = useState<{ show: boolean; jobId: string | null; jobTitle: string }>(
    { show: false, jobId: null, jobTitle: "" }
  );
  const [screeningModal, setScreeningModal] = useState<{
    show: boolean; jobId: string | null; jobTitle: string; limit: string; queueing: boolean;
  }>({ show: false, jobId: null, jobTitle: "", limit: "", queueing: false });

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(true);
  const [closedJobsList, setClosedJobsList] = useState<JobItem[]>([]);
  const [loadingClosed, setLoadingClosed] = useState(false);
  const [openMenuJobId, setOpenMenuJobId] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{ top?: number; bottom?: number; right: number; maxH: number } | null>(null);
  const [actingJobId, setActingJobId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "list">(() => {
    if (typeof window === "undefined") return "list";
    const saved = window.localStorage.getItem("rec-jobs-view");
    return saved === "grid" ? "grid" : "list";
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem("rec-jobs-view", viewMode);
  }, [viewMode]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const limit = 100;
        let offset = 0;
        const all: Submission[] = [];
        for (let page = 0; page < 20; page += 1) {
          const data = await apiFetch(`/api/applicants?limit=${limit}&offset=${offset}`);
          const batch: Submission[] = Array.isArray((data as any)?.submissions) ? (data as any).submissions : [];
          all.push(...batch);
          if (batch.length < limit) break;
          offset += limit;
        }
        if (active) setSubmissions(all);
      } catch (err) {
        console.error("Failed to load applicant stats:", err);
      } finally {
        if (active) setLoadingSubs(false);
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!deleteConfirm.show && !screeningModal.show && !openMenuJobId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (openMenuJobId) setOpenMenuJobId(null);
      if (deleteConfirm.show) closeDelete();
      if (screeningModal.show) closeScreening();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deleteConfirm.show, screeningModal.show, screeningModal.queueing, openMenuJobId]);

  useEffect(() => {
    if (!openMenuJobId) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.("[data-rec-jobs-menu]")) return;
      setOpenMenuJobId(null);
    };
    const close = () => setOpenMenuJobId(null);
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [openMenuJobId]);

  const fetchClosedJobs = useCallback(async () => {
    setLoadingClosed(true);
    try {
      const data = await apiFetch("/api/jobs/my-jobs?status=closed&page=1&pageSize=100");
      const items: JobItem[] = Array.isArray(data)
        ? data
        : Array.isArray((data as any)?.data)
        ? (data as any).data
        : [];
      setClosedJobsList(items);
    } catch {
      notify.error(t("jobs.errorTitle"));
    } finally {
      setLoadingClosed(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activeFilter !== "closed") return;
    fetchClosedJobs();
  }, [activeFilter, fetchClosedJobs]);

  const submissionsByJob = useMemo(() => {
    const map: Record<string, { total: number; screened: number; unscreened: number; shortlisted: number }> = {};
    for (const s of submissions) {
      const jid = s?.jobPostId;
      if (!jid) continue;
      if (!map[jid]) map[jid] = { total: 0, screened: 0, unscreened: 0, shortlisted: 0 };
      map[jid].total += 1;
      if (s.aiScreened) map[jid].screened += 1;
      else map[jid].unscreened += 1;
      if (s.status === "shortlisted") map[jid].shortlisted += 1;
    }
    return map;
  }, [submissions]);

  const filteredJobs = useMemo<JobItem[]>(() => {
    const base: JobItem[] =
      activeFilter === "closed" && closedJobsList.length > 0
        ? closedJobsList
        : (jobs as JobItem[]);
    let result = activeFilter !== "all" ? base.filter((j) => j.status === activeFilter) : base;
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (j) =>
          (j.title || "").toLowerCase().includes(q) ||
          (j.company || "").toLowerCase().includes(q) ||
          (j.location || "").toLowerCase().includes(q),
      );
    }
    const sorted = [...result];
    if (sortKey === "newest") {
      sorted.sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      });
    } else if (sortKey === "applicants") {
      sorted.sort((a, b) => {
        const aa = submissionsByJob[a.id]?.total ?? Number(a.applicants || 0);
        const bb = submissionsByJob[b.id]?.total ?? Number(b.applicants || 0);
        return bb - aa;
      });
    } else if (sortKey === "title") {
      sorted.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
    }
    return sorted;
  }, [jobs, closedJobsList, activeFilter, searchQuery, sortKey, submissionsByJob]);

  const counts = useMemo(() => {
    const list = (jobs as JobItem[]) || [];
    const totalApplicants = submissions.length;
    const totalShortlisted = submissions.filter((s) => s.status === "shortlisted").length;
    return {
      total: list.length,
      active: list.filter((j) => j.status === "active").length,
      drafts: list.filter((j) => j.status === "draft").length,
      pending: list.filter((j) => j.status === "pending").length,
      totalApplicants,
      totalShortlisted,
    };
  }, [jobs, submissions]);

  const openDelete = (job: JobItem) =>
    setDeleteConfirm({ show: true, jobId: job.id, jobTitle: job.title ?? t("jobs.untitled") });
  const closeDelete = () => setDeleteConfirm({ show: false, jobId: null, jobTitle: "" });
  const confirmDelete = async () => {
    if (!deleteConfirm.jobId) { closeDelete(); return; }
    try {
      await deleteJob(deleteConfirm.jobId);
      notify.success(t("jobs.msgDeleted"));
    } catch (error: any) {
      const msg = error?.data?.error || error?.message || "";
      notify.error(msg ? `${t("jobs.msgDeleteFailed")}: ${msg}` : t("jobs.msgDeleteFailed"));
    }
    closeDelete();
  };

  const openScreening = (job: JobItem) =>
    setScreeningModal({ show: true, jobId: job.id, jobTitle: job.title ?? t("jobs.untitled"), limit: "", queueing: false });
  const closeScreening = (force = false) => {
    if (screeningModal.queueing && !force) return;
    setScreeningModal({ show: false, jobId: null, jobTitle: "", limit: "", queueing: false });
  };

  const pauseJob = async (job: JobItem) => {
    setOpenMenuJobId(null);
    if (job.status === "paused") { notify.info(t("jobs.msgAlreadyPaused")); return; }
    try {
      setActingJobId(job.id);
      await updateJob(job.id, { status: "paused" });
      notify.success(`"${job.title ?? t("jobs.untitled")}" ${t("jobs.msgPaused")}`);
    } catch (error: any) {
      const msg = error?.data?.error || error?.message || "";
      notify.error(msg ? `${t("jobs.msgPauseFailed")}: ${msg}` : t("jobs.msgPauseFailed"));
    } finally {
      setActingJobId(null);
    }
  };

  const resumeJob = async (job: JobItem) => {
    setOpenMenuJobId(null);
    try {
      setActingJobId(job.id);
      await updateJob(job.id, { status: "active" });
      notify.success(`"${job.title ?? t("jobs.untitled")}" ${t("jobs.msgResumed")}`);
    } catch (error: any) {
      const msg = error?.data?.error || error?.message || "";
      notify.error(msg ? `${t("jobs.msgResumeFailed")}: ${msg}` : t("jobs.msgResumeFailed"));
    } finally {
      setActingJobId(null);
    }
  };

  const closeJob = async (job: JobItem) => {
    setOpenMenuJobId(null);
    if (job.status === "closed") { notify.info(t("jobs.msgAlreadyClosed")); return; }
    try {
      setActingJobId(job.id);
      await updateJob(job.id, { status: "closed" });
      notify.success(`"${job.title ?? t("jobs.untitled")}" ${t("jobs.msgClosed")}`);
      await fetchClosedJobs();
    } catch (error: any) {
      const msg = error?.data?.error || error?.message || "";
      notify.error(msg ? `${t("jobs.msgCloseFailed")}: ${msg}` : t("jobs.msgCloseFailed"));
    } finally {
      setActingJobId(null);
    }
  };

  const duplicateJob = async (job: JobItem) => {
    setOpenMenuJobId(null);
    try {
      setActingJobId(job.id);
      const src = job as any;
      const payload: Record<string, unknown> = {
        title: job.title ? `${job.title} (Copy)` : t("jobs.untitled"),
        description: src.description ?? "",
        requirements: src.requirements ?? "",
        responsibilities: src.responsibilities ?? "",
        skills: Array.isArray(src.skills) ? src.skills : [],
        location: job.location ?? "",
        industry: src.industry ?? "",
        type: job.type ?? "",
        level: job.level ?? "",
        salaryMin: src.salaryMin ?? null,
        salaryMax: src.salaryMax ?? null,
        status: "draft",
      };
      await addJob(payload);
      notify.success(t("jobs.msgDuplicated"));
    } catch (error: any) {
      const msg = error?.data?.error || error?.message || "";
      notify.error(msg ? `${t("jobs.msgDuplicateFailed")}: ${msg}` : t("jobs.msgDuplicateFailed"));
    } finally {
      setActingJobId(null);
    }
  };

  const previewJob = (job: JobItem) => {
    setOpenMenuJobId(null);
    navigate(`/hr/jobs/${job.id}`);
  };

  const editJob = (job: JobItem) => {
    setOpenMenuJobId(null);
    navigate(`/hr/jobs/new?edit=${job.id}`);
  };

  const startScreening = () => {
    if (!screeningModal.jobId) return;
    let parsedLimit: number | undefined;
    if (screeningModal.limit.trim()) {
      const n = Number(screeningModal.limit);
      if (!Number.isInteger(n) || n <= 0) { notify.error(t("jobs.msgLimitInt")); return; }
      parsedLimit = n;
    }
    const params = new URLSearchParams();
    params.set("jobPostId", screeningModal.jobId);
    if (parsedLimit) params.set("limit", String(parsedLimit));
    navigate(`/hr/applicants?${params.toString()}`);
    closeScreening(true);
  };

  return (
    <>
      <AnimatedNotification
        show={notification.show}
        type={notification.type}
        message={notification.message}
        onClose={hideNotification}
        duration={notification.duration}
      />

      {deleteConfirm.show && (
        <div className="rec-jobs-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="rec-jobs-delete-title" onClick={closeDelete}>
          <div className="rec-jobs-modal" onClick={(e) => e.stopPropagation()}>
            <h3 id="rec-jobs-delete-title" className="rec-jobs-modal-title">{t("jobs.deleteTitle")}</h3>
            <p className="rec-jobs-modal-text">
              "<strong>{deleteConfirm.jobTitle}</strong>" {t("jobs.deleteDesc")}
            </p>
            <div className="rec-jobs-modal-actions">
              <button type="button" className="rec-jobs-btn rec-jobs-btn--ghost" onClick={closeDelete}>
                {t("jobs.deleteCancel")}
              </button>
              <button type="button" className="rec-jobs-btn rec-jobs-btn--danger" onClick={confirmDelete}>
                {t("jobs.deleteConfirm")}
              </button>
            </div>
          </div>
        </div>
      )}

      {screeningModal.show && (
        <div className="rec-jobs-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="rec-jobs-screen-title" onClick={() => closeScreening()}>
          <div className="rec-jobs-modal" onClick={(e) => e.stopPropagation()}>
            <h3 id="rec-jobs-screen-title" className="rec-jobs-modal-title">{t("jobs.screenTitle")}</h3>
            <p className="rec-jobs-modal-text">
              {t("jobs.screenDesc", { title: screeningModal.jobTitle })}
            </p>
            <label className="rec-jobs-field-label" htmlFor="rec-jobs-screen-limit">
              {t("jobs.screenLimit")}
            </label>
            <input
              id="rec-jobs-screen-limit"
              type="number"
              min={1}
              step={1}
              value={screeningModal.limit}
              onChange={(e) => setScreeningModal((prev) => ({ ...prev, limit: e.target.value }))}
              placeholder={t("jobs.screenLimitHint")}
              className="rec-jobs-input"
            />
            <div className="rec-jobs-modal-actions">
              <button type="button" className="rec-jobs-btn rec-jobs-btn--ghost" onClick={() => closeScreening()} disabled={screeningModal.queueing}>
                {t("jobs.deleteCancel")}
              </button>
              <button type="button" className="rec-jobs-btn rec-jobs-btn--primary" onClick={startScreening}>
                {t("jobs.screenOpen")}
              </button>
            </div>
          </div>
        </div>
      )}

      <section className="page rec-jobs">
        <header className="rec-jobs-hero">
          <div className="rec-jobs-hero-copy">
            <p className="rec-jobs-eyebrow">{t("jobs.pageTitle")}</p>
            <h1 className="rec-jobs-title">{t("jobs.pageSubtitle")}</h1>
            <p className="rec-jobs-subtitle">{t("jobs.pageDesc")}</p>
          </div>
          <div className="rec-jobs-hero-actions">
            <button type="button" className="rec-jobs-btn rec-jobs-btn--primary" onClick={() => navigate("/hr/jobs/new")}>
              <PlusIcon />
              <span>{t("jobs.postJob")}</span>
            </button>
          </div>
        </header>

        <div className="rec-jobs-kpi-grid">
          <article className="rec-jobs-kpi">
            <div className="rec-jobs-kpi-label">{t("jobs.statsTotal")}</div>
            <div className="rec-jobs-kpi-value">{counts.total}</div>
            <div className="rec-jobs-kpi-sub">{t("jobs.statsAllStatuses")}</div>
          </article>
          <article className="rec-jobs-kpi">
            <div className="rec-jobs-kpi-label">{t("jobs.filterActive")}</div>
            <div className="rec-jobs-kpi-value">{counts.active}</div>
            <div className="rec-jobs-kpi-sub">{t("jobs.statsAccepting")}</div>
          </article>
          <article className="rec-jobs-kpi">
            <div className="rec-jobs-kpi-label">{t("jobs.filterDrafts")}</div>
            <div className="rec-jobs-kpi-value">{counts.drafts}</div>
            <div className="rec-jobs-kpi-sub">{t("jobs.statsUnpublished")}</div>
          </article>
          <article className="rec-jobs-kpi">
            <div className="rec-jobs-kpi-label">{t("jobs.statsApplicants")}</div>
            <div className="rec-jobs-kpi-value">
              {loadingSubs && counts.totalApplicants === 0 ? "—" : counts.totalApplicants}
            </div>
            <div className="rec-jobs-kpi-sub">{counts.totalShortlisted} {t("jobs.statsShortlisted")}</div>
          </article>
        </div>

        <div className="rec-jobs-toolbar">
          <div className="rec-jobs-filter-chips" role="tablist" aria-label={t("jobs.filterAria")}>
            {FILTERS.map((f) => {
              const active = activeFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`rec-jobs-chip${active ? " rec-jobs-chip--active" : ""}`}
                  onClick={() => setActiveFilter(f.key)}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
          <div className="rec-jobs-toolbar-right">
            <div className="rec-jobs-search">
              <span className="rec-jobs-search-icon" aria-hidden="true"><SearchIcon /></span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("jobs.searchPlaceholder")}
                aria-label={t("jobs.searchAria")}
                className="rec-jobs-search-input"
              />
            </div>
            <label className="rec-jobs-sort">
              <SelectNative
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value)}
                className="rec-jobs-select"
                aria-label={t("jobs.sortLabel")}
              >
                {SORTS.map((s) => (
                  <option key={s.key} value={s.key}>{s.label}</option>
                ))}
              </SelectNative>
            </label>
            <div className="rec-jobs-view-toggle" role="group" aria-label={t("jobs.viewModeAria")}>
              <button
                type="button"
                className={`rec-jobs-view-btn${viewMode === "grid" ? " rec-jobs-view-btn--active" : ""}`}
                onClick={() => setViewMode("grid")}
                aria-pressed={viewMode === "grid"}
                aria-label={t("jobs.viewGrid")}
                title={t("jobs.viewGrid")}
              >
                <GridIcon />
              </button>
              <button
                type="button"
                className={`rec-jobs-view-btn${viewMode === "list" ? " rec-jobs-view-btn--active" : ""}`}
                onClick={() => setViewMode("list")}
                aria-pressed={viewMode === "list"}
                aria-label={t("jobs.viewList")}
                title={t("jobs.viewList")}
              >
                <ListIcon />
              </button>
            </div>
          </div>
        </div>

        {(jobsLoading && jobs.length === 0) || (loadingClosed && closedJobsList.length === 0) ? (
          <LoadingState label={loadingClosed ? t("jobs.loadingClosed") : t("jobs.loading")} />
        ) : filteredJobs.length === 0 ? (
          jobsError && jobs.length === 0 ? (
            <FeedbackNotice
              tone="error"
              title={t("jobs.errorTitle")}
              action={
                <button
                  type="button"
                  className="rec-jobs-btn rec-jobs-btn--primary"
                  onClick={handleRetryLoad}
                  disabled={retrying || jobsLoading}
                >
                  {retrying || jobsLoading ? (
                    <>
                      <TalentScoutLoader label={t("jobs.retrying")} size="sm" inline />
                      <span>{t("jobs.retrying")}</span>
                    </>
                  ) : (
                    <span>{t("jobs.retry")}</span>
                  )}
                </button>
              }
            >
              {t("jobs.errorDesc")}
            </FeedbackNotice>
          ) : (
            <div className="rec-jobs-empty" role="status">
              <span className="rec-jobs-empty-icon" aria-hidden="true"><ClipboardIcon /></span>
              <h2 className="rec-jobs-empty-title">
                {searchQuery || activeFilter !== "all" ? t("jobs.noMatchTitle") : t("jobs.emptyTitle")}
              </h2>
              <p className="rec-jobs-empty-text">
                {searchQuery || activeFilter !== "all"
                  ? t("jobs.noMatchDesc")
                  : t("jobs.emptyDesc")}
              </p>
              {!searchQuery && activeFilter === "all" && (
                <button type="button" className="rec-jobs-btn rec-jobs-btn--primary" onClick={() => navigate("/hr/jobs/new")}>
                  <PlusIcon /> <span>{t("jobs.emptyAction")}</span>
                </button>
              )}
            </div>
          )
        ) : (
          <div className={`rec-jobs-list-wrap${viewMode === "list" ? "" : " rec-jobs-list-wrap--grid"}`}>
            {viewMode === "list" && (
              <div className="rec-jobs-thead" aria-hidden="true">
                <span className="rec-jobs-th rec-jobs-th--role">{t("jobs.colRole")}</span>
                <span className="rec-jobs-th rec-jobs-th--status">{t("jobs.colStatus")}</span>
                <span className="rec-jobs-th rec-jobs-th--meta">{t("jobs.colDetails")}</span>
                <span className="rec-jobs-th rec-jobs-th--time">{t("jobs.colPosted")}</span>
                <span className="rec-jobs-th rec-jobs-th--actions">{t("jobs.colActions")}</span>
              </div>
            )}
            <ul
              className={`rec-jobs-grid${viewMode === "list" ? " rec-jobs-grid--list" : ""}`}
              aria-label={t("jobs.pageSubtitle")}
            >
            {filteredJobs.map((job) => {
              const jobCounts = submissionsByJob[job.id] || {
                total: Number(job.applicants || 0),
                screened: 0,
                unscreened: Number(job.applicants || 0),
                shortlisted: 0,
              };
              const tone = statusTone(job.status);
              return (
                <li key={job.id} className="rec-jobs-card-wrap">
                  <article
                    className="rec-jobs-card"
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/hr/jobs/${job.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        navigate(`/hr/jobs/${job.id}`);
                      }
                    }}
                    aria-label={`${t("jobs.actionView")} ${job.title || t("jobs.untitled")}`}
                  >
                    <header className="rec-jobs-card-head">
                      <div className="rec-jobs-card-titles">
                        <h3 className="rec-jobs-card-title">{job.title || t("jobs.untitled")}</h3>
                        <p className="rec-jobs-card-company">{job.company || t("jobs.company")}</p>
                      </div>
                      <div className="rec-jobs-card-badges">
                        {isNewJob(job.createdAt) && (
                          <span className="rec-jobs-pill rec-jobs-pill--new">{t("jobs.badgeNew")}</span>
                        )}
                        {job.status && (
                          <span className={`rec-jobs-pill rec-jobs-pill--${tone}`}>
                            {job.status.charAt(0).toUpperCase() + job.status.slice(1)}
                          </span>
                        )}
                        {job.applicationDeadline && (() => {
                          const dl = new Date(job.applicationDeadline);
                          const now = new Date();
                          const diffMs = dl.getTime() - now.getTime();
                          const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
                          if (diffMs <= 0) {
                            return <span className="rec-jobs-pill" style={{ background: "var(--color-error-bg, #fef2f2)", color: "var(--color-error, #ef4444)" }}>{t("jobs.deadlinePassed")}</span>;
                          }
                          return (
                            <span className="rec-jobs-pill" style={{ background: "var(--color-primary-bg, #eef2ff)", color: "var(--color-primary, #6366f1)" }}>
                              {diffDays} {diffDays !== 1 ? t("jobs.daysLeft") : t("jobs.dayLeft")} {t("jobs.left")}
                            </span>
                          );
                        })()}
                      </div>
                    </header>

                    <ul className="rec-jobs-card-meta" aria-label={t("jobs.colDetails")}>
                      <li><LocationIcon /> <span>{job.location || t("jobs.remote")}</span></li>
                      <li><ClockIcon /> <span>{job.type || t("jobs.fullTime")}</span></li>
                      {job.level && <li><LayersIcon /> <span>{job.level}</span></li>}
                    </ul>

                    {job.description && (
                      <p className="rec-jobs-card-desc">
                        {job.description.length > 140 ? `${job.description.slice(0, 140)}…` : job.description}
                      </p>
                    )}

                    <footer className="rec-jobs-card-foot">
                      <div className="rec-jobs-card-stats">
                        <span className="rec-jobs-stat" title={t("jobs.statsApplicants")}>
                          <UsersIcon /> <strong>{jobCounts.total}</strong> {t("jobs.applicants")}
                        </span>
                        <span className="rec-jobs-stat-pill rec-jobs-stat-pill--screened" title={t("jobs.screened")}>
                          {jobCounts.screened} {t("jobs.screened")}
                        </span>
                        <span className="rec-jobs-stat-pill rec-jobs-stat-pill--unscreened" title={t("jobs.pending")}>
                          {jobCounts.unscreened} {t("jobs.pending")}
                        </span>
                      </div>
                      <span className="rec-jobs-card-time">{formatRelative(job.createdAt, lng)}</span>
                    </footer>

                    <div className="rec-jobs-card-actions" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="rec-jobs-btn rec-jobs-btn--ghost rec-jobs-btn--sm"
                        onClick={() => navigate(`/hr/jobs/${job.id}`)}
                        aria-label={`${t("jobs.actionView")} ${job.title || t("jobs.untitled")}`}
                        title={t("jobs.actionView")}
                      >
                        <EyeIcon /> <span>{t("jobs.actionView")}</span>
                      </button>
                      <button
                        type="button"
                        className="rec-jobs-btn rec-jobs-btn--ghost rec-jobs-btn--sm"
                        onClick={() => openScreening(job)}
                        aria-label={`${t("jobs.actionScreen")} ${job.title || t("jobs.untitled")}`}
                        title={t("jobs.screenTitle")}
                      >
                        <SparkIcon /> <span>{t("jobs.actionScreen")}</span>
                      </button>
                      <button
                        type="button"
                        className="rec-jobs-btn rec-jobs-btn--ghost rec-jobs-btn--sm"
                        onClick={() => navigate(`/hr/jobs/${job.id}/ai-results`)}
                        aria-label={`${t("jobs.actionResults")} ${job.title || t("jobs.untitled")}`}
                        title={t("jobs.actionResults")}
                      >
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M3 3v18h18" />
                          <path d="M7 14l3-3 3 3 5-6" />
                        </svg>
                        <span>{t("jobs.actionResultsShort")}</span>
                      </button>
                      <span className="rec-jobs-card-actions-spacer" />
                      <div className="rec-jobs-menu-wrap" data-rec-jobs-menu>
                        <button
                          type="button"
                          className="rec-jobs-icon-btn"
                          onClick={(e) => {
                            if (openMenuJobId === job.id) { setOpenMenuJobId(null); return; }
                            const r = e.currentTarget.getBoundingClientRect();
                            const right = Math.max(8, window.innerWidth - r.right);
                            const GAP = 6;
                            const MARGIN = 8;
                            const spaceBelow = window.innerHeight - r.bottom - GAP - MARGIN;
                            const spaceAbove = r.top - GAP - MARGIN;
                            const minMenuHeight = 220;
                            const shouldDropDown = spaceBelow >= minMenuHeight || spaceBelow >= spaceAbove;
                            setMenuPos(
                              shouldDropDown
                                ? { top: r.bottom + GAP, right, maxH: spaceBelow }
                                : { bottom: window.innerHeight - r.top + GAP, right, maxH: spaceAbove },
                            );
                            setOpenMenuJobId(job.id);
                          }}
                          aria-haspopup="menu"
                          aria-expanded={openMenuJobId === job.id}
                          aria-label={`${t("jobs.actionMore")} ${job.title || t("jobs.untitled")}`}
                          title={t("jobs.actionMore")}
                          disabled={actingJobId === job.id}
                        >
                          <KebabIcon />
                        </button>
                        {openMenuJobId === job.id && menuPos && createPortal(
                          <div
                            role="menu"
                            aria-label={`${t("jobs.colActions")} ${job.title || t("jobs.untitled")}`}
                            className="rec-jobs-menu"
                            data-rec-jobs-menu
                            style={{
                              position: "fixed",
                              top: menuPos.top ?? "auto",
                              bottom: menuPos.bottom ?? "auto",
                              right: menuPos.right,
                              maxHeight: Math.max(0, menuPos.maxH),
                              overflowY: "auto",
                              zIndex: 1000,
                            }}
                          >
                            <button type="button" role="menuitem" className="rec-jobs-menu-item" onClick={() => editJob(job)}>
                              <EditIcon /> <span>{t("jobs.actionEdit")}</span>
                            </button>
                            {job.status === "paused" ? (
                              <button type="button" role="menuitem" className="rec-jobs-menu-item" onClick={() => resumeJob(job)}>
                                <PlayIcon /> <span>{t("jobs.actionResume")}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                role="menuitem"
                                className="rec-jobs-menu-item"
                                onClick={() => pauseJob(job)}
                                disabled={job.status === "draft" || job.status === "closed"}
                              >
                                <PauseIcon /> <span>{t("jobs.actionPause")}</span>
                              </button>
                            )}
                            <button type="button" role="menuitem" className="rec-jobs-menu-item" onClick={() => duplicateJob(job)}>
                              <CopyIcon /> <span>{t("jobs.actionDuplicate")}</span>
                            </button>
                            <button type="button" role="menuitem" className="rec-jobs-menu-item" onClick={() => previewJob(job)}>
                              <EyeIcon /> <span>{t("jobs.actionPreview")}</span>
                            </button>
                            {job.status !== "closed" && (
                              <button
                                type="button"
                                role="menuitem"
                                className="rec-jobs-menu-item"
                                onClick={() => closeJob(job)}
                                disabled={job.status === "draft"}
                              >
                                <XCircleIcon /> <span>{t("jobs.actionClose")}</span>
                              </button>
                            )}
                            <div className="rec-jobs-menu-sep" role="separator" />
                            <button
                              type="button"
                              role="menuitem"
                              className="rec-jobs-menu-item rec-jobs-menu-item--danger"
                              onClick={() => { setOpenMenuJobId(null); openDelete(job); }}
                            >
                              <TrashIcon /> <span>{t("jobs.actionDelete")}</span>
                            </button>
                          </div>,
                          document.body,
                        )}
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
            </ul>
          </div>
        )}
      </section>
    </>
  );
}
