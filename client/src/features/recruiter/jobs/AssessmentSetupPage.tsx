import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useNavigate, useParams } from "react-router-dom";
import { useJobs } from "../../../context/JobsContext";
import AnimatedNotification, { useNotification } from "../../../components/AnimatedNotification";
import { TalentScoutLoader } from "../../../components/Feedback";

const BackIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 12H5M12 19l-7-7 7-7" />
    </svg>
);
const TaskIcon = ({ size = 28 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 11l3 3 8-8" />
        <path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9" />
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

type TaskType = "knowledge" | "technical" | "use_case";

const TASK_TYPES: Array<{
    value: TaskType;
    label: string;
    blurb: string;
    estimate: string;
}> = [
    {
        value: "knowledge",
        label: "Knowledge",
        blurb: "Concept-based questions that probe how well a candidate understands the domain.",
        estimate: "~20 min",
    },
    {
        value: "technical",
        label: "Technical",
        blurb: "A short coding or hands-on technical challenge focused on the role's stack.",
        estimate: "~45 min",
    },
    {
        value: "use_case",
        label: "Use case",
        blurb: "An open-ended scenario where the candidate proposes an approach to a realistic problem.",
        estimate: "~30 min",
    },
];

function buildTemplateBrief(type: TaskType, job: any): string {
    const title = job?.title || "the role";
    const skills = Array.isArray(job?.skills) && job.skills.length > 0
        ? job.skills.slice(0, 5).join(", ")
        : "the core skills listed in the job post";
    const industry = job?.industry ? ` in ${job.industry}` : "";

    if (type === "knowledge") {
        return [
            `Knowledge assessment for ${title}${industry}`,
            "",
            "Goal:",
            `Verify that the candidate has solid conceptual understanding of ${skills} and can reason about tradeoffs they'd face on the job.`,
            "",
            "Instructions for the candidate:",
            "1. Answer the questions below in your own words. Avoid copy-pasted definitions.",
            "2. Where relevant, give one short example from your own experience.",
            "3. Allotted time: ~20 minutes. Submit when done.",
            "",
            "Questions:",
            "• Pick one of the technologies listed above. Explain how it works, and one tradeoff you'd weigh in production.",
            "• Describe a problem you've seen in this domain and how you approached the root cause.",
            "• What's a common mistake teams make in this area, and how would you avoid it?",
            "",
            "What we're looking for:",
            "Clear thinking, concrete examples, and awareness of tradeoffs — not memorised definitions.",
        ].join("\n");
    }

    if (type === "technical") {
        return [
            `Technical task for ${title}${industry}`,
            "",
            "Goal:",
            `A small, self-contained challenge that mirrors what you'd actually build on the job using ${skills}.`,
            "",
            "Brief:",
            "Build a tiny app (or function set) that solves the following problem. Treat it like production code: simple, readable, tested at the edges.",
            "",
            "Requirements:",
            "1. Pick a stack from the skills above. Document your choice in the README.",
            "2. Implement the core feature end-to-end (no mocked side effects).",
            "3. Include at least 3 unit tests covering happy-path + 1 edge case.",
            "4. Add a short README explaining how to run it and your tradeoff decisions.",
            "",
            "Submission:",
            "Push to a public Git repo (or zip the folder) and paste the link in the response field. Allotted time: ~45 minutes — don't over-engineer.",
            "",
            "What we're looking for:",
            "Pragmatic decisions, clean structure, sensible tests, clear README.",
        ].join("\n");
    }

    return [
        `Use case for ${title}${industry}`,
        "",
        "Scenario:",
        "Your team is preparing to launch a new feature next quarter. Stakeholders disagree on scope, the engineering estimate is tight, and early user research is mixed. You have one week to propose a path forward.",
        "",
        "Your task:",
        "Write a short proposal (max 1 page) that covers:",
        "1. Your interpretation of the problem and the constraints.",
        "2. The plan you'd recommend, broken into 2–3 phases.",
        "3. The biggest risk and how you'd de-risk it early.",
        "4. What you'd defer or cut if the deadline slipped.",
        "",
        "Format:",
        "Plain text or PDF. Allotted time: ~30 minutes. Optimise for clarity, not length.",
        "",
        "What we're looking for:",
        "Structured thinking, sensible priorities, honest tradeoffs. There is no single right answer — show how you decide.",
    ].join("\n");
}

export default function AssessmentSetupPage() {
    const { jobId } = useParams<{ jobId: string }>();
    const navigate = useNavigate();
    const { getJobById, updateJob } = useJobs();
    const job = jobId ? getJobById(jobId) : null;
    const { notification, notify, hideNotification } = useNotification();

    const initialType: TaskType = (job?.assessmentTask?.type as TaskType) || "knowledge";
    const [type, setType] = useState<TaskType>(initialType);
    const [brief, setBrief] = useState<string>(job?.assessmentTask?.brief || "");
    const [generating, setGenerating] = useState(false);
    const [saving, setSaving] = useState(false);
    const [briefError, setBriefError] = useState<string | null>(null);

    useEffect(() => {
        if (job && !job.assessmentTask?.brief && !brief) {
            // Auto-fill with a template on first visit so the recruiter has something to edit.
            setBrief(buildTemplateBrief(type, job));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [job?.id]);

    const selectedMeta = useMemo(() => TASK_TYPES.find((t) => t.value === type)!, [type]);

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

    const handleRegenerate = async () => {
        setGenerating(true);
        try {
            // Try real AI via Puter; fall back to a deterministic template.
            const text = await tryPuterDraft(type, job).catch(() => null);
            const next = text && text.trim().length > 50 ? text.trim() : buildTemplateBrief(type, job);
            setBrief(next);
            setBriefError(null);
            notify.success("Draft generated. Edit it to fit your team.", 2500);
        } catch {
            setBrief(buildTemplateBrief(type, job));
        } finally {
            setGenerating(false);
        }
    };

    const handleSave = async () => {
        if (saving) return;
        if (!brief.trim() || brief.trim().length < 30) {
            setBriefError("Please write at least a short brief (30+ characters).");
            document.getElementById("as-brief")?.focus();
            return;
        }
        setBriefError(null);
        setSaving(true);
        try {
            await updateJob(jobId!, {
                assessmentTask: { type, brief: brief.trim() },
                automatedAssessment: true,
            });
            notify.success("Assessment task saved.", 2000);
            setTimeout(() => navigate(`/hr/jobs/${jobId}/pipeline`), 900);
        } catch (e: any) {
            notify.error(`Save failed: ${e?.message || "Unknown error"}`);
            setSaving(false);
        }
    };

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
                <header className="profile-hero glass" aria-label="Assessment setup header">
                    <div className="profile-hero-cover" aria-hidden="true" />
                    <div className="profile-hero-body">
                        <div className="profile-hero-avatar-wrap">
                            <div className="profile-hero-avatar cj-hero-avatar" aria-hidden="true">
                                <TaskIcon size={32} />
                            </div>
                        </div>
                        <div className="profile-hero-info">
                            <span className="profile-hero-eyebrow">Pipeline · Assessment</span>
                            <h1 className="profile-hero-name">Set up the task</h1>
                            <p className="profile-hero-title">
                                Pick one task type for <strong>{job.title}</strong>. AI drafts an editable brief — refine it before saving.
                            </p>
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
                        <legend>Task type</legend>
                        <p className="profile-fieldset-hint">
                            Choose ONE type. The brief below is regenerated whenever you change it.
                        </p>
                        <div className="as-type-grid" role="radiogroup" aria-label="Task type">
                            {TASK_TYPES.map((t) => {
                                const isActive = type === t.value;
                                return (
                                    <label
                                        key={t.value}
                                        className={`as-type-card${isActive ? " is-active" : ""}`}
                                    >
                                        <input
                                            type="radio"
                                            name="task-type"
                                            value={t.value}
                                            checked={isActive}
                                            onChange={() => {
                                                setType(t.value);
                                                setBrief(buildTemplateBrief(t.value, job));
                                            }}
                                            className="as-type-radio"
                                        />
                                        <span className="as-type-head">
                                            <span className="as-type-label">{t.label}</span>
                                            <span className="as-type-est">{t.estimate}</span>
                                        </span>
                                        <span className="as-type-blurb">{t.blurb}</span>
                                    </label>
                                );
                            })}
                        </div>
                    </fieldset>

                    <fieldset className="profile-fieldset" disabled={saving}>
                        <legend>Task brief</legend>
                        <p className="profile-fieldset-hint">
                            This is what the candidate will see when they reach the {selectedMeta.label.toLowerCase()} stage. Edit anything.
                        </p>
                        <div className="field">
                            <label htmlFor="as-brief">Brief</label>
                            <textarea
                                id="as-brief"
                                value={brief}
                                onChange={(e) => setBrief(e.target.value)}
                                rows={16}
                                aria-invalid={Boolean(briefError)}
                                aria-describedby={briefError ? "as-brief-error" : undefined}
                                className={briefError ? "field-input--error" : undefined}
                            />
                            {briefError && (
                                <p id="as-brief-error" className="field-error" role="alert">{briefError}</p>
                            )}
                        </div>
                        <div className="cj-ai-actions">
                            <p className="cj-ai-note">
                                Regenerate produces a fresh template for the selected task type. Your previous edits will be replaced.
                            </p>
                            <motion.button
                                type="button"
                                onClick={handleRegenerate}
                                disabled={generating || saving}
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.98 }}
                                className="btn auth-primary cj-generate-btn"
                            >
                                {generating ? (
                                    <>
                                        <TalentScoutLoader label="Generating assessment brief" size="sm" inline />
                                        <span>Generating...</span>
                                    </>
                                ) : (
                                    <>
                                        <SparkleIcon size={14} />
                                        <span>Regenerate brief</span>
                                    </>
                                )}
                            </motion.button>
                        </div>
                    </fieldset>

                    <div className="edit-profile-actions cj-actions">
                        <motion.button
                            type="submit"
                            disabled={saving || generating}
                            whileHover={saving ? undefined : { y: -2 }}
                            whileTap={saving ? undefined : { scale: 0.98 }}
                            className="btn auth-primary edit-profile-save-btn"
                        >
                            {saving ? (
                                <>
                                    <TalentScoutLoader label="Saving task" size="sm" inline />
                                    <span>Saving...</span>
                                </>
                            ) : (
                                <>
                                    <SaveIcon />
                                    <span>Save task</span>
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

async function tryPuterDraft(type: TaskType, job: any): Promise<string | null> {
    if (typeof window === "undefined") return null;
    const puter = (window as any).puter;
    if (!puter?.ai?.chat) return null;
    const typeLabel =
        type === "knowledge" ? "Knowledge" : type === "technical" ? "Technical" : "Use case";
    const prompt = [
        `You are drafting an assessment brief for a hiring pipeline.`,
        `Role: ${job?.title || "Unknown role"}.`,
        `Level: ${job?.level || "—"}. Type: ${job?.type || "—"}. Industry: ${job?.industry || "—"}.`,
        `Required skills: ${(job?.skills || []).join(", ") || "—"}.`,
        `Task type: ${typeLabel}.`,
        ``,
        `Write a concise, candidate-facing brief in plain text. Include: Goal, Instructions, Questions or Requirements, Format/time, and "What we're looking for". Keep it under 350 words and avoid markdown headings (use plain "Goal:", etc.).`,
    ].join("\n");
    try {
        const res = await puter.ai.chat(prompt, { model: "google/gemini-3-pro-preview" });
        if (typeof res === "string") return res;
        const content = res?.message?.content;
        return typeof content === "string" ? content : null;
    } catch {
        return null;
    }
}
