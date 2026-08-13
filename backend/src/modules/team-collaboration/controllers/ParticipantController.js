import { RoomService } from "../services/RoomService.js";
import { ParticipantModel } from "../models/Participant.js";

export const getParticipants = async (req, res) => {
  try {
    const { roomId } = req.params;
    const userId = req.user.id;

    // Verify user is in room
    const participant = await RoomService.getParticipant(roomId, userId);
    if (!participant) {
      return res.status(403).json({
        success: false,
        message: "You are not a participant in this room",
      });
    }

    const participants = await ParticipantModel.findByRoom(roomId);

    return res.status(200).json({
      success: true,
      data: participants.map((p) => ({
        id: p.id,
        userId: p.user_id,
        guestId: p.guest_id,
        username: p.username,
        role: p.role,
        status: p.status,
        currentFile: p.current_file,
        cursorPosition: p.cursor_position,
        isTyping: p.is_typing || false,
        joinedAt: p.joined_at,
        lastActive: p.last_active,
      })),
    });
  } catch (error) {
    console.error("Get participants error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to get participants",
    });
  }
};

export const updateParticipantStatus = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { status } = req.body;
    const userId = req.user.id;

    const room = await RoomService.updateParticipantStatus(
      roomId,
      userId,
      status,
    );

    return res.status(200).json({
      success: true,
      data: room,
    });
  } catch (error) {
    console.error("Update status error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to update status",
    });
  }
};

export const getOnlineParticipants = async (req, res) => {
  try {
    const { roomId } = req.params;
    const userId = req.user.id;

    // Verify user is in room
    const participant = await RoomService.getParticipant(roomId, userId);
    if (!participant) {
      return res.status(403).json({
        success: false,
        message: "You are not a participant in this room",
      });
    }

    const participants = await ParticipantModel.findByRoom(roomId);
    const online = participants.filter((p) => p.status === "online");

    return res.status(200).json({
      success: true,
      data: online.map((p) => ({
        id: p.id,
        userId: p.user_id,
        guestId: p.guest_id,
        username: p.username,
        role: p.role,
        currentFile: p.current_file,
        isTyping: p.is_typing || false,
      })),
    });
  } catch (error) {
    console.error("Get online participants error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to get online participants",
    });
  }
};
