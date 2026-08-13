import { MessageService } from "../../services/MessageService.js";
import { SOCKET_EVENTS } from "../../constants/index.js";

export class ChatHandler {
  constructor(io) {
    this.io = io;
  }

  async handleMessage(socket, data, callback) {
    try {
      const { roomId, content, messageType = "chat", parentId = null } = data;

      console.log("📩 Chat message received:", {
        roomId,
        content,
        messageType,
        socketRoomId: socket.roomId,
      });

      // Check if socket is in a room
      if (!socket.roomId) {
        console.error("❌ Socket not in a room");
        callback({ success: false, message: "Not connected to a room" });
        return;
      }

      // Check if the roomId matches the socket's room
      if (socket.roomId !== roomId) {
        console.error(
          `❌ Room mismatch: socket.roomId=${socket.roomId}, requested=${roomId}`,
        );
        callback({ success: false, message: "You are not in this room" });
        return;
      }

      const userId = socket.userId;
      const guestId = socket.guestId;
      const username = socket.username;

      if (!username) {
        callback({ success: false, message: "User not authenticated" });
        return;
      }

      console.log(`📝 Sending message from ${username} in room ${roomId}`);

      const message = await MessageService.sendMessage(
        {
          room_id: roomId,
          content,
          message_type: messageType,
          parent_id: parentId,
        },
        userId,
        guestId,
        username,
      );

      console.log("✅ Message sent, broadcasting to room:", roomId);

      // Broadcast to everyone in the room including sender
      this.io.to(roomId).emit(SOCKET_EVENTS.CHAT_RECEIVE, {
        ...message,
        timestamp: new Date(),
      });

      callback({ success: true, data: message });
    } catch (error) {
      console.error("❌ Chat message error:", error);
      callback({
        success: false,
        message: error.message || "Failed to send message",
      });
    }
  }

  handleTyping(socket, data) {
    try {
      const { roomId, isTyping } = data;

      if (!socket.roomId || socket.roomId !== roomId) {
        console.warn("⚠️ Typing event: socket not in room", {
          socketRoomId: socket.roomId,
          requested: roomId,
        });
        return;
      }

      socket.to(roomId).emit(SOCKET_EVENTS.CHAT_TYPING, {
        userId: socket.userId,
        guestId: socket.guestId,
        username: socket.username,
        isTyping,
        timestamp: new Date(),
      });
    } catch (error) {
      console.error("Typing error:", error);
    }
  }

  async handleReaction(socket, data, callback) {
    try {
      const { messageId, reaction, action = "add" } = data;

      const userId = socket.userId;
      const guestId = socket.guestId;

      let message;
      if (action === "add") {
        message = await MessageService.addReaction(
          messageId,
          userId,
          guestId,
          reaction,
        );
      } else {
        message = await MessageService.removeReaction(
          messageId,
          userId,
          guestId,
          reaction,
        );
      }

      const roomId = message.room_id;
      this.io.to(roomId).emit("chat:reaction:sync", {
        messageId,
        reactions: message.reactions || [],
        updatedAt: new Date(),
      });

      callback({ success: true, data: message });
    } catch (error) {
      console.error("Reaction error:", error);
      callback({ success: false, message: error.message });
    }
  }

  async handlePin(socket, data, callback) {
    try {
      const { messageId } = data;

      const message = await MessageService.togglePin(messageId);

      const roomId = message.room_id;
      this.io.to(roomId).emit("chat:pin:sync", {
        messageId,
        isPinned: message.isPinned,
        updatedAt: new Date(),
      });

      callback({ success: true, data: message });
    } catch (error) {
      console.error("Pin error:", error);
      callback({ success: false, message: error.message });
    }
  }

  async handleDelete(socket, data, callback) {
    try {
      const { messageId } = data;
      const userId = socket.userId;

      await MessageService.deleteMessage(messageId, userId);

      // Broadcast to room
      const roomId = socket.roomId;
      if (roomId) {
        this.io.to(roomId).emit("chat:delete:sync", {
          messageId,
          deletedBy: socket.username,
          timestamp: new Date(),
        });
      }

      callback({ success: true });
    } catch (error) {
      console.error("Delete message error:", error);
      callback({ success: false, message: error.message });
    }
  }

  async handleGetHistory(socket, data, callback) {
    try {
      const { roomId, limit = 100, offset = 0 } = data;

      if (!socket.roomId || socket.roomId !== roomId) {
        throw new Error("Not in this room");
      }

      const messages = await MessageService.getMessages(roomId, limit, offset);

      callback({ success: true, data: messages });
    } catch (error) {
      console.error("Get history error:", error);
      callback({ success: false, message: error.message });
    }
  }
}
