// backend/src/models/User.js
import {
  getOne,
  getAll,
  insert,
  update,
  deleteQuery,
} from "../config/database.js";

export const UserModel = {
  async create(userData) {
    const { full_name, username, email, password_hash, verification_token } =
      userData;

    try {
      const result = await insert(
        `INSERT INTO users (full_name, username, email, password_hash, verification_token, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         RETURNING id, full_name, username, email, is_verified, created_at, updated_at`,
        [full_name, username, email, password_hash, verification_token],
      );

      return result;
    } catch (error) {
      console.error("❌ UserModel.create error:", error.message);
      throw error;
    }
  },

  async findById(id) {
    try {
      const user = await getOne(
        `SELECT id, full_name, username, email, is_verified, created_at, updated_at, last_login_at
         FROM users WHERE id = $1`,
        [id],
      );
      return user || null;
    } catch (error) {
      console.error("❌ UserModel.findById error:", error.message);
      throw error;
    }
  },

  async findPublicProfileById(id) {
    const user = await getOne(
      `SELECT id, full_name, username, is_verified, created_at
       FROM users WHERE id = $1`,
      [id],
    );
    return user || null;
  },

  async findByEmail(email) {
    try {
      const user = await getOne(`SELECT * FROM users WHERE email = $1`, [
        email,
      ]);
      return user || null;
    } catch (error) {
      console.error("❌ UserModel.findByEmail error:", error.message);
      throw error;
    }
  },

  async findByUsername(username) {
    try {
      const user = await getOne(`SELECT * FROM users WHERE username = $1`, [
        username,
      ]);
      return user || null;
    } catch (error) {
      console.error("❌ UserModel.findByUsername error:", error.message);
      throw error;
    }
  },

  async findByVerificationToken(token) {
    try {
      const user = await getOne(
        `SELECT * FROM users 
         WHERE verification_token = $1 
         AND (verification_token_expires_at IS NULL OR verification_token_expires_at > CURRENT_TIMESTAMP)`,
        [token],
      );
      return user || null;
    } catch (error) {
      console.error(
        "❌ UserModel.findByVerificationToken error:",
        error.message,
      );
      throw error;
    }
  },

  async findByResetToken(token) {
    try {
      const user = await getOne(
        `SELECT * FROM users 
         WHERE reset_token = $1 
         AND (reset_token_expires_at IS NULL OR reset_token_expires_at > CURRENT_TIMESTAMP)`,
        [token],
      );
      return user || null;
    } catch (error) {
      console.error("❌ UserModel.findByResetToken error:", error.message);
      throw error;
    }
  },

  async update(id, data) {
    try {
      const fields = [];
      const values = [];
      let paramCounter = 1;

      const fieldMap = {
        full_name: "full_name",
        username: "username",
        email: "email",
        password_hash: "password_hash",
        is_verified: "is_verified",
        verification_token: "verification_token",
        verification_token_expires_at: "verification_token_expires_at",
        reset_token: "reset_token",
        reset_token_expires_at: "reset_token_expires_at",
        last_login_at: "last_login_at",
      };

      for (const [key, dbField] of Object.entries(fieldMap)) {
        if (data[key] !== undefined) {
          fields.push(`${dbField} = $${paramCounter}`);
          values.push(data[key]);
          paramCounter++;
        }
      }

      if (fields.length === 0) {
        return this.findById(id);
      }

      values.push(id);
      const result = await update(
        `UPDATE users SET ${fields.join(", ")}, updated_at = CURRENT_TIMESTAMP
         WHERE id = $${paramCounter}
         RETURNING id, full_name, username, email, is_verified, created_at, updated_at, last_login_at`,
        values,
      );

      return result || null;
    } catch (error) {
      console.error("❌ UserModel.update error:", error.message);
      throw error;
    }
  },

  async updateVerificationStatus(id, isVerified) {
    try {
      const result = await update(
        `UPDATE users 
         SET is_verified = $1, updated_at = CURRENT_TIMESTAMP, verification_token = NULL
         WHERE id = $2
         RETURNING id, full_name, username, email, is_verified, created_at, updated_at`,
        [isVerified, id],
      );
      return result || null;
    } catch (error) {
      console.error(
        "❌ UserModel.updateVerificationStatus error:",
        error.message,
      );
      throw error;
    }
  },

  async updatePassword(id, password_hash) {
    try {
      const result = await update(
        `UPDATE users 
         SET password_hash = $1, reset_token = NULL, reset_token_expires_at = NULL, updated_at = CURRENT_TIMESTAMP
         WHERE id = $2
         RETURNING id, full_name, username, email, is_verified, created_at, updated_at`,
        [password_hash, id],
      );
      return result || null;
    } catch (error) {
      console.error("❌ UserModel.updatePassword error:", error.message);
      throw error;
    }
  },

  async updateLastLogin(id) {
    try {
      const result = await update(
        `UPDATE users 
         SET last_login_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1
         RETURNING id, full_name, username, email, is_verified, created_at, updated_at`,
        [id],
      );
      return result || null;
    } catch (error) {
      console.error("❌ UserModel.updateLastLogin error:", error.message);
      throw error;
    }
  },

  async delete(id) {
    try {
      await deleteQuery("DELETE FROM users WHERE id = $1", [id]);
      return { success: true };
    } catch (error) {
      console.error("❌ UserModel.delete error:", error.message);
      throw error;
    }
  },

  async findAll() {
    try {
      return await getAll(
        `SELECT id, full_name, username, email, is_verified, created_at, updated_at, last_login_at
         FROM users ORDER BY created_at DESC`,
      );
    } catch (error) {
      console.error("❌ UserModel.findAll error:", error.message);
      throw error;
    }
  },

  async exists(email) {
    try {
      const result = await getOne(
        "SELECT EXISTS(SELECT 1 FROM users WHERE email = $1) as exists",
        [email],
      );
      return result?.exists || false;
    } catch (error) {
      console.error("❌ UserModel.exists error:", error.message);
      throw error;
    }
  },

  async count() {
    try {
      const result = await getOne("SELECT COUNT(*) as count FROM users");
      return parseInt(result?.count || 0);
    } catch (error) {
      console.error("❌ UserModel.count error:", error.message);
      throw error;
    }
  },
};

export default UserModel;
