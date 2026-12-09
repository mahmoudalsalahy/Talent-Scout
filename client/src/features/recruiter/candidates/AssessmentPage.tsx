import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AssessmentType,
  AssessmentStatus,
  type AssessmentDto,
  type CreateAssessmentRequestDto,
} from "@talentscout/shared";
import { SelectNative } from "@/components/ui/select-native";
import { FeedbackNotice, LoadingState, TalentScoutLoader } from "../../../components/Feedback";
import {
  fetchAssessmentsBySubmission,
  createAssessment,
} from "../../../services/api";
import { useJobs } from "../../../context/JobsContext";

const ASSESSMENT_TYPE_LABELS: Record<AssessmentType, string> = {
  [AssessmentType.Technical]: "Technical",
  [AssessmentType.Behavioral]: "Behavioral",
  [AssessmentType.CodingChallenge]: "Coding challenge",
  [AssessmentType.TakeHome]: "Take-home",
};

const ASSESSMENT_STATUS_LABELS: Record<AssessmentStatus, string> = {
  [AssessmentStatus.Pending]: "Pending",
  [AssessmentStatus.Sent]: "Sent",
  [AssessmentStatus.InProgress]: "In progress",
  [AssessmentStatus.Completed]: "Completed",
  [AssessmentStatus.Expired]: "Expired",
  [AssessmentStatus.Cancelled]: "Cancelled",
};

function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M19 12H5M12 19l-7-7 7-7" />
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

function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="m22 2-7 20-4-9-9-4 20-7Z" />
      <path d="M22 2 11 13" />
    </svg>
  );
}

function statusBadgeClass(status: AssessmentStatus): string {
  switch (status) {
    case AssessmentStatus.Completed:
      return "assessment-badge--completed";
    case AssessmentStatus.InProgress:
    case AssessmentStatus.Sent:
      return "assessment-badge--active";
    case AssessmentStatus.Expired:
    case AssessmentStatus.Cancelled:
      return "assessment-badge--inactive";
    default:
      return "assessment-badge--pending";
  }
}

function formatDate(value?: string) {
  if (!value) return "Not set";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function isValidUrl(value: string) {
  if (!value.trim()) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export default function AssessmentPage() {
  const navigate = useNavigate();
  const { submissionId } = useParams<{ submissionId: string }>();
  const [searchParams] = useSearchParams();
  const jobPostId = searchParams.get("jobPostId");
  const { getJobById } = useJobs();
  const job = jobPostId ? getJobById(jobPostId) : undefined;
  const usesJobPostAssessment = Boolean(job?.quizAssessment || job?.assessmentTask);

  const [assessments, setAssessments] = useState<AssessmentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [type, setType] = useState<AssessmentType>(AssessmentType.Technical);
  const [externalLink, setExternalLink] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    if (usesJobPostAssessment && externalLink) {
      setExternalLink("");
    }
  }, [usesJobPostAssessment, externalLink]);

  useEffect(() => {
    if (!submissionId) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const data = await fetchAssessmentsBySubmission(submissionId);
        if (active) setAssessments(data);
      } catch (err: any) {
        if (active) setError(err?.message || "Failed to load assessments.");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [submissionId]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!submissionId) return;

    if (!isValidUrl(externalLink)) {
      setError("Use a valid http or https assessment link, or leave the field empty.");
      return;
    }

    if (dueAt) {
      const dueTime = new Date(dueAt).getTime();
      if (!Number.isFinite(dueTime) || dueTime < Date.now() - 60 * 1000) {
        setError("Choose a future due date or leave the due date empty.");
        return;
      }
    }

    setSubmitting(true);
    setError("");
    setSuccessMsg("");
    try {
      const payload: CreateAssessmentRequestDto = {
        submissionId,
        type,
        externalLink: externalLink.trim() || undefined,
        dueAt: dueAt ? new Date(dueAt).toISOString() : undefined,
        notes: notes.trim() || undefined,
      };
      const created = await createAssessment(payload);
      setAssessments((prev) => [created, ...prev]);
      setSuccessMsg(
        !externalLink.trim() && usesJobPostAssessment
          ? "Assessment sent. The applicant can now open the task assessment configured on this job post."
          : "Assessment was created and added to this candidate record."
      );
      setExternalLink("");
      setDueAt("");
      setNotes("");
    } catch (err: any) {
      setError(err?.message || "Failed to create assessment.");
    } finally {
      setSubmitting(false);
    }
  };

  const backUrl = `/hr/applicants/${submissionId}/analysis${jobPostId ? `?jobPostId=${encodeURIComponent(jobPostId)}` : ""}`;

  return (
    <section className="page rec-jobs applicant-workflow-page applicant-action-page-v3 assessment-page assessment-page-v3">
      <header className="rec-jobs-hero applicant-workflow-hero">
        <div className="rec-jobs-hero-copy">
          <p className="rec-jobs-eyebrow">Assessment</p>
          <h1 className="rec-jobs-title">Send assessment</h1>
          <p className="rec-jobs-subtitle">
            Create a focused assessment record for this applicant and keep the evaluation trail tied to the hiring pipeline.
          </p>
        </div>
        <div className="rec-jobs-hero-actions applicant-workflow-actions">
          <button type="button" className="rec-jobs-btn rec-jobs-btn--ghost" onClick={() => navigate(backUrl)}>
            <BackIcon />
            <span>Back to analysis</span>
          </button>
        </div>
      </header>

      {error && (
        <FeedbackNotice tone="error" title="Assessment needs attention">
          {error}
        </FeedbackNotice>
      )}
      {successMsg && (
        <FeedbackNotice tone="success" title="Assessment saved">
          {successMsg}
        </FeedbackNotice>
      )}

      <div className="applicant-action-layout">
        <form className="applicant-workflow-card applicant-action-form" onSubmit={handleSubmit}>
          <div className="applicant-workflow-card-head">
            <span className="applicant-workflow-kicker">New assessment</span>
            <h2>Assessment details</h2>
            <p>Use one clear task type and a deadline only when the candidate has a real delivery window.</p>
            {usesJobPostAssessment && (
              <p>
                This job already has a saved task assessment. If you leave the external link empty, the applicant will receive the in-app assessment from the job post.
              </p>
            )}
          </div>

          <div className="applicant-action-form-grid">
            <label className="applicant-action-field" htmlFor="assessment-type">
              <span>Assessment type</span>
              <SelectNative
                id="assessment-type"
                value={type}
                onChange={(event) => setType(event.target.value as AssessmentType)}
              >
                {Object.values(AssessmentType).map((assessmentType) => (
                  <option key={assessmentType} value={assessmentType}>
                    {ASSESSMENT_TYPE_LABELS[assessmentType]}
                  </option>
                ))}
              </SelectNative>
            </label>

            <label className="applicant-action-field" htmlFor="assessment-link">
              <span>Assessment link</span>
              <input
                id="assessment-link"
                type="url"
                value={externalLink}
                onChange={(event) => setExternalLink(event.target.value)}
                placeholder={usesJobPostAssessment ? "Using the saved quiz assessment from this job post" : "https://example.com/assessment"}
                aria-describedby="assessment-link-help"
                disabled={usesJobPostAssessment}
              />
              <small id="assessment-link-help">
                {usesJobPostAssessment
                  ? "This applicant will receive the saved in-app quiz assessment for this job. External links are disabled for this send flow."
                  : "Optional. Use an external task, coding challenge, or shared brief link."}
              </small>
            </label>

            <label className="applicant-action-field" htmlFor="assessment-due-at">
              <span>Due date</span>
              <input
                id="assessment-due-at"
                type="datetime-local"
                value={dueAt}
                onChange={(event) => setDueAt(event.target.value)}
              />
            </label>

            <label className="applicant-action-field applicant-action-field--wide" htmlFor="assessment-notes">
              <span>Notes</span>
              <textarea
                id="assessment-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Add candidate-facing context or internal reviewer notes."
                rows={4}
              />
            </label>
          </div>

          <div className="applicant-action-submit-row">
            <button type="submit" className="rec-jobs-btn rec-jobs-btn--primary" disabled={submitting}>
              {submitting ? (
                <>
                  <TalentScoutLoader label="Sending assessment" size="sm" inline />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <SendIcon />
                  <span>Send assessment</span>
                </>
              )}
            </button>
          </div>
        </form>

        <aside className="applicant-workflow-card applicant-action-history" aria-label="Assessment history">
          <div className="applicant-workflow-card-head">
            <span className="applicant-workflow-kicker">History</span>
            <h2>Assessment history</h2>
          </div>

          {loading && <LoadingState label="Loading assessments..." compact />}

          {!loading && assessments.length === 0 && (
            <div className="applicant-workflow-empty">No assessments have been created for this candidate.</div>
          )}

          {!loading && assessments.length > 0 && (
            <div className="applicant-action-history-list">
              {assessments.map((assessment) => (
                <article key={assessment.id} className="applicant-action-history-card">
                  <div className="applicant-action-history-head">
                    <strong>{ASSESSMENT_TYPE_LABELS[assessment.type] || assessment.type}</strong>
                    <span className={`assessment-badge ${statusBadgeClass(assessment.status)}`}>
                      {ASSESSMENT_STATUS_LABELS[assessment.status] || assessment.status}
                    </span>
                  </div>
                  <dl className="applicant-workflow-detail-list">
                    {assessment.externalLink && (
                      <div>
                        <dt>Link</dt>
                        <dd>
                          <a href={assessment.externalLink} target="_blank" rel="noreferrer">
                            Open assessment
                          </a>
                        </dd>
                      </div>
                    )}
                    {assessment.score !== undefined && (
                      <div>
                        <dt>Score</dt>
                        <dd>{assessment.score}{assessment.maxScore ? ` / ${assessment.maxScore}` : ""}</dd>
                      </div>
                    )}
                    <div>
                      <dt>Due</dt>
                      <dd>{formatDate(assessment.dueAt)}</dd>
                    </div>
                    <div>
                      <dt>Created</dt>
                      <dd>{formatDate(assessment.createdAt)}</dd>
                    </div>
                    {assessment.completedAt && (
                      <div>
                        <dt>Completed</dt>
                        <dd>{formatDate(assessment.completedAt)}</dd>
                      </div>
                    )}
                    {assessment.notes && (
                      <div>
                        <dt>Notes</dt>
                        <dd>{assessment.notes}</dd>
                      </div>
                    )}
                  </dl>
                </article>
              ))}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
