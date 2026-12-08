import { MessageService } from "../../services/MessageService.js";
import { RoomModel } from "../../models/Room.js";
import { ParticipantModel } from "../../models/Participant.js";
import { MessageModel } from "../../models/Message.js";
import { SOCKET_EVENTS } from "../../constants/index.js";
import { getChatNotificationRoom } from "../chatNotificationRooms.js";
import { ChatAttachmentService } from "../../services/ChatAttachmentService.js";
import { MESSAGE_TYPES } from "../../constants/index.js";

const isValidSearchDate = (value) =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) &&
  new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;

export class ChatHandler {
  constructor(io) {
    this.io = io;
  }

  async requireActiveRoomMember(socket, roomId = socket.roomId) {
    if (!roomId || socket.roomId !== roomId) {
      throw new Error("Not connected to this room");
    }
    const participant = socket.userId
      ? await ParticipantModel.findActiveByRoomAndUser(roomId, socket.userId)
      : socket.guestId
        ? await ParticipantModel.findActiveByRoomAndGuest(roomId, socket.guestId)
        : null;
    if (!participant) throw new Error("You are not an active member of this room");
    return participant;
  }

  async requireMessageInSocketRoom(socket, messageId) {
    const message = await MessageModel.findById(messageId);
    if (!message) throw new Error("Message not found");
    await this.requireActiveRoomMember(socket, message.room_id);
    return message;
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

      await this.requireActiveRoomMember(socket, roomId);

      const userId = socket.userId;
      const guestId = socket.guestId;
      const username = socket.username;

      if (!username) {
        callback({ success: false, message: "User not authenticated" });
        return;
      }
      if (typeof content !== "string" || !content.trim() || content.length > 10000) {
        callback({ success: false, message: "Message must be between 1 and 10000 characters" });
        return;
      }
      if (!["chat", "announcement", "attachment"].includes(messageType)) {
        callback({ success: false, message: "Unsupported message type" });
        return;
      }
      if (parentId) {
        const parent = await MessageModel.findById(parentId);
        if (!parent || parent.room_id !== roomId) {
          callback({ success: false, message: "Reply target is not in this room" });
          return;
        }
      }

      console.log(`📝 Sending message from ${username} in room ${roomId}`);
      let messageContent = content;
      let attachmentId;
      if (messageType === MESSAGE_TYPES.ATTACHMENT) {
        let payload;
        try {
          payload = JSON.parse(content);
        } catch {
          callback({ success: false, message: "Invalid attachment message." });
          return;
        }
        attachmentId = payload?.attachmentId;
        if (typeof attachmentId !== "string") {
          callback({ success: false, message: "Invalid attachment message." });
          return;
        }
        const caption = typeof payload.caption === "string" ? payload.caption.trim() : "";
        if (caption.length > 10000) {
          callback({ success: false, message: "Captions are limited to 10,000 characters." });
          return;
        }
        const attachment = await ChatAttachmentService.findPendingForMember(
          roomId,
          attachmentId,
          userId,
          guestId,
        );
        if (!attachment) {
          callback({ success: false, message: "Attachment is unavailable or already sent." });
          return;
        }
        messageContent = JSON.stringify({
          ...ChatAttachmentService.describe(attachment),
          ...(caption ? { caption } : {}),
        });
      }

      const message = await MessageService.sendMessage(
        {
          room_id: roomId,
          content: messageContent,
          message_type: messageType,
          parent_id: parentId,
        },
        userId,
        guestId,
        username,
      );
      if (attachmentId) {
        await ChatAttachmentService.attachToMessage(attachmentId, message.id);
      }

      console.log("✅ Message sent, broadcasting to room:", roomId);

      // Broadcast to everyone in the room including sender
      this.io.to(roomId).emit(SOCKET_EVENTS.CHAT_RECEIVE, {
        ...message,
        timestamp: new Date(),
      });
      callback({ success: true, data: message });

      if (message.messageType === "chat") {
        try {
          const room = await RoomModel.findById(roomId);
          if (room) {
            const notificationRoom = getChatNotificationRoom(roomId);
            const [participants, subscribedSockets] = await Promise.all([
              ParticipantModel.findByRoom(roomId),
              this.io.in(notificationRoom).fetchSockets(),
            ]);
            const activeUserIds = new Set(
              participants
                .filter((participant) => participant.user_id !== null)
                .map((participant) => String(participant.user_id)),
            );
            const activeGuestIds = new Set(
              participants
                .filter((participant) => participant.guest_id)
                .map((participant) => participant.guest_id),
            );
            const notification = { message, roomName: room.name };
            for (const recipient of subscribedSockets) {
              const isActiveMember =
                (recipient.data?.userId &&
                  activeUserIds.has(String(recipient.data.userId))) ||
                (recipient.data?.guestId &&
                  activeGuestIds.has(recipient.data.guestId));
              const isSender =
                (socket.userId &&
                  String(recipient.data?.userId) === String(socket.userId)) ||
                (socket.guestId &&
                  recipient.data?.guestId === socket.guestId);
              if (isActiveMember && !isSender) {
                this.io.to(recipient.id).emit("chat:notification", notification);
              }
            }
          } else {
            console.warn("Could not notify collaboration members: room not found", roomId);
          }
        } catch (notificationError) {
          console.error("Could not broadcast collaboration chat notification:", notificationError);
        }
      }

    } catch (error) {
      console.error("❌ Chat message error:", error);
      callback({
        success: false,
        message: error.message || "Failed to send message",
      });
    }
  }

  async handleTyping(socket, data) {
    try {
      const { roomId, isTyping } = data;

      await this.requireActiveRoomMember(socket, roomId);

      socket.to(roomId).emit(SOCKET_EVENTS.CHAT_TYPING, {
        userId: socket.userId,
        guestId: socket.guestId,
        username: socket.username,
        isTyping,
        timestamp: new Date(),
      });
    } catch (error) {
      console.warn("Typing event rejected:", error.message);
    }
  }

  async handleReaction(socket, data, callback) {
    try {
      const { messageId, reaction, action = "add" } = data;
      if (typeof reaction !== "string" || !reaction.trim() || [...reaction].length > 16) {
        throw new Error("Invalid reaction");
      }
      const target = await this.requireMessageInSocketRoom(socket, messageId);
      if (target.deleted_at) throw new Error("Deleted messages cannot be reacted to");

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

      this.io.to(target.room_id).emit("chat:reaction:sync", {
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
      const target = await this.requireMessageInSocketRoom(socket, messageId);
      const participant = await this.requireActiveRoomMember(socket, target.room_id);
      const isAuthor =
        (socket.userId != null && String(target.user_id) === String(socket.userId)) ||
        (socket.guestId != null && target.guest_id === socket.guestId);
      if (!isAuthor && !["owner", "editor"].includes(participant.role)) {
        throw new Error("Only the author, owner, or editor can pin this message");
      }

      const message = await MessageService.togglePin(
        messageId,
        socket.userId,
        socket.guestId,
        participant.role,
      );

      this.io.to(target.room_id).emit("chat:pin:sync", {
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
      const message = await this.requireMessageInSocketRoom(socket, messageId);

      const deleted = await MessageService.deleteMessage(
        messageId,
        socket.userId,
        socket.guestId,
      );

      this.io.to(message.room_id).emit("chat:delete:sync", {
        message: deleted,
        deletedBy: socket.username,
        timestamp: new Date(),
      });

      callback({ success: true });
    } catch (error) {
      console.error("Delete message error:", error);
      callback({ success: false, message: error.message });
    }
  }

  async handleEdit(socket, data, callback) {
    try {
      const { messageId, content } = data;
      await this.requireMessageInSocketRoom(socket, messageId);
      if (typeof content !== "string" || !content.trim() || content.length > 10000) {
        throw new Error("Message must be between 1 and 10000 characters");
      }
      const message = await MessageService.editMessage(
        messageId,
        content,
        socket.userId,
        socket.guestId,
      );
      this.io.to(message.roomId).emit("chat:edit:sync", { message });
      callback({ success: true, data: message });
    } catch (error) {
      console.error("Edit message error:", error);
      callback({ success: false, message: error.message });
    }
  }

  async handleGetHistory(socket, data, callback) {
    try {
      const { roomId, limit = 100, offset = 0, messageId } = data;

      await this.requireActiveRoomMember(socket, roomId);

      const boundedLimit = Math.max(1, Math.min(100, Number(limit) || 50));
      const boundedOffset = Math.max(0, Number(offset) || 0);
      const messages = messageId
        ? await MessageService.getMessagesAround(roomId, messageId, boundedLimit)
        : await MessageService.getMessages(roomId, boundedLimit, boundedOffset);

      callback({ success: true, data: messages });
    } catch (error) {
      console.error("Get history error:", error);
      callback({ success: false, message: error.message });
    }
  }

  async handleSearch(socket, data, callback) {
    try {
      const { roomId, term, senderUserId, senderGuestId, from, to } = data;
      await this.requireActiveRoomMember(socket, roomId);
      if (typeof term !== "string" || term.trim().length < 2 || term.length > 100) {
        throw new Error("Search text must be between 2 and 100 characters");
      }
      if (
        (from != null && !isValidSearchDate(from)) ||
        (to != null && !isValidSearchDate(to)) ||
        (from && to && from > to)
      ) {
        throw new Error("Choose a valid date range");
      }
      const results = await MessageService.searchMessages(
        roomId,
        term.trim(),
        senderUserId ?? null,
        senderGuestId ?? null,
        from || null,
        to || null,
      );
      callback({ success: true, data: results });
    } catch (error) {
      callback({ success: false, message: error.message });
    }
  }

  async handleGetPinned(socket, data, callback) {
    try {
      const { roomId } = data;
      await this.requireActiveRoomMember(socket, roomId);
      const messages = await MessageService.getPinnedMessages(roomId);
      callback({ success: true, data: messages });
    } catch (error) {
      callback({ success: false, message: error.message });
    }
  }

  async handleMarkRead(socket, data, callback) {
    try {
      const { roomId } = data;
      await this.requireActiveRoomMember(socket, roomId);
      const receipt = await MessageService.markRead(
        roomId,
        socket.userId,
        socket.guestId,
        socket.username,
      );
      socket.to(roomId).emit("chat:read:sync", receipt);
      callback({ success: true, data: receipt });
    } catch (error) {
      callback({ success: false, message: error.message });
    }
  }

  async handleGetReads(socket, data, callback) {
    try {
      const { roomId } = data;
      await this.requireActiveRoomMember(socket, roomId);
      const receipts = await MessageService.getReadReceipts(roomId);
      callback({ success: true, data: receipts });
    } catch (error) {
      callback({ success: false, message: error.message });
    }
  }
}
