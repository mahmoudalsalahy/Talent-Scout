-- v16_feedback_tokens.sql
-- Adds the feedback_tokens table for candidate feedback links.

CREATE TABLE IF NOT EXISTS feedback_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES screening_run_items(id) ON DELETE CASCADE,
  job_title VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE INDEX IF NOT EXISTS idx_feedback_tokens_token ON feedback_tokens(token);
CREATE INDEX IF NOT EXISTS idx_feedback_tokens_item ON feedback_tokens(item_id);
