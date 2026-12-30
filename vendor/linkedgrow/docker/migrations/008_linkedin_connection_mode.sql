ALTER TABLE linkedin_accounts ADD COLUMN connection_mode TEXT NOT NULL DEFAULT 'dedicated'
  CHECK (connection_mode IN ('dedicated', 'direct'));
