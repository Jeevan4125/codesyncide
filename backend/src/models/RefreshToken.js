// backend/src/models/RefreshToken.js
import { getOne, insert, update, deleteQuery } from "../config/database.js";

export const RefreshTokenModel = {
  async create(userId, token, expiresAt) {
    const result = await insert(
      `INSERT INTO refresh_tokens (user_id, token, expires_at, created_at, updated_at)
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       RETURNING id, user_id, token, expires_at, revoked, created_at`,
      [userId, token, expiresAt],
    );
    return result;
  },

  async findByToken(token) {
    return await getOne(
      `SELECT * FROM refresh_tokens WHERE token = $1 AND revoked = FALSE`,
      [token],
    );
  },

  async findByUserId(userId) {
    return await getOne(
      `SELECT * FROM refresh_tokens WHERE user_id = $1 AND revoked = FALSE AND expires_at > CURRENT_TIMESTAMP`,
      [userId],
    );
  },

  async revoke(token) {
    const result = await update(
      `UPDATE refresh_tokens 
       SET revoked = TRUE, updated_at = CURRENT_TIMESTAMP
       WHERE token = $1
       RETURNING id, user_id, token, expires_at, revoked, created_at`,
      [token],
    );
    return result;
  },

  async revokeAllForUser(userId) {
    await update(
      `UPDATE refresh_tokens 
       SET revoked = TRUE, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND revoked = FALSE`,
      [userId],
    );
    return { success: true };
  },

  async deleteExpired() {
    await deleteQuery(
      `DELETE FROM refresh_tokens WHERE expires_at < CURRENT_TIMESTAMP OR revoked = TRUE`,
    );
    return { success: true };
  },

  async isTokenValid(token) {
    const result = await getOne(
      `SELECT EXISTS(
        SELECT 1 FROM refresh_tokens 
        WHERE token = $1 AND revoked = FALSE AND expires_at > CURRENT_TIMESTAMP
      ) as valid`,
      [token],
    );
    return result?.valid || false;
  },
};

export default RefreshTokenModel;
