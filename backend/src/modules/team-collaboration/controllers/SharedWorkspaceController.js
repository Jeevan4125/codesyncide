import { getSocketService } from "../services/socketService.js";
import { ActivityModel } from "../models/Activity.js";
import { formatActivity } from "../utils/formatters.js";
import {
  canEditSharedFiles,
  canManageSharedProject,
  SharedWorkspaceService,
} from "../services/SharedWorkspaceService.js";

const emitWorkspaceChange = (roomId, payload) => {
  getSocketService().to(roomId).emit("shared-files:changed", payload);
};

const requireEditor = (req, res) => {
  if (!canEditSharedFiles(req.sharedParticipant?.role)) {
    res.status(403).json({ success: false, message: "Editor permission is required" });
    return false;
  }
  return true;
};

const getActor = (req) => ({
  userId: req.user?.id ?? null,
  guestId: req.guestId ?? null,
  username:
    req.user?.full_name ||
    req.user?.username ||
    req.sharedParticipant?.username ||
    "Guest",
});

export const getSharedFiles = async (req, res) => {
  try {
    const data = await SharedWorkspaceService.listFiles(req.params.roomId);
    res.status(200).json({ success: true, data });
  } catch (error) {
    console.error("List shared files error:", error);
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Could not load the shared project",
    });
  }
};

export const replaceSharedTree = async (req, res) => {
  try {
    const { roomId } = req.params;
    const actor = getActor(req);
    if (!canManageSharedProject(req.sharedParticipant?.role)) {
      return res.status(403).json({
        success: false,
        message: "Only the room owner can import or replace the shared project",
      });
    }

    const data = await SharedWorkspaceService.replaceTree(
      roomId,
      actor.userId,
      req.body.entries,
    );
    const activity = await SharedWorkspaceService.recordActivity(
      roomId,
      actor.userId,
      actor.username,
      "file_change",
      { action: "shared_project_imported", fileCount: data.length },
      actor.guestId,
    );
    getSocketService().to(roomId).emit("room:activity", activity);
    emitWorkspaceChange(roomId, { roomId, action: "tree-replaced" });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error("Import shared project error:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Could not import the shared project",
    });
  }
};

export const getSharedFileContent = async (req, res) => {
  try {
    const { roomId } = req.params;
    const actor = getActor(req);
    const file = await SharedWorkspaceService.getFile(roomId, req.query.path);
    const activity = await SharedWorkspaceService.recordActivity(
      roomId,
      actor.userId,
      actor.username,
      "file_change",
      { action: "opened", path: file.path },
      actor.guestId,
    );
    getSocketService().to(roomId).emit("room:activity", activity);
    return res.status(200).json({ success: true, data: file });
  } catch (error) {
    console.error("Get shared file error:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Could not open the shared file",
    });
  }
};

export const createSharedEntry = async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!requireEditor(req, res)) return;
    const actor = getActor(req);
    const entry = await SharedWorkspaceService.createEntry(
      roomId,
      actor.userId,
      req.body.parentPath || "",
      req.body.name,
      req.body.type,
    );
    const activity = await SharedWorkspaceService.recordActivity(
      roomId,
      actor.userId,
      actor.username,
      "file_change",
      { action: entry.type === "file" ? "created_file" : "created_folder", path: entry.path },
      actor.guestId,
    );
    getSocketService().to(roomId).emit("room:activity", activity);
    emitWorkspaceChange(roomId, { roomId, action: "created", path: entry.path });
    return res.status(201).json({ success: true, data: entry });
  } catch (error) {
    console.error("Create shared entry error:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Could not create the shared entry",
    });
  }
};

export const renameSharedEntry = async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!requireEditor(req, res)) return;
    const actor = getActor(req);
    const entry = await SharedWorkspaceService.renameEntry(
      roomId,
      actor.userId,
      req.body.path,
      req.body.name,
    );
    const activity = await SharedWorkspaceService.recordActivity(
      roomId,
      actor.userId,
      actor.username,
      "file_change",
      { action: "renamed", from: req.body.path, to: entry.path },
      actor.guestId,
    );
    getSocketService().to(roomId).emit("room:activity", activity);
    emitWorkspaceChange(roomId, { roomId, action: "renamed", path: req.body.path });
    return res.status(200).json({ success: true, data: entry });
  } catch (error) {
    console.error("Rename shared entry error:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Could not rename the shared entry",
    });
  }
};

export const deleteSharedEntry = async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!requireEditor(req, res)) return;
    const actor = getActor(req);
    await SharedWorkspaceService.deleteEntry(
      roomId,
      req.body.path,
    );
    const activity = await SharedWorkspaceService.recordActivity(
      roomId,
      actor.userId,
      actor.username,
      "file_change",
      { action: "deleted", path: req.body.path },
      actor.guestId,
    );
    getSocketService().to(roomId).emit("room:activity", activity);
    emitWorkspaceChange(roomId, { roomId, action: "deleted", path: req.body.path });
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error("Delete shared entry error:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Could not delete the shared entry",
    });
  }
};

export const saveSharedFile = async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!requireEditor(req, res)) return;
    const actor = getActor(req);
    const file = await SharedWorkspaceService.getFile(roomId, req.body.path);
    const activity = await SharedWorkspaceService.recordActivity(
      roomId,
      actor.userId,
      actor.username,
      "file_change",
      { action: "saved", path: file.path },
      actor.guestId,
    );
    getSocketService().to(roomId).emit("room:activity", activity);
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error("Save shared file error:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Could not save the shared file",
    });
  }
};

export const getRoomActivity = async (req, res) => {
  try {
    const activities = await ActivityModel.findByRoom(req.params.roomId, 100);
    return res.status(200).json({
      success: true,
      data: activities.map(formatActivity),
    });
  } catch (error) {
    console.error("Get room activity error:", error);
    return res.status(500).json({
      success: false,
      message: "Could not load room activity",
    });
  }
};
