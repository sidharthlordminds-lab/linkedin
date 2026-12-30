ALTER TABLE instance_settings ADD COLUMN linkedin_discovery_ai_provider TEXT
  CHECK (linkedin_discovery_ai_provider IN ('anthropic', 'openai', 'google'));
ALTER TABLE instance_settings ADD COLUMN linkedin_discovery_ai_key_encrypted TEXT;
ALTER TABLE instance_settings ADD COLUMN linkedin_discovery_ai_model TEXT;
