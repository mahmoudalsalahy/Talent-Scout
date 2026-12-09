import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate, useParams } from "react-router-dom";
import { useJobs } from "../../../context/JobsContext";
import { SelectNative } from "@/components/ui/select-native";
import AnimatedNotification, { useNotification } from "../../../components/AnimatedNotification";
import { TalentScoutLoader } from "../../../components/Feedback";
import { apiFetch } from "../../../services/api";

/* Icons */
const BackIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 12H5M12 19l-7-7 7-7" />
    </svg>
);
const QuizIcon = ({ size = 28 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M9 9h.01M15 9h.01M9 15h6" />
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
const RefreshIcon = ({ size = 14 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M1 4v6h6" /><path d="M23 20v-6h-6" />
        <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10M23 14l-4.64 4.36A9 9 0 0 1 3.51 15" />
    </svg>
);
type Difficulty = "easy" | "medium" | "hard";

type QuizQuestion = {
    id: string;
    text: string;
    type: "mcq" | "writing_code" | "use_case";
    options?: string[];
    correctAnswer?: string;
    difficulty: Difficulty;
};

const DIFFICULTIES: { value: Difficulty; label: string }[] = [
    { value: "easy", label: "Easy" },
    { value: "medium", label: "Medium" },
    { value: "hard", label: "Hard" },
];

function generateId(): string {
    return `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function GenerationOverlay({ isComplete }: { isComplete: boolean }) {
    const [progress, setProgress] = useState(0);
    useEffect(() => {
        if (isComplete) { setProgress(100); return; }
        const iv = setInterval(() => {
            setProgress(prev => {
                const rem = 95 - prev;
                if (rem <= 0) return 95;
                return Math.min(95, prev + Math.max(0.5, rem * 0.08));
            });
        }, 300);
        return () => clearInterval(iv);
    }, [isComplete]);
    const pct = Math.round(progress);

    const overlay = (
        <motion.div className="sp-overlay sp-overlay--screening sp-overlay--generation"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.18 } }}>
            <motion.div className="sp-overlay-card" role="status" aria-live="polite" aria-busy={!isComplete}
                initial={{ scale: 0.98, opacity: 0, y: 14 }} animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.98, opacity: 0, y: -8 }} transition={{ type: "spring", damping: 24, stiffness: 210 }}>
                <div className="sp-overlay-head">
                    <div className="sp-overlay-icon" aria-hidden="true">
                        <TalentScoutLoader label={isComplete ? "Complete" : "Generating questions"} size="lg" />
                    </div>
                    <div className="sp-overlay-title-group">
                        <span className="sp-overlay-kicker">AI quiz generator</span>
                        <h2 className="sp-overlay-title">{isComplete ? "Questions generated" : "Generating quiz questions"}</h2>
                    </div>
                    <motion.div className="sp-overlay-progress-pill" key={pct}
                        initial={{ opacity: 0.75, y: 2 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16 }} aria-hidden="true">
                        <strong>{pct}</strong><span>%</span>
                    </motion.div>
                </div>
                <div className="sp-overlay-body">
                    <div className="sp-overlay-progress-meta">
                        <span>{isComplete ? "Complete" : "Generating"}</span>
                        <span>{pct}% complete</span>
                    </div>
                    <div className="sp-overlay-track" role="progressbar" aria-label="Generation progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                        <motion.div className="sp-overlay-bar" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.55, ease: "easeOut" }} />
                        <div className="sp-overlay-shimmer" />
                    </div>
                    <p className="sp-overlay-hint">{isComplete ? "Review the generated questions before saving." : "AI is crafting assessment questions based on your prompt and job context."}</p>
                </div>
            </motion.div>
        </motion.div>
    );
    if (typeof document === "undefined") return overlay;
    return createPortal(overlay, document.body);
}

function toQuestionType(value: unknown): QuizQuestion["type"] {
    if (value === "coding" || value === "short_answer" || value === "writing_code") return "writing_code";
    if (value === "use_case") return "use_case";
    return "mcq";
}

function buildDefaultPrompt(job: any, count: number, difficulty: Difficulty): string {
    const title = job?.title || "the role";
    const skills = Array.isArray(job?.skills) && job.skills.length > 0 ? job.skills.join(", ") : "relevant skills";
    return [
        `Generate ${count} assessment questions for a ${title} position.`,
        ``,
        `Focus on these skills: ${skills}`,
        `Difficulty level: ${difficulty}`,
        ``,
        `For MCQ questions, provide 4 options with one correct answer.`,
        `For writing code questions, provide a practical code task and the expected solution or evaluation rubric.`,
        `For use case questions, provide a realistic scenario and the expected analysis rubric.`,
        `Make questions practical and role-relevant, not theoretical.`,
    ].join("\n");
}

export default function QuizAssessmentPage() {
    const { jobId } = useParams<{ jobId: string }>();
    const navigate = useNavigate();
    const { getJobById, updateJob, loading: jobsLoading } = useJobs();
    const job = jobId ? getJobById(jobId) : null;
    const { notification, notify, hideNotification } = useNotification();

    // Config state
    const [mcqQuestionCount, setMcqQuestionCount] = useState(4);
    const [writingCodeQuestionCount, setWritingCodeQuestionCount] = useState(3);
    const [useCaseQuestionCount, setUseCaseQuestionCount] = useState(3);
    const [difficulty, setDifficulty] = useState<Difficulty>("medium");
    const [timeLimitMin, setTimeLimitMin] = useState(20);
    const questionCount = mcqQuestionCount + writingCodeQuestionCount + useCaseQuestionCount;

    // Prompt state
    const [prompt, setPrompt] = useState("");
    const [promptInitialized, setPromptInitialized] = useState(false);

    // Questions state
    const [questions, setQuestions] = useState<QuizQuestion[]>([]);
    const [generating, setGenerating] = useState(false);
    const [showOverlay, setShowOverlay] = useState(false);
    const [overlayComplete, setOverlayComplete] = useState(false);
    const [saving, setSaving] = useState(false);

    // Auto-init prompt
    useEffect(() => {
        if (job && !promptInitialized) {
            // Load existing quiz data if any
            const existingAssessment = (job.quizAssessment || job.assessmentTask) as any;
            if (existingAssessment) {
                const qa = existingAssessment;
                if (qa.questionCounts && typeof qa.questionCounts === "object") {
                    setMcqQuestionCount(Number(qa.questionCounts.mcq || 0));
                    setWritingCodeQuestionCount(Number(qa.questionCounts.writingCode || qa.questionCounts.writing_code || qa.questionCounts.coding || 0));
                    setUseCaseQuestionCount(Number(qa.questionCounts.useCase || qa.questionCounts.use_case || 0));
                }
                if (qa.difficulty) setDifficulty(qa.difficulty);
                if (qa.timeLimitMin) setTimeLimitMin(qa.timeLimitMin);
                if (qa.prompt || qa.brief) setPrompt(qa.prompt || qa.brief);
                if (Array.isArray(qa.questions)) {
                    const normalizedQuestions = qa.questions.map((question: any) => ({
                        ...question,
                        type: toQuestionType(question.type),
                    }));
                    setQuestions(normalizedQuestions);
                    if (!qa.questionCounts) {
                        setMcqQuestionCount(normalizedQuestions.filter((question: QuizQuestion) => question.type === "mcq").length || 4);
                        setWritingCodeQuestionCount(normalizedQuestions.filter((question: QuizQuestion) => question.type === "writing_code").length || 3);
                        setUseCaseQuestionCount(normalizedQuestions.filter((question: QuizQuestion) => question.type === "use_case").length || 3);
                    }
                }
            } else {
                setPrompt(buildDefaultPrompt(job, questionCount, difficulty));
            }
            setPromptInitialized(true);
        }
    }, [job, promptInitialized, questionCount, difficulty]);

    // Completion tracker
    const completion = useMemo(() => {
        const checks = [
            prompt.trim().length > 20,
            questions.length > 0,
            questions.every(q => q.text.trim().length > 0),
            questions.filter(q => q.type === "mcq").every(q => (q.options || []).filter(Boolean).length >= 2),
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

    const handleGenerate = async () => {
        if (!prompt.trim()) {
            notify.warning("Write a prompt first", 2500);
            return;
        }
        if (questionCount <= 0) {
            notify.warning("Choose at least one question", 2500);
            return;
        }
        setGenerating(true);
        setShowOverlay(true);
        setOverlayComplete(false);

        try {
            const data: any = await apiFetch("/api/assessment/generate-quiz", {
                method: "POST",
                body: JSON.stringify({
                    jobId,
                    prompt: prompt.trim(),
                    count: questionCount,
                    questionCounts: {
                        mcq: mcqQuestionCount,
                        writingCode: writingCodeQuestionCount,
                        useCase: useCaseQuestionCount,
                    },
                    durationMinutes: timeLimitMin,
                    difficulty,
                    skills: job?.skills || [],
                }),
            });

            const generatedQuestions: QuizQuestion[] = Array.isArray(data?.questions)
                ? data.questions.map((q: any) => ({
                    id: q.id || generateId(),
                    text: q.text || q.question || "",
                    type: toQuestionType(q.type),
                    options: Array.isArray(q.options) ? q.options : undefined,
                    correctAnswer: q.correctAnswer || q.answer || "",
                    difficulty: q.difficulty || difficulty,
                }))
                : [];

            if (generatedQuestions.length === 0) {
                throw new Error("Groq did not return usable questions");
            }

            setQuestions(generatedQuestions);
            setOverlayComplete(true);
            setTimeout(() => {
                setShowOverlay(false);
                setGenerating(false);
                if (data?.warning) {
                    notify.warning(data.warning, 6000);
                } else {
                    notify.success(`${generatedQuestions.length} questions generated!`, 2500);
                }
            }, 1200);
        } catch (err: any) {
            setShowOverlay(false);
            setGenerating(false);
            notify.error(`Generation failed: ${err?.message || "Unknown error"}`);
        }
    };
    const handleSave = async () => {
        if (saving) return;
        if (questions.length === 0) {
            notify.warning("Generate questions first", 2500);
            return;
        }
        const emptyQ = questions.find(q => !q.text.trim());
        if (emptyQ) {
            notify.warning("All questions must have text", 2500);
            return;
        }
        setSaving(true);
        const assessmentPayload = {
            kind: "quiz_assessment",
            type: "technical",
            questionType: "mixed",
            count: questionCount,
            questionCounts: {
                mcq: mcqQuestionCount,
                writingCode: writingCodeQuestionCount,
                useCase: useCaseQuestionCount,
            },
            difficulty,
            timeLimitMin,
            durationMinutes: timeLimitMin,
            prompt: prompt.trim(),
            brief: prompt.trim(),
            questions,
        };
        try {
            await updateJob(jobId!, {
                quizAssessment: assessmentPayload,
                assessmentTask: assessmentPayload,
                automatedAssessment: true,
            });
            notify.success("Quiz assessment saved!", 2000);
            setTimeout(() => navigate(`/hr/jobs/${jobId}/pipeline`), 900);
        } catch (err: any) {
            notify.error(`Save failed: ${err?.message || "Unknown error"}`);
            setSaving(false);
        }
    };

    const updateQuestion = (id: string, updates: Partial<QuizQuestion>) => {
        setQuestions(prev => prev.map(q => q.id === id ? { ...q, ...updates } : q));
    };

    const removeQuestion = (id: string) => {
        setQuestions(prev => prev.filter(q => q.id !== id));
    };

    const addQuestionOfType = (type: QuizQuestion["type"]) => {
        setQuestions(prev => [...prev, {
            id: generateId(),
            text: "",
            type,
            options: type === "mcq" ? ["", "", "", ""] : undefined,
            correctAnswer: "",
            difficulty,
        }]);
    };

    const regenerateQuestion = async (id: string) => {
        const q = questions.find(q => q.id === id);
        if (!q) return;
        const skills = Array.isArray(job?.skills) ? job.skills : ["the primary skill"];
        const skill = skills[Math.floor(Math.random() * skills.length)] || "the role";
        updateQuestion(id, {
            text: q.type === "mcq"
                ? `What is the most important consideration when implementing ${skill} in a production environment?`
                : q.type === "use_case"
                    ? `Analyze a realistic use case where ${skill} changes the hiring workflow outcome.`
                    : `Write code or pseudocode that uses ${skill}. Include input handling, expected output, and one edge case.`,
            options: q.type === "mcq" ? [
                `Performance optimization`,
                `Code maintainability`,
                `Team scalability`,
                `Security compliance`,
            ] : undefined,
        });
        notify.success("Question regenerated", 1500);
    };

    const mcqCount = questions.filter(q => q.type === "mcq").length;
    const writingCodeCount = questions.filter(q => q.type === "writing_code").length;
    const useCaseCount = questions.filter(q => q.type === "use_case").length;

    return (
        <>
            <AnimatePresence>
                {showOverlay && <GenerationOverlay isComplete={overlayComplete} />}
            </AnimatePresence>
            <AnimatedNotification show={notification.show} type={notification.type} message={notification.message} onClose={hideNotification} duration={notification.duration} position="bottom" />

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
                            Quiz assessment
                        </li>
                    </ol>
                </nav>

                <header className="cj-pageheader" aria-label="Quiz assessment header">
                    <div className="cj-pageheader-main">
                        <div className="cj-pageheader-icon" aria-hidden="true">
                            <QuizIcon size={20} />
                        </div>
                        <div className="cj-pageheader-text">
                            <h1 className="cj-pageheader-title">Quiz assessment</h1>
                            <p className="cj-pageheader-sub">
                                Build the task assessment for <strong>{job.title}</strong>. Write the AI prompt, set the count for MCQ, writing code, and use case questions, then review before saving.
                            </p>
                            <ul className="cj-pageheader-meta" aria-label="Quiz config summary">
                                <li>{questionCount} questions</li>
                                <li aria-hidden="true">/</li>
                                <li>{DIFFICULTIES.find(d => d.value === difficulty)?.label} difficulty</li>
                                <li aria-hidden="true">/</li>
                                <li>{timeLimitMin} min</li>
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
                            aria-label={`Quiz setup completeness ${completion}%`}
                        >
                            <div className="cj-pageheader-meter-top">
                                <span>Setup completeness</span>
                                <strong>{completion}%</strong>
                            </div>
                            <div className="cj-pageheader-meter-track">
                                <span style={{ width: `${completion}%` }} />
                            </div>
                        </div>
                        {questions.length > 0 && (
                            <div className="jp-summary-pill" role="status" aria-label="Question mix">
                                {mcqCount > 0 && <><strong>{mcqCount}</strong><span>MCQ</span></>}
                                {mcqCount > 0 && writingCodeCount > 0 && <span aria-hidden="true">/</span>}
                                {writingCodeCount > 0 && <><strong>{writingCodeCount}</strong><span>code</span></>}
                                {(mcqCount > 0 || writingCodeCount > 0) && useCaseCount > 0 && <span aria-hidden="true">/</span>}
                                {useCaseCount > 0 && <><strong>{useCaseCount}</strong><span>use case</span></>}
                                <span aria-hidden="true">/</span>
                                <strong>{timeLimitMin}</strong><span>min</span>
                            </div>
                        )}
                    </div>
                </header>

                <form className="glass edit-profile-glass profile-tab-form" onSubmit={(e) => { e.preventDefault(); handleSave(); }} noValidate aria-busy={saving || generating}>
                    <fieldset className="edit-profile-form-grid" disabled={saving || generating}>
                        {/* AI Prompt */}
                        <fieldset className="profile-fieldset">
                            <legend>AI generation prompt</legend>
                            <p className="profile-fieldset-hint">
                                Write the prompt the model should use to create role-specific assessment questions.
                            </p>
                            <div className="field">
                                <label htmlFor="qa-prompt">Prompt</label>
                                <textarea id="qa-prompt" value={prompt} onChange={e => setPrompt(e.target.value)} rows={8}
                                    placeholder="Describe the skills, seniority, scenarios, and evaluation focus you want..." />
                            </div>
                        </fieldset>

                        {/* Configuration */}
                        <fieldset className="profile-fieldset">
                            <legend>Assessment settings</legend>
                            <p className="profile-fieldset-hint">Choose how many questions to generate for each type, then set difficulty and candidate duration.</p>

                            <div className="cj-three-col" style={{ marginTop: 16 }}>
                                <div className="field">
                                    <label htmlFor="qa-mcq-count">MCQ questions</label>
                                    <SelectNative id="qa-mcq-count" value={mcqQuestionCount} onChange={e => setMcqQuestionCount(Number(e.target.value))}>
                                        {[0, 1, 2, 3, 4, 5, 6, 8, 10].map(n => <option key={n} value={n}>{n} questions</option>)}
                                    </SelectNative>
                                </div>
                                <div className="field">
                                    <label htmlFor="qa-writing-code-count">Writing code questions</label>
                                    <SelectNative id="qa-writing-code-count" value={writingCodeQuestionCount} onChange={e => setWritingCodeQuestionCount(Number(e.target.value))}>
                                        {[0, 1, 2, 3, 4, 5, 6, 8, 10].map(n => <option key={n} value={n}>{n} questions</option>)}
                                    </SelectNative>
                                </div>
                                <div className="field">
                                    <label htmlFor="qa-use-case-count">Use case questions</label>
                                    <SelectNative id="qa-use-case-count" value={useCaseQuestionCount} onChange={e => setUseCaseQuestionCount(Number(e.target.value))}>
                                        {[0, 1, 2, 3, 4, 5, 6, 8, 10].map(n => <option key={n} value={n}>{n} questions</option>)}
                                    </SelectNative>
                                </div>
                            </div>

                            <div className="cj-three-col" style={{ marginTop: 16 }}>
                                <div className="field">
                                    <label htmlFor="qa-difficulty">Difficulty</label>
                                    <SelectNative id="qa-difficulty" value={difficulty} onChange={e => setDifficulty(e.target.value as Difficulty)}>
                                        {DIFFICULTIES.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                                    </SelectNative>
                                </div>
                                <div className="field">
                                    <label htmlFor="qa-time">Duration</label>
                                    <SelectNative id="qa-time" value={timeLimitMin} onChange={e => setTimeLimitMin(Number(e.target.value))}>
                                        {[10, 15, 20, 25, 30].map(m => <option key={m} value={m}>{m} minutes</option>)}
                                    </SelectNative>
                                </div>
                            </div>
                            <div className="cj-ai-actions">
                                <p className="cj-ai-note">AI generates questions from your prompt + job context. You can edit everything after generation.</p>
                                <motion.button type="button" onClick={handleGenerate} disabled={generating || saving || !prompt.trim()}
                                    whileHover={{ y: -1 }} whileTap={{ scale: 0.98 }} className="btn auth-primary cj-generate-btn">
                                    {generating ? (
                                        <><TalentScoutLoader label="Generating" size="sm" inline /><span>Generating...</span></>
                                    ) : (
                                        <><SparkleIcon size={14} /><span>{questions.length > 0 ? "Regenerate questions" : "Generate questions"}</span></>
                                    )}
                                </motion.button>
                            </div>
                        </fieldset>

                        {/* Generated Questions */}
                        <fieldset className="profile-fieldset">
                            <legend>Generated questions ({questions.length})</legend>
                            <p className="profile-fieldset-hint">Review, edit, add, or remove MCQ, writing code, and use case questions before saving. Click the radio button next to an MCQ option to mark it as correct.</p>

                            {questions.length > 0 ? (
                                <ol className="is-questions" aria-label="Quiz questions">
                                    {questions.map((q, i) => (
                                        <motion.li
                                            key={q.id}
                                            className="is-question"
                                            initial={{ opacity: 0, y: 12 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ delay: Math.min(i * 0.03, 0.3), duration: 0.2 }}
                                        >
                                            <div className="is-question-head">
                                                <span className="is-question-num" aria-hidden="true">{i + 1}</span>
                                                <span className={`qa-difficulty-tag qa-difficulty-tag--${q.difficulty}`}>{q.difficulty}</span>
                                                <span className="qa-type-tag">{q.type === "mcq" ? "MCQ" : q.type === "use_case" ? "Use Case" : "Writing Code"}</span>
                                                <button type="button" className="is-question-remove" onClick={() => regenerateQuestion(q.id)}
                                                    aria-label={`Regenerate question ${i + 1}`} title="Regenerate this question">
                                                    <RefreshIcon />
                                                </button>
                                                <button type="button" className="is-question-remove" onClick={() => removeQuestion(q.id)}
                                                    aria-label={`Remove question ${i + 1}`} title="Remove this question">
                                                    <TrashIcon />
                                                </button>
                                            </div>
                                            <div className="field">
                                                <label htmlFor={`qa-q-${q.id}`}>Question {i + 1}</label>
                                                <textarea id={`qa-q-${q.id}`} value={q.text} onChange={e => updateQuestion(q.id, { text: e.target.value })}
                                                    rows={2} placeholder="Enter the question text..." />
                                            </div>
                                            {q.type === "mcq" && q.options && (
                                                <div className="qa-options">
                                                    {q.options.map((opt, oi) => (
                                                        <div key={oi} className={`qa-option${opt && opt === q.correctAnswer ? " qa-option--correct" : ""}`}>
                                                            <input type="radio" name={`qa-correct-${q.id}`} checked={opt !== "" && opt === q.correctAnswer}
                                                                onChange={() => updateQuestion(q.id, { correctAnswer: opt })}
                                                                aria-label={`Mark option ${oi + 1} as correct`} />
                                                            <input type="text" value={opt}
                                                                onChange={e => {
                                                                    const newOpts = [...(q.options || [])];
                                                                    const wasCorrect = newOpts[oi] === q.correctAnswer;
                                                                    newOpts[oi] = e.target.value;
                                                                    const updates: Partial<QuizQuestion> = { options: newOpts };
                                                                    if (wasCorrect) updates.correctAnswer = e.target.value;
                                                                    updateQuestion(q.id, updates);
                                                                }}
                                                                placeholder={`Option ${oi + 1}`}
                                                                aria-label={`Option ${oi + 1}`} />
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                            {q.type !== "mcq" && (
                                                <div className="field" style={{ marginTop: 4 }}>
                                                    <label htmlFor={`qa-a-${q.id}`}>{q.type === "use_case" ? "Expected analysis rubric" : "Expected code solution or rubric"}</label>
                                                    <textarea id={`qa-a-${q.id}`} value={q.correctAnswer || ""}
                                                        onChange={e => updateQuestion(q.id, { correctAnswer: e.target.value })}
                                                        rows={3}
                                                        placeholder={q.type === "use_case" ? "Describe the expected analysis, risks, tradeoffs, and success criteria..." : "Describe the expected solution, tests, edge cases, or scoring rubric..."} />
                                                </div>
                                            )}
                                        </motion.li>
                                    ))}
                                </ol>
                            ) : (
                                <div className="assessment-empty">
                                    Generated MCQ, writing code, and use case questions will appear here after generation.
                                </div>
                            )}

                            <div className="cj-ai-actions">
                                <button type="button" onClick={() => addQuestionOfType("mcq")} className="cj-add-btn">
                                    <PlusIcon /> Add MCQ
                                </button>
                                <button type="button" onClick={() => addQuestionOfType("writing_code")} className="cj-add-btn">
                                    <PlusIcon /> Add writing code
                                </button>
                                <button type="button" onClick={() => addQuestionOfType("use_case")} className="cj-add-btn">
                                    <PlusIcon /> Add use case
                                </button>
                            </div>
                        </fieldset>

                        {/* Actions */}
                        <div className="edit-profile-actions cj-actions">
                            <motion.button type="submit" disabled={saving || generating || questions.length === 0}
                                whileHover={saving ? undefined : { y: -2 }} whileTap={saving ? undefined : { scale: 0.98 }}
                                className="btn auth-primary edit-profile-save-btn">
                                {saving ? (
                                    <><TalentScoutLoader label="Saving" size="sm" inline /><span>Saving...</span></>
                                ) : (
                                    <><SaveIcon /><span>Save quiz assessment</span></>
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
