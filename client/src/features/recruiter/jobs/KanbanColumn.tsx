import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { KanbanSubmission } from './hooks/useKanbanBoard';
import type { PipelineStage } from '../../../services/pipeline.service';
import { PIPELINE_STAGE_COLORS, PIPELINE_STAGE_LABELS } from '../../../services/pipeline.service';
import KanbanCard from './KanbanCard';

interface KanbanColumnProps {
  stage: PipelineStage;
  submissions: KanbanSubmission[];
  isOver: boolean;
  pendingIds: Set<string>;
  activeId: string | null;
  onMoveNext: (id: string) => void;
  onReject: (id: string) => void;
  validNextStages: (id: string) => PipelineStage[];
  onMoveTo: (id: string, stage: PipelineStage) => void;
}

// Stage icons — 16×16 stroke-only SVGs
function StageIcon({ stage }: { stage: PipelineStage }) {
  switch (stage) {
    case 'Applied':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M22 12H2" />
          <path d="M5 3H2v18h3" />
          <path d="M19 3h3v18h-3" />
          <path d="M12 8v8" />
          <path d="M9 13l3 3 3-3" />
        </svg>
      );
    case 'Screened':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.35-4.35" />
          <line x1="8" y1="11" x2="14" y2="11" />
          <line x1="11" y1="8" x2="11" y2="14" />
        </svg>
      );
    case 'Assessment':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
          <rect x="9" y="3" width="6" height="4" rx="1" />
          <line x1="9" y1="12" x2="15" y2="12" />
          <line x1="9" y1="16" x2="13" y2="16" />
        </svg>
      );
    case 'Interview':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <polygon points="23 7 16 12 23 17 23 7" />
          <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
        </svg>
      );
    case 'Offer':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <polyline points="9 12 11 14 15 10" />
        </svg>
      );
    case 'Waitlist':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      );
    case 'Rejected':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <line x1="15" y1="9" x2="9" y2="15" />
          <line x1="9" y1="9" x2="15" y2="15" />
        </svg>
      );
    default:
      return null;
  }
}

export default function KanbanColumn({
  stage,
  submissions,
  isOver,
  pendingIds,
  activeId,
  onMoveNext,
  onReject,
  validNextStages,
  onMoveTo,
}: KanbanColumnProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const stageColor = PIPELINE_STAGE_COLORS[stage];
  const stageLabel = PIPELINE_STAGE_LABELS[stage];

  const { setNodeRef } = useDroppable({ id: stage });

  const columnClasses = ['kb-column', isOver ? 'kb-column--over' : ''].filter(Boolean).join(' ');

  const itemIds = submissions.map((s) => s.id);

  return (
    <div
      ref={setNodeRef}
      className={columnClasses}
      style={{ '--kb-stage-color': stageColor } as React.CSSProperties}
    >
      <div className="kb-column-head">
        <span className="kb-column-head-icon">
          <StageIcon stage={stage} />
        </span>
        <span className="kb-column-head-label">
          {t(`pipeline.stages.${stage}`, stageLabel)}
        </span>
        <span className="kb-column-count">{submissions.length}</span>
      </div>

      <div className="kb-column-body">
        {submissions.length === 0 ? (
          <div className="kb-column-empty">
            <StageIcon stage={stage} />
            <span>
              {t('pipeline.emptyColumn', {
                stage: t(`pipeline.stages.${stage}`, stageLabel),
              })}
            </span>
          </div>
        ) : (
          <SortableContext items={itemIds} strategy={verticalListSortingStrategy}>
            {submissions.map((submission) => {
              const submissionStage = (submission.pipelineStatus || 'Applied') as PipelineStage;
              const nexts = validNextStages(submission.id);
              const isDraggingThis = activeId === submission.id;

              return (
                <KanbanCard
                  key={submission.id}
                  submission={submission}
                  stage={submissionStage}
                  isPending={pendingIds.has(submission.id)}
                  isDragging={isDraggingThis}
                  onMoveNext={() => {
                    const next = nexts.find((s) => s !== 'Rejected' && s !== 'Waitlist') || nexts[0];
                    if (next) onMoveTo(submission.id, next);
                  }}
                  onReject={() => onReject(submission.id)}
                  onViewAnalysis={() => {
                    navigate(`/hr/applicants/${submission.id}/analysis`);
                  }}
                  validNextStages={nexts}
                  onMoveTo={(s) => onMoveTo(submission.id, s)}
                />
              );
            })}
          </SortableContext>
        )}
      </div>
    </div>
  );
}
