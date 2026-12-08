import { MessageModel } from "../models/Message.js";
import { ParticipantModel } from "../models/Participant.js";
import { TaskModel } from "../models/Task.js";
import { authMiddleware } from "../../../middleware/auth.js";
import { canReadSharedFiles } from "../services/SharedWorkspaceService.js";

export const sharedWorkspaceAuth = (req, res, next) => {
  if (req.get("authorization")) {
    return authMiddleware(req, res, next);
  }

  const guestId = req.get("x-guest-id");
  if (typeof guestId !== "string" || !/^guest_[a-z0-9_-]{6,128}$/i.test(guestId)) {
    return res.status(401).json({
      success: false,
      message: "A valid user or guest session is required",
    });
  }

  req.guestId = guestId;
  return next();
};

const findActiveParticipant = async (roomId, req) => {
  if (req.user?.id != null) {
    return ParticipantModel.findActiveByRoomAndUser(roomId, req.user.id);
  }
  if (req.guestId) {
    return ParticipantModel.findActiveByRoomAndGuest(roomId, req.guestId);
  }
  return null;
};

export const authorizeSharedWorkspaceMember = async (req, res, next) => {
  try {
    const participant = await findActiveParticipant(req.params.roomId, req);
    if (!participant || !canReadSharedFiles(participant.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not an active member of this room",
      });
    }
    req.sharedParticipant = participant;
    return next();
  } catch (error) {
    console.error("Shared workspace membership authorization failed:", error);
    return res.status(500).json({
      success: false,
      message: "Could not verify shared workspace membership",
    });
  }
};

export const authorizeRoomParam = async (req, res, next) => {
  try {
    const participant = await findActiveParticipant(req.params.roomId, req);
    if (!participant) {
      return res.status(403).json({
        success: false,
        message: "You are not an active member of this room",
      });
    }
    req.roomParticipant = participant;
    return next();
  } catch (error) {
    console.error("Room membership authorization failed:", error);
    return res.status(500).json({
      success: false,
      message: "Could not verify room membership",
    });
  }
};

export const authorizeMessageParam = async (req, res, next, messageId) => {
  try {
    const message = await MessageModel.findById(messageId);
    if (!message) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }
    const participant = req.user?.id
      ? await ParticipantModel.findActiveByRoomAndUser(message.room_id, req.user.id)
      : null;
    if (!participant) {
      return res.status(403).json({
        success: false,
        message: "You are not an active member of this room",
      });
    }
    req.roomMessage = message;
    req.roomParticipant = participant;
    next();
  } catch (error) {
    console.error("Message membership authorization failed:", error);
    res.status(500).json({
      success: false,
      message: "Could not verify message access",
    });
  }
};

export const authorizeTaskParam = async (req, res, next, taskId) => {
  try {
    const task = await TaskModel.findById(taskId);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }
    if (!req.user?.id || !(await ParticipantModel.findActiveByRoomAndUser(task.room_id, req.user.id))) {
      return res.status(403).json({
        success: false,
        message: "You are not an active member of this room",
      });
    }
    req.roomTask = task;
    next();
  } catch (error) {
    console.error("Task membership authorization failed:", error);
    res.status(500).json({
      success: false,
      message: "Could not verify task access",
    });
  }
};
