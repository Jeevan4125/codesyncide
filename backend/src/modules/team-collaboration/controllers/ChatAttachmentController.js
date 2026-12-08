import { ChatAttachmentService, MAX_CHAT_ATTACHMENT_BYTES } from "../services/ChatAttachmentService.js";

export const uploadChatAttachment = async (req, res) => {
  try {
    if (!Buffer.isBuffer(req.body)) {
      return res.status(400).json({ success: false, message: "Expected a binary file upload." });
    }
    if (req.body.length > MAX_CHAT_ATTACHMENT_BYTES) {
      return res.status(413).json({ success: false, message: "Files are limited to 10 MB." });
    }
    let fileName;
    try {
      fileName = decodeURIComponent(req.get("x-file-name") || "");
    } catch {
      return res.status(400).json({ success: false, message: "Invalid file name." });
    }
    const attachment = await ChatAttachmentService.save({
      roomId: req.params.roomId,
      userId: req.user?.id,
      guestId: req.guestId,
      fileName,
      buffer: req.body,
    });
    return res.status(201).json({ success: true, data: attachment });
  } catch (error) {
    console.error("Chat attachment upload failed:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Could not upload this attachment.",
    });
  }
};

export const downloadChatAttachment = async (req, res) => {
  try {
    const attachment = await ChatAttachmentService.findForDownload(
      req.params.roomId,
      req.params.attachmentId,
    );
    if (!attachment) {
      return res.status(404).json({ success: false, message: "Attachment not found." });
    }
    const isUploader =
      (req.user?.id != null &&
        String(attachment.uploader_user_id) === String(req.user.id)) ||
      (req.guestId != null && attachment.uploader_guest_id === req.guestId);
    if (!attachment.message_id && !isUploader) {
      return res.status(404).json({ success: false, message: "Attachment not found." });
    }

    const buffer = await ChatAttachmentService.read(attachment);
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Length", String(buffer.length));
    res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(attachment.original_name)}`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(buffer);
  } catch (error) {
    console.error("Chat attachment download failed:", error);
    return res.status(500).json({ success: false, message: "Could not download this attachment." });
  }
};

export const discardChatAttachment = async (req, res) => {
  try {
    const discarded = await ChatAttachmentService.discardPending(
      req.params.roomId,
      req.params.attachmentId,
      req.user?.id,
      req.guestId,
    );
    if (!discarded) {
      return res.status(404).json({ success: false, message: "Pending attachment not found." });
    }
    return res.status(204).end();
  } catch (error) {
    console.error("Chat attachment cleanup failed:", error);
    return res.status(500).json({ success: false, message: "Could not remove the pending attachment." });
  }
};
