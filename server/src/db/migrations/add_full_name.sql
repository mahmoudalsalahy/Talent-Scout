-- Migration: Add full_name column to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(255);
CREATE INDEX IF NOT EXISTS idx_users_full_name ON users(full_name);
