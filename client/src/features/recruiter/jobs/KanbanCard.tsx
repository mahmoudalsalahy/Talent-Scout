import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useTranslation } from 'react-i18next';
import type { KanbanSubmission } from './hooks/useKanbanBoard';
import type { PipelineStage } from '../../../services/pipeline.service';
import { PIPELINE_STAGE_COLORS } from '../../../services/pipeline.service';

interface KanbanCardProps {
  submission: KanbanSubmission;
  stage: PipelineStage;
  isPending: boolean;
  isDragging: boolean;
  onMoveNext: () => void;
  onReject: () => void;
  onViewAnalysis: () => void;
  validNextStages: PipelineStage[];
  onMoveTo: (stage: PipelineStage) => void;
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

function formatShortDate(dateStr: string, locale: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

function formatLongDate(dateStr: string, locale: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString(locale, { month: 'short', day: 'numeric' }) +
      ', ' +
      d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit', hour12: true });
  } catch {
    return '';
  }
}

function getScoreClass(score: number): string {
  if (score >= 70) return 'kb-score--green';
  if (score >= 40) return 'kb-score--amber';
  return 'kb-score--red';
}

function getInitials(firstName?: string, lastName?: string, email?: string): string {
  if (firstName && lastName) {
    return (firstName[0] + lastName[0]).toUpperCase();
  }
  if (firstName) return firstName[0].toUpperCase();
  if (email) return email[0].toUpperCase();
  return '?';
}

export default function KanbanCard({
  submission,
  stage,
  isPending,
  isDragging,
  onMoveNext,
  onReject,
  onViewAnalysis,
  validNextStages,
  onMoveTo,
}: KanbanCardProps) {
  const { t, i18n } = useTranslation();
  const isRejected = stage === 'Rejected';

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging: sortableDragging,
  } = useSortable({
    id: submission.id,
    disabled: isRejected,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const stageColor = PIPELINE_STAGE_COLORS[stage];
  const avatarBg = stageColor + '2e'; // ~18% opacity hex
  const initials = getInitials(submission.firstName, submission.lastName, submission.email);
  const fullName = submission.firstName || submission.lastName
    ? `${submission.firstName || ''} ${submission.lastName || ''}`.trim()
    : submission.email || '';

  const rawScore = submission.aiScreened
    ? Number(submission.screeningSummary?.finalScore ?? -1)
    : -1;
  const score = rawScore >= 0 ? Math.round(rawScore) : rawScore;

  // Always derive display label from applicationSource through i18n so AR locale is respected.
  // submission.sourceLabel is a raw server string and is intentionally ignored.
  const sourceLabel =
    submission.applicationSource === 'guest' ? t('pipeline.filter.sourceGuest')
    : submission.applicationSource === 'applicant_user' ? t('pipeline.filter.sourcePortal')
    : submission.applicationSource === 'recruiter_upload' ? t('pipeline.filter.sourceUpload')
    : '';

  const cardClasses = [
    'kb-card',
    (isDragging || sortableDragging) ? 'kb-card--dragging' : '',
    isPending ? 'kb-card--pending' : '',
  ].filter(Boolean).join(' ');

  const nextForwardStage = validNextStages.find(s => s !== 'Rejected' && s !== 'Waitlist') || null;
  const hasNextStage = validNextStages.length > 0 && !isRejected;

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={cardClasses}
      {...attributes}
      {...listeners}
    >
      <div className="kb-card-top">
        <span
          className="kb-card-avatar"
          style={{ background: avatarBg, color: stageColor }}
          aria-hidden="true"
        >
          {initials}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="kb-card-name">{fullName}</p>
          {sourceLabel && (
            <div className="kb-card-meta">
              <span className="kb-pill">{sourceLabel}</span>
            </div>
          )}
        </div>
        {submission.aiScreened && score >= 0 && (
          <span className={`kb-pill ${getScoreClass(score)}`}>
            {t('pipeline.card.score', { score })}
          </span>
        )}
      </div>

      {(submission.assessment?.status || submission.interview?.scheduledAt) && (
        <div className="kb-card-meta">
          {submission.assessment?.status && (
            <span className="kb-pill">{submission.assessment.status}</span>
          )}
          {submission.interview?.scheduledAt && (
            <span className="kb-pill">
              {formatLongDate(submission.interview.scheduledAt, i18n.language)}
            </span>
          )}
        </div>
      )}

      {submission.createdAt && (
        <p className="kb-card-date">
          {t('pipeline.card.appliedOn', { date: formatShortDate(submission.createdAt, i18n.language) })}
        </p>
      )}

      <div className="kb-card-actions">
        <button
          type="button"
          className="kb-card-action-btn"
          onClick={(e) => { e.stopPropagation(); onViewAnalysis(); }}
          title={t('pipeline.card.viewAnalysis')}
          aria-label={t('pipeline.card.viewAnalysis')}
        >
          <EyeIcon />
        </button>
        {!isRejected && (
          <button
            type="button"
            className="kb-card-action-btn kb-card-action-btn--danger"
            onClick={(e) => { e.stopPropagation(); onReject(); }}
            title={t('pipeline.card.quickReject')}
            aria-label={t('pipeline.card.quickReject')}
          >
            <XIcon />
          </button>
        )}
        {hasNextStage && nextForwardStage && (
          <button
            type="button"
            className="kb-card-action-btn"
            onClick={(e) => { e.stopPropagation(); onMoveNext(); }}
            title={t('pipeline.card.moveNext')}
            aria-label={t('pipeline.card.moveNext')}
          >
            <ArrowRightIcon />
          </button>
        )}
      </div>

      {validNextStages.length > 0 && (
        <select
          className="kb-card-touch-move"
          value=""
          onChange={(e) => {
            const val = e.target.value as PipelineStage;
            if (val) onMoveTo(val);
          }}
          aria-label={t('pipeline.card.moveNext')}
          onClick={(e) => e.stopPropagation()}
        >
          <option value="">{t('pipeline.card.moveNext')}</option>
          {validNextStages.map((s) => (
            <option key={s} value={s}>
              {t(`pipeline.stages.${s}`)}
            </option>
          ))}
        </select>
      )}
    </article>
  );
}
