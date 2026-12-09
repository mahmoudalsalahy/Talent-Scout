import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "../../../services/api";
import { useJobs } from "../../../context/JobsContext";
import { SelectNative } from "@/components/ui/select-native";
import { FeedbackNotice, LoadingState, TalentScoutLoader } from "../../../components/Feedback";
import AnimatedNotification, { useNotification } from "../../../components/AnimatedNotification";

/* ── Icons ── */
const CheckIcon = ({ size = 16 }: { size?: number }) => (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="20 6 9 17 4 12" />
    </svg>
);

type AssessmentCandidate = {
    submissionId: string;
    firstName: string;
    lastName: string;
    email: string;
    title: string;
    assessmentStatus: string;
    score: number | null;
    maxScore: number | null;
    scorePct: number | null;
    completedAt: string | null;
    invited: boolean;
};

function scorePercent(score: number | null, maxScore: number | null): number | null {
    if (score == null) return null;
    if (maxScore && maxScore > 0) return (score / maxScore) * 100;
    return score; // assume already a percent/points value
}

function formatScore(pct: number | null): string {
    if (pct == null) return "—";
    return `${Math.round(pct)}%`;
}

export default function AssessmentReviewPage() {
    const { jobs } = useJobs();
    const { notification, notify, hideNotification } = useNotification();

    const [selectedJobId, setSelectedJobId] = useState("");
    const [candidates, setCandidates] = useState<AssessmentCandidate[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [topK, setTopK] = useState("5");
    const [inviting, setInviting] = useState(false);

    const allJobs = useMemo(() => {
        const arr = Array.isArray(jobs) ? [...jobs] : [];
        return arr.filter((j: any) => j && j.id);
    }, [jobs]);

    const selectedJob = useMemo(
        () => allJobs.find((j: any) => j.id === selectedJobId) as any | undefined,
        [allJobs, selectedJobId]
    );
    const aiInterviewJobId: number | null = selectedJob?.aiInterviewJobId ?? null;

    const loadCandidates = useCallback(async (jobPostId: string) => {
        if (!jobPostId) return;
        setLoading(true);
        setError(null);
        setCandidates([]);
        try {
            const PAGE_LIMIT = 100;
            let offset = 0;
            let submissions: any[] = [];
            while (true) {
                const data: any = await apiFetch(
                    `/api/applicants?limit=${PAGE_LIMIT}&offset=${offset}&jobPostId=${encodeURIComponent(jobPostId)}`
                );
                const batch = Array.isArray(data?.submissions) ? data.submissions : [];
                submissions = submissions.concat(batch);
                if (batch.length < PAGE_LIMIT) break;
                offset += PAGE_LIMIT;
            }

            // Only candidates who have completed the assessment stage.
            const mapped: AssessmentCandidate[] = submissions
                .filter((s: any) => s?.assessment && String(s.assessment.status || "").toLowerCase() === "completed")
                .map((s: any) => {
                    const score = s.assessment?.score ?? null;
                    const maxScore = s.assessment?.maxScore ?? null;
                    return {
                        submissionId: s.id,
                        firstName: s.firstName || "",
                        lastName: s.lastName || "",
                        email: s.email || "",
                        title: s.title || "",
                        assessmentStatus: s.assessment?.status || "completed",
                        score,
                        maxScore,
                        scorePct: scorePercent(score, maxScore),
                        completedAt: s.assessment?.completedAt || null,
                        invited: String(s.status || "").toLowerCase() === "interview",
                    };
                })
                // Rank by score descending; unscored (null) sort last.
                .sort((a, b) => (b.scorePct ?? -1) - (a.scorePct ?? -1));

            setCandidates(mapped);
        } catch (err: any) {
            const raw: string = err?.message || "";
            setError(
                raw === "Failed to fetch"
                    ? "Cannot reach the server. Make sure the backend is running (npm run dev:full)."
                    : raw || "Failed to load assessment results"
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        setSelectedIds(new Set());
        if (selectedJobId) loadCandidates(selectedJobId);
    }, [selectedJobId, loadCandidates]);

    const toggleSelected = (submissionId: string) => {
        setSelectedIds(prev => {
            const next = new Set(prev);
            if (next.has(submissionId)) next.delete(submissionId);
            else next.add(submissionId);
            return next;
        });
    };

    // Pre-select the top K highest scorers who haven't been invited yet.
    const selectTopK = () => {
        const k = parseInt(topK, 10);
        if (!Number.isFinite(k) || k <= 0) {
            notify.error("Enter a valid number of top candidates.");
            return;
        }
        const top = candidates.filter(c => !c.invited).slice(0, k).map(c => c.submissionId);
        setSelectedIds(new Set(top));
    };

    const handleInvite = async () => {
        if (!selectedJobId || !aiInterviewJobId || selectedIds.size === 0) return;
        setInviting(true);
        try {
            const result: any = await apiFetch(`/api/jobs/${selectedJobId}/invite-to-ai-interview`, {
                method: "POST",
                body: JSON.stringify({ submissionIds: [...selectedIds] }),
            });
            const url = result?.interviewRoomUrl
                ? `${window.location.origin}${result.interviewRoomUrl}`
                : null;
            notify.success(
                url
                    ? `${result.invited} candidate(s) invited to the AI interview. Shareable link: ${url}`
                    : `${result.invited ?? 0} candidate(s) invited to the AI interview.`,
                6000
            );
            setSelectedIds(new Set());
            loadCandidates(selectedJobId); // refresh "invited" badges
        } catch (err: any) {
            notify.error(err?.message || "Failed to invite candidates to AI interview");
        } finally {
            setInviting(false);
        }
    };

    const completed = candidates.length;
    const invitedCount = candidates.filter(c => c.invited).length;
    const awaiting = completed - invitedCount;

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
                        <p className="rec-jobs-eyebrow">Hiring · Assessment</p>
                        <h1 className="rec-jobs-title">Assessment review</h1>
                        <p className="rec-jobs-subtitle">
                            Review candidates who completed the assessment, then invite the top performers to the AI video interview.
                        </p>
                    </div>
                </header>

                <div className="rec-jobs-kpi-grid" aria-label="Assessment overview">
                    <article className="rec-jobs-kpi">
                        <span className="rec-jobs-kpi-label">Completed</span>
                        <strong className="rec-jobs-kpi-value">{completed}</strong>
                        <span className="rec-jobs-kpi-sub">Finished the assessment</span>
                    </article>
                    <article className="rec-jobs-kpi">
                        <span className="rec-jobs-kpi-label">Invited</span>
                        <strong className="rec-jobs-kpi-value screening-review-kpi-value--positive">{invitedCount}</strong>
                        <span className="rec-jobs-kpi-sub">Sent to AI interview</span>
                    </article>
                    <article className="rec-jobs-kpi">
                        <span className="rec-jobs-kpi-label">Awaiting</span>
                        <strong className="rec-jobs-kpi-value screening-review-kpi-value--pending">{awaiting}</strong>
                        <span className="rec-jobs-kpi-sub">Not yet invited</span>
                    </article>
                </div>

                <div className="rec-jobs-toolbar" role="region" aria-label="Assessment review controls">
                    <label className="pipeline-job-picker" htmlFor="ar-job-picker">
                        <span>Review assessment for</span>
                        <SelectNative id="ar-job-picker" value={selectedJobId} onChange={(e) => setSelectedJobId(e.target.value)}>
                            <option value="">Select a job</option>
                            {allJobs.map((j: any) => (
                                <option key={j.id} value={j.id}>{j.title}{j.status ? ` — ${j.status}` : ""}</option>
                            ))}
                        </SelectNative>
                    </label>

                    {aiInterviewJobId && candidates.length > 0 && (
                        <div className="screening-review-topk">
                            <label className="screening-review-topk-label">
                                <span>Top</span>
                                <input
                                    type="number"
                                    min={1}
                                    max={candidates.length}
                                    value={topK}
                                    onChange={(e) => setTopK(e.target.value)}
                                    className="screening-review-topk-input"
                                />
                            </label>
                            <button
                                type="button"
                                className="rec-jobs-btn rec-jobs-btn--ghost"
                                onClick={selectTopK}
                                title="Pre-select the highest-scoring candidates"
                            >
                                Select top performers
                            </button>
                            <button
                                type="button"
                                className="rec-jobs-btn rec-jobs-btn--primary"
                                onClick={handleInvite}
                                disabled={inviting || selectedIds.size === 0}
                                title="Send the selected candidates to the AI video interview"
                            >
                                {inviting ? (
                                    <><TalentScoutLoader label="Inviting" size="sm" inline /><span>Inviting...</span></>
                                ) : (
                                    <span>Invite {selectedIds.size || ""} to AI interview</span>
                                )}
                            </button>
                        </div>
                    )}
                </div>

                {selectedJobId && !aiInterviewJobId && !loading && (
                    <FeedbackNotice tone="warning" title="No AI interview configured">
                        This job has no AI video interview set up yet. Enable "Automated interview" on the job and save
                        its questions first, then you can invite candidates from here.
                    </FeedbackNotice>
                )}

                {error && <FeedbackNotice tone="error" title="Loading error">{error}</FeedbackNotice>}
                {loading && <LoadingState label="Loading assessment results..." />}

                {!loading && !error && selectedJobId && candidates.length === 0 && (
                    <FeedbackNotice tone="info" title="No completed assessments">
                        No candidates have completed the assessment for this job yet.
                    </FeedbackNotice>
                )}

                {!loading && candidates.length > 0 && (
                    <div className="screening-review-list">
                        {candidates.map((c, idx) => {
                            const name = `${c.firstName} ${c.lastName}`.trim() || c.email || "Applicant";
                            return (
                                <article key={c.submissionId} className="screening-review-card">
                                    <div className="screening-review-card-head" style={{ cursor: "default" }}>
                                        {aiInterviewJobId && !c.invited && (
                                            <input
                                                type="checkbox"
                                                className="screening-review-card-checkbox"
                                                checked={selectedIds.has(c.submissionId)}
                                                onChange={() => toggleSelected(c.submissionId)}
                                                title="Select for AI interview invite"
                                                aria-label={`Select ${name} for AI interview`}
                                            />
                                        )}
                                        <div className="screening-review-card-rank" aria-hidden="true">{idx + 1}</div>
                                        <div className="screening-review-card-info">
                                            <strong className="screening-review-card-name">{name}</strong>
                                            <span className="screening-review-card-meta">{c.title} · {c.email}</span>
                                        </div>
                                        <div className="screening-review-card-scores">
                                            <span className="screening-review-score" title="Assessment score">
                                                {formatScore(c.scorePct)}
                                            </span>
                                        </div>
                                        {c.invited ? (
                                            <span className="screening-review-decision screening-review-decision--accept">
                                                <CheckIcon size={12} /> Invited
                                            </span>
                                        ) : (
                                            <span className="screening-review-rec screening-review-rec--neutral">
                                                Awaiting decision
                                            </span>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>
        </>
    );
}
