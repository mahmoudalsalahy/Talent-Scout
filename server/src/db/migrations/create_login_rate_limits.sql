-- Persistent login rate limits (per IP + email)
CREATE TABLE IF NOT EXISTS login_rate_limits (
  identifier text PRIMARY KEY,
  ip text NOT NULL,
  email text,
  attempts integer NOT NULL DEFAULT 0,
  window_start timestamptz NOT NULL DEFAULT NOW(),
  blocked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_login_rate_limits_blocked_until
  ON login_rate_limits (blocked_until);
