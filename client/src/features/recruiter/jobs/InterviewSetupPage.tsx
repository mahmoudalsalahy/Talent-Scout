import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useNavigate, useParams } from "react-router-dom";
import { useJobs } from "../../../context/JobsContext";
import { SelectNative } from "@/components/ui/select-native";
import AnimatedNotification, { useNotification } from "../../../components/AnimatedNotification";
import { TalentScoutLoader } from "../../../components/Feedback";

const BackIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 12H5M12 19l-7-7 7-7" />
    </svg>
);
const InterviewIcon = ({ size = 28 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2" y="6" width="14" height="12" rx="2" />
        <polygon points="22 8 16 12 22 16 22 8" fill="currentColor" stroke="currentColor" />
    </svg>
);
const PlusIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 5v14M5 12h14" />
    </svg>
);
const TrashIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6" />
    </svg>
);
const SaveIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
        <polyline points="17 21 17 13 7 13 7 21" />
        <polyline points="7 3 7 8 15 8" />
    </svg>
);
const RecordIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="12" cy="12" r="6" />
    </svg>
);

type Question = { question: string; timeLimitSec: number };

const DEFAULT_TIME = 120; // 2 minutes
const TIME_OPTIONS = [60, 90, 120, 180, 240, 300];

function defaultQuestions(job: any): Question[] {
    return [
        { question: `Tell us about a recent project where you used ${(job?.skills || [])[0] || "your strongest skill"} and what you'd do differently.`, timeLimitSec: 180 },
        { question: `Walk us through how you'd approach the first 30 days in this ${job?.title || "role"}.`, timeLimitSec: 180 },
        { question: "Describe a time you disagreed with a teammate on a technical decision. How did you resolve it?", timeLimitSec: 120 },
    ];
}

export default function InterviewSetupPage() {
    const { jobId } = useParams<{ jobId: string }>();
    const navigate = useNavigate();
    const { getJobById, updateJob } = useJobs();
    const job = jobId ? getJobById(jobId) : null;
    const { notification, notify, hideNotification } = useNotification();

    const [questions, setQuestions] = useState<Question[]>([]);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!job) return;
        const existing = Array.isArray(job.interviewQuestions) && job.interviewQuestions.length > 0
            ? job.interviewQuestions.map((q: any) => ({
                question: String(q?.question || ""),
                timeLimitSec: Number.isFinite(q?.timeLimitSec) ? Number(q.timeLimitSec) : DEFAULT_TIME,
            }))
            : defaultQuestions(job);
        setQuestions(existing);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [job?.id]);

    if (!job) {
        return (
            <section className="page edit-profile-page profile-settings-page profile-page-v2 jp-page">
                <div className="profile-card glass jp-empty">
                    <h2>Job not found</h2>
                    <p>This job no longer exists or you don't have access to it.</p>
                    <button type="button" className="btn auth-primary" onClick={() => navigate("/hr/jobs")}>
                        <BackIcon /> Back to Active roles
                    </button>
                </div>
            </section>
        );
    }

    const updateQuestion = (idx: number, value: string) =>
        setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, question: value } : q)));
    const updateTime = (idx: number, value: number) =>
        setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, timeLimitSec: value } : q)));
    const removeQuestion = (idx: number) =>
        setQuestions((prev) => prev.filter((_, i) => i !== idx));
    const addQuestion = () =>
        setQuestions((prev) => [...prev, { question: "", timeLimitSec: DEFAULT_TIME }]);

    const handleSave = async () => {
        if (saving) return;
        const cleaned = questions
            .map((q) => ({ question: q.question.trim(), timeLimitSec: q.timeLimitSec }))
            .filter((q) => q.question.length > 0);
        if (cleaned.length === 0) {
            setError("Add at least one question before saving.");
            return;
        }
        if (cleaned.some((q) => q.question.length < 10)) {
            setError("Each question should be a clear sentence (at least 10 characters).");
            return;
        }
        setError(null);
        setSaving(true);
        try {
            await updateJob(jobId!, {
                interviewQuestions: cleaned,
                automatedInterview: true,
            });
            notify.success("Interview questions saved.", 2000);
            setTimeout(() => navigate(`/hr/jobs/${jobId}/pipeline`), 900);
        } catch (e: any) {
            notify.error(`Save failed: ${e?.message || "Unknown error"}`);
            setSaving(false);
        }
    };

    const totalSec = questions.reduce((acc, q) => acc + (q.timeLimitSec || 0), 0);
    const totalMin = Math.round(totalSec / 60);

    return (
        <>
            <AnimatedNotification
                show={notification.show}
                type={notification.type}
                message={notification.message}
                onClose={hideNotification}
                duration={notification.duration}
                position="bottom"
            />
            <section className="page edit-profile-page profile-settings-page profile-page-v2 jp-page">
                <header className="profile-hero glass" aria-label="Interview setup header">
                    <div className="profile-hero-cover" aria-hidden="true" />
                    <div className="profile-hero-body">
                        <div className="profile-hero-avatar-wrap">
                            <div className="profile-hero-avatar cj-hero-avatar" aria-hidden="true">
                                <InterviewIcon size={32} />
                            </div>
                        </div>
                        <div className="profile-hero-info">
                            <span className="profile-hero-eyebrow">Pipeline · Interview</span>
                            <h1 className="profile-hero-name">Interview questions</h1>
                            <p className="profile-hero-title">
                                Write the questions candidates for <strong>{job.title}</strong> will answer on video, one response per question.
                            </p>
                        </div>
                        <div className="profile-hero-side">
                            <div className="jp-summary-pill" aria-label={`${questions.length} questions, about ${totalMin} minutes`}>
                                <strong>{questions.length}</strong>
                                <span>questions</span>
                                <span aria-hidden="true">•</span>
                                <strong>{totalMin}</strong>
                                <span>min total</span>
                            </div>
                        </div>
                    </div>
                </header>

                <button
                    type="button"
                    className="cj-secondary-btn jp-back-btn"
                    onClick={() => navigate(`/hr/jobs/${jobId}/pipeline`)}
                >
                    <BackIcon /> Back to pipeline
                </button>

                <form
                    className="glass edit-profile-glass profile-tab-form"
                    onSubmit={(e) => { e.preventDefault(); handleSave(); }}
                >
                    <fieldset className="profile-fieldset" disabled={saving}>
                        <legend>Questions</legend>
                        <p className="profile-fieldset-hint">
                            Each question is recorded separately. Set how long the candidate has to answer each one.
                        </p>

                        <ol className="is-questions" aria-label="Interview question list">
                            {questions.map((q, i) => (
                                <li key={i} className="is-question">
                                    <div className="is-question-head">
                                        <span className="is-question-num" aria-hidden="true">{i + 1}</span>
                                        <button
                                            type="button"
                                            className="is-question-remove"
                                            onClick={() => removeQuestion(i)}
                                            aria-label={`Remove question ${i + 1}`}
                                        >
                                            <TrashIcon />
                                        </button>
                                    </div>
                                    <div className="field">
                                        <label htmlFor={`is-q-${i}`}>Question {i + 1}</label>
                                        <textarea
                                            id={`is-q-${i}`}
                                            value={q.question}
                                            onChange={(e) => updateQuestion(i, e.target.value)}
                                            rows={2}
                                            placeholder="What would you like to ask the candidate?"
                                        />
                                    </div>
                                    <div className="field is-time-field">
                                        <label htmlFor={`is-t-${i}`}>Answer time limit</label>
                                        <SelectNative
                                            id={`is-t-${i}`}
                                            value={q.timeLimitSec}
                                            onChange={(e) => updateTime(i, Number(e.target.value))}
                                        >
                                            {TIME_OPTIONS.map((opt) => (
                                                <option key={opt} value={opt}>
                                                    {opt < 60 ? `${opt} sec` : `${Math.round(opt / 60)} min`}
                                                </option>
                                            ))}
                                        </SelectNative>
                                    </div>
                                </li>
                            ))}
                        </ol>

                        <button
                            type="button"
                            onClick={addQuestion}
                            className="cj-add-btn"
                        >
                            <PlusIcon /> Add question
                        </button>

                        {error && (
                            <p className="field-error" role="alert">{error}</p>
                        )}
                    </fieldset>

                    <fieldset className="profile-fieldset" disabled>
                        <legend>Candidate experience preview</legend>
                        <p className="profile-fieldset-hint">
                            This is the screen candidates will see for each question. Recording is a UI mock for now — no video is uploaded or stored.
                        </p>
                        <div className="is-preview" aria-hidden="true">
                            <div className="is-preview-frame">
                                <div className="is-preview-camera">
                                    <RecordIcon />
                                    <span>Camera preview (mock)</span>
                                </div>
                                <div className="is-preview-meta">
                                    <p className="is-preview-q">
                                        {questions[0]?.question || "Your first question will appear here."}
                                    </p>
                                    <div className="is-preview-actions">
                                        <span className="is-preview-pill">
                                            ⏱ {questions[0]?.timeLimitSec
                                                ? questions[0].timeLimitSec < 60
                                                    ? `${questions[0].timeLimitSec}s`
                                                    : `${Math.round(questions[0].timeLimitSec / 60)} min`
                                                : "—"}
                                        </span>
                                        <span className="is-preview-record">● Record</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </fieldset>

                    <div className="edit-profile-actions cj-actions">
                        <motion.button
                            type="submit"
                            disabled={saving}
                            whileHover={saving ? undefined : { y: -2 }}
                            whileTap={saving ? undefined : { scale: 0.98 }}
                            className="btn auth-primary edit-profile-save-btn"
                        >
                            {saving ? (
                                <>
                                    <TalentScoutLoader label="Saving questions" size="sm" inline />
                                    <span>Saving...</span>
                                </>
                            ) : (
                                <>
                                    <SaveIcon />
                                    <span>Save questions</span>
                                </>
                            )}
                        </motion.button>
                        <button
                            type="button"
                            onClick={() => navigate(`/hr/jobs/${jobId}/pipeline`)}
                            disabled={saving}
                            className="edit-profile-cancel-btn"
                        >
                            Cancel
                        </button>
                    </div>
                </form>
            </section>
        </>
    );
}
