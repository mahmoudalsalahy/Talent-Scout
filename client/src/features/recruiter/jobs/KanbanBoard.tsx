import { useCallback, useEffect, useId, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  pointerWithin,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  PIPELINE_STAGES,
  PIPELINE_STAGE_COLORS,
  type PipelineStage,
} from '../../../services/pipeline.service';
import { apiFetch } from '../../../services/api';
import { useKanbanBoard, VALID_TRANSITIONS, type KanbanFilters } from './hooks/useKanbanBoard';
import KanbanColumn from './KanbanColumn';
import KanbanCard from './KanbanCard';

interface KanbanBoardProps {
  jobId: string | undefined;
}

// ── Minimal inline toast hook ──────────────────────────────────────────────
type ToastItem = { id: string; message: string };

function useToast() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const addToast = useCallback((message: string) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev, { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  return { toasts, addToast };
}

// ── Filter panel ───────────────────────────────────────────────────────────
function FilterPanel({
  filters,
  onChange,
}: {
  filters: KanbanFilters;
  onChange: (f: KanbanFilters) => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="kb-board-filter-panel">
      <div className="kb-filter-group">
        <span className="kb-filter-label">{t('pipeline.filter.aiScreened')}</span>
        <div style={{ display: 'flex', gap: 6 }}>
          {(['any', 'yes', 'no'] as const).map((v) => (
            <button
              key={v}
              type="button"
              className={`kb-board-filter-btn${filters.aiScreened === v ? ' kb-board-filter-btn--active' : ''}`}
              onClick={() => onChange({ ...filters, aiScreened: v })}
            >
              {v === 'any' ? t('pipeline.filter.aiAny') : v === 'yes' ? t('pipeline.filter.aiYes') : t('pipeline.filter.aiNo')}
            </button>
          ))}
        </div>
      </div>

      <div className="kb-filter-group">
        <span className="kb-filter-label">{t('pipeline.filter.source')}</span>
        <select
          style={{ height: 30, fontSize: '0.78rem', borderRadius: 6, padding: '0 8px', background: 'var(--ts-surface-soft)', border: '1px solid var(--ts-border-soft)', color: 'var(--ts-text-main)' }}
          value={filters.source}
          onChange={(e) => onChange({ ...filters, source: e.target.value as KanbanFilters['source'] })}
        >
          <option value="all">{t('pipeline.filter.sourceAll')}</option>
          <option value="guest">{t('pipeline.filter.sourceGuest')}</option>
          <option value="applicant_user">{t('pipeline.filter.sourcePortal')}</option>
          <option value="recruiter_upload">{t('pipeline.filter.sourceUpload')}</option>
        </select>
      </div>

      {filters.aiScreened === 'yes' && (
        <div className="kb-filter-group">
          <span className="kb-filter-label">{t('pipeline.filter.scoreRange')}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="number"
              min={0}
              max={100}
              value={filters.scoreMin}
              onChange={(e) => onChange({ ...filters, scoreMin: Number(e.target.value) })}
              style={{ width: 54, height: 30, fontSize: '0.78rem', borderRadius: 6, padding: '0 6px', background: 'var(--ts-surface-soft)', border: '1px solid var(--ts-border-soft)', color: 'var(--ts-text-main)' }}
            />
            <span style={{ color: 'var(--ts-text-muted)', fontSize: '0.78rem' }}>—</span>
            <input
              type="number"
              min={0}
              max={100}
              value={filters.scoreMax}
              onChange={(e) => onChange({ ...filters, scoreMax: Number(e.target.value) })}
              style={{ width: 54, height: 30, fontSize: '0.78rem', borderRadius: 6, padding: '0 6px', background: 'var(--ts-surface-soft)', border: '1px solid var(--ts-border-soft)', color: 'var(--ts-text-main)' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ── Skeleton board ─────────────────────────────────────────────────────────
function BoardSkeleton() {
  return (
    <div className="kb-board-columns" aria-hidden="true">
      {PIPELINE_STAGES.map((stage) => (
        <div
          key={stage}
          className="kb-column"
          style={{ '--kb-stage-color': PIPELINE_STAGE_COLORS[stage] } as React.CSSProperties}
        >
          <div className="kb-column-head">
            <div style={{ width: 80, height: 12, borderRadius: 4, background: 'var(--ts-surface-strong)' }} />
          </div>
          <div className="kb-column-body">
            {[0, 1, 2].map((i) => (
              <div key={i} className="kb-skeleton-card" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Assessment not configured dialog ──────────────────────────────────────
function AssessmentNotConfiguredDialog({ jobId, onClose }: { jobId: string | undefined; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <div className="kb-confirm-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="kb-confirm-dialog" onClick={(e) => e.stopPropagation()}>
        <h3>{t('pipeline.assessment.notConfiguredTitle')}</h3>
        <p>{t('pipeline.assessment.notConfiguredBody')}</p>
        <div className="kb-confirm-actions">
          <button type="button" className="kb-confirm-btn kb-confirm-btn--cancel" onClick={onClose}>
            {t('pipeline.card.cancel')}
          </button>
          <button
            type="button"
            className="kb-confirm-btn"
            style={{ background: 'var(--ts-accent)', borderColor: 'var(--ts-accent)', color: '#fff' }}
            onClick={() => { if (jobId) { onClose(); navigate(`/hr/jobs/${jobId}/edit`); } }}
            disabled={!jobId}
          >
            {t('pipeline.assessment.goSetup')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Schedule interview dialog ──────────────────────────────────────────────
interface ScheduleInterviewDialogProps {
  submissionId: string;
  onConfirm: (submissionId: string, scheduledAt: string, durationMinutes: number, format: string, meetingLink: string) => Promise<void>;
  onCancel: () => void;
}

function ScheduleInterviewDialog({ submissionId, onConfirm, onCancel }: ScheduleInterviewDialogProps) {
  const { t } = useTranslation();
  const [date, setDate] = useState('');
  const [time, setTime] = useState('09:00');
  const [duration, setDuration] = useState(60);
  const [format, setFormat] = useState('video_call');
  const [meetingLink, setMeetingLink] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setDate(tomorrow.toISOString().split('T')[0]);
  }, []);

  const handleSubmit = async () => {
    if (!date || !time) {
      setError(t('pipeline.interview.dateTimeRequired'));
      return;
    }
    const scheduledAt = new Date(`${date}T${time}:00Z`).toISOString();
    if (isNaN(new Date(scheduledAt).getTime())) {
      setError(t('pipeline.interview.invalidDateTime'));
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onConfirm(submissionId, scheduledAt, duration, format, meetingLink);
    } catch {
      setError(t('pipeline.interview.scheduleFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="kb-confirm-overlay" role="dialog" aria-modal="true" aria-labelledby="kb-interview-title" onClick={onCancel}>
      <div className="kb-confirm-dialog" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <h3 id="kb-interview-title" style={{ marginBottom: 16 }}>{t('pipeline.interview.scheduleTitle')}</h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Date */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--ts-text-muted)', marginBottom: 4 }}>
              {t('pipeline.interview.date')}
            </label>
            <input
              type="date"
              value={date}
              min={new Date().toISOString().split('T')[0]}
              onChange={(e) => setDate(e.target.value)}
              style={{ width: '100%', height: 34, borderRadius: 8, border: '1px solid var(--ts-border-soft)', background: 'var(--ts-surface-soft)', color: 'var(--ts-text-main)', padding: '0 10px', fontSize: '0.82rem', boxSizing: 'border-box' }}
            />
          </div>

          {/* Time */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--ts-text-muted)', marginBottom: 4 }}>
              {t('pipeline.interview.time')}
            </label>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              style={{ width: '100%', height: 34, borderRadius: 8, border: '1px solid var(--ts-border-soft)', background: 'var(--ts-surface-soft)', color: 'var(--ts-text-main)', padding: '0 10px', fontSize: '0.82rem', boxSizing: 'border-box' }}
            />
          </div>

          {/* Duration */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--ts-text-muted)', marginBottom: 4 }}>
              {t('pipeline.interview.duration')}
            </label>
            <select
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              style={{ width: '100%', height: 34, borderRadius: 8, border: '1px solid var(--ts-border-soft)', background: 'var(--ts-surface-soft)', color: 'var(--ts-text-main)', padding: '0 10px', fontSize: '0.82rem' }}
            >
              <option value={30}>{t('pipeline.interview.duration30')}</option>
              <option value={45}>{t('pipeline.interview.duration45')}</option>
              <option value={60}>{t('pipeline.interview.duration60')}</option>
              <option value={90}>{t('pipeline.interview.duration90')}</option>
            </select>
          </div>

          {/* Format */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--ts-text-muted)', marginBottom: 4 }}>
              {t('pipeline.interview.format')}
            </label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              style={{ width: '100%', height: 34, borderRadius: 8, border: '1px solid var(--ts-border-soft)', background: 'var(--ts-surface-soft)', color: 'var(--ts-text-main)', padding: '0 10px', fontSize: '0.82rem' }}
            >
              <option value="video_call">{t('pipeline.interview.formatVideo')}</option>
              <option value="in_person">{t('pipeline.interview.formatInPerson')}</option>
              <option value="phone_call">{t('pipeline.interview.formatPhone')}</option>
            </select>
          </div>

          {/* Meeting link (optional, video only) */}
          {format === 'video_call' && (
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--ts-text-muted)', marginBottom: 4 }}>
                {t('pipeline.interview.meetingLink')}{' '}
                <span style={{ fontSize: '0.72rem' }}>({t('pipeline.interview.optional')})</span>
              </label>
              <input
                type="url"
                value={meetingLink}
                onChange={(e) => setMeetingLink(e.target.value)}
                placeholder="https://meet.google.com/..."
                style={{ width: '100%', height: 34, borderRadius: 8, border: '1px solid var(--ts-border-soft)', background: 'var(--ts-surface-soft)', color: 'var(--ts-text-main)', padding: '0 10px', fontSize: '0.82rem', boxSizing: 'border-box' }}
              />
            </div>
          )}

          {/* Error */}
          {error && (
            <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--ts-danger)' }}>{error}</p>
          )}
        </div>

        <div className="kb-confirm-actions" style={{ marginTop: 20 }}>
          <button type="button" className="kb-confirm-btn kb-confirm-btn--cancel" onClick={onCancel} disabled={submitting}>
            {t('pipeline.card.cancel')}
          </button>
          <button
            type="button"
            className="kb-confirm-btn"
            style={{ background: 'var(--ts-accent)', borderColor: 'var(--ts-accent)', color: '#fff', opacity: submitting ? 0.7 : 1 }}
            onClick={handleSubmit}
            disabled={submitting}
          >
            {submitting ? t('pipeline.interview.scheduling') : t('pipeline.interview.scheduleConfirm')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Confirm reject dialog ──────────────────────────────────────────────────
interface ConfirmRejectDialogProps {
  onConfirm: () => void;
  onCancel: () => void;
}

function ConfirmRejectDialog({ onConfirm, onCancel }: ConfirmRejectDialogProps) {
  const { t } = useTranslation();
  return (
    <div
      className="kb-confirm-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kb-confirm-title"
      onClick={onCancel}
    >
      <div className="kb-confirm-dialog" onClick={(e) => e.stopPropagation()}>
        <h3 id="kb-confirm-title">{t('pipeline.card.confirmReject')}</h3>
        <p>{t('pipeline.card.confirmRejectBody')}</p>
        <div className="kb-confirm-actions">
          <button
            type="button"
            className="kb-confirm-btn kb-confirm-btn--cancel"
            onClick={onCancel}
          >
            {t('pipeline.card.cancel')}
          </button>
          <button
            type="button"
            className="kb-confirm-btn kb-confirm-btn--danger"
            onClick={onConfirm}
          >
            {t('pipeline.card.confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main board component ───────────────────────────────────────────────────

type JobConfig = {
  automatedAssessment: boolean;
  automatedInterview: boolean;
  assessmentTask: { type: string; brief: string } | null;
  quizAssessment: { questions: unknown[] } | null;
  interviewQuestions: unknown[] | null;
};

export default function KanbanBoard({ jobId }: KanbanBoardProps) {
  const { t } = useTranslation();
  const dndId = useId();
  const { toasts, addToast } = useToast();

  const {
    columns,
    isLoading,
    error,
    moveCard,
    refetch,
    searchTerm,
    setSearchTerm,
    filters,
    setFilters,
    pendingIds,
  } = useKanbanBoard(jobId);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [confirmReject, setConfirmReject] = useState<{ open: boolean; submissionId: string | null }>({
    open: false,
    submissionId: null,
  });
  const [overId, setOverId] = useState<string | null>(null);

  // Job config for assessment/interview interception
  const [jobConfig, setJobConfig] = useState<JobConfig | null>(null);
  const [assessmentNotConfigured, setAssessmentNotConfigured] = useState<{ open: boolean; submissionId: string | null }>({ open: false, submissionId: null });
  const [interviewDialog, setInterviewDialog] = useState<{ open: boolean; submissionId: string | null }>({ open: false, submissionId: null });

  useEffect(() => {
    if (!jobId) return;
    setJobConfig(null);
    apiFetch(`/api/jobs/${jobId}`)
      .then((data: any) => {
        setJobConfig({
          automatedAssessment: Boolean(data?.automatedAssessment),
          automatedInterview: Boolean(data?.automatedInterview),
          assessmentTask: data?.assessmentTask ?? null,
          quizAssessment: data?.quizAssessment ?? null,
          interviewQuestions: Array.isArray(data?.interviewQuestions) ? data.interviewQuestions : null,
        });
      })
      .catch(() => setJobConfig(null));
  }, [jobId]);

  const isFilterActive =
    filters.aiScreened !== 'any' ||
    filters.source !== 'all' ||
    (filters.aiScreened === 'yes' && (filters.scoreMin !== 0 || filters.scoreMax !== 100));

  const clearFilters = () =>
    setFilters({ aiScreened: 'any', source: 'all', scoreMin: 0, scoreMax: 100 });

  // Find any submission across all columns
  const findSubmission = useCallback(
    (id: string) => {
      for (const stage of PIPELINE_STAGES) {
        const found = columns[stage].find((s) => s.id === id);
        if (found) return found;
      }
      return null;
    },
    [columns]
  );

  const getValidNextStages = useCallback(
    (submissionId: string): PipelineStage[] => {
      const submission = findSubmission(submissionId);
      if (!submission) return [];
      const fromStage = (submission.pipelineStatus || 'Applied') as PipelineStage;
      return VALID_TRANSITIONS[fromStage] || [];
    },
    [findSubmission]
  );

  const handleDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
  };

  const handleDragOver = ({ over }: DragOverEvent) => {
    if (!over) { setOverId(null); return; }
    const id = String(over.id);
    // If over.id is already a stage name, use it directly
    if (PIPELINE_STAGES.includes(id as PipelineStage)) {
      setOverId(id);
      return;
    }
    // over.id is a card UUID — find which stage/column it belongs to
    for (const stage of PIPELINE_STAGES) {
      if (columns[stage].some((s) => s.id === id)) {
        setOverId(stage);
        return;
      }
    }
    setOverId(null);
  };

  // Central move interceptor — handles Assessment and Interview stage-action behaviors
  const interceptMove = useCallback(async (submissionId: string, toStage: PipelineStage) => {
    const submission = findSubmission(submissionId);
    if (!submission) return;
    const fromStage = (submission.pipelineStatus || 'Applied') as PipelineStage;
    if (!VALID_TRANSITIONS[fromStage]?.includes(toStage)) {
      addToast(t('pipeline.errors.invalidTransition'));
      return;
    }

    if (toStage === 'Assessment') {
      const configured = jobConfig?.automatedAssessment &&
        (jobConfig.assessmentTask != null || (jobConfig.quizAssessment?.questions?.length ?? 0) > 0);
      if (!configured) {
        setAssessmentNotConfigured({ open: true, submissionId });
        return;
      }
      try {
        await apiFetch('/api/assessment', {
          method: 'POST',
          body: JSON.stringify({
            submissionId,
            type: jobConfig?.assessmentTask?.type || 'knowledge',
            brief: jobConfig?.assessmentTask?.brief || '',
            quizQuestions: (jobConfig?.quizAssessment as any)?.questions || undefined,
            durationMinutes: 30,
          }),
        });
        await moveCard(submissionId, 'Assessment');
      } catch {
        addToast(t('pipeline.assessment.createFailed'));
      }
      return;
    }

    if (toStage === 'Interview') {
      setInterviewDialog({ open: true, submissionId });
      return;
    }

    try {
      await moveCard(submissionId, toStage);
    } catch {
      addToast(t('pipeline.errors.moveFailed'));
    }
  }, [findSubmission, jobConfig, moveCard, addToast, t]);

  const handleInterviewConfirm = useCallback(async (
    submissionId: string,
    scheduledAt: string,
    durationMinutes: number,
    format: string,
    meetingLink: string,
  ) => {
    // Dialog stays open during the API call; ScheduleInterviewDialog manages its own submitting state.
    // Close only after both API call and moveCard succeed.
    await apiFetch('/api/interview', {
      method: 'POST',
      body: JSON.stringify({
        submissionId,
        scheduledAt,
        durationMinutes,
        format,
        meetingLink: meetingLink || undefined,
        bookedBy: 'recruiter',
      }),
    });
    await moveCard(submissionId, 'Interview');
    setInterviewDialog({ open: false, submissionId: null });
  }, [moveCard, setInterviewDialog]);

  const handleDragEnd = async ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    setOverId(null);
    if (!over) return;

    // Resolve stage: over.id can be either a stage name or a card UUID
    let toStage: PipelineStage | null = null;
    const overRawId = String(over.id);
    if (PIPELINE_STAGES.includes(overRawId as PipelineStage)) {
      toStage = overRawId as PipelineStage;
    } else {
      for (const stage of PIPELINE_STAGES) {
        if (columns[stage].some((s) => s.id === overRawId)) {
          toStage = stage;
          break;
        }
      }
    }
    if (!toStage) return;

    const submission = findSubmission(String(active.id));
    if (!submission) return;

    const fromStage = (submission.pipelineStatus || 'Applied') as PipelineStage;
    if (fromStage === toStage) return;

    await interceptMove(String(active.id), toStage);
  };

  const handleMoveNext = useCallback(
    async (submissionId: string) => {
      const nexts = getValidNextStages(submissionId);
      const next = nexts.find((s) => s !== 'Rejected' && s !== 'Waitlist') || nexts[0];
      if (!next) return;
      await interceptMove(submissionId, next);
    },
    [getValidNextStages, interceptMove]
  );

  const handleRejectRequest = useCallback((submissionId: string) => {
    setConfirmReject({ open: true, submissionId });
  }, []);

  const handleRejectConfirm = useCallback(async () => {
    const id = confirmReject.submissionId;
    setConfirmReject({ open: false, submissionId: null });
    if (!id) return;

    const submission = findSubmission(id);
    if (!submission) return;
    const fromStage = (submission.pipelineStatus || 'Applied') as PipelineStage;

    if (!VALID_TRANSITIONS[fromStage]?.includes('Rejected')) {
      addToast(t('pipeline.errors.invalidTransition'));
      return;
    }
    try {
      await moveCard(id, 'Rejected');
    } catch {
      addToast(t('pipeline.errors.moveFailed'));
    }
  }, [confirmReject.submissionId, findSubmission, moveCard, addToast, t]);

  const handleMoveTo = useCallback(
    async (submissionId: string, toStage: PipelineStage) => {
      await interceptMove(submissionId, toStage);
    },
    [interceptMove]
  );

  // Active submission for DragOverlay
  const activeSubmission = activeId ? findSubmission(activeId) : null;
  const activeStage = activeSubmission
    ? ((activeSubmission.pipelineStatus || 'Applied') as PipelineStage)
    : 'Applied';

  if (isLoading) {
    return (
      <div className="kb-board" role="status" aria-label={t('pipeline.kanbanLoading')}>
        <BoardSkeleton />
      </div>
    );
  }

  if (error) {
    return (
      <div className="kb-board" role="alert">
        <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--ts-text-muted)' }}>
          <p style={{ marginBottom: 12, color: 'var(--ts-danger)' }}>
            {t('pipeline.errors.loadFailed')}
          </p>
          <button
            type="button"
            className="kb-board-filter-btn"
            onClick={refetch}
          >
            {t('pipeline.kanbanRetry')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="kb-board">
      {/* Toolbar */}
      <div className="kb-board-toolbar">
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 10,
              width: 15,
              height: 15,
              stroke: 'var(--ts-text-muted)',
              strokeWidth: 2,
              fill: 'none',
              strokeLinecap: 'round',
              strokeLinejoin: 'round',
              pointerEvents: 'none',
            }}
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="search"
            className="kb-board-search"
            placeholder={t('pipeline.search.placeholder')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            aria-label={t('pipeline.search.placeholder')}
          />
        </div>

        <button
          type="button"
          className={`kb-board-filter-btn${showFilters || isFilterActive ? ' kb-board-filter-btn--active' : ''}`}
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: 14, height: 14, stroke: 'currentColor', strokeWidth: 2, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' }}>
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
          </svg>
          {t('pipeline.filter.filters')}
          {isFilterActive && (
            <span
              aria-label={t('pipeline.filter.activeFilters')}
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: 'var(--ts-accent)',
                display: 'inline-block',
              }}
            />
          )}
        </button>

        {isFilterActive && (
          <button
            type="button"
            className="kb-board-filter-btn"
            onClick={clearFilters}
            style={{ color: 'var(--ts-accent)' }}
          >
            {t('pipeline.filter.clearAll')}
          </button>
        )}
      </div>

      {showFilters && (
        <FilterPanel filters={filters} onChange={setFilters} />
      )}

      {/* Board columns */}
      <DndContext
        id={dndId}
        collisionDetection={pointerWithin}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div className="kb-board-columns" role="region" aria-label={t('pipeline.kanbanRegionLabel')}>
          {PIPELINE_STAGES.map((stage) => (
            <KanbanColumn
              key={stage}
              stage={stage}
              submissions={columns[stage]}
              isOver={overId === stage}
              pendingIds={pendingIds}
              activeId={activeId}
              onMoveNext={handleMoveNext}
              onReject={handleRejectRequest}
              validNextStages={getValidNextStages}
              onMoveTo={handleMoveTo}
            />
          ))}
        </div>

        <DragOverlay>
          {activeSubmission && (
            <div className="kb-overlay-card">
              <KanbanCard
                submission={activeSubmission}
                stage={activeStage}
                isPending={false}
                isDragging={true}
                onMoveNext={() => {}}
                onReject={() => {}}
                onViewAnalysis={() => {}}
                validNextStages={[]}
                onMoveTo={() => {}}
              />
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {/* Confirm reject dialog */}
      {confirmReject.open && (
        <ConfirmRejectDialog
          onConfirm={handleRejectConfirm}
          onCancel={() => setConfirmReject({ open: false, submissionId: null })}
        />
      )}

      {/* Assessment not configured dialog */}
      {assessmentNotConfigured.open && (
        <AssessmentNotConfiguredDialog
          jobId={jobId}
          onClose={() => setAssessmentNotConfigured({ open: false, submissionId: null })}
        />
      )}

      {/* Schedule interview dialog */}
      {interviewDialog.open && interviewDialog.submissionId && (
        <ScheduleInterviewDialog
          submissionId={interviewDialog.submissionId}
          onConfirm={handleInterviewConfirm}
          onCancel={() => setInterviewDialog({ open: false, submissionId: null })}
        />
      )}

      {/* Toast stack */}
      <div className="kb-toast-stack" role="status" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => (
          <div key={toast.id} className="kb-toast">
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}
