CREATE TABLE IF NOT EXISTS c2x_publishers (
  namespace VARCHAR(64) PRIMARY KEY,
  owner_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  display_name VARCHAR(120) NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  verification_status VARCHAR(24) NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  verified_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_c2x_publishers_owner
  ON c2x_publishers(owner_user_id);

CREATE TABLE IF NOT EXISTS c2x_signing_keys (
  key_id UUID PRIMARY KEY,
  namespace VARCHAR(64) NOT NULL REFERENCES c2x_publishers(namespace) ON DELETE CASCADE,
  public_key_pem TEXT NOT NULL,
  encrypted_private_key BYTEA NOT NULL,
  encryption_iv BYTEA NOT NULL,
  encryption_tag BYTEA NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'rotated', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_c2x_signing_key_active
  ON c2x_signing_keys(namespace) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS c2x_extensions (
  namespace VARCHAR(64) NOT NULL REFERENCES c2x_publishers(namespace) ON DELETE RESTRICT,
  name VARCHAR(64) NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  categories TEXT[] NOT NULL DEFAULT '{}',
  tags TEXT[] NOT NULL DEFAULT '{}',
  repository_url TEXT,
  documentation_url TEXT,
  support_url TEXT,
  icon_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (namespace, name)
);

CREATE TABLE IF NOT EXISTS c2x_extension_versions (
  namespace VARCHAR(64) NOT NULL,
  name VARCHAR(64) NOT NULL,
  version VARCHAR(64) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  c2x_api_version VARCHAR(64) NOT NULL,
  engines JSONB NOT NULL DEFAULT '{}'::jsonb,
  dependencies TEXT[] NOT NULL DEFAULT '{}',
  permissions TEXT[] NOT NULL DEFAULT '{}',
  sha256 CHAR(64) NOT NULL,
  package_size BIGINT NOT NULL CHECK (package_size > 0),
  storage_key TEXT NOT NULL UNIQUE,
  signing_key_id UUID NOT NULL REFERENCES c2x_signing_keys(key_id) ON DELETE RESTRICT,
  signature BYTEA NOT NULL,
  download_count BIGINT NOT NULL DEFAULT 0,
  published_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (namespace, name, version),
  FOREIGN KEY (namespace, name)
    REFERENCES c2x_extensions(namespace, name) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_c2x_extension_versions_recent
  ON c2x_extension_versions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_c2x_extension_versions_downloads
  ON c2x_extension_versions(download_count DESC);

CREATE TABLE IF NOT EXISTS c2x_registry_audit (
  id BIGSERIAL PRIMARY KEY,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  namespace VARCHAR(64),
  action VARCHAR(64) NOT NULL,
  target TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_c2x_registry_audit_namespace_date
  ON c2x_registry_audit(namespace, created_at DESC);
