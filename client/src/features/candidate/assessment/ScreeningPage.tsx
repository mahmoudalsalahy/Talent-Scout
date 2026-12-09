import React, { useMemo, useRef, useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate, useSearchParams } from "react-router-dom";
import { SelectNative } from "@/components/ui/select-native";
import {
  FeedbackNotice,
  LoadingState,
  TalentScoutLoader,
} from "../../../components/Feedback";
import { apiFetch } from "../../../services/api";
import { useJobs } from "../../../context/JobsContext";

const DEFAULT_WEIGHTS = {
  semantic_weight: 0.6,
  skills_weight: 0.25,
  experience_weight: 0.15,
};

const MAX_CV_BYTES = 10 * 1024 * 1024;
const WEIGHT_CONTROLS = [
  {
    key: "semantic_weight",
    label: "Semantic match",
    hint: "Role context, responsibilities, and job description fit.",
  },
  {
    key: "skills_weight",
    label: "Skills match",
    hint: "Required tools, technologies, and must-have capabilities.",
  },
  {
    key: "experience_weight",
    label: "Experience match",
    hint: "Seniority, years, industry, and past role alignment.",
  },
] as const;

type ApplicantPreview = {
  id: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  title?: string;
  resumeUrl?: string;
  aiScreened?: boolean;
};

function SparkIcon({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2 13.9 8.1 20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9L12 2Z" />
    </svg>
  );
}

function UploadIcon({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="M17 8 12 3 7 8" />
      <path d="M12 3v12" />
    </svg>
  );
}

function SlidersIcon({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 21v-7M4 10V3" />
      <path d="M12 21v-9M12 8V3" />
      <path d="M20 21v-5M20 12V3" />
      <path d="M2 14h4M10 8h4M18 16h4" />
    </svg>
  );
}

function ArrowLeftIcon({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  );
}

function ScreeningProgressOverlay({
  progress,
  status,
}: {
  progress: number;
  status: string | null;
}) {
  const pct = Math.round(Math.min(progress * 100, 100));
  const normalizedStatus =
    status === "done"
      ? "done"
      : status === "processing"
        ? "processing"
        : status === "queued"
          ? "queued"
          : "starting";
  const screeningStatusLabel =
    normalizedStatus === "done"
      ? "Complete"
      : normalizedStatus === "processing"
        ? "Analyzing CVs"
        : normalizedStatus === "queued"
          ? "Queued - waiting for AI engine"
          : "Starting screening";
  const title =
    normalizedStatus === "done" ? "Screening complete" : "Analyzing candidates";
  const hint =
    normalizedStatus === "done"
      ? "Processing finished. Results are being prepared."
      : "Talent Scout is comparing candidate CVs with the role requirements.";
  const steps = [
    {
      key: "queued",
      label: "Queued",
      complete: normalizedStatus === "processing" || normalizedStatus === "done",
      active: normalizedStatus === "starting" || normalizedStatus === "queued",
    },
    {
      key: "processing",
      label: "Analyzing",
      complete: normalizedStatus === "done",
      active: normalizedStatus === "processing",
    },
    {
      key: "done",
      label: "Results",
      complete: normalizedStatus === "done",
      active: normalizedStatus === "done",
    },
  ];

  const overlay = (
    <motion.div
      className="sp-overlay sp-overlay--screening"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.18 } }}
    >
      <motion.div
        className="sp-overlay-card"
        role="status"
        aria-live="polite"
        aria-busy={normalizedStatus !== "done"}
        initial={{ scale: 0.98, opacity: 0, y: 14 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.98, opacity: 0, y: -8 }}
        transition={{ type: "spring", damping: 24, stiffness: 210 }}
      >
        <div className="sp-overlay-head">
          <div className="sp-overlay-icon" aria-hidden="true">
            <TalentScoutLoader label={screeningStatusLabel} size="lg" />
          </div>

          <div className="sp-overlay-title-group">
            <span className="sp-overlay-kicker">AI screening</span>
            <h2 className="sp-overlay-title">{title}</h2>
          </div>

          <motion.div
            className="sp-overlay-progress-pill"
            key={pct}
            initial={{ opacity: 0.75, y: 2 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16 }}
            aria-hidden="true"
          >
            <strong>{pct}</strong>
            <span>%</span>
          </motion.div>
        </div>

        <div className="sp-overlay-body">
          <div className="sp-overlay-progress-meta">
            <span>{screeningStatusLabel}</span>
            <span>{pct}% complete</span>
          </div>

          <div
            className="sp-overlay-track"
            role="progressbar"
            aria-label="Screening progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
          >
            <motion.div
              className="sp-overlay-bar"
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.55, ease: "easeOut" }}
            />
            <div className="sp-overlay-shimmer" />
          </div>

          <div className="sp-overlay-steps" aria-label="Screening stages">
            {steps.map((step) => (
              <span
                key={step.key}
                className={[
                  "sp-overlay-step",
                  step.active ? "is-active" : "",
                  step.complete ? "is-complete" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <span className="sp-overlay-step-dot" aria-hidden="true" />
                {step.label}
              </span>
            ))}
          </div>

          <p className="sp-overlay-hint">{hint}</p>
        </div>
      </motion.div>
    </motion.div>
  );

  if (typeof document === "undefined") {
    return overlay;
  }

  return createPortal(overlay, document.body);
}

export default function ScreeningPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { jobs } = useJobs();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queuedStartRef = useRef<number | null>(null);
  const latestLookupKeyRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);

  const [jobTitle, setJobTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [selectedJobPostId, setSelectedJobPostId] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [runStatus, setRunStatus] = useState<string | null>(null);
  const [runProgress, setRunProgress] = useState(0);
  const [runId, setRunId] = useState<string | null>(null);
  const [results, setResults] = useState<any[]>([]);
  const [top3, setTop3] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [isResolvingLatestRun, setIsResolvingLatestRun] = useState(false);
  const [submissionLimit, setSubmissionLimit] = useState("");
  const [showOverlay, setShowOverlay] = useState(false);
  const [applicantPreviews, setApplicantPreviews] = useState<ApplicantPreview[]>([]);
  const [loadingApplicants, setLoadingApplicants] = useState(false);
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);

  const viewMode = searchParams.get("view");
  const runIdFromQuery = searchParams.get("runId");
  const jobPostIdFromQuery = searchParams.get("jobPostId");
  const limitFromQuery = searchParams.get("limit");
  const submissionIdsFromQuery = searchParams.get("submissionIds");

  const selectedSubmissionIds = useMemo(() => {
    if (!submissionIdsFromQuery) return [];
    try {
      const parsed = JSON.parse(submissionIdsFromQuery);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item) => typeof item === "string" && item.trim());
    } catch {
      return [];
    }
  }, [submissionIdsFromQuery]);

  const weightSum = useMemo(
    () =>
      weights.semantic_weight +
      weights.skills_weight +
      weights.experience_weight,
    [weights]
  );

  const formatBytes = (bytes: number) => {
    if (!bytes && bytes !== 0) return "";
    if (bytes === 0) return "0 B";
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${sizes[i]}`;
  };

  const formatMatchScore = (score: number | string | null | undefined) => {
    const numeric = Number(score);
    if (!Number.isFinite(numeric)) return "-";
    return `${Math.round(numeric)}%`;
  };

  const normalizeWeights = (value: typeof DEFAULT_WEIGHTS) => {
    const sum =
      value.semantic_weight + value.skills_weight + value.experience_weight;
    if (!sum) return value;
    return {
      semantic_weight: value.semantic_weight / sum,
      skills_weight: value.skills_weight / sum,
      experience_weight: value.experience_weight / sum,
    };
  };

  const formatApplicantName = (row: any) => {
    const first = typeof row?.applicantFirstName === "string" ? row.applicantFirstName : "";
    const last = typeof row?.applicantLastName === "string" ? row.applicantLastName : "";
    const full = `${first} ${last}`.trim();
    return full || row?.filename || "Applicant";
  };

  const formatApplicantContact = (row: any) => {
    return row?.applicantEmail || row?.email || row?.applicantPhone || row?.phone || "";
  };

  const formatPreviewName = (a: ApplicantPreview) => {
    const first = a.firstName || "";
    const last = a.lastName || "";
    const full = `${first} ${last}`.trim();
    return full || a.email || "Applicant";
  };

  const recruiterJobs = useMemo(() => {
    return (jobs || []).filter((job: any) => job && job.id && job.status !== "closed");
  }, [jobs]);

  const buildDescriptionFromJob = (job: any) => {
    return typeof job?.description === "string" ? job.description.trim() : "";
  };

  const fetchApplicantPreviews = useCallback(async (jobPostId: string) => {
    if (!jobPostId) {
      setApplicantPreviews([]);
      return;
    }
    setLoadingApplicants(true);
    try {
      const data: any = await apiFetch(
        `/api/applicants?limit=50&offset=0&jobPostId=${encodeURIComponent(jobPostId)}`
      );
      const submissions = Array.isArray(data?.submissions) ? data.submissions : [];
      const eligibleSubmissions = submissions.filter(
        (s: any) => (s.resumeUrl || s.resumeStoragePath) && !s.aiScreened
      );
      setApplicantPreviews(
        eligibleSubmissions.map((s: any) => ({
          id: s.id,
          firstName: s.firstName,
          lastName: s.lastName,
          email: s.email,
          title: s.title,
          resumeUrl: s.resumeUrl,
          aiScreened: Boolean(s.aiScreened),
        }))
      );
    } catch {
      setApplicantPreviews([]);
    } finally {
      setLoadingApplicants(false);
    }
  }, []);

  const handleJobSelection = useCallback(
    (jobPostId: string) => {
      setSelectedJobPostId(jobPostId);
      setError(null);
      setResults([]);
      setTop3([]);

      if (!jobPostId) {
        setApplicantPreviews([]);
        return;
      }

      const selectedJob = recruiterJobs.find((job: any) => job.id === jobPostId);
      if (!selectedJob) return;

      setJobTitle(selectedJob.title || "");
      setJobDescription(buildDescriptionFromJob(selectedJob));
      fetchApplicantPreviews(jobPostId);
    },
    [fetchApplicantPreviews, recruiterJobs]
  );

  const applyRunResults = (data: any) => {
    setResults(data?.results || []);
    setTop3(data?.top3 || []);
    if (data?.run?.jobTitle) setJobTitle(data.run.jobTitle);
    if (data?.run?.jobDescription) setJobDescription(data.run.jobDescription);
    if (data?.run?.jobPostId) setSelectedJobPostId(data.run.jobPostId);
  };

  const isPdfFile = (file: File) =>
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

  const onPickFiles = (list: FileList | null) => {
    if (!list) return;
    const incoming = Array.from(list);
    const invalidType = incoming.find((file) => !isPdfFile(file));
    if (invalidType) {
      setError(`${invalidType.name} is not a PDF. Upload PDF resumes only.`);
      return;
    }
    const oversized = incoming.find((file) => file.size > MAX_CV_BYTES);
    if (oversized) {
      setError(`${oversized.name} is larger than 10 MB. Choose a smaller PDF.`);
      return;
    }
    setError(null);
    setResults([]);
    setTop3([]);
    setFiles(incoming);
  };

  const onDropFiles = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    onPickFiles(event.dataTransfer.files);
  };

  const clearFiles = () => {
    setFiles([]);
    setResults([]);
    setTop3([]);
    if (fileRef.current) fileRef.current.value = "";
  };

  const pollRun = async (id: string) => {
    try {
      const status: any = await apiFetch(`/api/screening/runs/${id}`);
      if (!isMountedRef.current) return;
      setRunStatus(status.status);
      setRunProgress(status.progress || 0);

      if (status.status === "done") {
        setRunProgress(1);
        const data = await apiFetch(`/api/screening/runs/${id}/results`);
        if (!isMountedRef.current) return;
        applyRunResults(data);
        setTimeout(() => {
          if (!isMountedRef.current) return;
          setShowOverlay(false);
          setIsRunning(false);
        }, 1200);
        queuedStartRef.current = null;
        return;
      }

      if (status.status === "failed") {
        setShowOverlay(false);
        const normalizedError = typeof status.error === "string" ? status.error.toLowerCase() : "";
        if (
          (normalizedError.includes("ai") && normalizedError.includes("unavailable")) ||
          normalizedError.includes("ai request timed out") ||
          normalizedError.includes("network failed")
        ) {
          setError("AI Engine unavailable. Please try again later.");
        } else {
          setError(status.error || "Screening failed");
        }
        setIsRunning(false);
        queuedStartRef.current = null;
        return;
      }

      if (
        status.status === "queued" &&
        queuedStartRef.current &&
        Date.now() - queuedStartRef.current > 60000
      ) {
        setError("Screening has been queued for over 60 seconds. Check that the queue worker is running.");
      }
    } catch (err: any) {
      if (!isMountedRef.current) return;
      setShowOverlay(false);
      setError(err.message || "Failed to fetch run status");
      setIsRunning(false);
      queuedStartRef.current = null;
      return;
    }

    if (isMountedRef.current) {
      pollRef.current = setTimeout(() => pollRun(id), 3000);
    }
  };

  const startPollingRun = (id: string) => {
    if (!id) return;
    if (pollRef.current) {
      clearTimeout(pollRef.current);
      pollRef.current = null;
    }

    setRunId(id);
    setRunStatus("queued");
    setRunProgress(0);
    setIsRunning(true);
    setShowOverlay(true);
    queuedStartRef.current = Date.now();
    pollRun(id);
  };

  const runScreening = async () => {
    setError(null);
    setResults([]);
    setTop3([]);

    if (weightSum === 0) {
      setError("Weights must sum to more than zero. Adjust the sliders before running.");
      return;
    }

    const normalizedWeights = normalizeWeights(weights);

    if (selectedSubmissionIds.length > 0) {
      const jobPostId = selectedJobPostId || jobPostIdFromQuery || "";
      if (!jobPostId) {
        setError("Job post is required to screen selected applicants.");
        return;
      }
      if (files.length > 0) {
        setError("Remove uploaded files to screen selected applicants.");
        return;
      }

      setIsRunning(true);
      setRunStatus("queued");
      setRunProgress(0);
      try {
        const data: any = await apiFetch("/api/screening/runs", {
          method: "POST",
          body: JSON.stringify({
            jobPostId,
            submissionIds: selectedSubmissionIds,
            weights: normalizedWeights,
          }),
        });
        setSearchParams((prev) => {
          const next = new URLSearchParams(prev);
          next.set("runId", data.runId);
          next.set("jobPostId", jobPostId);
          return next;
        });
        startPollingRun(data.runId);
      } catch (err: any) {
        setError(err?.status === 503 ? "AI Engine unavailable. Please try again later." : err.message || "Failed to start screening");
        setIsRunning(false);
      }
      return;
    }

    if (selectedJobPostId && files.length === 0) {
      if (!loadingApplicants && applicantPreviews.length === 0) {
        setError("No unscreened applicants with uploaded CVs are available for this job.");
        return;
      }

      let parsedLimit: number | undefined;
      if (submissionLimit.trim()) {
        const numeric = Number(submissionLimit);
        if (!Number.isInteger(numeric) || numeric <= 0) {
          setError("Limit must be a positive integer.");
          return;
        }
        parsedLimit = numeric;
      }

      const payload: Record<string, unknown> = {
        jobPostId: selectedJobPostId,
        weights: normalizedWeights,
      };
      if (parsedLimit) payload.limit = parsedLimit;

      setIsRunning(true);
      setRunStatus("queued");
      setRunProgress(0);

      try {
        const data: any = await apiFetch("/api/screening/runs", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSearchParams((prev) => {
          const next = new URLSearchParams(prev);
          next.set("runId", data.runId);
          next.set("jobPostId", selectedJobPostId);
          return next;
        });
        startPollingRun(data.runId);
      } catch (err: any) {
        setError(err?.status === 503 ? "AI Engine unavailable. Please try again later." : err.message || "Failed to start screening");
        setIsRunning(false);
      }
      return;
    }

    if (!jobTitle.trim() || !jobDescription.trim() || !files.length) {
      setError("Choose a job post with applicants, or add job details and upload at least one PDF resume.");
      return;
    }

    const form = new FormData();
    if (selectedJobPostId) form.append("jobPostId", selectedJobPostId);
    form.append("jobTitle", jobTitle.trim());
    form.append("jobDescription", jobDescription.trim());
    form.append("weights", JSON.stringify(normalizedWeights));
    files.forEach((file) => form.append("cvs", file));

    setIsRunning(true);
    setRunStatus("queued");
    setRunProgress(0);

    try {
      const data: any = await apiFetch("/api/screening/runs", {
        method: "POST",
        body: form,
      });
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set("runId", data.runId);
        if (selectedJobPostId) next.set("jobPostId", selectedJobPostId);
        return next;
      });
      startPollingRun(data.runId);
    } catch (err: any) {
      setError(err?.status === 503 ? "AI Engine unavailable. Please try again later." : err.message || "Failed to start screening");
      setIsRunning(false);
    }
  };

  const resetWeights = () => {
    setWeights(DEFAULT_WEIGHTS);
  };

  useEffect(() => {
    if (jobPostIdFromQuery && selectedJobPostId !== jobPostIdFromQuery) {
      handleJobSelection(jobPostIdFromQuery);
    }

    if (limitFromQuery !== null && submissionLimit !== limitFromQuery) {
      setSubmissionLimit(limitFromQuery);
    }
  }, [jobPostIdFromQuery, limitFromQuery, jobs, selectedJobPostId, submissionLimit, handleJobSelection]);

  useEffect(() => {
    if (viewMode === "results") return;
    if (runIdFromQuery) return;
    setWeights(DEFAULT_WEIGHTS);
  }, [viewMode, runIdFromQuery, jobPostIdFromQuery, submissionIdsFromQuery]);

  useEffect(() => {
    if (!runIdFromQuery) return;
    if (runIdFromQuery === runId) return;
    setError(null);
    startPollingRun(runIdFromQuery);
  }, [runIdFromQuery, runId]);

  useEffect(() => {
    if (viewMode !== "results") {
      latestLookupKeyRef.current = null;
      return;
    }
    if (runIdFromQuery || !jobPostIdFromQuery) return;
    if (latestLookupKeyRef.current === jobPostIdFromQuery) return;
    latestLookupKeyRef.current = jobPostIdFromQuery;

    let cancelled = false;
    const resolveLatestRun = async () => {
      setIsResolvingLatestRun(true);
      setError(null);
      try {
        const data: any = await apiFetch(
          `/api/screening/runs/latest?jobPostId=${encodeURIComponent(jobPostIdFromQuery)}`
        );
        if (cancelled) return;
        if (!data?.runId) {
          setError("No screening run found for this job yet.");
          return;
        }
        setSearchParams((prev) => {
          const next = new URLSearchParams(prev);
          next.set("runId", data.runId);
          next.set("jobPostId", jobPostIdFromQuery);
          return next;
        });
      } catch (err: any) {
        if (cancelled) return;
        setError(err?.status === 404 ? "No AI screening results found for this job yet. Run screening first." : err?.message || "Failed to load AI screening results.");
      } finally {
        if (!cancelled) setIsResolvingLatestRun(false);
      }
    };

    resolveLatestRun();
    return () => {
      cancelled = true;
    };
  }, [viewMode, runIdFromQuery, jobPostIdFromQuery, setSearchParams]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (pollRef.current) clearTimeout(pollRef.current);
    };
  }, []);

  useEffect(() => {
    if (selectedJobPostId && applicantPreviews.length === 0 && !loadingApplicants) {
      fetchApplicantPreviews(selectedJobPostId);
    }
  }, [selectedJobPostId, applicantPreviews.length, loadingApplicants, fetchApplicantPreviews]);

  const selectedJobLabel = (() => {
    const sel = recruiterJobs.find((j: any) => j.id === selectedJobPostId);
    return sel?.title || jobTitle?.trim() || "";
  })();

  const runStatusLabel = (() => {
    if (isRunning) {
      if (runStatus === "processing") return "Running";
      if (runStatus === "queued") return "Queued";
      return "Starting";
    }
    if (runStatus === "done") return "Done";
    if (runStatus === "failed") return "Failed";
    if (results.length > 0) return "Done";
    return "Idle";
  })();

  const selectedJobIdForRun = selectedJobPostId || jobPostIdFromQuery || "";
  const hasSelectedSubmissionBatch = selectedSubmissionIds.length > 0;
  const canRunScreening = (() => {
    if (isRunning || isResolvingLatestRun) return false;
    if (hasSelectedSubmissionBatch) return Boolean(selectedJobIdForRun);
    if (files.length > 0) return Boolean(jobTitle.trim() && jobDescription.trim());
    if (selectedJobPostId) return !loadingApplicants && applicantPreviews.length > 0;
    return false;
  })();
  const runDisabledReason = (() => {
    if (isRunning) return "Screening is already running.";
    if (isResolvingLatestRun) return "Results are still loading.";
    if (hasSelectedSubmissionBatch && !selectedJobIdForRun) return "Selected applicants need a linked job post.";
    if (files.length > 0 && (!jobTitle.trim() || !jobDescription.trim())) return "Add a target title and job description for uploaded CVs.";
    if (selectedJobPostId && loadingApplicants) return "Eligible applicants are still loading.";
    if (selectedJobPostId && applicantPreviews.length === 0) return "No unscreened applicants with uploaded CVs were found for this job.";
    if (!selectedJobPostId && files.length === 0) return "Choose a job post with applicants or upload PDF resumes.";
    return "";
  })();

  return (
    <section className="page screening-page-v2">
      <AnimatePresence>
        {showOverlay && (
          <ScreeningProgressOverlay progress={runProgress} status={runStatus} />
        )}
      </AnimatePresence>

      <header className="screening-hero">
        <div className="screening-hero-copy">
          <p className="screening-eyebrow">AI screening</p>
          <h1 className="screening-title">CV screening workspace</h1>
          <p className="screening-subtitle">
            {selectedJobLabel
              ? `Configure scoring and screen candidates for ${selectedJobLabel}.`
              : "Select a role, choose a candidate source, tune scoring weights, and run AI review."}
          </p>
        </div>
        <div className="screening-hero-actions">
          <button type="button" className="rec-jobs-btn rec-jobs-btn--ghost" onClick={() => navigate("/hr/jobs")}>
            <ArrowLeftIcon />
            <span>Back to jobs</span>
          </button>
          <button
            type="button"
            className="rec-jobs-btn rec-jobs-btn--primary"
            onClick={runScreening}
            disabled={!canRunScreening}
            title={runDisabledReason || "Run AI screening"}
          >
            {isRunning ? (
              <>
                <TalentScoutLoader label="Running screening" size="sm" inline />
                <span>Running...</span>
              </>
            ) : (
              <>
                <SparkIcon />
                <span>Run screening</span>
              </>
            )}
          </button>
        </div>
      </header>

      <div className="screening-kpi-grid" aria-label="Screening overview">
        <article className="screening-kpi">
          <div className="screening-kpi-label">Selected role</div>
          <div className="screening-kpi-value screening-kpi-value--text" title={selectedJobLabel || "No role selected"}>
            {selectedJobLabel || "No role selected"}
          </div>
          <div className="screening-kpi-sub">Job context</div>
        </article>
        <article className="screening-kpi">
          <div className="screening-kpi-label">Eligible applicants</div>
          <div className="screening-kpi-value">{loadingApplicants ? "-" : applicantPreviews.length}</div>
          <div className="screening-kpi-sub">Linked CVs ready</div>
        </article>
        <article className="screening-kpi">
          <div className="screening-kpi-label">Uploaded CVs</div>
          <div className="screening-kpi-value">{files.length}</div>
          <div className="screening-kpi-sub">Manual batch</div>
        </article>
        <article className="screening-kpi">
          <div className="screening-kpi-label">Run status</div>
          <div className="screening-kpi-value screening-kpi-value--text">
            {runStatusLabel}
            {results.length > 0 ? ` / ${results.length}` : ""}
          </div>
          <div className="screening-kpi-sub">Latest session</div>
        </article>
      </div>

      <div className="screening-flow" aria-label="Screening setup steps">
        <span className="screening-flow-step is-active">1. Role</span>
        <span className={selectedJobPostId || files.length > 0 ? "screening-flow-step is-active" : "screening-flow-step"}>2. Source</span>
        <span className="screening-flow-step is-active">3. Scoring</span>
        <span className={canRunScreening ? "screening-flow-step is-active" : "screening-flow-step"}>4. Run</span>
      </div>

      <div className="screening-layout">
        <div className="screening-main">
          <motion.article className="screening-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
            <div className="screening-card-header">
              <div>
                <span className="screening-card-kicker">Step 1</span>
                <h2 className="screening-card-title">Role context</h2>
              </div>
            </div>

            <div className="screening-form-grid">
              <label className="screening-field screening-field--full" htmlFor="screening-job-post-id">
                <span>Job post</span>
                <SelectNative id="screening-job-post-id" value={selectedJobPostId} onChange={(e) => handleJobSelection(e.target.value)}>
                  <option value="">Custom role without linked job post</option>
                  {recruiterJobs.map((job: any) => (
                    <option key={job.id} value={job.id}>
                      {job.title}
                    </option>
                  ))}
                </SelectNative>
              </label>

              <label className="screening-field" htmlFor="screening-job-title">
                <span>Target job title</span>
                <input id="screening-job-title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Frontend Developer" />
              </label>

              {selectedJobPostId && (
                <label className="screening-field" htmlFor="screening-submission-limit">
                  <span>Applicant limit</span>
                  <input id="screening-submission-limit" type="number" min={1} step={1} value={submissionLimit} onChange={(e) => setSubmissionLimit(e.target.value)} placeholder="All eligible" />
                </label>
              )}

              <label className="screening-field screening-field--full" htmlFor="screening-job-description">
                <span>Job description</span>
                <textarea
                  id="screening-job-description"
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste the role description, requirements, and must-have skills."
                  className="screening-jd-textarea"
                />
              </label>
            </div>
          </motion.article>

          <motion.article className="screening-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, delay: 0.04 }}>
            <div className="screening-card-header">
              <div>
                <span className="screening-card-kicker">Step 2</span>
                <h2 className="screening-card-title">Candidate source</h2>
              </div>
              <div className="screening-upload-actions">
                <button type="button" className="rec-jobs-btn rec-jobs-btn--ghost" onClick={() => fileRef.current?.click()}>
                  <UploadIcon />
                  <span>Choose PDFs</span>
                </button>
                {files.length > 0 && (
                  <button type="button" className="rec-jobs-btn rec-jobs-btn--ghost" onClick={clearFiles}>
                    Remove files
                  </button>
                )}
              </div>
            </div>

            <div className="screening-upload-zone" onDragOver={(event) => event.preventDefault()} onDrop={onDropFiles}>
              <input ref={fileRef} type="file" accept=".pdf,application/pdf" className="screening-file-input" multiple aria-label="Select PDF files for screening" onChange={(e) => onPickFiles(e.target.files)} />
              <UploadIcon size={22} />
              <div>
                <strong>Upload a manual PDF batch</strong>
                <p>Drag PDFs here or choose files. Each resume must be a PDF under 10 MB.</p>
              </div>
            </div>

            {files.length > 0 && (
              <div className="screening-selected-files" aria-label="Selected files">
                <div className="screening-selected-title">Selected files</div>
                {files.map((file) => (
                  <div key={`${file.name}-${file.lastModified}`} className="screening-file-item">
                    <b>{file.name}</b>
                    <span>{formatBytes(file.size)}</span>
                  </div>
                ))}
                <div className="screening-upload-note">Uploaded files override linked applicants for this run.</div>
              </div>
            )}

            {selectedJobPostId && files.length === 0 && (
              <div className="screening-applicants-panel">
                <div className="screening-applicants-head">
                  <div>
                    <span className="screening-card-kicker">Linked applicants</span>
                    <h3 className="screening-applicants-title">
                      {loadingApplicants ? "Loading applicants" : `${applicantPreviews.length} eligible applicant${applicantPreviews.length === 1 ? "" : "s"}`}
                    </h3>
                  </div>
                </div>

                {loadingApplicants && <LoadingState label="Loading applicants..." compact />}

                {!loadingApplicants && applicantPreviews.length > 0 && (
                  <div className="sp-applicants-list">
                    {applicantPreviews.slice(0, 10).map((a, i) => (
                      <motion.div key={a.id} className="sp-applicant-card" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.025, duration: 0.2 }}>
                        <div className="sp-applicant-avatar">{(a.firstName || "?")[0].toUpperCase()}</div>
                        <div className="sp-applicant-info">
                          <div className="sp-applicant-name">{formatPreviewName(a)}</div>
                          <div className="sp-applicant-meta">
                            <span>{a.title || "No title"}</span>
                            {a.email && <span>{a.email}</span>}
                          </div>
                        </div>
                        {a.resumeUrl && <div className="sp-applicant-cv-badge">CV</div>}
                      </motion.div>
                    ))}
                    {applicantPreviews.length > 10 && (
                      <div className="sp-applicants-more">+{applicantPreviews.length - 10} more eligible applicants</div>
                    )}
                  </div>
                )}

                {!loadingApplicants && applicantPreviews.length === 0 && (
                  <div className="sp-applicants-empty" role="status">
                    No unscreened applicants with uploaded CVs were found for this job.
                  </div>
                )}
              </div>
            )}
          </motion.article>

          <motion.article className="screening-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, delay: 0.08 }}>
            <div className="screening-card-header">
              <div>
                <span className="screening-card-kicker">Step 3</span>
                <h2 className="screening-card-title">Scoring weights</h2>
              </div>
              <button type="button" onClick={resetWeights} className="rec-jobs-btn rec-jobs-btn--ghost" disabled={isRunning}>
                <SlidersIcon />
                <span>Reset weights</span>
              </button>
            </div>

            <div className="screening-weights-grid">
              {WEIGHT_CONTROLS.map((control) => (
                <div key={control.key} className="screening-weight-item">
                  <label className="screening-weight-label" htmlFor={`weight-${control.key}`}>
                    <span>
                      {control.label}
                      <small>{control.hint}</small>
                    </span>
                    <strong>{Math.round(weights[control.key] * 100)}%</strong>
                  </label>
                  <input
                    id={`weight-${control.key}`}
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={weights[control.key]}
                    onChange={(e) => {
                      setWeights((prev) => ({
                        ...prev,
                        [control.key]: Number(e.target.value),
                      }));
                    }}
                  />
                </div>
              ))}

              <div className="screening-weight-total">
                <span>Weight total</span>
                <strong>{Math.round(weightSum * 100)}%</strong>
              </div>
              {Math.abs(weightSum - 1) > 0.01 && (
                <div className="screening-weight-note">
                  Weights will be normalized to 100% before the run starts.
                </div>
              )}
            </div>
          </motion.article>

          <AnimatePresence>
            {results.length > 0 && !showOverlay && (
              <motion.article key="results-card" className="screening-card screening-card--results" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ duration: 0.28 }}>
                <div className="screening-card-header">
                  <div>
                    <span className="screening-card-kicker">Output</span>
                    <h2 className="screening-card-title">Results for {jobTitle || selectedJobLabel || "Role"}</h2>
                  </div>
                </div>

                <div className="screening-results-list" role="table" aria-label="Screening results">
                  <div className="screening-result-head" role="row">
                    <span>Candidate</span>
                    <span>Semantic</span>
                    <span>Skills</span>
                    <span>Final</span>
                    <span>AI summary</span>
                  </div>
                  {results.map((row, idx) => (
                    <motion.div key={row.itemId || `${row.filename}-${idx}`} className="screening-result-row" role="row" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: idx * 0.035, duration: 0.22 }}>
                      <div className="screening-result-name" role="cell">
                        <strong>{formatApplicantName(row)}</strong>
                        {formatApplicantContact(row) && <span>{formatApplicantContact(row)}</span>}
                      </div>
                      <div className="screening-result-score" role="cell">{row.semanticScore ?? "-"}</div>
                      <div className="screening-result-score" role="cell">{row.skillsScore ?? "-"}</div>
                      <div className="screening-result-final" role="cell">{formatMatchScore(row.finalScore)}</div>
                      <div className={`screening-result-ai ${row.aiStatus === "failed" ? "failed" : ""}`} role="cell">
                        {row.aiStatus === "failed"
                          ? `AI status: failed - ${row.aiSummary?.error || "AI analysis failed."}`
                          : row.aiSummary?.summary || "AI summary pending."}
                      </div>
                    </motion.div>
                  ))}
                </div>
              </motion.article>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {results.length > 0 && top3.length > 0 && !showOverlay && (
              <motion.article key="top3-card" className="screening-card" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ duration: 0.28, delay: 0.04 }}>
                <div className="screening-card-header">
                  <div>
                    <span className="screening-card-kicker">Highlights</span>
                    <h2 className="screening-card-title">Top AI summaries</h2>
                  </div>
                </div>

                <div className="screening-top3-section">
                  {top3.map((row, idx) => (
                    <motion.div key={row.itemId || `top-${idx}`} className="screening-top3-card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 + idx * 0.06, duration: 0.22 }}>
                      <div className="screening-top3-name">{formatApplicantName(row)}</div>
                      {formatApplicantContact(row) && <div className="screening-top3-contact">{formatApplicantContact(row)}</div>}
                      <div className="screening-top3-summary">
                        {row.aiSummary?.summary || row.aiSummary?.error || "AI summary pending."}
                      </div>
                    </motion.div>
                  ))}
                </div>
              </motion.article>
            )}
          </AnimatePresence>
        </div>

        <aside className="screening-run-panel" aria-label="Run screening summary">
          <div className="screening-run-panel-head">
            <span className="screening-card-kicker">Step 4</span>
            <h2 className="screening-card-title">Run summary</h2>
          </div>

          <dl className="screening-run-list">
            <div>
              <dt>Source</dt>
              <dd>
                {hasSelectedSubmissionBatch
                  ? `${selectedSubmissionIds.length} selected applicants`
                  : files.length > 0
                    ? `${files.length} uploaded PDFs`
                    : selectedJobPostId
                      ? `${applicantPreviews.length} linked applicants`
                      : "No source selected"}
              </dd>
            </div>
            <div>
              <dt>Role</dt>
              <dd>{selectedJobLabel || jobTitle || "Not set"}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{runStatusLabel}</dd>
            </div>
          </dl>

          {isResolvingLatestRun && <LoadingState label="Loading latest AI screening results..." compact />}

          {error && <FeedbackNotice tone="error">{error}</FeedbackNotice>}

          {!isResolvingLatestRun && !error && (
            <div className="screening-run-hint">
              {runDisabledReason ||
                (files.length > 0
                  ? "Ready to screen uploaded CVs against the selected role."
                  : selectedJobPostId
                    ? "Ready to screen eligible applicants already attached to this job."
                    : "Choose a job post or upload PDF resumes to begin.")}
            </div>
          )}

          <button type="button" className="rec-jobs-btn rec-jobs-btn--primary screening-run-primary" onClick={runScreening} disabled={!canRunScreening}>
            {isRunning ? (
              <>
                <TalentScoutLoader label="Running screening" size="sm" inline />
                <span>Running...</span>
              </>
            ) : (
              <>
                <SparkIcon />
                <span>Run screening</span>
              </>
            )}
          </button>
        </aside>
      </div>
    </section>
  );
}
