// backend/src/models/EmailVerification.js
import { getOne, insert, update, deleteQuery } from "../config/database.js";

export const EmailVerificationModel = {
  async create(userId, email, token, expiresAt) {
    const result = await insert(
      `INSERT INTO email_verifications (user_id, email, token, expires_at, created_at)
       VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
       RETURNING id, user_id, email, token, expires_at, verified_at, created_at`,
      [userId, email, token, expiresAt],
    );
    return result;
  },

  async findByToken(token) {
    return await getOne(
      `SELECT * FROM email_verifications 
       WHERE token = $1 AND verified_at IS NULL AND expires_at > CURRENT_TIMESTAMP`,
      [token],
    );
  },

  async verify(token) {
    const result = await update(
      `UPDATE email_verifications 
       SET verified_at = CURRENT_TIMESTAMP
       WHERE token = $1 AND verified_at IS NULL
       RETURNING id, user_id, email, token, expires_at, verified_at, created_at`,
      [token],
    );
    return result;
  },

  async deleteExpired() {
    await deleteQuery(
      `DELETE FROM email_verifications WHERE expires_at < CURRENT_TIMESTAMP OR verified_at IS NOT NULL`,
    );
    return { success: true };
  },
};

export default EmailVerificationModel;
