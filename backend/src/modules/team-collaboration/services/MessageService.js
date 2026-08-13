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

    // Log activity
    await ActivityModel.create({
      room_id: data.room_id,
      user_id: userId || null,
      guest_id: guestId || null,
      username,
      activity_type: "message_sent",
      details: { message_id: message.id },
    });

    return formatMessage(message);
  }

  static async getMessages(roomId, limit = 100, offset = 0) {
    const messages = await MessageModel.findByRoom(roomId, limit, offset);
    return messages.map(formatMessage);
  }

  static async getPinnedMessages(roomId) {
    const messages = await MessageModel.findPinned(roomId);
    return messages.map(formatMessage);
  }

  static async togglePin(messageId) {
    const message = await MessageModel.togglePin(messageId);
    return formatMessage(message);
  }

  static async deleteMessage(messageId, userId) {
    const message = await MessageModel.findById(messageId);
    if (!message) {
      throw new Error("Message not found");
    }

    // Only allow deletion if user is message author
    if (message.user_id !== userId) {
      throw new Error("Not authorized to delete this message");
    }

    await MessageModel.delete(messageId);
    return { success: true };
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
