import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FeedbackNotice, LoadingState } from "../../../components/Feedback";
import { apiFetch } from "../../../services/api";

type SubmissionRow = {
  id: string;
  firstName?: string;
  lastName?: string;
  title?: string;
  email?: string;
  phone?: string;
  location?: string;
  jobTitle?: string;
  resumeUrl?: string;
};

type RunSummary = {
  runId: string;
  status: string;
  progress: number;
};

type RunResultsPayload = {
  run?: {
    id: string;
    jobPostId?: string;
    status?: string;
    progress?: number;
    jobTitle?: string;
  };
  results?: Array<{
    submissionId?: string;
    applicantFirstName?: string;
    applicantLastName?: string;
    applicantEmail?: string;
    applicantPhone?: string;
    finalScore?: number;
    semanticScore?: number;
    skillsScore?: number;
    experienceScore?: number;
    aiStatus?: string;
    aiSummary?: any;
  }>;
};

export default function JobScreeningResultsPage() {
  const navigate = useNavigate();
  const { jobPostId } = useParams();

  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [results, setResults] = useState<RunResultsPayload["results"]>([]);
  const [jobTitle, setJobTitle] = useState("");
  // Two independent effects each decrement this counter when done
  const [loadingCount, setLoadingCount] = useState(2);
  const loading = loadingCount > 0;
  const [error, setError] = useState("");

  const formatScore = (value?: number | null) => {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return "—";
    return `${Math.round(numeric)}%`;
  };

  const formatApplicantName = (row: SubmissionRow, result?: any) => {
    const first = result?.applicantFirstName || row.firstName || "";
    const last = result?.applicantLastName || row.lastName || "";
    const full = `${first} ${last}`.trim();
    return full || row.email || "Applicant";
  };

  const resultsBySubmission = useMemo(() => {
    const map = new Map<string, any>();
    (results || []).forEach((row) => {
      if (row?.submissionId) {
        map.set(row.submissionId, row);
      }
    });
    return map;
  }, [results]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!jobPostId) {
        setError("Missing job id.");
        if (active) setLoadingCount((c) => c - 1);
        return;
      }
      setError("");
      try {
        const limit = 100;
        let offset = 0;
        let allSubmissions: SubmissionRow[] = [];
        while (true) {
          const data = await apiFetch(
            `/api/applicants?limit=${limit}&offset=${offset}&jobPostId=${encodeURIComponent(
              jobPostId
            )}`
          );
          const batch = Array.isArray(data?.submissions) ? data.submissions : [];
          allSubmissions = allSubmissions.concat(batch);
          if (batch.length < limit) break;
          offset += limit;
        }
        if (active) {
          setSubmissions(allSubmissions);
          if (allSubmissions.length && allSubmissions[0].jobTitle) {
            setJobTitle(allSubmissions[0].jobTitle || "");
          }
        }
      } catch (err: any) {
        if (active) {
          setError(err?.message || "Failed to load applicants.");
        }
      } finally {
        if (active) setLoadingCount((c) => c - 1);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [jobPostId]);

  useEffect(() => {
    let active = true;
    const loadRun = async () => {
      if (!jobPostId) {
        if (active) setLoadingCount((c) => c - 1);
        return;
      }
      try {
        const latest = await apiFetch(
          `/api/screening/runs/latest?jobPostId=${encodeURIComponent(jobPostId)}`
        );
        if (!active) return;
        setRunSummary({
          runId: latest.runId,
          status: latest.status,
          progress: Number(latest.progress || 0),
        });
        const runResults = (await apiFetch(
          `/api/screening/runs/${encodeURIComponent(latest.runId)}/results`
        )) as RunResultsPayload;
        if (!active) return;
        setResults(runResults.results || []);
        if (runResults?.run?.jobTitle) {
          setJobTitle(runResults.run.jobTitle);
        }
      } catch (err: any) {
        if (!active) return;
        if (err?.status === 404) {
          setRunSummary(null);
          setResults([]);
        } else {
          setError(err?.message || "Failed to load AI results.");
        }
      } finally {
        if (active) setLoadingCount((c) => c - 1);
      }
    };

    loadRun();
    return () => {
      active = false;
    };
  }, [jobPostId]);

  const screenedCount = useMemo(
    () => submissions.filter((s) => resultsBySubmission.has(s.id)).length,
    [submissions, resultsBySubmission]
  );

  return (
    <section className="page job-results-page">
      <div className="glass job-results-shell">
        <div className="job-results-header">
          <div>
            <p className="eyebrow">AI Results</p>
            <h1 className="job-results-title">{jobTitle || "Job applicants"}</h1>
            <p className="job-results-subtitle">
              Scores and screening details for all applicants in this job.
            </p>
          </div>
          <div className="job-results-actions">
            <button
              type="button"
              className="btn cta secondary"
              onClick={() => navigate(`/hr/applicants?jobPostId=${jobPostId}`)}
            >
              View Applicants
            </button>
            <button
              type="button"
              className="btn cta secondary"
              onClick={() => navigate(`/admin/screening?jobPostId=${jobPostId}`)}
            >
              Run Screening
            </button>
          </div>
        </div>

        {error && (
          <FeedbackNotice tone="error">
            {error}
          </FeedbackNotice>
        )}
        {loading && !error && <LoadingState label="Loading results..." />}

        {!loading && !error && (
          <>
            <div className="job-results-summary">
              <div className="job-results-summary-card">
                <div className="job-results-summary-label">Applicants</div>
                <div className="job-results-summary-value">{submissions.length}</div>
              </div>
              <div className="job-results-summary-card">
                <div className="job-results-summary-label">Screened</div>
                <div className="job-results-summary-value">{screenedCount}</div>
              </div>
              <div className="job-results-summary-card">
                <div className="job-results-summary-label">Run status</div>
                <div className="job-results-summary-value">
                  {runSummary?.status || "No run"}
                </div>
              </div>
            </div>

            {submissions.length === 0 ? (
              <div className="job-results-empty">No applicants yet.</div>
            ) : (
              <div className="job-results-list">
                {submissions.map((submission) => {
                  const result = resultsBySubmission.get(submission.id);
                  const aiStatus = result?.aiStatus || "not screened";
                  const statusKey = String(aiStatus).toLowerCase().replace(/\s+/g, "-");
                  const summary =
                    result?.aiSummary?.summary ||
                    result?.aiSummary?.error ||
                    (result ? "AI summary pending." : "Not screened yet.");

                  return (
                    <div key={submission.id} className="job-results-row">
                      <div>
                        <div className="job-results-name">
                          {formatApplicantName(submission, result)}
                        </div>
                        <div className="job-results-meta">
                          {submission.title || "No title"} • {submission.email || "No email"}
                        </div>
                      </div>
                      <div className="job-results-score">{formatScore(result?.finalScore)}</div>
                      <div className="job-results-score">{formatScore(result?.skillsScore)}</div>
                      <div className="job-results-score">{formatScore(result?.semanticScore)}</div>
                      <div className={`job-results-status job-results-status-${statusKey}`}>
                        {aiStatus}
                      </div>
                      <div className="job-results-actions-inline">
                        <button
                          type="button"
                          className="btn cta secondary job-results-details-btn"
                          onClick={() =>
                            navigate(`/hr/applicants/${submission.id}/analysis?jobPostId=${jobPostId}`)
                          }
                        >
                          View Details
                        </button>
                      </div>
                      <div className="job-results-summary-text">{summary}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
