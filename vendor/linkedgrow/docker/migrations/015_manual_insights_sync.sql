CREATE TABLE IF NOT EXISTS linkedin_sync_requests (
  linkedin_account_id TEXT PRIMARY KEY,
  id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  requested_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  cursor TEXT NOT NULL DEFAULT '',
  checked INTEGER NOT NULL DEFAULT 0,
  refreshed INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0,
  unreadable INTEGER NOT NULL DEFAULT 0,
  message TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_linkedin_sync_pending ON linkedin_sync_requests(status, requested_at);
