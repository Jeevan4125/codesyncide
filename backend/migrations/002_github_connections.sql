CREATE TABLE IF NOT EXISTS github_connections (
  id BIGSERIAL PRIMARY KEY,
  c2x_user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  github_user_id BIGINT NOT NULL,
  github_username VARCHAR(255) NOT NULL,
  github_avatar_url TEXT,
  oauth_client_id VARCHAR(255) NOT NULL,
  access_token_encrypted TEXT NOT NULL,
  refresh_token_encrypted TEXT,
  token_expires_at TIMESTAMPTZ,
  token_scope TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (github_user_id)
);

CREATE INDEX IF NOT EXISTS idx_github_connections_user_id
  ON github_connections (c2x_user_id);