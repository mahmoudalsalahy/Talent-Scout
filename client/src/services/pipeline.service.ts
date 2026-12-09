import { apiFetch } from './api';

/**
 * Pipeline service — handles applicant status transitions and batch operations.
 */

export type PipelineStage = 'Applied' | 'Screened' | 'Assessment' | 'Interview' | 'Offer' | 'Waitlist' | 'Rejected';

export const PIPELINE_STAGES: PipelineStage[] = [
    'Applied',
    'Screened',
    'Assessment',
    'Interview',
    'Offer',
    'Waitlist',
    'Rejected',
];

export const PIPELINE_STAGE_LABELS: Record<PipelineStage, string> = {
    Applied: 'Applied',
    Screened: 'Screened',
    Assessment: 'Assessment',
    Interview: 'Interview',
    Offer: 'Offer',
    Waitlist: 'Waitlist',
    Rejected: 'Rejected',
};

export const PIPELINE_STAGE_COLORS: Record<PipelineStage, string> = {
    Applied: '#6366f1',
    Screened: '#8b5cf6',
    Assessment: '#f59e0b',
    Interview: '#3b82f6',
    Offer: '#10b981',
    Waitlist: '#f97316',
    Rejected: '#ef4444',
};

/** Get the next logical stage for a candidate */
export function getNextStage(current: PipelineStage): PipelineStage | null {
    const flow: PipelineStage[] = ['Applied', 'Screened', 'Assessment', 'Interview', 'Offer'];
    const idx = flow.indexOf(current);
    if (idx < 0 || idx >= flow.length - 1) return null;
    return flow[idx + 1];
}

/** Update a single submission's pipeline status */
export async function updateSubmissionStatus(
    submissionId: string,
    newStatus: PipelineStage,
): Promise<void> {
    await apiFetch(`/api/applicants/${submissionId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus }),
    });
}

/** Batch update multiple submissions to a new pipeline status */
export async function batchUpdateStatus(
    submissionIds: string[],
    newStatus: PipelineStage,
): Promise<void> {
    await apiFetch('/api/applicants/batch-status', {
        method: 'PUT',
        body: JSON.stringify({ submissionIds, status: newStatus }),
    });
}

/** Screening HITL decision types */
export type ScreeningDecision = 'accept' | 'reject' | 'review';

/** Submit an admin HITL decision for a screened candidate */
export async function submitScreeningDecision(
    submissionId: string,
    decision: ScreeningDecision,
    feedback?: string,
): Promise<void> {
    await apiFetch(`/api/screening/decisions/${submissionId}`, {
        method: 'PUT',
        body: JSON.stringify({ decision, feedback }),
    });
}

/** Batch approve all AI-accepted candidates */
export async function batchApproveScreening(
    jobPostId: string,
): Promise<void> {
    await apiFetch(`/api/screening/decisions/batch-approve`, {
        method: 'POST',
        body: JSON.stringify({ jobPostId }),
    });
}
