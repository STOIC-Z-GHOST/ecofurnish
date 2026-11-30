-- Batch G: private demo-mode copies of the site for guests (and admins).
-- Run this in the Neon SQL editor BEFORE deploying the matching code.
-- Safe to run more than once. Until it runs, demo mode simply can't start.

CREATE TABLE IF NOT EXISTS demo_sandboxes (
  id text PRIMARY KEY,
  state text NOT NULL,
  expires_at timestamp NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
