import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FeedbackNotice, LoadingState, TalentScoutLoader } from "../../../components/Feedback";
import {
  fetchInterviewAiJobInfo,
  fetchInterviewAiCandidates,
  computeInterviewScores,
  fetchInterviewTaskStatus,
  fetchInterviewScoreReport,
  type InterviewAiJob,
  type InterviewAiCandidate,
  type InterviewAiScoreReport,
  type InterviewAiTaskStatus,
} from "../../../services/interviewAi.service";

function formatScore(val?: number | null) {
  if (val == null) return "—";
  return `${(val * 100).toFixed(1)}%`;
}

function statusBadge(status?: string | null) {
  switch (status) {
    case "done":
      return "interview-badge--completed";
    case "processing":
    case "queued":
      return "interview-badge--active";
    case "failed":
      return "interview-badge--inactive";
    default:
      return "interview-badge--pending";
  }
}

export default function InterviewAiResultsPage() {
  const navigate = useNavigate();
  const { jobId: jobIdParam } = useParams<{ jobId: string }>();
  const jobId = parseInt(jobIdParam || "", 10);

  const [job, setJob] = useState<InterviewAiJob | null>(null);
  const [candidates, setCandidates] = useState<InterviewAiCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [taskStatus, setTaskStatus] = useState<InterviewAiTaskStatus | null>(null);
  const [scoreReport, setScoreReport] = useState<InterviewAiScoreReport | null>(null);
  const [computing, setComputing] = useState(false);

  // Number of top candidates to analyze
  const [topN, setTopN] = useState("5");

  useEffect(() => {
    if (!Number.isFinite(jobId)) return;
    loadData();
  }, [jobId]);

  // Auto-poll when processing (I-5: surface errors instead of swallowing them).
  useEffect(() => {
    if (!selectedUserId || !taskStatus) return;
    if (taskStatus.status !== "queued" && taskStatus.status !== "processing") return;

    let active = true;
    let retries = 0;
    const MAX_RETRIES = 10;

    const interval = setInterval(async () => {
      try {
        const status = await fetchInterviewTaskStatus(selectedUserId, jobId);
        if (!active) return;
        setTaskStatus(status);
        if (status.status === "done") {
          const report = await fetchInterviewScoreReport({
            user_id: selectedUserId,
            job_id: jobId,
          });
          if (!active) return;
          setScoreReport(report);
        }
        retries = 0;
      } catch (err: any) {
        if (!active) return;
        retries++;
        if (retries >= MAX_RETRIES) {
          clearInterval(interval);
          setError("Lost connection while polling for results. Please refresh.");
        }
      }
    }, 4000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [selectedUserId, taskStatus?.status, jobId]);

  async function loadData() {
    setLoading(true);
    try {
      const [jobData, candidatesData] = await Promise.all([
        fetchInterviewAiJobInfo(jobId),
        fetchInterviewAiCandidates(jobId).catch(() => []),
      ]);
      setJob(jobData);
      setCandidates(Array.isArray(candidatesData) ? candidatesData : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load data.");
    } finally {
      setLoading(false);
    }
  }

  async function handleComputeScores(userId: number) {
    setError("");
    setSuccess("");
    setComputing(true);
    setSelectedUserId(userId);
    setScoreReport(null);
    try {
      const result = await computeInterviewScores({
        user_id: userId,
        job_id: jobId,
      });
      setTaskStatus({ status: "queued", ...result });
      setSuccess("Score computation started. Polling for results...");
    } catch (err: any) {
      setError(err?.message || "Failed to start computation.");
    } finally {
      setComputing(false);
    }
  }

  async function handleAnalyzeTopN() {
    const n = parseInt(topN, 10);
    if (!Number.isFinite(n) || n <= 0) {
      setError("Please enter a valid number for Top Candidates.");
      return;
    }

    const unanalyzed = candidates.filter(
      (c) => c.processing_status !== "done" && c.processing_status !== "processing"
    );

    // Assuming candidates are sorted by score descending from the backend
    const targetCandidates = candidates.slice(0, n).filter(
      (c) => c.processing_status !== "done" && c.processing_status !== "processing"
    );

    if (targetCandidates.length === 0) {
      setSuccess(`The top ${n} candidates have already been analyzed or are processing.`);
      return;
    }

    setComputing(true);
    setError("");
    setSuccess(`Starting batch analysis for ${targetCandidates.length} candidate(s)...`);

    let startedCount = 0;
    for (const c of targetCandidates) {
      try {
        await computeInterviewScores({ user_id: c.userId, job_id: jobId });
        startedCount++;
      } catch (err) {
        console.error(`Failed to start computation for candidate ${c.userId}:`, err);
      }
    }

    setSuccess(`Successfully started analysis for ${startedCount} out of ${targetCandidates.length} candidate(s).`);
    setComputing(false);
    loadData(); // Reload to update status badges
  }

  async function handleViewScores(userId: number) {
    setError("");
    setSelectedUserId(userId);
    try {
      const [status, report] = await Promise.all([
        fetchInterviewTaskStatus(userId, jobId),
        fetchInterviewScoreReport({ user_id: userId, job_id: jobId }).catch(() => null),
      ]);
      setTaskStatus(status);
      setScoreReport(report);
    } catch (err: any) {
      setError(err?.message || "Failed to load scores.");
    }
  }

  if (loading) {
    return (
      <section className="page interview-page">
        <div className="glass interview-shell">
          <LoadingState label="Loading interview results..." />
        </div>
      </section>
    );
  }

  return (
    <section className="page interview-page">
      <div className="glass interview-shell">
        <div className="interview-header">
          <div>
            <p className="eyebrow">Interview AI Results</p>
            <h1 className="interview-title">{job?.title || "Job"}</h1>
            <p className="interview-subtitle">
              {job?.company} · {job?.job_type}
            </p>
          </div>
          <div className="interview-actions">
            <button
              type="button"
              className="btn cta secondary"
              onClick={() => navigate("/hr/interview-ai/jobs")}
            >
              Back to Jobs
            </button>
          </div>
        </div>

        {error && (
          <FeedbackNotice tone="error">
            {error}
          </FeedbackNotice>
        )}
        {success && (
          <FeedbackNotice tone="success">
            {success}
          </FeedbackNotice>
        )}

        {/* ── Candidates List ── */}
        <div className="interview-history">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
            <h2 className="interview-history-title" style={{ margin: 0 }}>
              Candidates ({candidates.length})
            </h2>
            
            {candidates.length > 0 && (
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                <span style={{ fontSize: "0.9rem", opacity: 0.8 }}>Analyze Top:</span>
                <input
                  type="number"
                  min="1"
                  max={candidates.length}
                  value={topN}
                  onChange={(e) => setTopN(e.target.value)}
                  className="interview-input"
                  style={{ width: "60px", padding: "0.25rem 0.5rem", margin: 0, height: "auto" }}
                />
                <button
                  className="btn cta primary"
                  onClick={handleAnalyzeTopN}
                  disabled={computing}
                  style={{ padding: "0.4rem 1rem", fontSize: "0.9rem" }}
                >
                  {computing ? (
                    <>
                      <TalentScoutLoader label="Starting analysis" size="sm" inline />
                      <span>Starting...</span>
                    </>
                  ) : "Run Analysis"}
                </button>
              </div>
            )}
          </div>

          {candidates.length === 0 && (
            <div className="interview-empty">
              No candidates have applied for this interview job yet.
            </div>
          )}

          {candidates.length > 0 && (
            <div className="interview-list">
              {candidates.map((c) => (
                <div
                  key={c.userId}
                  className={`interview-card ${selectedUserId === c.userId ? "interview-card--selected" : ""}`}
                >
                  <div className="interview-card-header">
                    <span className="interview-card-format">
                      {c.first_name} {c.last_name}
                    </span>
                    <span className={`interview-badge ${statusBadge(c.processing_status)}`}>
                      {c.processing_status || "pending"}
                    </span>
                  </div>
                  <div className="interview-card-details">
                    <div className="interview-card-detail">
                      <span>Email</span>
                      <span>{c.email}</span>
                    </div>
                    <div className="interview-card-detail">
                      <span>Score</span>
                      <span>{formatScore(c.total_score)}</span>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem" }}>
                    <button
                      className="btn cta primary"
                      onClick={() => handleComputeScores(c.userId)}
                      disabled={computing}
                      style={{ fontSize: "0.8rem", padding: "0.4rem 0.8rem" }}
                    >
                      {computing && selectedUserId === c.userId
                        ? (
                          <>
                            <TalentScoutLoader label="Computing scores" size="sm" inline />
                            <span>Computing...</span>
                          </>
                        )
                        : "Analyze"}
                    </button>
                    <button
                      className="btn cta secondary"
                      onClick={() => handleViewScores(c.userId)}
                      style={{ fontSize: "0.8rem", padding: "0.4rem 0.8rem" }}
                    >
                      View Scores
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Score Report ── */}
        {selectedUserId && taskStatus && (
          <div className="interview-history" style={{ marginTop: "2rem" }}>
            <h2 className="interview-history-title">
              Analysis Result
              <span className={`interview-badge ${statusBadge(taskStatus.status)}`} style={{ marginLeft: "0.75rem" }}>
                {taskStatus.status}
              </span>
            </h2>

            {taskStatus.status === "queued" || taskStatus.status === "processing" ? (
              <LoadingState
                label="AI is processing videos. This may take a few minutes."
                compact
              />
            ) : null}

            {scoreReport && (
              <div className="interview-card" style={{ marginTop: "1rem" }}>
                <div className="interview-card-header">
                  <span className="interview-card-format">
                    {scoreReport.first_name} {scoreReport.last_name}
                  </span>
                  <span className="interview-badge interview-badge--completed">
                    Score: {(scoreReport.total_score * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="interview-card-details">
                  <div className="interview-card-detail">
                    <span>English Score</span>
                    <span>{(scoreReport.total_english_score * 100).toFixed(1)}%</span>
                  </div>
                  <div className="interview-card-detail">
                    <span>Personality</span>
                    <span>
                      {[scoreReport.trait1, scoreReport.trait2, scoreReport.trait3]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                  </div>
                  <div className="interview-card-detail">
                    <span>Quality</span>
                    <span>{scoreReport.result_quality}</span>
                  </div>
                </div>

                {/* Overall professional evaluation */}
                {scoreReport.overall_summary && (
                  <div
                    style={{
                      marginTop: "1.25rem",
                      padding: "1rem 1.15rem",
                      background: "rgba(99, 102, 241, 0.08)",
                      borderRadius: "0.6rem",
                      borderLeft: "3px solid var(--ts-accent-secondary, #6366f1)",
                    }}
                  >
                    <div style={{ fontWeight: 700, marginBottom: "0.6rem", fontSize: "0.95rem" }}>
                      Overall Evaluation
                    </div>
                    <div
                      style={{
                        fontSize: "0.88rem",
                        lineHeight: 1.65,
                        whiteSpace: "pre-wrap",
                        opacity: 0.92,
                      }}
                    >
                      {scoreReport.overall_summary}
                    </div>
                  </div>
                )}

                {/* Per-question results */}
                {scoreReport.questions.map((q, i) => (
                  <div key={i} style={{
                    marginTop: "1rem",
                    padding: "1rem",
                    background: "rgba(255,255,255,0.03)",
                    borderRadius: "0.5rem",
                    borderLeft: "3px solid var(--accent-primary, #6c63ff)",
                  }}>
                    <div style={{ fontWeight: 600, marginBottom: "0.5rem" }}>
                      Q{i + 1}: {q.question}
                    </div>
                    {q.summary && (
                      <div style={{ fontSize: "0.85rem", opacity: 0.8, marginBottom: "0.35rem" }}>
                        <strong>Summary:</strong> {q.summary}
                      </div>
                    )}
                    {q.justification && (
                      <div style={{ fontSize: "0.85rem", opacity: 0.8, marginBottom: "0.35rem" }}>
                        <strong>Why this relevance:</strong> {q.justification}
                      </div>
                    )}
                    <div style={{ display: "flex", gap: "1rem", fontSize: "0.85rem" }}>
                      {q.relevance != null && (
                        <span>Relevance: {(q.relevance * 100).toFixed(0)}%</span>
                      )}
                      {q.emotion && <span>Emotion: {q.emotion}</span>}
                    </div>
                  </div>
                ))}

                {scoreReport.warnings.length > 0 && (
                  <FeedbackNotice tone="warning" title="Review warnings">
                    {scoreReport.warnings.join(", ")}
                  </FeedbackNotice>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
