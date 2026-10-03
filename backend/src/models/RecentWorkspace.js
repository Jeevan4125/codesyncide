// backend/src/models/RecentWorkspace.js
import { getOne, getAll, insert, update, deleteQuery } from "../config/database.js";

export const RecentWorkspaceModel = {
  async upsert({ userId, projectId, workspaceId, name, path }) {
    try {
      const existing = await getOne(
        `SELECT id FROM recent_workspaces
         WHERE user_id = $1 AND (path = $2 OR (project_id IS NOT NULL AND project_id = $3))`,
        [userId, path, projectId || path]
      );

      if (existing) {
        await update(
          `UPDATE recent_workspaces
           SET last_opened_at = CURRENT_TIMESTAMP,
               name = COALESCE($1, name),
               project_id = COALESCE($2, project_id),
               workspace_id = COALESCE($3, workspace_id),
               path = COALESCE($4, path),
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $5 AND user_id = $6
           RETURNING *`,
          [name, projectId, workspaceId, path, existing.id, userId]
        );
      } else {
        await insert(
          `INSERT INTO recent_workspaces (user_id, project_id, workspace_id, name, path, last_opened_at, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
           RETURNING *`,
          [userId, projectId || null, workspaceId || null, name, path]
        );
      }

      return await this.getByUserId(userId);
    } catch (error) {
      console.error("❌ RecentWorkspaceModel.upsert error:", error.message);
      throw error;
    }
  },

  async getByUserId(userId) {
    try {
      const rows = await getAll(
        `SELECT id, user_id, project_id, workspace_id, name, path, last_opened_at, created_at, updated_at
         FROM recent_workspaces
         WHERE user_id = $1
         ORDER BY last_opened_at DESC`,
        [userId]
      );
      return rows || [];
    } catch (error) {
      console.error("❌ RecentWorkspaceModel.getByUserId error:", error.message);
      throw error;
    }
  },

  async delete(id, userId) {
    try {
      await deleteQuery(
        `DELETE FROM recent_workspaces WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );
      return await this.getByUserId(userId);
    } catch (error) {
      console.error("❌ RecentWorkspaceModel.delete error:", error.message);
      throw error;
    }
  },

  async clearForUser(userId) {
    try {
      await deleteQuery(
        `DELETE FROM recent_workspaces WHERE user_id = $1`,
        [userId]
      );
      return [];
    } catch (error) {
      console.error("❌ RecentWorkspaceModel.clearForUser error:", error.message);
      throw error;
    }
  }
};

export default RecentWorkspaceModel;
