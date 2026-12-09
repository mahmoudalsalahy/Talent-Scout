import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '../../../../services/api';
import {
  PipelineStage,
  PIPELINE_STAGES,
  updateSubmissionStatus,
} from '../../../../services/pipeline.service';

export type KanbanSubmission = {
  id: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  pipelineStatus?: string;
  applicationSource?: string;
  sourceLabel?: string;
  aiScreened?: boolean;
  screeningSummary?: { finalScore?: number | string | null } | null;
  assessment?: { status?: string } | null;
  interview?: { scheduledAt?: string } | null;
  createdAt?: string;
  jobPostId?: string;
};

export type KanbanFilters = {
  aiScreened: 'yes' | 'no' | 'any';
  source: 'all' | 'guest' | 'applicant_user' | 'recruiter_upload';
  scoreMin: number;
  scoreMax: number;
};

const DEFAULT_FILTERS: KanbanFilters = {
  aiScreened: 'any',
  source: 'all',
  scoreMin: 0,
  scoreMax: 100,
};

export const VALID_TRANSITIONS: Record<PipelineStage, PipelineStage[]> = {
  Applied:    ['Screened', 'Rejected'],
  Screened:   ['Assessment', 'Interview', 'Offer', 'Waitlist', 'Rejected'],
  Assessment: ['Interview', 'Offer', 'Waitlist', 'Rejected'],
  Interview:  ['Offer', 'Waitlist', 'Rejected'],
  Offer:      ['Waitlist', 'Rejected'],
  Waitlist:   ['Applied', 'Screened', 'Assessment', 'Interview', 'Offer', 'Rejected'],
  Rejected:   ['Applied', 'Waitlist'],
};

export function useKanbanBoard(jobId: string | undefined) {
  const [allSubmissions, setAllSubmissions] = useState<KanbanSubmission[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState<KanbanFilters>(DEFAULT_FILTERS);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const aliveRef = useRef(true);

  const fetchData = useCallback(async () => {
    if (!jobId) { setIsLoading(false); return; }
    setIsLoading(true);
    setError(null);
    try {
      const limit = 100;
      let offset = 0;
      let all: KanbanSubmission[] = [];
      while (true) {
        const data = await apiFetch(`/api/applicants?jobPostId=${jobId}&limit=${limit}&offset=${offset}`);
        const batch: KanbanSubmission[] = Array.isArray(data?.submissions) ? data.submissions : [];
        all = all.concat(batch);
        if (batch.length < limit) break;
        offset += limit;
      }
      if (aliveRef.current) setAllSubmissions(all);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to load pipeline';
      if (aliveRef.current) setError(message);
    } finally {
      if (aliveRef.current) setIsLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    aliveRef.current = true;
    fetchData();
    return () => { aliveRef.current = false; };
  }, [fetchData]);

  const filtered = useMemo(() => {
    const term = searchTerm.toLowerCase();
    return allSubmissions.filter((s) => {
      if (term) {
        const name = `${s.firstName || ''} ${s.lastName || ''}`.toLowerCase();
        const email = (s.email || '').toLowerCase();
        if (!name.includes(term) && !email.includes(term)) return false;
      }
      if (filters.aiScreened === 'yes' && !s.aiScreened) return false;
      if (filters.aiScreened === 'no' && s.aiScreened) return false;
      if (filters.source !== 'all' && s.applicationSource !== filters.source) return false;
      if (filters.aiScreened === 'yes') {
        const score = Number(s.screeningSummary?.finalScore ?? -1);
        if (score >= 0 && (score < filters.scoreMin || score > filters.scoreMax)) return false;
      }
      return true;
    });
  }, [allSubmissions, searchTerm, filters]);

  const columns = useMemo(() => {
    const groups = {} as Record<PipelineStage, KanbanSubmission[]>;
    for (const stage of PIPELINE_STAGES) groups[stage] = [];
    for (const s of filtered) {
      const stage = (s.pipelineStatus || 'Applied') as PipelineStage;
      if (groups[stage]) groups[stage].push(s);
    }
    for (const stage of PIPELINE_STAGES) {
      groups[stage].sort((a, b) => {
        const sa = a.aiScreened ? Number(a.screeningSummary?.finalScore ?? 0) : -1;
        const sb = b.aiScreened ? Number(b.screeningSummary?.finalScore ?? 0) : -1;
        if (sa !== sb) return sb - sa;
        return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
      });
    }
    return groups;
  }, [filtered]);

  const moveCard = useCallback(async (submissionId: string, toStage: PipelineStage) => {
    // Capture original stage from latest state to avoid stale-closure races.
    // A found-flag prevents the API call from firing when the submission is absent.
    let fromStage: PipelineStage = 'Applied';
    let found = false;
    setAllSubmissions((prev) => {
      const original = prev.find((s) => s.id === submissionId);
      if (!original) return prev;
      found = true;
      fromStage = (original.pipelineStatus || 'Applied') as PipelineStage;
      if (fromStage === toStage) return prev;
      return prev.map((s) =>
        s.id === submissionId ? { ...s, pipelineStatus: toStage } : s
      );
    });
    // React batches setState; found is set synchronously inside the updater.
    // In concurrent mode the updater may re-run, but found will always end up true
    // if the submission exists. Guard here prevents orphaned API calls.
    if (!found) return;
    setPendingIds((prev) => new Set(prev).add(submissionId));

    try {
      await updateSubmissionStatus(submissionId, toStage);
    } catch (err: unknown) {
      setAllSubmissions((prev) =>
        prev.map((s) => s.id === submissionId ? { ...s, pipelineStatus: fromStage } : s)
      );
      throw err;
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev);
        next.delete(submissionId);
        return next;
      });
    }
  }, []); // No deps — all reads are via functional setState

  return {
    columns,
    isLoading,
    error,
    moveCard,
    refetch: fetchData,
    searchTerm,
    setSearchTerm,
    filters,
    setFilters,
    pendingIds,
  };
}
