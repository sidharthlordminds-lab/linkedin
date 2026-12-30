CREATE TABLE IF NOT EXISTS linkedin_feed_requests (
  linkedin_account_id TEXT PRIMARY KEY,
  id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  subject TEXT NOT NULL DEFAULT '',
  days INTEGER NOT NULL DEFAULT 30,
  step TEXT NOT NULL DEFAULT 'Waiting for the LinkedIn session',
  scanned INTEGER NOT NULL DEFAULT 0,
  result_json TEXT,
  error TEXT NOT NULL DEFAULT '',
  requested_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_linkedin_feed_pending ON linkedin_feed_requests(status,requested_at);
