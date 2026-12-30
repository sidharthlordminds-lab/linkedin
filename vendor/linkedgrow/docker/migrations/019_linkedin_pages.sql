CREATE TABLE linkedin_pages (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  linkedin_account_id TEXT NOT NULL,
  page_url TEXT NOT NULL,
  organization_id TEXT,
  name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'queued',
  error TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(workspace_id,linkedin_account_id,page_url)
);
CREATE INDEX idx_linkedin_pages_queue ON linkedin_pages(status,updated_at);
ALTER TABLE posts ADD COLUMN linkedin_page_id TEXT;
ALTER TABLE posts ADD COLUMN linkedin_page_name TEXT;
