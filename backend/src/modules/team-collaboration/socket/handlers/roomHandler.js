import { RoomService } from "../../services/RoomService.js";
import { ParticipantModel } from "../../models/Participant.js";
import { SOCKET_EVENTS } from "../../constants/index.js";
import { ActivityModel } from "../../models/Activity.js";
import { formatActivity } from "../../utils/formatters.js";
import { SharedWorkspaceService } from "../../services/SharedWorkspaceService.js";

export class RoomHandler {
  constructor(io, documentHandler) {
    this.io = io;
    this.documentHandler = documentHandler;
  }

  async handleCreate(socket, data, callback) {
    try {
      const userId = socket.userId;
      const username = socket.username;

      console.log("📝 Creating room for user:", userId, username);
      console.log("📝 Room data:", data);

      const room = await RoomService.createRoom(data, userId, username);

      // Join the room
      socket.join(room.id);
      socket.roomId = room.id;
      socket.roomData = { roomId: room.id, role: "owner" };
      socket.data.roomId = room.id;
      socket.data.participantId = room.participants?.find(
        (participant) => participant.role === "owner",
      )?.id;
      await this.syncChatNotificationRooms?.(socket);

      console.log("✅ Room created and joined:", room.id);

      // Send room info back to creator
      callback({ success: true, data: room });

      // Emit room created event
      socket.emit("room:created", { room });
    } catch (error) {
      console.error("❌ Room creation error:", error);
      callback({ success: false, message: error.message });
    }
  }

  async handleJoin(socket, data, callback) {
    try {
      const { inviteCode } = data;
      const userId = socket.userId;
      const guestId = socket.guestId;
      const username = socket.username;

      console.log("📝 Joining room with inviteCode:", inviteCode);
      console.log("📝 User:", userId, guestId, username);

      const room = await RoomService.joinRoom(
        inviteCode,
        userId,
        username,
        guestId,
      );

      console.log("✅ Room found:", room.id, room.name);

      // Leave previous room if any
      if (socket.roomId && socket.roomId !== room.id) {
        this.editorTypingHandler?.clearSocket(socket);
        socket.leave(socket.roomId);
        console.log("📤 Left previous room:", socket.roomId);
      }

      // Join the new room
      socket.join(room.id);
      socket.roomId = room.id;

      console.log("✅ Socket joined room:", room.id);

      // Store participant info
      const participant = userId
        ? await ParticipantModel.findActiveByRoomAndUser(room.id, userId)
        : await ParticipantModel.findActiveByRoomAndGuest(room.id, guestId);
      socket.roomData = {
        roomId: room.id,
        role: participant?.role || "viewer",
        participantId: participant?.id,
      };
      socket.data.roomId = room.id;
      socket.data.participantId = participant?.id;
      await this.syncChatNotificationRooms?.(socket);

      console.log("✅ Participant info:", socket.roomData);

      const activeFilePath = await SharedWorkspaceService.getActiveFile(room.id);
      callback({ success: true, data: room });
      if (activeFilePath) {
        socket.emit("shared-files:active", {
          roomId: room.id,
          filePath: activeFilePath,
          participantId: null,
          username: null,
        });
      }

      // Get updated participants
      const participants = await ParticipantModel.findByRoom(room.id);

      // Broadcast updated participants list to everyone in the room
      this.io.to(room.id).emit(SOCKET_EVENTS.ROOM_PARTICIPANTS, {
        roomId: room.id,
        participants: participants.map((p) => ({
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

      // Send join notification
      this.io.to(room.id).emit("room:join:notification", {
        username,
        timestamp: new Date(),
      });
      const recentActivity = await ActivityModel.findByRoom(room.id, 1);
      if (recentActivity[0]) {
        this.io.to(room.id).emit("room:activity", formatActivity(recentActivity[0]));
      }
    } catch (error) {
      console.error("❌ Room join error:", error);
      callback({ success: false, message: error.message });
    }
  }

  async handleLeave(socket) {
    try {
      const roomId = socket.roomId;
      if (!roomId) {
        console.warn("⚠️ Leave called but socket not in room");
        return;
      }

      const userId = socket.userId;
      const guestId = socket.guestId;
      const username = socket.username;

      console.log("📝 User leaving room:", roomId, username);

      this.documentHandler?.clearSocketAwareness(socket, roomId);
      this.editorTypingHandler?.clearSocket(socket);
      socket.leave(roomId);
      delete socket.roomId;
      delete socket.roomData;
      delete socket.data.roomId;
      delete socket.data.participantId;

      await RoomService.leaveRoom(roomId, userId, guestId, username);
      await this.syncChatNotificationRooms?.(socket);

      // Get updated participants
      const participants = await ParticipantModel.findByRoom(roomId);

      // Broadcast updated participants list
      this.io.to(roomId).emit(SOCKET_EVENTS.ROOM_PARTICIPANTS, {
        roomId,
        participants: participants.map((p) => ({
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

      // Send leave notification
      this.io.to(roomId).emit("room:leave:notification", {
        username,
        timestamp: new Date(),
      });
      const recentActivity = await ActivityModel.findByRoom(roomId, 1);
      if (recentActivity[0]) {
        this.io.to(roomId).emit("room:activity", formatActivity(recentActivity[0]));
      }

      // If room is empty, close it
      if (participants.length === 0) {
        this.io.to(roomId).emit(SOCKET_EVENTS.ROOM_CLOSED, {
          roomId,
          reason: "All participants left",
        });
        console.log(`Room ${roomId} closed - no participants`);
      }
    } catch (error) {
      console.error("❌ Room leave error:", error);
    }
  }

  async handleDisconnect(socket) {
    try {
      if (socket.roomId) {
        console.log("📝 Socket disconnected from room:", socket.roomId);
        this.editorTypingHandler?.clearSocket(socket);

        // Update participant status to offline
        const userId = socket.userId;
        const guestId = socket.guestId;
        const roomId = socket.roomId;

        let participant;
        if (userId) {
          participant = await ParticipantModel.findByRoomAndUser(
            roomId,
            userId,
          );
        } else if (guestId) {
          participant = await ParticipantModel.findByRoomAndGuest(
            roomId,
            guestId,
          );
        }

        if (participant) {
          await ParticipantModel.updateStatus(participant.id, "offline");

          // Broadcast updated participants
          const participants = await ParticipantModel.findByRoom(roomId);
          this.io.to(roomId).emit(SOCKET_EVENTS.ROOM_PARTICIPANTS, {
            roomId,
            participants: participants.map((p) => ({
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
        }

        socket.leave(roomId);
        delete socket.roomId;
        delete socket.roomData;
        delete socket.data.roomId;
        delete socket.data.participantId;
      }
    } catch (error) {
      console.error("❌ Disconnect error:", error);
    }
  }
}
