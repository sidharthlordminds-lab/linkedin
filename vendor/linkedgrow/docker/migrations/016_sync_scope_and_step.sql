ALTER TABLE linkedin_sync_requests ADD COLUMN kind TEXT NOT NULL DEFAULT 'posts';
ALTER TABLE linkedin_sync_requests ADD COLUMN step TEXT NOT NULL DEFAULT '';
