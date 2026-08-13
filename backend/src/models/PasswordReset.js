// backend/src/models/PasswordReset.js
import { getOne, insert, update, deleteQuery } from "../config/database.js";

export const PasswordResetModel = {
  async create(userId, email, token, expiresAt) {
    const result = await insert(
      `INSERT INTO password_resets (user_id, email, token, expires_at, created_at)
       VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
       RETURNING id, user_id, email, token, expires_at, used_at, created_at`,
      [userId, email, token, expiresAt],
    );
    return result;
  },

  async findByToken(token) {
    return await getOne(
      `SELECT * FROM password_resets 
       WHERE token = $1 AND used_at IS NULL AND expires_at > CURRENT_TIMESTAMP`,
      [token],
    );
  },

  async markUsed(token) {
    const result = await update(
      `UPDATE password_resets 
       SET used_at = CURRENT_TIMESTAMP
       WHERE token = $1 AND used_at IS NULL
       RETURNING id, user_id, email, token, expires_at, used_at, created_at`,
      [token],
    );
    return result;
  },

  async deleteExpired() {
    await deleteQuery(
      `DELETE FROM password_resets WHERE expires_at < CURRENT_TIMESTAMP OR used_at IS NOT NULL`,
    );
    return { success: true };
  },
};

export default PasswordResetModel;
