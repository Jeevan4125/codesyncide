import { MessageModel } from "../models/Message.js";
import { ActivityModel } from "../models/Activity.js";
import { formatMessage } from "../utils/formatters.js";
import { MESSAGE_TYPES } from "../constants/index.js";

export class MessageService {
  static async sendMessage(data, userId, guestId, username) {
    console.log("📝 MessageService.sendMessage called with:", {
      data,
      userId,
      guestId,
      username,
    });

    const message = await MessageModel.create({
      ...data,
      user_id: userId || null,
      guest_id: guestId || null,
      username,
    });

    console.log("✅ Message created:", message);

    void ActivityModel.create({
      room_id: data.room_id,
      user_id: userId || null,
      guest_id: guestId || null,
      username,
      activity_type: "message_sent",
      details: { message_id: message.id },
    }).catch((error) => {
      console.error("Could not record chat message activity:", error);
    });

    return formatMessage(message);
  }

  static async getMessages(roomId, limit = 100, offset = 0) {
    const messages = await MessageModel.findByRoom(roomId, limit, offset);
    return messages.map(formatMessage);
  }

  static async getMessagesAround(roomId, messageId, limit = 100) {
    const messages = await MessageModel.findAroundMessage(
      roomId,
      messageId,
      limit,
    );
    return messages.map(formatMessage);
  }

  static async searchMessages(roomId, term, senderUserId, senderGuestId, from, to) {
    const messages = await MessageModel.search(
      roomId,
      term,
      senderUserId,
      senderGuestId,
      from,
      to,
    );
    return messages.map(formatMessage);
  }

  static async getPinnedMessages(roomId) {
    const messages = await MessageModel.findPinned(roomId);
    return messages.map(formatMessage);
  }

  static async markRead(roomId, userId, guestId, username) {
    const receipt = await MessageModel.markRead(roomId, userId, guestId, username);
    return {
      roomId: receipt.room_id,
      userId: receipt.user_id,
      guestId: receipt.guest_id,
      username: receipt.username,
      lastReadAt: receipt.last_read_at,
    };
  }

  static async getReadReceipts(roomId) {
    const receipts = await MessageModel.getReadReceipts(roomId);
    return receipts.map((receipt) => ({
      userId: receipt.user_id,
      guestId: receipt.guest_id,
      username: receipt.username,
      lastReadAt: receipt.last_read_at,
    }));
  }

  static async togglePin(messageId, userId, guestId, participantRole) {
    const existing = await MessageModel.findById(messageId);
    if (!existing) throw new Error("Message not found");
    const isAuthor = userId != null
      ? String(existing.user_id) === String(userId)
      : guestId != null && existing.guest_id === guestId;
    if (!isAuthor && !["owner", "editor"].includes(participantRole)) {
      throw new Error("Only the author, owner, or editor can pin this message");
    }
    const message = await MessageModel.togglePin(messageId);
    return formatMessage(message);
  }

  static async editMessage(messageId, content, userId, guestId) {
    const message = await MessageModel.findById(messageId);
    if (!message) {
      throw new Error("Message not found");
    }

    const isAuthor = userId != null
      ? String(message.user_id) === String(userId)
      : guestId != null && message.guest_id === guestId;
    if (!isAuthor) {
      throw new Error("You can only edit your own messages");
    }
    if (message.message_type === "attachment") {
      throw new Error("Attachments cannot be edited");
    }
    if (message.deleted_at) throw new Error("Deleted messages cannot be edited");
    const updated = await MessageModel.updateContent(messageId, content.trim());
    return formatMessage(updated);
  }

  static async deleteMessage(messageId, userId, guestId) {
    const message = await MessageModel.findById(messageId);
    if (!message) throw new Error("Message not found");
    const isAuthor = userId != null
      ? String(message.user_id) === String(userId)
      : guestId != null && message.guest_id === guestId;
    if (!isAuthor) {
      throw new Error("You can only delete your own messages");
    }
    const deleted = await MessageModel.softDelete(messageId);
    return formatMessage(deleted);
  }

  static async addReaction(messageId, userId, guestId, reaction) {
    const message = await MessageModel.addReaction(
      messageId,
      userId || null,
      guestId || null,
      reaction,
    );
    return formatMessage(message);
  }

  static async removeReaction(messageId, userId, guestId, reaction) {
    const message = await MessageModel.removeReaction(
      messageId,
      userId || null,
      guestId || null,
      reaction,
    );
    return formatMessage(message);
  }
}
