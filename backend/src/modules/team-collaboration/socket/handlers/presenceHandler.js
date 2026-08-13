import { ParticipantModel } from "../../models/Participant.js";
import { SOCKET_EVENTS, PARTICIPANT_STATUS } from "../../constants/index.js";

export class PresenceHandler {
  constructor(io) {
    this.io = io;
  }

  async handlePresenceUpdate(socket, data) {
    try {
      const { roomId, status, currentFile, cursorPosition } = data;

      if (!socket.roomId || socket.roomId !== roomId) return;

      const userId = socket.userId;
      const guestId = socket.guestId;

      let participant;
      if (userId) {
        participant = await ParticipantModel.findByRoomAndUser(roomId, userId);
      } else if (guestId) {
        participant = await ParticipantModel.findByRoomAndGuest(
          roomId,
          guestId,
        );
      }

      if (!participant) return;

      // Update status
      if (status) {
        await ParticipantModel.updateStatus(participant.id, status);
      }

      // Update current file
      if (currentFile !== undefined) {
        await ParticipantModel.updateCurrentFile(participant.id, currentFile);
      }

      // Update cursor
      if (cursorPosition !== undefined) {
        await ParticipantModel.updateCursor(participant.id, cursorPosition);
      }

      // Get updated participants
      const participants = await ParticipantModel.findByRoom(roomId);

      // Broadcast updated presence
      this.io.to(roomId).emit(SOCKET_EVENTS.PRESENCE_SYNC, {
        participants: participants.map((p) => ({
          id: p.id,
          userId: p.user_id,
          guestId: p.guest_id,
          username: p.username,
          status: p.status,
          currentFile: p.current_file,
          cursorPosition: p.cursor_position,
          isTyping: p.is_typing || false,
          lastActive: p.last_active,
        })),
      });
    } catch (error) {
      console.error("Presence update error:", error);
    }
  }

  async handleStatus(socket, data) {
    try {
      const { roomId, status } = data;

      if (!socket.roomId || socket.roomId !== roomId) return;

      const userId = socket.userId;
      const guestId = socket.guestId;

      let participant;
      if (userId) {
        participant = await ParticipantModel.findByRoomAndUser(roomId, userId);
      } else if (guestId) {
        participant = await ParticipantModel.findByRoomAndGuest(
          roomId,
          guestId,
        );
      }

      if (!participant) return;

      await ParticipantModel.updateStatus(participant.id, status);

      // Broadcast status change
      this.io.to(roomId).emit(SOCKET_EVENTS.PRESENCE_STATUS, {
        userId: socket.userId,
        guestId: socket.guestId,
        username: socket.username,
        status,
        timestamp: new Date(),
      });

      // Also broadcast full presence sync
      const participants = await ParticipantModel.findByRoom(roomId);
      this.io.to(roomId).emit(SOCKET_EVENTS.PRESENCE_SYNC, {
        participants: participants.map((p) => ({
          id: p.id,
          userId: p.user_id,
          guestId: p.guest_id,
          username: p.username,
          status: p.status,
          currentFile: p.current_file,
          cursorPosition: p.cursor_position,
          isTyping: p.is_typing || false,
          lastActive: p.last_active,
        })),
      });
    } catch (error) {
      console.error("Status update error:", error);
    }
  }

  async handleGetPresence(socket, data, callback) {
    try {
      const { roomId } = data;

      if (!socket.roomId || socket.roomId !== roomId) {
        throw new Error("Not in this room");
      }

      const participants = await ParticipantModel.findByRoom(roomId);

      callback({
        success: true,
        data: participants.map((p) => ({
          id: p.id,
          userId: p.user_id,
          guestId: p.guest_id,
          username: p.username,
          status: p.status,
          currentFile: p.current_file,
          cursorPosition: p.cursor_position,
          isTyping: p.is_typing || false,
          lastActive: p.last_active,
        })),
      });
    } catch (error) {
      console.error("Get presence error:", error);
      callback({ success: false, message: error.message });
    }
  }

  async handleTyping(socket, data) {
    try {
      const { roomId, isTyping } = data;

      if (!socket.roomId || socket.roomId !== roomId) return;

      const userId = socket.userId;
      const guestId = socket.guestId;

      let participant;
      if (userId) {
        participant = await ParticipantModel.findByRoomAndUser(roomId, userId);
      } else if (guestId) {
        participant = await ParticipantModel.findByRoomAndGuest(
          roomId,
          guestId,
        );
      }

      if (!participant) return;

      await ParticipantModel.updateTyping(participant.id, isTyping);

      // Broadcast typing status
      this.io.to(roomId).emit("presence:typing", {
        userId: socket.userId,
        guestId: socket.guestId,
        username: socket.username,
        isTyping,
        timestamp: new Date(),
      });
    } catch (error) {
      console.error("Typing update error:", error);
    }
  }
}
