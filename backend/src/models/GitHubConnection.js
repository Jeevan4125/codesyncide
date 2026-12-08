import { deleteQuery, getOne, insert, query, update } from "../config/database.js";

export const GitHubConnectionModel = {
  async ensureSchema() {
    await query(`
      CREATE TABLE IF NOT EXISTS github_connections (
        id BIGSERIAL PRIMARY KEY,
        c2x_user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        github_user_id BIGINT NOT NULL UNIQUE,
        github_username VARCHAR(255) NOT NULL,
        github_avatar_url TEXT,
        oauth_client_id VARCHAR(255) NOT NULL,
        access_token_encrypted TEXT NOT NULL,
        refresh_token_encrypted TEXT,
        token_expires_at TIMESTAMPTZ,
        token_scope TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      ALTER TABLE github_connections
        ADD COLUMN IF NOT EXISTS oauth_client_id VARCHAR(255);
      CREATE INDEX IF NOT EXISTS idx_github_connections_user_id
        ON github_connections (c2x_user_id);
    `);
  },

  async findByC2xUserId(c2xUserId) {
    return getOne(
      `SELECT id, c2x_user_id, github_user_id, github_username, github_avatar_url,
              oauth_client_id, access_token_encrypted, refresh_token_encrypted, token_expires_at,
              token_scope, created_at, updated_at
       FROM github_connections WHERE c2x_user_id = $1`,
      [c2xUserId],
    );
  },

  async save(connection) {
    const {
      c2xUserId,
      githubUserId,
      githubUsername,
      githubAvatarUrl,
      oauthClientId,
      encryptedAccessToken,
      encryptedRefreshToken,
      tokenExpiresAt,
      tokenScope,
    } = connection;
    return insert(
      `INSERT INTO github_connections
         (c2x_user_id, github_user_id, github_username, github_avatar_url, oauth_client_id,
          access_token_encrypted, refresh_token_encrypted, token_expires_at, token_scope)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (c2x_user_id) DO UPDATE SET
         github_user_id = EXCLUDED.github_user_id,
         github_username = EXCLUDED.github_username,
         github_avatar_url = EXCLUDED.github_avatar_url,
         oauth_client_id = EXCLUDED.oauth_client_id,
         access_token_encrypted = EXCLUDED.access_token_encrypted,
         refresh_token_encrypted = EXCLUDED.refresh_token_encrypted,
         token_expires_at = EXCLUDED.token_expires_at,
         token_scope = EXCLUDED.token_scope,
         updated_at = CURRENT_TIMESTAMP
       RETURNING id, c2x_user_id, github_user_id, github_username, github_avatar_url,
                 oauth_client_id, access_token_encrypted, refresh_token_encrypted, token_expires_at,
                 token_scope, created_at, updated_at`,
      [c2xUserId, githubUserId, githubUsername, githubAvatarUrl, oauthClientId, encryptedAccessToken,
        encryptedRefreshToken, tokenExpiresAt, tokenScope],
    );
  },

  async updateTokens(c2xUserId, { encryptedAccessToken, encryptedRefreshToken, tokenExpiresAt, tokenScope }) {
    return update(
      `UPDATE github_connections SET
         access_token_encrypted = $2,
         refresh_token_encrypted = COALESCE($3, refresh_token_encrypted),
         token_expires_at = $4,
         token_scope = $5,
         updated_at = CURRENT_TIMESTAMP
       WHERE c2x_user_id = $1
       RETURNING id, c2x_user_id, github_user_id, github_username, github_avatar_url,
                 access_token_encrypted, refresh_token_encrypted, token_expires_at,
                 token_scope, created_at, updated_at`,
      [c2xUserId, encryptedAccessToken, encryptedRefreshToken, tokenExpiresAt, tokenScope],
    );
  },

  async disconnect(c2xUserId) {
    await deleteQuery("DELETE FROM github_connections WHERE c2x_user_id = $1", [c2xUserId]);
  },
};