// backend/src/controllers/workspaceController.js
import { RecentWorkspaceModel } from "../models/RecentWorkspace.js";

export const workspaceController = {
  async getRecent(req, res) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized. User ID not found in session.",
        });
      }

      const workspaces = await RecentWorkspaceModel.getByUserId(userId);
      return res.status(200).json({
        success: true,
        data: workspaces,
      });
    } catch (error) {
      console.error("Get recent workspaces error:", error);
      return res.status(500).json({
        success: false,
        message: "Internal server error while fetching recent workspaces.",
      });
    }
  },

  async upsertRecent(req, res) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized. User ID not found in session.",
        });
      }

      const { projectId, workspaceId, name, path } = req.body;
      if (!path || !name) {
        return res.status(400).json({
          success: false,
          message: "Path and name are required.",
        });
      }

      const workspaces = await RecentWorkspaceModel.upsert({
        userId,
        projectId,
        workspaceId,
        name,
        path,
      });

      return res.status(200).json({
        success: true,
        message: "Recent workspace updated successfully.",
        data: workspaces,
      });
    } catch (error) {
      console.error("Upsert recent workspace error:", error);
      return res.status(500).json({
        success: false,
        message: "Internal server error while saving recent workspace.",
      });
    }
  },

  async deleteRecent(req, res) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized.",
        });
      }

      const { id } = req.params;
      const workspaces = await RecentWorkspaceModel.delete(id, userId);

      return res.status(200).json({
        success: true,
        message: "Recent workspace removed successfully.",
        data: workspaces,
      });
    } catch (error) {
      console.error("Delete recent workspace error:", error);
      return res.status(500).json({
        success: false,
        message: "Internal server error while deleting recent workspace.",
      });
    }
  },
};

export default workspaceController;
