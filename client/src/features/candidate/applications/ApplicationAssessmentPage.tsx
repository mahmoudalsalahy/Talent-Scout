import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FeedbackNotice, LoadingState, TalentScoutLoader } from "../../../components/Feedback";
import { apiFetch } from "../../../services/api";

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v6l4 2" />
    </svg>
  );
}

function ChecklistIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M9 6h11" />
      <path d="M9 12h11" />
      <path d="M9 18h11" />
      <path d="m3 6 1.5 1.5L7 5" />
      <path d="m3 12 1.5 1.5L7 11" />
      <path d="m3 18 1.5 1.5L7 17" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 3 5 6v6c0 5 3.5 8 7 9 3.5-1 7-4 7-9V6l-7-3Z" />
      <path d="m9.5 12 1.8 1.8 3.7-3.8" />
    </svg>
  );
}

function formatDateTime(value?: string | null) {
  if (!value) return "Not set";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${hours}h ${rest}m` : `${hours}h`;
}

function formatRemainingTime(milliseconds: number) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const paddedMinutes = String(minutes).padStart(2, "0");
  const paddedSeconds = String(seconds).padStart(2, "0");
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${paddedMinutes}:${paddedSeconds}`;
  }
  return `${paddedMinutes}:${paddedSeconds}`;
}

function toQuestionTypeLabel(value: unknown) {
  const normalized = String(value || "question").replace(/_/g, " ").trim().toLowerCase();
  if (normalized === "mcq") return "MCQ";
  if (normalized === "writing code") return "Writing code";
  if (normalized === "use case") return "Use case";
  return normalized
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default function ApplicationAssessmentPage() {
  const { submissionId } = useParams<{ submissionId: string }>();
  const navigate = useNavigate();
  const [submission, setSubmission] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [showStartConfirm, setShowStartConfirm] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [timeExpired, setTimeExpired] = useState(false);
  const [autoSubmitted, setAutoSubmitted] = useState(false);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const answersRef = useRef<Record<string, string>>({});
  const autoSubmitTriggeredRef = useRef(false);

  useEffect(() => {
    let active = true;
    apiFetch("/api/applicants/mine?limit=100")
      .then((data) => {
        if (!active) return;
        const found = (data?.submissions || []).find((item: any) => item.id === submissionId);
        setSubmission(found || null);
      })
      .catch((err) => {
        if (active) setError(err?.message || "Failed to load assessment.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [submissionId]);

  const quiz = submission?.jobQuizAssessment || null;
  const task = submission?.jobAssessmentTask || null;
  const questions = useMemo(
    () =>
      Array.isArray(quiz?.questions)
        ? quiz.questions.map((question: any, index: number) => ({
            ...question,
            id: question.id || `q-${index}`,
          }))
        : [],
    [quiz]
  );
  const questionCount = questions.length;
  const durationMinutes = Math.max(
    1,
    Number(quiz?.timeLimitMin || quiz?.durationMinutes || 20)
  );
  const durationMs = durationMinutes * 60 * 1000;
  const startStorageKey = submissionId ? `ts:assessment-start:${submissionId}` : "";
  const assessmentStatus = String(submission?.assessment?.status || "").toLowerCase();
  const hasCompletedAssessment = assessmentStatus === "completed";
  const started = startedAt !== null && !done;
  const answeredCount = useMemo(
    () =>
      questions.filter((question: any) => {
        const value = answers[question.id];
        return typeof value === "string" && value.trim().length > 0;
      }).length,
    [answers, questions]
  );
  const questionMix = useMemo(() => {
    const counts = questions.reduce((acc: Record<string, number>, question: any) => {
      const key = toQuestionTypeLabel(question.type);
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
    return Object.entries(counts).map(([label, count]) => `${count} ${label}`);
  }, [questions]);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    if (!submissionId || !submission) return;

    if (hasCompletedAssessment) {
      setDone(false);
      setShowStartConfirm(false);
      setShowSubmitConfirm(false);
      setTimeExpired(false);
      setAutoSubmitted(false);
      setStartedAt(null);
      autoSubmitTriggeredRef.current = false;
      try {
        window.sessionStorage.removeItem(startStorageKey);
      } catch {
        /* ignore */
      }
      return;
    }

    if (assessmentStatus === "in_progress" && submission.assessment?.updatedAt) {
      const resumedAt = new Date(submission.assessment.updatedAt).getTime();
      if (Number.isFinite(resumedAt) && resumedAt > 0) {
        setStartedAt(resumedAt);
        setShowStartConfirm(false);
        try {
          window.sessionStorage.setItem(startStorageKey, String(resumedAt));
        } catch {
          /* ignore */
        }
        return;
      }
    }

    let restoredStart: number | null = null;
    try {
      const raw = window.sessionStorage.getItem(startStorageKey);
      const parsed = raw ? Number(raw) : NaN;
      if (Number.isFinite(parsed) && parsed > 0) {
        restoredStart = parsed;
      }
    } catch {
      restoredStart = null;
    }

    if (restoredStart) {
      setStartedAt(restoredStart);
      setShowStartConfirm(false);
      return;
    }

    if (questionCount > 0) {
      setShowStartConfirm(true);
    }
  }, [assessmentStatus, hasCompletedAssessment, questionCount, startStorageKey, submission, submissionId]);

  const clearStartedSession = () => {
    if (!startStorageKey) return;
    try {
      window.sessionStorage.removeItem(startStorageKey);
    } catch {
      /* ignore */
    }
  };

  const beginAssessment = async () => {
    setStarting(true);
    setError("");
    try {
      let nextStartedAt = Date.now();
      if (submission?.assessment?.id) {
        const response = await apiFetch(`/api/assessment/${submission.assessment.id}/start`, {
          method: "POST",
        });
        const startedValue = new Date(response?.startedAt || "").getTime();
        if (Number.isFinite(startedValue) && startedValue > 0) {
          nextStartedAt = startedValue;
        }
        setSubmission((prev: any) =>
          prev
            ? {
                ...prev,
                assessment: {
                  ...prev.assessment,
                  status: response?.assessment?.status || "in_progress",
                  updatedAt: response?.startedAt || prev.assessment?.updatedAt || null,
                },
              }
            : prev
        );
      }

      setStartedAt(nextStartedAt);
      setShowStartConfirm(false);
      setTimeExpired(false);
      setAutoSubmitted(false);
      autoSubmitTriggeredRef.current = false;
      if (startStorageKey) {
        try {
          window.sessionStorage.setItem(startStorageKey, String(nextStartedAt));
        } catch {
          /* ignore */
        }
      }
    } catch (err: any) {
      setError(err?.message || "Failed to start assessment.");
    } finally {
      setStarting(false);
    }
  };

  const finishAssessment = async (reason: "manual" | "timeout") => {
    if (saving) return;

    if (reason === "timeout") {
      setTimeExpired(true);
    }

    if (!submission?.assessment?.id) {
      clearStartedSession();
      setShowSubmitConfirm(false);
      setAutoSubmitted(reason === "timeout");
      setDone(true);
      return;
    }

    setSaving(true);
    setError("");
    try {
      await apiFetch(`/api/assessment/${submission.assessment.id}/submit`, {
        method: "POST",
        body: JSON.stringify({
          answers: answersRef.current,
          submitReason: reason,
        }),
      });
      clearStartedSession();
      window.dispatchEvent(new Event("mts:notifications-refresh"));
      setShowSubmitConfirm(false);
      setAutoSubmitted(reason === "timeout");
      setDone(true);
    } catch (err: any) {
      if (reason === "timeout") {
        setError(err?.message || "Time ended, but the assessment could not be submitted automatically.");
      } else {
        setError(err?.message || "Failed to submit assessment.");
      }
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!started || !startedAt || done) return;

    const tick = () => {
      const nextRemaining = durationMs - (Date.now() - startedAt);
      if (nextRemaining <= 0) {
        setRemainingMs(0);
        if (!autoSubmitTriggeredRef.current) {
          autoSubmitTriggeredRef.current = true;
          void finishAssessment("timeout");
        }
        return;
      }
      setRemainingMs(nextRemaining);
    };

    tick();
    const interval = window.setInterval(tick, 1000);
    return () => {
      window.clearInterval(interval);
    };
  }, [done, durationMs, started, startedAt]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || timeExpired) return;
    setShowSubmitConfirm(true);
  };

  const confirmSubmit = async () => {
    await finishAssessment("manual");
  };

  if (loading) {
    return (
      <section className="page rec-jobs my-applications-page">
        <LoadingState label="Loading assessment..." />
      </section>
    );
  }

  if (!submission) {
    return (
      <section className="page rec-jobs my-applications-page">
        <FeedbackNotice tone="error" title="Assessment not found">
          This application could not be found.
        </FeedbackNotice>
      </section>
    );
  }

  const timerLabel = remainingMs === null ? formatDuration(durationMinutes) : formatRemainingTime(remainingMs);

  return (
    <section className="page rec-jobs my-applications-page my-applications-page-v2 applicant-quiz-page">
      <header className="rec-jobs-hero my-applications-hero">
        <div className="rec-jobs-hero-copy">
          <p className="rec-jobs-eyebrow">Quiz assessment</p>
          <h1 className="rec-jobs-title">{submission.jobTitle || "Assessment"}</h1>
          <p className="rec-jobs-subtitle">
            Complete the timed quiz assigned to your application. Once the timer ends, the assessment closes automatically.
          </p>
        </div>
        <div className="rec-jobs-hero-actions my-applications-actions">
          <Link className="rec-jobs-btn rec-jobs-btn--ghost" to="/applicant/applications">
            Back to applications
          </Link>
        </div>
      </header>

      {error && (
        <FeedbackNotice tone="error" title="Assessment error">
          {error}
        </FeedbackNotice>
      )}

      <div className="applicant-quiz-overview" aria-label="Quiz summary">
        <article className="applicant-quiz-overview-card">
          <span className="applicant-quiz-overview-label">Duration</span>
          <strong>{formatDuration(durationMinutes)}</strong>
          <p>The timer starts after confirmation and runs continuously.</p>
        </article>
        <article className="applicant-quiz-overview-card">
          <span className="applicant-quiz-overview-label">Questions</span>
          <strong>{questionCount}</strong>
          <p>{questionMix.length > 0 ? questionMix.join(" / ") : "Questions will appear once the recruiter finalizes the quiz."}</p>
        </article>
        <article className="applicant-quiz-overview-card">
          <span className="applicant-quiz-overview-label">Due date</span>
          <strong>{formatDateTime(submission.assessment?.dueAt)}</strong>
          <p>Submit before the deadline and before your active timer ends.</p>
        </article>
      </div>

      {done ? (
        <div className="rec-jobs-empty my-applications-empty applicant-quiz-finish">
          <h2 className="rec-jobs-empty-title">
            {autoSubmitted ? "Time ended and the quiz was closed" : "Assessment submitted"}
          </h2>
          <p className="rec-jobs-empty-text">
            {autoSubmitted
              ? "Your available answers were submitted automatically when the timer reached zero."
              : "Your answers were recorded. Track the next milestone from My Applications."}
          </p>
          <button className="rec-jobs-btn rec-jobs-btn--primary" type="button" onClick={() => navigate("/applicant/applications")}>
            My applications
          </button>
        </div>
      ) : hasCompletedAssessment ? (
        <div className="rec-jobs-empty my-applications-empty applicant-quiz-finish">
          <h2 className="rec-jobs-empty-title">Assessment already completed</h2>
          <p className="rec-jobs-empty-text">
            This quiz was already submitted. Return to My Applications to follow the next hiring update.
          </p>
          <button className="rec-jobs-btn rec-jobs-btn--primary" type="button" onClick={() => navigate("/applicant/applications")}>
            My applications
          </button>
        </div>
      ) : questionCount === 0 ? (
        <div className="rec-jobs-empty my-applications-empty applicant-quiz-finish">
          <h2 className="rec-jobs-empty-title">Assessment details are still being prepared</h2>
          <p className="rec-jobs-empty-text">
            The recruiter has not published the final quiz questions yet. Check back from My Applications soon.
          </p>
          <button className="rec-jobs-btn rec-jobs-btn--primary" type="button" onClick={() => navigate("/applicant/applications")}>
            My applications
          </button>
        </div>
      ) : !started ? (
        <div className="applicant-quiz-entry">
          <section className="applicant-quiz-entry-main">
            <div className="applicant-quiz-entry-panel">
              <span className="applicant-quiz-panel-kicker">Before you start</span>
              <h2>Read the quiz instructions carefully</h2>
                <p>
                When you start this assessment, the timer begins immediately, continues even if you refresh the page, and this quiz can only be joined once.
              </p>
              <ul className="applicant-quiz-rules">
                <li>Answer all questions you can before the timer ends.</li>
                <li>Multiple-choice questions accept one answer only.</li>
                <li>Written and code answers should be concise and practical.</li>
                <li>You have one active attempt only. Once started, you resume the same timed session.</li>
                <li>At zero time, the quiz closes and submits your current answers automatically.</li>
              </ul>
              <div className="applicant-quiz-entry-actions">
                <button
                  type="button"
                  className="rec-jobs-btn rec-jobs-btn--primary"
                  onClick={() => setShowStartConfirm(true)}
                  disabled={starting}
                >
                  {starting ? (
                    <>
                      <TalentScoutLoader label="Starting assessment" size="sm" inline />
                      <span>Starting...</span>
                    </>
                  ) : (
                    <span>Start quiz</span>
                  )}
                </button>
                <Link className="rec-jobs-btn rec-jobs-btn--ghost" to="/applicant/applications">
                  Cancel
                </Link>
              </div>
            </div>
          </section>

          <aside className="applicant-quiz-entry-side" aria-label="Quiz readiness summary">
            <div className="applicant-quiz-side-card">
              <div className="applicant-quiz-side-icon" aria-hidden="true">
                <ClockIcon />
              </div>
              <div>
                <strong>Timed attempt</strong>
                <p>{formatDuration(durationMinutes)} total time</p>
              </div>
            </div>
            <div className="applicant-quiz-side-card">
              <div className="applicant-quiz-side-icon" aria-hidden="true">
                <ChecklistIcon />
              </div>
              <div>
                <strong>Question mix</strong>
                <p>{questionMix.join(" / ")}</p>
              </div>
            </div>
            <div className="applicant-quiz-side-card">
              <div className="applicant-quiz-side-icon" aria-hidden="true">
                <ShieldIcon />
              </div>
              <div>
                <strong>Submission policy</strong>
                <p>Manual submit is available, and time expiry triggers automatic closure.</p>
              </div>
            </div>
          </aside>
        </div>
      ) : (
        <form className="applicant-quiz-shell" onSubmit={submit}>
          <fieldset className="applicant-quiz-shell-frame" disabled={saving || timeExpired}>
            <aside className="applicant-quiz-sidebar" aria-label="Quiz controls">
              <div className="applicant-quiz-sidebar-card applicant-quiz-sidebar-card--timer">
                <span className="applicant-quiz-sidebar-label">Time remaining</span>
                <strong className={`applicant-quiz-timer${remainingMs !== null && remainingMs <= 5 * 60 * 1000 ? " is-urgent" : ""}`}>
                  {timerLabel}
                </strong>
                <p>The quiz closes automatically when the timer reaches zero.</p>
              </div>

            <div className="applicant-quiz-sidebar-card">
                <span className="applicant-quiz-sidebar-label">Progress</span>
                <strong>{answeredCount} / {questionCount}</strong>
                <p>Answered questions. You can review and update any response before submitting.</p>
              </div>

              {task?.brief && (
                <div className="applicant-quiz-sidebar-card">
                  <span className="applicant-quiz-sidebar-label">Assessment brief</span>
                  <p>{task.brief}</p>
                </div>
              )}

              <div className="applicant-quiz-sidebar-actions">
                <button className="rec-jobs-btn rec-jobs-btn--primary" type="submit" disabled={saving || starting || timeExpired}>
                  {saving ? (
                    <>
                      <TalentScoutLoader label="Submitting assessment" size="sm" inline />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <span>Submit assessment</span>
                  )}
                </button>
                <Link className="rec-jobs-btn rec-jobs-btn--ghost" to="/applicant/applications">
                  Exit quiz
                </Link>
              </div>
            </aside>

            <div className="applicant-quiz-main">
              <div className="applicant-quiz-main-head">
                <div>
                  <span className="applicant-quiz-panel-kicker">Live attempt</span>
                  <h2>Answer each question clearly</h2>
                  <p>Use the timer and progress panel to manage the attempt before the quiz closes.</p>
                </div>
              </div>

              <ol className="is-questions applicant-quiz-questions" aria-label="Quiz questions">
                {questions.map((question: any, index: number) => {
                  const id = question.id;
                  return (
                    <li className="is-question applicant-quiz-question" key={id}>
                      <div className="is-question-head applicant-quiz-question-head">
                        <span className="is-question-num" aria-hidden="true">{index + 1}</span>
                        <span className="qa-type-tag">{toQuestionTypeLabel(question.type)}</span>
                        {question.difficulty && (
                          <span className={`qa-difficulty-tag qa-difficulty-tag--${String(question.difficulty).toLowerCase()}`}>
                            {String(question.difficulty)}
                          </span>
                        )}
                      </div>
                      <div className="applicant-quiz-question-body">
                        <h3>{question.text || question.question}</h3>
                        {Array.isArray(question.options) && question.options.length > 0 ? (
                          <div className="qa-options applicant-quiz-options">
                            {question.options.map((option: string) => (
                              <label className="qa-option applicant-quiz-option" key={option}>
                                <input
                                  type="radio"
                                  name={id}
                                  value={option}
                                  checked={answers[id] === option}
                                  onChange={() => setAnswers((prev) => ({ ...prev, [id]: option }))}
                                />
                                <span>{option}</span>
                              </label>
                            ))}
                          </div>
                        ) : (
                          <textarea
                            className="applicant-quiz-answer"
                            value={answers[id] || ""}
                            onChange={(event) => setAnswers((prev) => ({ ...prev, [id]: event.target.value }))}
                            rows={6}
                            placeholder="Write your answer here..."
                          />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </fieldset>
        </form>
      )}

      {showStartConfirm && !done && questionCount > 0 && (
        <div
          className="applicant-quiz-confirm-overlay"
          role="presentation"
          onClick={() => setShowStartConfirm(false)}
        >
          <div
            className="applicant-quiz-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Start assessment confirmation"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="applicant-quiz-panel-kicker">Confirmation required</span>
            <h2>Start this quiz now?</h2>
            <p>
              The timer will start immediately, this attempt is timed for {formatDuration(durationMinutes)}, and the quiz will close automatically when time ends. You can only join this quiz once.
            </p>
            <div className="applicant-quiz-confirm-grid">
              <div>
                <span>Questions</span>
                <strong>{questionCount}</strong>
              </div>
              <div>
                <span>Duration</span>
                <strong>{formatDuration(durationMinutes)}</strong>
              </div>
              <div>
                <span>Due date</span>
                <strong>{formatDateTime(submission.assessment?.dueAt)}</strong>
              </div>
            </div>
            <div className="applicant-quiz-confirm-actions">
              <button type="button" className="rec-jobs-btn rec-jobs-btn--primary" onClick={() => void beginAssessment()} disabled={starting}>
                {starting ? (
                  <>
                    <TalentScoutLoader label="Starting assessment" size="sm" inline />
                    <span>Starting...</span>
                  </>
                ) : (
                  <span>Start quiz</span>
                )}
              </button>
              <button type="button" className="rec-jobs-btn rec-jobs-btn--ghost" onClick={() => navigate("/applicant/applications")}>
                Back to applications
              </button>
            </div>
          </div>
        </div>
      )}

      {showSubmitConfirm && started && !done && (
        <div
          className="applicant-quiz-confirm-overlay"
          role="presentation"
          onClick={() => setShowSubmitConfirm(false)}
        >
          <div
            className="applicant-quiz-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Submit assessment confirmation"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="applicant-quiz-panel-kicker">Final check</span>
            <h2>Submit this quiz now?</h2>
            <p>
              Submission is final. Once you confirm, the quiz closes immediately and you will not be able to answer again.
            </p>
            <div className="applicant-quiz-confirm-grid">
              <div>
                <span>Answered</span>
                <strong>{answeredCount} / {questionCount}</strong>
              </div>
              <div>
                <span>Time left</span>
                <strong>{timerLabel}</strong>
              </div>
              <div>
                <span>Attempt</span>
                <strong>One try only</strong>
              </div>
            </div>
            <div className="applicant-quiz-confirm-actions">
              <button type="button" className="rec-jobs-btn rec-jobs-btn--primary" onClick={() => void confirmSubmit()} disabled={saving}>
                {saving ? (
                  <>
                    <TalentScoutLoader label="Submitting assessment" size="sm" inline />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <span>Confirm submission</span>
                )}
              </button>
              <button type="button" className="rec-jobs-btn rec-jobs-btn--ghost" onClick={() => setShowSubmitConfirm(false)} disabled={saving}>
                Review answers
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
