-- v19: add hr_decision and hr_feedback to applicant_submissions
-- Allows recruiters to record accept/reject/review decisions after AI screening.

ALTER TABLE applicant_submissions
  ADD COLUMN IF NOT EXISTS hr_decision VARCHAR(20)
    CHECK (hr_decision IS NULL OR hr_decision IN ('accept', 'reject', 'review')),
  ADD COLUMN IF NOT EXISTS hr_feedback TEXT;
