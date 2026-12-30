-- Complete the self-hosted SQLite schema for the bundled workspace revision.
ALTER TABLE posts ADD COLUMN failure_notified_at INTEGER;
ALTER TABLE linkedin_accounts ADD COLUMN challenge_notified_at INTEGER;
ALTER TABLE agents ADD COLUMN comment_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE agents ADD COLUMN comment_facts TEXT;

CREATE TABLE IF NOT EXISTS comment_drafts (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  linkedin_account_id TEXT NOT NULL,
  activity_id TEXT NOT NULL,
  post_url TEXT NOT NULL,
  post_author TEXT,
  post_author_url TEXT,
  post_excerpt TEXT,
  comment TEXT NOT NULL,
  original_comment TEXT,
  verify_ok INTEGER,
  verify_note TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  minutes_old_at_draft INTEGER,
  created_at INTEGER NOT NULL,
  decided_at INTEGER,
  posted_at INTEGER,
  we_liked INTEGER,
  comment_likes INTEGER,
  comment_replies INTEGER,
  insights_read_at INTEGER,
  error TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_comment_drafts_account_activity ON comment_drafts(linkedin_account_id, activity_id);
CREATE INDEX IF NOT EXISTS idx_comment_drafts_account_status ON comment_drafts(linkedin_account_id, status, created_at);

CREATE TABLE IF NOT EXISTS account_insights (
  linkedin_account_id TEXT NOT NULL,
  day INTEGER NOT NULL,
  impressions_7d INTEGER,
  members_reached INTEGER,
  in_network_percent INTEGER,
  reactions INTEGER,
  comments INTEGER,
  reposts INTEGER,
  saves INTEGER,
  followers INTEGER,
  profile_viewers INTEGER,
  search_appearances INTEGER,
  demographics TEXT,
  overview_tiles TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (linkedin_account_id, day)
);

CREATE TABLE IF NOT EXISTS demo_bookings (
  id TEXT PRIMARY KEY,
  slot_start INTEGER NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 15,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  website TEXT,
  note TEXT,
  visitor_timezone TEXT,
  status TEXT NOT NULL DEFAULT 'booked',
  google_event_id TEXT,
  meet_url TEXT,
  cancel_token TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_demo_bookings_booked_slot ON demo_bookings(slot_start) WHERE status = 'booked';

CREATE TABLE IF NOT EXISTS google_ads_snapshots (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
