-- Migration v22: Capture gender + degree at application time.
--
-- These flow through the whole pipeline so that when a candidate reaches the
-- AI video interview, their profile is already complete — no re-entry needed.

ALTER TABLE applicant_submissions
  ADD COLUMN IF NOT EXISTS gender VARCHAR(20),
  ADD COLUMN IF NOT EXISTS degree VARCHAR(255);
