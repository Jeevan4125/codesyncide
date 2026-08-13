import { ParticipantModel } from "../models/Participant.js";
import { RoomModel } from "../models/Room.js";
import { ActivityModel } from "../models/Activity.js";
import { ROLE_TYPES, PARTICIPANT_STATUS } from "../constants/index.js";

export class ParticipantService {
  static async getParticipants(roomId) {
    const participants = await ParticipantModel.findByRoom(roomId);
    return participants.map((p) => ({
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
    }));
  }

  static async updateStatus(roomId, userId, status, guestId = null) {
    let participant;
    if (userId) {
      participant = await ParticipantModel.findByRoomAndUser(roomId, userId);
    } else if (guestId) {
      participant = await ParticipantModel.findByRoomAndGuest(roomId, guestId);
    }

    if (!participant) {
      throw new Error("Participant not found");
    }

    await ParticipantModel.updateStatus(participant.id, status);

    // Log activity
    await ActivityModel.create({
      room_id: roomId,
      user_id: userId || null,
      guest_id: guestId || null,
      username: participant.username,
      activity_type: "presence_update",
      details: { status },
    });

    return this.getParticipants(roomId);
  }

  static async updateCurrentFile(roomId, userId, currentFile, guestId = null) {
    let participant;
    if (userId) {
      participant = await ParticipantModel.findByRoomAndUser(roomId, userId);
    } else if (guestId) {
      participant = await ParticipantModel.findByRoomAndGuest(roomId, guestId);
    }

    if (!participant) {
      throw new Error("Participant not found");
    }

    await ParticipantModel.updateCurrentFile(participant.id, currentFile);
    return this.getParticipants(roomId);
  }

  static async updateCursor(roomId, userId, cursorPosition, guestId = null) {
    let participant;
    if (userId) {
      participant = await ParticipantModel.findByRoomAndUser(roomId, userId);
    } else if (guestId) {
      participant = await ParticipantModel.findByRoomAndGuest(roomId, guestId);
    }

    if (!participant) {
      throw new Error("Participant not found");
    }

    await ParticipantModel.updateCursor(participant.id, cursorPosition);
    return this.getParticipants(roomId);
  }

  static async updateTyping(roomId, userId, isTyping, guestId = null) {
    let participant;
    if (userId) {
      participant = await ParticipantModel.findByRoomAndUser(roomId, userId);
    } else if (guestId) {
      participant = await ParticipantModel.findByRoomAndGuest(roomId, guestId);
    }

    if (!participant) {
      throw new Error("Participant not found");
    }

    await ParticipantModel.updateTyping(participant.id, isTyping);
    return this.getParticipants(roomId);
  }

  static async updateRole(roomId, userId, targetUserId, role) {
    const room = await RoomModel.findById(roomId);
    if (!room) {
      throw new Error("Room not found");
    }

    // Check if requester is owner
    const requester = await ParticipantModel.findByRoomAndUser(roomId, userId);
    if (!requester || requester.role !== ROLE_TYPES.OWNER) {
      throw new Error("Only the room owner can change roles");
    }

    const target = await ParticipantModel.findByRoomAndUser(
      roomId,
      targetUserId,
    );
    if (!target) {
      throw new Error("Target participant not found");
    }

    await ParticipantModel.updateRole(target.id, role);

    // Log activity
    await ActivityModel.create({
      room_id: roomId,
      user_id: userId,
      username: requester.username,
      activity_type: "role_changed",
      details: { target: target.username, new_role: role },
    });

    return this.getParticipants(roomId);
  }

  static async removeParticipant(roomId, userId, targetUserId) {
    const room = await RoomModel.findById(roomId);
    if (!room) {
      throw new Error("Room not found");
    }

    // Check if requester is owner
    const requester = await ParticipantModel.findByRoomAndUser(roomId, userId);
    if (!requester || requester.role !== ROLE_TYPES.OWNER) {
      throw new Error("Only the room owner can remove participants");
    }

    const target = await ParticipantModel.findByRoomAndUser(
      roomId,
      targetUserId,
    );
    if (!target) {
      throw new Error("Target participant not found");
    }

    await ParticipantModel.remove(target.id);

    // Log activity
    await ActivityModel.create({
      room_id: roomId,
      user_id: userId,
      username: requester.username,
      activity_type: "participant_removed",
      details: { target: target.username },
    });

    return this.getParticipants(roomId);
  }
}
