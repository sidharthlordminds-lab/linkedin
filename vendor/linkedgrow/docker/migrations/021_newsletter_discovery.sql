CREATE TABLE linkedin_newsletter_lists (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  linkedin_account_id TEXT NOT NULL,
  linkedin_page_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'queued',
  newsletters TEXT NOT NULL DEFAULT '[]',
  error TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL,
  UNIQUE(workspace_id,linkedin_account_id,linkedin_page_id)
);
