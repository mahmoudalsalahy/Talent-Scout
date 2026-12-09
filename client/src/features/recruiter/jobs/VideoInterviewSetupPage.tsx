import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useNavigate, useParams } from "react-router-dom";
import { useJobs } from "../../../context/JobsContext";
import { SelectNative } from "@/components/ui/select-native";
import AnimatedNotification, { useNotification } from "../../../components/AnimatedNotification";
import { TalentScoutLoader } from "../../../components/Feedback";

/* ── Icons ── */
const BackIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 12H5M12 19l-7-7 7-7" />
    </svg>
);
const VideoIcon = ({ size = 28 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2" y="6" width="14" height="12" rx="2" />
        <polygon points="22 8 16 12 22 16 22 8" fill="currentColor" stroke="currentColor" />
    </svg>
);
const SparkleIcon = ({ size = 14 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2L13.5 10.5L22 12L13.5 13.5L12 22L10.5 13.5L2 12L10.5 10.5L12 2Z" />
    </svg>
);
const SaveIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
        <polyline points="17 21 17 13 7 13 7 21" />
        <polyline points="7 3 7 8 15 8" />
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
        <path d="M10 11v6M14 11v6" />
        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
);
const RecordIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="12" cy="12" r="6" />
    </svg>
);
const CheckCircleIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
);
const GripIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" opacity="0.4">
        <circle cx="9" cy="6" r="1.5" /><circle cx="15" cy="6" r="1.5" />
        <circle cx="9" cy="12" r="1.5" /><circle cx="15" cy="12" r="1.5" />
        <circle cx="9" cy="18" r="1.5" /><circle cx="15" cy="18" r="1.5" />
    </svg>
);

type InterviewFormat = "structured" | "semi_structured" | "open_ended";
type InterviewLanguage = "english" | "arabic" | "both";
type QuestionPriority = "must_ask" | "nice_to_have";

type InterviewQuestion = {
    question: string;
    timeLimitSec: number;
    priority: QuestionPriority;
};

const FORMAT_OPTIONS: { value: InterviewFormat; label: string; blurb: string }[] = [
    { value: "structured", label: "Structured", blurb: "AI follows a fixed set of questions in order. Best for fair comparisons across candidates." },
    { value: "semi_structured", label: "Semi-structured", blurb: "AI follows the question list but asks follow-up questions based on candidate responses." },
    { value: "open_ended", label: "Open-ended", blurb: "AI uses the prompt as a guide and adapts the entire conversation to the candidate." },
];

const TIME_OPTIONS = [60, 90, 120, 180, 240, 300];

const LANGUAGE_LABELS: Record<InterviewLanguage, string> = {
    english: "English",
    arabic: "Arabic",
    both: "Both",
};

function buildDefaultPrompt(job: any, format: InterviewFormat): string {
    const title = job?.title || "the role";
    const company = job?.company || "our company";
    const skills = Array.isArray(job?.skills) && job.skills.length > 0 ? job.skills.join(", ") : "relevant skills";

    return [
        `You are an AI interviewer conducting a ${format.replace("_", "-")} video interview for the position of ${title} at ${company}.`,
        ``,
        `## Interview Focus Areas`,
        `- Technical skills: ${skills}`,
        `- Problem-solving ability and analytical thinking`,
        `- Communication skills and clarity of expression`,
        `- Cultural fit and motivation for the role`,
        ``,
        `## Behavioral Guidelines`,
        `- Be professional but warm and conversational`,
        `- Start with a brief introduction and put the candidate at ease`,
        `- Ask follow-up questions when answers are vague or surface-level`,
        `- Evaluate depth of knowledge, not just correctness`,
        `- Give the candidate time to think before expecting an answer`,
        `- End with an opportunity for the candidate to ask questions`,
        ``,
        `## Evaluation Criteria`,
        `- Technical depth and practical experience`,
        `- Problem-solving approach (structured thinking)`,
        `- Communication clarity and articulation`,
        `- Enthusiasm and genuine interest in the role`,
    ].join("\n");
}

export default function VideoInterviewSetupPage() {
    const { jobId } = useParams<{ jobId: string }>();
    const navigate = useNavigate();
    const { getJobById, updateJob, loading: jobsLoading } = useJobs();
    const job = jobId ? getJobById(jobId) : null;
    const { notification, notify, hideNotification } = useNotification();

    // Config
    const [format, setFormat] = useState<InterviewFormat>("structured");
    const [duration, setDuration] = useState(30);
    const [language, setLanguage] = useState<InterviewLanguage>("english");

    // Prompt
    const [prompt, setPrompt] = useState("");
    const [promptInitialized, setPromptInitialized] = useState(false);
    const [enhancing, setEnhancing] = useState(false);

    // Questions
    const [questions, setQuestions] = useState<InterviewQuestion[]>([]);

    // Save
    const [saving, setSaving] = useState(false);

    // Init from job data
    useEffect(() => {
        if (!job || promptInitialized) return;
        const config = job.interviewConfig as any;
        if (config) {
            if (config.format) setFormat(config.format);
            if (config.duration) setDuration(config.duration);
            if (config.language) setLanguage(config.language);
        }
        if (job.interviewPrompt) {
            setPrompt(job.interviewPrompt);
        } else {
            setPrompt(buildDefaultPrompt(job, format));
        }

        // Load questions
        const existing = Array.isArray(job.interviewQuestions) && job.interviewQuestions.length > 0
            ? job.interviewQuestions.map((q: any) => ({
                question: String(q?.question || ""),
                timeLimitSec: Number.isFinite(q?.timeLimitSec) ? Number(q.timeLimitSec) : 120,
                priority: (q?.priority === "nice_to_have" ? "nice_to_have" : "must_ask") as QuestionPriority,
            }))
            : buildDefaultQuestions(job);
        setQuestions(existing);
        setPromptInitialized(true);
    }, [job, promptInitialized, format]);

    // Completion tracker
    const completion = useMemo(() => {
        const checks = [
            prompt.trim().length >= 30,
            questions.length > 0,
            questions.every(q => q.question.trim().length > 0),
            questions.some(q => q.priority === "must_ask"),
        ];
        return Math.round((checks.filter(Boolean).length / checks.length) * 100);
    }, [prompt, questions]);

    if (!job && jobsLoading) {
        return (
            <section className="page edit-profile-page profile-settings-page profile-page-v2 jp-page">
                <div className="profile-card glass jp-empty">
                    <h2>Loading job…</h2>
                    <p>Fetching this role's details.</p>
                </div>
            </section>
        );
    }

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

    const handleEnhancePrompt = async () => {
        setEnhancing(true);
        try {
            const puter = (window as any).puter;
            if (!puter?.ai?.chat) {
                notify.warning("AI enhancement unavailable. Edit the prompt manually.", 3000);
                setEnhancing(false);
                return;
            }
            const enhanceReq = [
                `Improve the following AI video interview prompt. Make it more professional, specific, and actionable.`,
                `Keep the same structure but enhance the content with better evaluation criteria and behavioral guidelines.`,
                `Role: ${job?.title || "Unknown"}. Skills: ${(job?.skills || []).join(", ") || "N/A"}.`,
                ``,
                `Current prompt:`,
                prompt,
                ``,
                `Return ONLY the improved prompt text, no explanations.`,
            ].join("\n");
            const res = await puter.ai.chat(enhanceReq, { model: "google/gemini-3-pro-preview" });
            const content = typeof res === "string" ? res : res?.message?.content || "";
            if (content.trim().length > 50) {
                setPrompt(content.trim());
                notify.success("Prompt enhanced with AI!", 2500);
            } else {
                notify.warning("Enhancement didn't produce useful output. Try again.", 3000);
            }
        } catch {
            notify.error("Enhancement failed. Edit the prompt manually.");
        } finally {
            setEnhancing(false);
        }
    };

    const handleSave = async () => {
        if (saving) return;
        if (!prompt.trim() || prompt.trim().length < 30) {
            notify.warning("Write a meaningful interview prompt (30+ characters)", 3000);
            return;
        }
        const cleaned = questions
            .map(q => ({ question: q.question.trim(), timeLimitSec: q.timeLimitSec, priority: q.priority }))
            .filter(q => q.question.length > 0);
        if (cleaned.length === 0) {
            notify.warning("Add at least one interview question", 3000);
            return;
        }

        setSaving(true);
        try {
            await updateJob(jobId!, {
                interviewPrompt: prompt.trim(),
                interviewConfig: { format, duration, language },
                interviewQuestions: cleaned,
                automatedInterview: true,
            });
            notify.success("Video interview configuration saved!", 2000);
            setTimeout(() => navigate(`/hr/jobs/${jobId}/pipeline`), 900);
        } catch (err: any) {
            notify.error(`Save failed: ${err?.message || "Unknown error"}`);
            setSaving(false);
        }
    };

    const updateQuestion = (idx: number, value: string) =>
        setQuestions(prev => prev.map((q, i) => i === idx ? { ...q, question: value } : q));
    const updateTime = (idx: number, value: number) =>
        setQuestions(prev => prev.map((q, i) => i === idx ? { ...q, timeLimitSec: value } : q));
    const updatePriority = (idx: number, value: QuestionPriority) =>
        setQuestions(prev => prev.map((q, i) => i === idx ? { ...q, priority: value } : q));
    const removeQuestion = (idx: number) =>
        setQuestions(prev => prev.filter((_, i) => i !== idx));
    const addQuestion = () =>
        setQuestions(prev => [...prev, { question: "", timeLimitSec: 120, priority: "must_ask" }]);

    const totalSec = questions.reduce((acc, q) => acc + (q.timeLimitSec || 0), 0);
    const totalMin = Math.round(totalSec / 60);
    const mustAskCount = questions.filter(q => q.priority === "must_ask").length;
    const niceCount = questions.filter(q => q.priority === "nice_to_have").length;

    return (
        <>
            <AnimatedNotification show={notification.show} type={notification.type} message={notification.message}
                onClose={hideNotification} duration={notification.duration} position="bottom" />

            <section className="page edit-profile-page profile-settings-page profile-page-v2 cj-page-v2 cj-page-v3 jp-page">
                <nav className="cj-breadcrumb" aria-label="Breadcrumb">
                    <ol>
                        <li>
                            <button type="button" className="cj-breadcrumb-link" onClick={() => navigate("/hr/jobs")}>
                                Active roles
                            </button>
                        </li>
                        <li aria-hidden="true" className="cj-breadcrumb-sep">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="9 18 15 12 9 6" />
                            </svg>
                        </li>
                        <li>
                            <button type="button" className="cj-breadcrumb-link" onClick={() => navigate(`/hr/jobs/${jobId}/pipeline`)}>
                                {job.title}
                            </button>
                        </li>
                        <li aria-hidden="true" className="cj-breadcrumb-sep">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="9 18 15 12 9 6" />
                            </svg>
                        </li>
                        <li className="cj-breadcrumb-current" aria-current="page">
                            Video interview setup
                        </li>
                    </ol>
                </nav>

                <header className="cj-pageheader" aria-label="Video interview setup header">
                    <div className="cj-pageheader-main">
                        <div className="cj-pageheader-icon" aria-hidden="true">
                            <VideoIcon size={20} />
                        </div>
                        <div className="cj-pageheader-text">
                            <h1 className="cj-pageheader-title">Video interview setup</h1>
                            <p className="cj-pageheader-sub">
                                Configure the AI interviewer for <strong>{job.title}</strong>. Write the prompt that guides the AI, then define the questions.
                            </p>
                            <ul className="cj-pageheader-meta" aria-label="Interview config summary">
                                <li>{FORMAT_OPTIONS.find(f => f.value === format)?.label || format}</li>
                                <li aria-hidden="true">·</li>
                                <li>{duration} min</li>
                                <li aria-hidden="true">·</li>
                                <li>{LANGUAGE_LABELS[language]}</li>
                                <li aria-hidden="true">·</li>
                                <li>{questions.length} question{questions.length !== 1 ? "s" : ""}</li>
                            </ul>
                        </div>
                    </div>
                    <div className="cj-pageheader-side">
                        <div
                            className="cj-pageheader-meter"
                            role="progressbar"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={completion}
                            aria-label={`Interview setup completeness ${completion}%`}
                        >
                            <div className="cj-pageheader-meter-top">
                                <span>Setup completeness</span>
                                <strong>{completion}%</strong>
                            </div>
                            <div className="cj-pageheader-meter-track">
                                <span style={{ width: `${completion}%` }} />
                            </div>
                        </div>
                        <div className="jp-summary-pill" role="status" aria-label="Interview summary">
                            <strong>{mustAskCount}</strong><span>must-ask</span>
                            {niceCount > 0 && <><span aria-hidden="true">•</span><strong>{niceCount}</strong><span>optional</span></>}
                            <span aria-hidden="true">•</span>
                            <strong>{totalMin}</strong><span>min</span>
                        </div>
                    </div>
                </header>

                <form className="glass edit-profile-glass profile-tab-form" onSubmit={(e) => { e.preventDefault(); handleSave(); }} noValidate aria-busy={saving}>
                    <fieldset className="edit-profile-form-grid" disabled={saving}>
                        {/* Interview Configuration */}
                        <fieldset className="profile-fieldset">
                            <legend>Interview configuration</legend>
                            <p className="profile-fieldset-hint">Choose the interview style, duration, and language.</p>

                            <div className="as-type-grid" role="radiogroup" aria-label="Interview format">
                                {FORMAT_OPTIONS.map(f => (
                                    <label key={f.value} className={`as-type-card${format === f.value ? " is-active" : ""}`}>
                                        <input type="radio" name="interview-format" value={f.value}
                                            checked={format === f.value} onChange={() => setFormat(f.value)} className="as-type-radio" />
                                        <span className="as-type-head">
                                            <span className="as-type-label">{f.label}</span>
                                            {format === f.value && <CheckCircleIcon />}
                                        </span>
                                        <span className="as-type-blurb">{f.blurb}</span>
                                    </label>
                                ))}
                            </div>

                            <div className="cj-three-col" style={{ marginTop: 16 }}>
                                <div className="field">
                                    <label htmlFor="vi-duration">Duration</label>
                                    <SelectNative id="vi-duration" value={duration} onChange={e => setDuration(Number(e.target.value))}>
                                        {[15, 30, 45, 60].map(m => <option key={m} value={m}>{m} minutes</option>)}
                                    </SelectNative>
                                </div>
                                <div className="field">
                                    <label htmlFor="vi-language">Language</label>
                                    <SelectNative id="vi-language" value={language} onChange={e => setLanguage(e.target.value as InterviewLanguage)}>
                                        <option value="english">English</option>
                                        <option value="arabic">Arabic</option>
                                        <option value="both">Both</option>
                                    </SelectNative>
                                </div>
                            </div>
                        </fieldset>

                        {/* AI Interview Prompt */}
                        <fieldset className="profile-fieldset">
                            <legend>AI interview prompt</legend>
                            <p className="profile-fieldset-hint">
                                This prompt guides the AI during the video interview. It defines the interviewer's behavior, focus areas, and evaluation criteria.
                            </p>
                            <div className="field">
                                <label htmlFor="vi-prompt">Interview instructions for AI</label>
                                <textarea id="vi-prompt" value={prompt} onChange={e => setPrompt(e.target.value)} rows={14}
                                    placeholder="Write the instructions for the AI interviewer..." />
                            </div>
                            <div className="cj-ai-actions">
                                <p className="cj-ai-note">
                                    Use "Enhance with AI" to improve your prompt using Gemini. Your edits will be replaced.
                                </p>
                                <motion.button type="button" onClick={handleEnhancePrompt} disabled={enhancing || saving}
                                    whileHover={{ y: -1 }} whileTap={{ scale: 0.98 }} className="btn auth-primary cj-generate-btn">
                                    {enhancing ? (
                                        <><TalentScoutLoader label="Enhancing" size="sm" inline /><span>Enhancing...</span></>
                                    ) : (
                                        <><SparkleIcon size={14} /><span>Enhance with AI</span></>
                                    )}
                                </motion.button>
                            </div>
                        </fieldset>

                        {/* Question Bank */}
                        <fieldset className="profile-fieldset">
                            <legend>Question bank ({questions.length})</legend>
                            <p className="profile-fieldset-hint">
                                Specific questions the AI should ask. Mark priority to indicate which are essential vs nice-to-have.
                            </p>

                            <ol className="is-questions" aria-label="Interview question list">
                                {questions.map((q, i) => (
                                    <motion.li
                                        key={i}
                                        className="is-question"
                                        initial={{ opacity: 0, y: 12 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: Math.min(i * 0.03, 0.3), duration: 0.2 }}
                                    >
                                        <div className="is-question-head">
                                            <span className="is-question-num" aria-hidden="true">{i + 1}</span>
                                            <span className={`qa-type-tag${q.priority === "must_ask" ? " qa-type-tag--must" : " qa-type-tag--nice"}`}>
                                                {q.priority === "must_ask" ? "Must ask" : "Nice to have"}
                                            </span>
                                            <button type="button" className="is-question-remove" onClick={() => removeQuestion(i)}
                                                aria-label={`Remove question ${i + 1}`} title="Remove this question">
                                                <TrashIcon />
                                            </button>
                                        </div>
                                        <div className="field">
                                            <label htmlFor={`vi-q-${i}`}>Question {i + 1}</label>
                                            <textarea id={`vi-q-${i}`} value={q.question} onChange={e => updateQuestion(i, e.target.value)}
                                                rows={2} placeholder="What would you like the AI to ask?" />
                                        </div>
                                        <div className="cj-three-col" style={{ marginTop: 4 }}>
                                            <div className="field is-time-field">
                                                <label htmlFor={`vi-t-${i}`}>Time limit</label>
                                                <SelectNative id={`vi-t-${i}`} value={q.timeLimitSec} onChange={e => updateTime(i, Number(e.target.value))}>
                                                    {TIME_OPTIONS.map(opt => (
                                                        <option key={opt} value={opt}>
                                                            {opt < 60 ? `${opt} sec` : `${Math.round(opt / 60)} min`}
                                                        </option>
                                                    ))}
                                                </SelectNative>
                                            </div>
                                            <div className="field">
                                                <label htmlFor={`vi-p-${i}`}>Priority</label>
                                                <SelectNative id={`vi-p-${i}`} value={q.priority} onChange={e => updatePriority(i, e.target.value as QuestionPriority)}>
                                                    <option value="must_ask">Must ask</option>
                                                    <option value="nice_to_have">Nice to have</option>
                                                </SelectNative>
                                            </div>
                                        </div>
                                    </motion.li>
                                ))}
                            </ol>

                            <button type="button" onClick={addQuestion} className="cj-add-btn">
                                <PlusIcon /> Add question
                            </button>
                        </fieldset>

                        {/* Preview */}
                        <fieldset className="profile-fieldset">
                            <legend>Interview preview</legend>
                            <p className="profile-fieldset-hint">How the AI interview will start for the candidate.</p>
                            <div className="is-preview" aria-label="Interview preview">
                                <div className="is-preview-frame">
                                    <div className="is-preview-camera">
                                        <RecordIcon />
                                        <span>Camera preview</span>
                                    </div>
                                    <div className="is-preview-meta">
                                        <p className="is-preview-intro">
                                            "Welcome! I'm the AI interviewer for the <strong>{job.title}</strong> position.
                                            This interview will take approximately <strong>{duration} minutes</strong>.
                                            I'll ask you {questions.length} question{questions.length !== 1 ? "s" : ""}. Let's begin."
                                        </p>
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

                        {/* Actions */}
                        <div className="edit-profile-actions cj-actions">
                            <motion.button type="submit" disabled={saving}
                                whileHover={saving ? undefined : { y: -2 }} whileTap={saving ? undefined : { scale: 0.98 }}
                                className="btn auth-primary edit-profile-save-btn">
                                {saving ? (
                                    <><TalentScoutLoader label="Saving" size="sm" inline /><span>Saving...</span></>
                                ) : (
                                    <><SaveIcon /><span>Save interview config</span></>
                                )}
                            </motion.button>
                            <button type="button" onClick={() => navigate(`/hr/jobs/${jobId}/pipeline`)} disabled={saving}
                                className="edit-profile-cancel-btn">Cancel</button>
                        </div>
                    </fieldset>
                </form>
            </section>
        </>
    );
}

function buildDefaultQuestions(job: any): InterviewQuestion[] {
    return [
        { question: `Tell us about a recent project where you used ${(job?.skills || [])[0] || "your strongest skill"} and what you'd do differently.`, timeLimitSec: 180, priority: "must_ask" },
        { question: `Walk us through how you'd approach the first 30 days in this ${job?.title || "role"}.`, timeLimitSec: 180, priority: "must_ask" },
        { question: "Describe a time you disagreed with a teammate on a technical decision. How did you resolve it?", timeLimitSec: 120, priority: "must_ask" },
        { question: "What excites you most about this role and why do you think you're a good fit?", timeLimitSec: 120, priority: "nice_to_have" },
    ];
}
