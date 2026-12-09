import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  InterviewFormat,
  InterviewStatus,
  type InterviewSlotDto,
  type CreateInterviewRequestDto,
} from "@talentscout/shared";
import { SelectNative } from "@/components/ui/select-native";
import { FeedbackNotice, LoadingState, TalentScoutLoader } from "../../../components/Feedback";
import {
  fetchInterviewsBySubmission,
  createInterviewSlot,
} from "../../../services/api";

const FORMAT_LABELS: Record<InterviewFormat, string> = {
  [InterviewFormat.VideoCall]: "Video call",
  [InterviewFormat.PhoneCall]: "Phone call",
  [InterviewFormat.InPerson]: "In person",
  [InterviewFormat.Technical]: "Technical",
  [InterviewFormat.Panel]: "Panel",
};

const STATUS_LABELS: Record<InterviewStatus, string> = {
  [InterviewStatus.Scheduled]: "Scheduled",
  [InterviewStatus.Confirmed]: "Confirmed",
  [InterviewStatus.Completed]: "Completed",
  [InterviewStatus.Cancelled]: "Cancelled",
  [InterviewStatus.NoShow]: "No show",
};

function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M19 12H5M12 19l-7-7 7-7" />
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

function statusBadgeClass(status: InterviewStatus): string {
  switch (status) {
    case InterviewStatus.Completed:
      return "interview-badge--completed";
    case InterviewStatus.Confirmed:
    case InterviewStatus.Scheduled:
      return "interview-badge--active";
    case InterviewStatus.Cancelled:
    case InterviewStatus.NoShow:
      return "interview-badge--inactive";
    default:
      return "interview-badge--pending";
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

function isValidEmail(value: string) {
  if (!value.trim()) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export default function InterviewPage() {
  const navigate = useNavigate();
  const { submissionId } = useParams<{ submissionId: string }>();
  const [searchParams] = useSearchParams();
  const jobPostId = searchParams.get("jobPostId");

  const [interviews, setInterviews] = useState<InterviewSlotDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [format, setFormat] = useState<InterviewFormat>(InterviewFormat.VideoCall);
  const [scheduledAt, setScheduledAt] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [interviewerName, setInterviewerName] = useState("");
  const [interviewerEmail, setInterviewerEmail] = useState("");
  const [meetingLink, setMeetingLink] = useState("");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    if (!submissionId) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const data = await fetchInterviewsBySubmission(submissionId);
        if (active) setInterviews(data);
      } catch (err: any) {
        if (active) setError(err?.message || "Failed to load interviews.");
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
    if (!scheduledAt) {
      setError("Select a date and time for the interview.");
      return;
    }

    const scheduledTime = new Date(scheduledAt).getTime();
    if (!Number.isFinite(scheduledTime) || scheduledTime < Date.now() - 60 * 1000) {
      setError("Choose a future interview time.");
      return;
    }

    const parsedDuration = Number.parseInt(durationMinutes, 10);
    if (!Number.isInteger(parsedDuration) || parsedDuration < 15) {
      setError("Duration must be at least 15 minutes.");
      return;
    }

    if (!isValidEmail(interviewerEmail)) {
      setError("Enter a valid interviewer email or leave it empty.");
      return;
    }

    if (!isValidUrl(meetingLink)) {
      setError("Use a valid http or https meeting link, or leave the field empty.");
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccessMsg("");
    try {
      const payload: CreateInterviewRequestDto = {
        submissionId,
        format,
        scheduledAt: new Date(scheduledAt).toISOString(),
        durationMinutes: parsedDuration,
        interviewerName: interviewerName.trim() || undefined,
        interviewerEmail: interviewerEmail.trim() || undefined,
        meetingLink: meetingLink.trim() || undefined,
        location: location.trim() || undefined,
        notes: notes.trim() || undefined,
      };
      const created = await createInterviewSlot(payload);
      setInterviews((prev) => [created, ...prev]);
      setSuccessMsg("Interview was scheduled and added to this candidate record.");
      setScheduledAt("");
      setDurationMinutes("60");
      setInterviewerName("");
      setInterviewerEmail("");
      setMeetingLink("");
      setLocation("");
      setNotes("");
    } catch (err: any) {
      setError(err?.message || "Failed to schedule interview.");
    } finally {
      setSubmitting(false);
    }
  };

  const backUrl = `/hr/applicants/${submissionId}/analysis${jobPostId ? `?jobPostId=${encodeURIComponent(jobPostId)}` : ""}`;

  return (
    <section className="page rec-jobs applicant-workflow-page applicant-action-page-v3 interview-page interview-page-v3">
      <header className="rec-jobs-hero applicant-workflow-hero">
        <div className="rec-jobs-hero-copy">
          <p className="rec-jobs-eyebrow">Interview</p>
          <h1 className="rec-jobs-title">Schedule interview</h1>
          <p className="rec-jobs-subtitle">
            Create a clear interview slot with format, timing, interviewer context, and candidate instructions.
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
        <FeedbackNotice tone="error" title="Interview needs attention">
          {error}
        </FeedbackNotice>
      )}
      {successMsg && (
        <FeedbackNotice tone="success" title="Interview scheduled">
          {successMsg}
        </FeedbackNotice>
      )}

      <div className="applicant-action-layout">
        <form className="applicant-workflow-card applicant-action-form" onSubmit={handleSubmit}>
          <div className="applicant-workflow-card-head">
            <span className="applicant-workflow-kicker">New interview</span>
            <h2>Interview details</h2>
            <p>Give the candidate enough context to arrive prepared and reduce scheduling back-and-forth.</p>
          </div>

          <div className="applicant-action-form-grid">
            <label className="applicant-action-field" htmlFor="interview-format">
              <span>Format</span>
              <SelectNative
                id="interview-format"
                value={format}
                onChange={(event) => setFormat(event.target.value as InterviewFormat)}
              >
                {Object.values(InterviewFormat).map((interviewFormat) => (
                  <option key={interviewFormat} value={interviewFormat}>
                    {FORMAT_LABELS[interviewFormat]}
                  </option>
                ))}
              </SelectNative>
            </label>

            <label className="applicant-action-field" htmlFor="interview-scheduled-at">
              <span>Date and time</span>
              <input
                id="interview-scheduled-at"
                type="datetime-local"
                value={scheduledAt}
                onChange={(event) => setScheduledAt(event.target.value)}
                required
              />
            </label>

            <label className="applicant-action-field" htmlFor="interview-duration">
              <span>Duration</span>
              <input
                id="interview-duration"
                type="number"
                min={15}
                step={15}
                value={durationMinutes}
                onChange={(event) => setDurationMinutes(event.target.value)}
              />
              <small>Use 15 minute increments.</small>
            </label>

            <label className="applicant-action-field" htmlFor="interview-meeting-link">
              <span>Meeting link</span>
              <input
                id="interview-meeting-link"
                type="url"
                value={meetingLink}
                onChange={(event) => setMeetingLink(event.target.value)}
                placeholder="https://meet.google.com/..."
              />
            </label>

            <label className="applicant-action-field" htmlFor="interview-name">
              <span>Interviewer name</span>
              <input
                id="interview-name"
                type="text"
                value={interviewerName}
                onChange={(event) => setInterviewerName(event.target.value)}
                placeholder="Jane Smith"
              />
            </label>

            <label className="applicant-action-field" htmlFor="interview-email">
              <span>Interviewer email</span>
              <input
                id="interview-email"
                type="email"
                value={interviewerEmail}
                onChange={(event) => setInterviewerEmail(event.target.value)}
                placeholder="jane@company.com"
              />
            </label>

            <label className="applicant-action-field" htmlFor="interview-location">
              <span>Location</span>
              <input
                id="interview-location"
                type="text"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                placeholder="Room 301 or remote"
              />
            </label>

            <label className="applicant-action-field applicant-action-field--wide" htmlFor="interview-notes">
              <span>Notes</span>
              <textarea
                id="interview-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Add preparation notes, agenda, or internal reminders."
                rows={4}
              />
            </label>
          </div>

          <div className="applicant-action-submit-row">
            <button type="submit" className="rec-jobs-btn rec-jobs-btn--primary" disabled={submitting}>
              {submitting ? (
                <>
                  <TalentScoutLoader label="Scheduling interview" size="sm" inline />
                  <span>Scheduling...</span>
                </>
              ) : (
                <>
                  <CalendarIcon />
                  <span>Schedule interview</span>
                </>
              )}
            </button>
          </div>
        </form>

        <aside className="applicant-workflow-card applicant-action-history" aria-label="Interview history">
          <div className="applicant-workflow-card-head">
            <span className="applicant-workflow-kicker">History</span>
            <h2>Interview history</h2>
          </div>

          {loading && <LoadingState label="Loading interviews..." compact />}

          {!loading && interviews.length === 0 && (
            <div className="applicant-workflow-empty">No interviews have been scheduled for this candidate.</div>
          )}

          {!loading && interviews.length > 0 && (
            <div className="applicant-action-history-list">
              {interviews.map((interview) => (
                <article key={interview.id} className="applicant-action-history-card">
                  <div className="applicant-action-history-head">
                    <strong>{FORMAT_LABELS[interview.format] || interview.format}</strong>
                    <span className={`interview-badge ${statusBadgeClass(interview.status)}`}>
                      {STATUS_LABELS[interview.status] || interview.status}
                    </span>
                  </div>
                  <dl className="applicant-workflow-detail-list">
                    <div>
                      <dt>Scheduled</dt>
                      <dd>{formatDate(interview.scheduledAt)}</dd>
                    </div>
                    <div>
                      <dt>Duration</dt>
                      <dd>{interview.durationMinutes} min</dd>
                    </div>
                    {interview.interviewerName && (
                      <div>
                        <dt>Interviewer</dt>
                        <dd>{interview.interviewerName}</dd>
                      </div>
                    )}
                    {interview.interviewerEmail && (
                      <div>
                        <dt>Email</dt>
                        <dd>{interview.interviewerEmail}</dd>
                      </div>
                    )}
                    {interview.meetingLink && (
                      <div>
                        <dt>Meeting</dt>
                        <dd>
                          <a href={interview.meetingLink} target="_blank" rel="noreferrer">
                            Open meeting link
                          </a>
                        </dd>
                      </div>
                    )}
                    {interview.location && (
                      <div>
                        <dt>Location</dt>
                        <dd>{interview.location}</dd>
                      </div>
                    )}
                    {interview.notes && (
                      <div>
                        <dt>Notes</dt>
                        <dd>{interview.notes}</dd>
                      </div>
                    )}
                    <div>
                      <dt>Created</dt>
                      <dd>{formatDate(interview.createdAt)}</dd>
                    </div>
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
