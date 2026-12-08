import { MessageService } from "../services/MessageService.js";
import { validateMessage } from "../utils/validators.js";

export const sendMessage = async (req, res) => {
  try {
    const { roomId } = req.params;
    const userId = req.user.id;
    const username = req.user.full_name || req.user.username || "User";

    const validation = validateMessage({ ...req.body, room_id: roomId });
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        errors: validation.error,
      });
    }
    if (validation.data.message_type === "attachment") {
      return res.status(400).json({
        success: false,
        message: "Attachments must be sent through the authorized room chat connection.",
      });
    }

    console.log("📝 Sending message:", validation.data);
    console.log("User:", userId, username);

    const message = await MessageService.sendMessage(
      validation.data,
      userId,
      null,
      username,
    );

    console.log("✅ Message sent:", message);

    return res.status(201).json({
      success: true,
      data: message,
    });
  } catch (error) {
    console.error("Send message error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to send message",
    });
  }
};

export const getMessages = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { limit = 100, offset = 0 } = req.query;

    const messages = await MessageService.getMessages(
      roomId,
      parseInt(limit),
      parseInt(offset),
    );

    return res.status(200).json({
      success: true,
      data: messages,
    });
  } catch (error) {
    console.error("Get messages error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to get messages",
    });
  }
};

export const getPinnedMessages = async (req, res) => {
  try {
    const { roomId } = req.params;

    const messages = await MessageService.getPinnedMessages(roomId);

    return res.status(200).json({
      success: true,
      data: messages,
    });
  } catch (error) {
    console.error("Get pinned messages error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to get pinned messages",
    });
  }
};

export const togglePin = async (req, res) => {
  try {
    const { messageId } = req.params;

    const message = await MessageService.togglePin(
      messageId,
      req.user?.id,
      null,
      req.roomParticipant?.role,
    );

    return res.status(200).json({
      success: true,
      data: message,
    });
  } catch (error) {
    console.error("Toggle pin error:", error);
    return res.status(error.message?.includes("Only the author") ? 403 : 400).json({
      success: false,
      message: error.message || "Failed to toggle pin",
    });
  }
};

export const deleteMessage = async (req, res) => {
  try {
    const { messageId } = req.params;
    const userId = req.user.id;

    await MessageService.deleteMessage(messageId, userId);

    return res.status(200).json({
      success: true,
      message: "Message deleted successfully",
    });
  } catch (error) {
    console.error("Delete message error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to delete message",
    });
  }
};

export const addReaction = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { reaction } = req.body;
    const userId = req.user.id;

    if (!reaction) {
      return res.status(400).json({
        success: false,
        message: "Reaction is required",
      });
    }

    const message = await MessageService.addReaction(
      messageId,
      userId,
      null,
      reaction,
    );

    return res.status(200).json({
      success: true,
      data: message,
    });
  } catch (error) {
    console.error("Add reaction error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to add reaction",
    });
  }
};

export const removeReaction = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { reaction } = req.body;
    const userId = req.user.id;

    if (!reaction) {
      return res.status(400).json({
        success: false,
        message: "Reaction is required",
      });
    }

    const message = await MessageService.removeReaction(
      messageId,
      userId,
      null,
      reaction,
    );

    return res.status(200).json({
      success: true,
      data: message,
    });
  } catch (error) {
    console.error("Remove reaction error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to remove reaction",
    });
  }
};
