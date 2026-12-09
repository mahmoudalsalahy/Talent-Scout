-- Migration: Add google_id column to users table for Google OAuth support
-- Run this SQL in your PostgreSQL database

ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id VARCHAR(255) UNIQUE;

-- Create index for faster Google ID lookups
CREATE INDEX IF NOT EXISTS idx_users_google_id ON users(google_id);
