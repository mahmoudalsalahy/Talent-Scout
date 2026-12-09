import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { apiFetch } from "../../services/api";
import { useJobs } from "../../context/JobsContext";
import { SelectNative } from "@/components/ui/select-native";
import {
    FeedbackNotice,
    LoadingState,
    TalentScoutLoader,
} from "../../components/Feedback";
import AnimatedNotification, { useNotification } from "../../components/AnimatedNotification";
import type { ScreeningDecision } from "../../services/pipeline.service";

/* ── Icons ── */
const SparkIcon = ({ size = 18 }: { size?: number }) => (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 2 13.9 8.1 20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9L12 2Z" />
    </svg>
);
const CheckIcon = ({ size = 16 }: { size?: number }) => (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="20 6 9 17 4 12" />
    </svg>
);
const XIcon = ({ size = 16 }: { size?: number }) => (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
);
const EyeIcon = ({ size = 16 }: { size?: number }) => (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
    </svg>
);
const ChevronIcon = ({ size = 14 }: { size?: number }) => (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="6 9 12 15 18 9" />
    </svg>
);

type ScreenedCandidate = {
    submissionId: string;
    firstName: string;
    lastName: string;
    email: string;
    title: string;
    finalScore: number;
    semanticScore: number;
    skillsScore: number;
    experienceScore: number;
    aiStatus: string;
    aiSummary: {
        strengths?: string[];
        weaknesses?: string[];
        recommendation?: string;
        summary?: string;
    } | null;
    decision?: ScreeningDecision;
    feedback?: string;
};

type RecTone = "positive" | "negative" | "neutral";

function getRecommendationTone(rec?: string): RecTone {
    if (!rec) return "neutral";
    const lower = rec.toLowerCase();
    if (lower.includes("shortlist") || lower.includes("accept")) return "positive";
    if (lower.includes("reject")) return "negative";
    return "neutral";
}

function formatScore(value?: number | null): string {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return "—";
    return `${Math.round(numeric)}%`;
}

export default function ScreeningReviewPage() {
    const { jobs } = useJobs();
    const { notification, notify, hideNotification } = useNotification();
    const reduceMotion = useReducedMotion();

    const [selectedJobId, setSelectedJobId] = useState("");
    const [candidates, setCandidates] = useState<ScreenedCandidate[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [feedbackTexts, setFeedbackTexts] = useState<Record<string, string>>({});
    const [decidingId, setDecidingId] = useState<string | null>(null);
    const [batchApproving, setBatchApproving] = useState(false);

    const allJobs = useMemo(() => {
        const arr = Array.isArray(jobs) ? [...jobs] : [];
        return arr.filter((j: any) => j && j.id);
    }, [jobs]);

    const loadCandidates = useCallback(async (jobPostId: string) => {
        if (!jobPostId) return;
        setLoading(true);
        setError(null);
        setCandidates([]);
        try {
            // Load all submissions via pagination
            const PAGE_LIMIT = 100;
            let offset = 0;
            let submissions: any[] = [];
            while (true) {
                const subsData: any = await apiFetch(
                    `/api/applicants?limit=${PAGE_LIMIT}&offset=${offset}&jobPostId=${encodeURIComponent(jobPostId)}`
                );
                const batch = Array.isArray(subsData?.submissions) ? subsData.submissions : [];
                submissions = submissions.concat(batch);
                if (batch.length < PAGE_LIMIT) break;
                offset += PAGE_LIMIT;
            }

            // Load latest screening run results
            let results: any[] = [];
            try {
                const latestRun = await apiFetch(`/api/screening/runs/latest?jobPostId=${encodeURIComponent(jobPostId)}`);
                if (latestRun?.runId) {
                    const runResults: any = await apiFetch(`/api/screening/runs/${latestRun.runId}/results`);
                    results = Array.isArray(runResults?.results) ? runResults.results : [];
                }
            } catch {
                // No screening results yet — that's fine
            }

            const resultMap = new Map<string, any>();
            results.forEach((r: any) => {
                if (r?.submissionId) resultMap.set(r.submissionId, r);
            });

            const initialFeedbackTexts: Record<string, string> = {};
            const mapped: ScreenedCandidate[] = submissions
                .filter((s: any) => resultMap.has(s.id))
                .map((s: any) => {
                    const r = resultMap.get(s.id)!;
                    if (r.hrFeedback) initialFeedbackTexts[s.id] = r.hrFeedback;
                    return {
                        submissionId: s.id,
                        firstName: s.firstName || "",
                        lastName: s.lastName || "",
                        email: s.email || "",
                        title: s.title || "",
                        finalScore: r.finalScore ?? 0,
                        semanticScore: r.semanticScore ?? 0,
                        skillsScore: r.skillsScore ?? 0,
                        experienceScore: r.experienceScore ?? 0,
                        aiStatus: r.aiStatus || "pending",
                        aiSummary: r.aiSummary || null,
                        decision: (r.hrDecision as ScreeningDecision) || undefined,
                        feedback: r.hrFeedback || "",
                    };
                })
                .sort((a: ScreenedCandidate, b: ScreenedCandidate) => b.finalScore - a.finalScore);

            setCandidates(mapped);
            setFeedbackTexts(initialFeedbackTexts);
        } catch (err: any) {
            setError(err?.message || "Failed to load screening data");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (selectedJobId) loadCandidates(selectedJobId);
    }, [selectedJobId, loadCandidates]);

    const handleDecision = async (submissionId: string, decision: ScreeningDecision) => {
        setDecidingId(submissionId);
        try {
            await apiFetch(`/api/screening/decisions/${submissionId}`, {
                method: "PUT",
                body: JSON.stringify({ decision, feedback: feedbackTexts[submissionId] || "" }),
            });
            setCandidates(prev => prev.map(c =>
                c.submissionId === submissionId ? { ...c, decision } : c
            ));
            notify.success(`Decision recorded: ${decision}`, 2000);
        } catch (err: any) {
            notify.error(err?.message || "Failed to save decision");
        } finally {
            setDecidingId(null);
        }
    };

    const handleBatchApprove = async () => {
        if (!selectedJobId) return;
        setBatchApproving(true);
        try {
            await apiFetch(`/api/screening/decisions/batch-approve`, {
                method: "POST",
                body: JSON.stringify({ jobPostId: selectedJobId }),
            });
            setCandidates(prev => prev.map(c => {
                const rec = c.aiSummary?.recommendation?.toLowerCase() || "";
                if (rec.includes("shortlist") || rec.includes("accept")) {
                    return { ...c, decision: "accept" as ScreeningDecision };
                }
                return c;
            }));
            notify.success("Batch approve complete", 2000);
        } catch (err: any) {
            notify.error(err?.message || "Batch approve failed");
        } finally {
            setBatchApproving(false);
        }
    };

    // Stats
    const accepted = candidates.filter(c => c.decision === "accept").length;
    const rejected = candidates.filter(c => c.decision === "reject").length;
    const pending = candidates.filter(c => !c.decision).length;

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
            <section className="page rec-jobs screening-review-page">
                <header className="rec-jobs-hero">
                    <div className="rec-jobs-hero-copy">
                        <p className="rec-jobs-eyebrow">Administration · Screening</p>
                        <h1 className="rec-jobs-title">Screening review</h1>
                        <p className="rec-jobs-subtitle">
                            Review AI screening decisions, accept or override recommendations, and move candidates forward.
                        </p>
                    </div>
                </header>

                <div className="rec-jobs-kpi-grid" aria-label="Review overview">
                    <article className="rec-jobs-kpi">
                        <span className="rec-jobs-kpi-label">Total screened</span>
                        <strong className="rec-jobs-kpi-value">{candidates.length}</strong>
                        <span className="rec-jobs-kpi-sub">Candidates</span>
                    </article>
                    <article className="rec-jobs-kpi">
                        <span className="rec-jobs-kpi-label">Accepted</span>
                        <strong className="rec-jobs-kpi-value screening-review-kpi-value--positive">{accepted}</strong>
                        <span className="rec-jobs-kpi-sub">Approved to next stage</span>
                    </article>
                    <article className="rec-jobs-kpi">
                        <span className="rec-jobs-kpi-label">Rejected</span>
                        <strong className="rec-jobs-kpi-value screening-review-kpi-value--negative">{rejected}</strong>
                        <span className="rec-jobs-kpi-sub">Not progressing</span>
                    </article>
                    <article className="rec-jobs-kpi">
                        <span className="rec-jobs-kpi-label">Pending</span>
                        <strong className="rec-jobs-kpi-value screening-review-kpi-value--pending">{pending}</strong>
                        <span className="rec-jobs-kpi-sub">Awaiting decision</span>
                    </article>
                </div>

                <div className="rec-jobs-toolbar" role="region" aria-label="Review controls">
                    <label className="pipeline-job-picker" htmlFor="sr-job-picker">
                        <span>Review screening for</span>
                        <SelectNative id="sr-job-picker" value={selectedJobId} onChange={(e) => setSelectedJobId(e.target.value)}>
                            <option value="">Select a job</option>
                            {allJobs.map((j: any) => (
                                <option key={j.id} value={j.id}>{j.title}{j.status ? ` — ${j.status}` : ""}</option>
                            ))}
                        </SelectNative>
                    </label>
                    <div className="screening-review-toolbar-actions">
                        <button
                            type="button"
                            className="rec-jobs-btn rec-jobs-btn--primary"
                            onClick={handleBatchApprove}
                            disabled={batchApproving || pending === 0 || !selectedJobId}
                        >
                            {batchApproving ? (
                                <><TalentScoutLoader label="Approving" size="sm" inline /><span>Approving...</span></>
                            ) : (
                                <><CheckIcon /><span>Approve all AI accepts</span></>
                            )}
                        </button>
                    </div>
                </div>

                {error && <FeedbackNotice tone="error" title="Loading error">{error}</FeedbackNotice>}
                {loading && <LoadingState label="Loading screening results..." />}

                {!loading && !error && selectedJobId && candidates.length === 0 && (
                    <FeedbackNotice tone="info" title="No screening results">
                        No AI screening results found for this job. Run screening first from the AI Screening workspace.
                    </FeedbackNotice>
                )}

                {!loading && candidates.length > 0 && (
                    <div className="screening-review-list">
                        {candidates.map((c, idx) => {
                            const isExpanded = expandedId === c.submissionId;
                            const name = `${c.firstName} ${c.lastName}`.trim() || c.email || "Applicant";
                            const rec = c.aiSummary?.recommendation || "Pending";
                            const recTone = getRecommendationTone(rec);
                            const isDeciding = decidingId === c.submissionId;
                            const toggle = () => setExpandedId(isExpanded ? null : c.submissionId);

                            return (
                                <motion.article
                                    key={c.submissionId}
                                    className={`screening-review-card${isExpanded ? " is-expanded" : ""}${c.decision ? ` has-decision decision-${c.decision}` : ""}`}
                                    initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                                    animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                                    transition={reduceMotion ? { duration: 0 } : { delay: idx * 0.02, duration: 0.18 }}
                                >
                                    <div
                                        className="screening-review-card-head"
                                        role="button"
                                        tabIndex={0}
                                        aria-expanded={isExpanded}
                                        aria-controls={`sr-body-${c.submissionId}`}
                                        onClick={toggle}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" || e.key === " ") {
                                                e.preventDefault();
                                                toggle();
                                            }
                                        }}
                                    >
                                        <div className="screening-review-card-rank" aria-hidden="true">{idx + 1}</div>
                                        <div className="screening-review-card-info">
                                            <strong className="screening-review-card-name">{name}</strong>
                                            <span className="screening-review-card-meta">{c.title} · {c.email}</span>
                                        </div>
                                        <div className="screening-review-card-scores">
                                            <span className="screening-review-score" title="Final score">
                                                <SparkIcon size={12} /> {formatScore(c.finalScore)}
                                            </span>
                                        </div>
                                        <span className={`screening-review-rec screening-review-rec--${recTone}`}>{rec}</span>
                                        {c.decision && (
                                            <span className={`screening-review-decision screening-review-decision--${c.decision}`}>
                                                {c.decision === "accept" ? (
                                                    <><CheckIcon size={12} /> Accepted</>
                                                ) : c.decision === "reject" ? (
                                                    <><XIcon size={12} /> Rejected</>
                                                ) : (
                                                    <><EyeIcon size={12} /> Flagged</>
                                                )}
                                            </span>
                                        )}
                                        <span className={`screening-review-chevron${isExpanded ? " is-open" : ""}`} aria-hidden="true">
                                            <ChevronIcon />
                                        </span>
                                    </div>

                                    {isExpanded && (
                                        <motion.div
                                            id={`sr-body-${c.submissionId}`}
                                            className="screening-review-card-body"
                                            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                                            animate={reduceMotion ? undefined : { height: "auto", opacity: 1 }}
                                            transition={reduceMotion ? { duration: 0 } : { duration: 0.2 }}
                                        >
                                            <div className="screening-review-scores-detail">
                                                <div><span>Semantic</span><strong>{formatScore(c.semanticScore)}</strong></div>
                                                <div><span>Skills</span><strong>{formatScore(c.skillsScore)}</strong></div>
                                                <div><span>Experience</span><strong>{formatScore(c.experienceScore)}</strong></div>
                                                <div><span>Final</span><strong>{formatScore(c.finalScore)}</strong></div>
                                            </div>

                                            {c.aiSummary?.strengths && c.aiSummary.strengths.length > 0 && (
                                                <div className="screening-review-section">
                                                    <h4>Strengths</h4>
                                                    <ul>{c.aiSummary.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul>
                                                </div>
                                            )}
                                            {c.aiSummary?.weaknesses && c.aiSummary.weaknesses.length > 0 && (
                                                <div className="screening-review-section">
                                                    <h4>Weaknesses</h4>
                                                    <ul>{c.aiSummary.weaknesses.map((w, i) => <li key={i}>{w}</li>)}</ul>
                                                </div>
                                            )}

                                            <div className="screening-review-feedback">
                                                <label htmlFor={`sr-fb-${c.submissionId}`}>Admin feedback</label>
                                                <textarea
                                                    id={`sr-fb-${c.submissionId}`}
                                                    value={feedbackTexts[c.submissionId] || ""}
                                                    onChange={(e) => setFeedbackTexts(prev => ({ ...prev, [c.submissionId]: e.target.value }))}
                                                    rows={2}
                                                    placeholder="Optional notes or override reason..."
                                                />
                                            </div>

                                            <div className="screening-review-actions">
                                                <button
                                                    type="button"
                                                    className="rec-jobs-btn rec-jobs-btn--primary screening-review-accept"
                                                    onClick={() => handleDecision(c.submissionId, "accept")}
                                                    disabled={isDeciding || c.decision === "accept"}
                                                >
                                                    <CheckIcon size={14} /><span>Accept</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    className="rec-jobs-btn rec-jobs-btn--ghost screening-review-flag"
                                                    onClick={() => handleDecision(c.submissionId, "review")}
                                                    disabled={isDeciding || c.decision === "review"}
                                                >
                                                    <EyeIcon size={14} /><span>Flag for review</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    className="rec-jobs-btn rec-jobs-btn--ghost screening-review-reject"
                                                    onClick={() => handleDecision(c.submissionId, "reject")}
                                                    disabled={isDeciding || c.decision === "reject"}
                                                >
                                                    <XIcon size={14} /><span>Reject</span>
                                                </button>
                                            </div>
                                        </motion.div>
                                    )}
                                </motion.article>
                            );
                        })}
                    </div>
                )}
            </section>
        </>
    );
}
