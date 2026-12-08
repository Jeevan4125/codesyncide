import { randomUUID } from "crypto";
import { mkdir, readFile, rm, writeFile } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { getOne, insert, query } from "../../../config/database.js";

export const MAX_CHAT_ATTACHMENT_BYTES = 10 * 1024 * 1024;

const MIME_TYPES = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  pdf: "application/pdf",
  zip: "application/zip",
  txt: "text/plain",
  md: "text/markdown",
  js: "text/javascript",
  jsx: "text/javascript",
  ts: "text/typescript",
  tsx: "text/typescript",
  py: "text/x-python",
  java: "text/x-java-source",
  c: "text/x-c",
  h: "text/x-c",
  cpp: "text/x-c++",
  css: "text/css",
  html: "text/html",
  json: "application/json",
  sql: "application/sql",
  xml: "application/xml",
  yml: "text/yaml",
  yaml: "text/yaml",
  log: "text/plain",
};

const allowedExtensions = new Set(Object.keys(MIME_TYPES));
const storageDirectory =
  process.env.COLLABORATION_CHAT_UPLOAD_DIR ||
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../uploads/chat");

const safeName = (name) =>
  path
    .basename(name.replace(/\\/g, "/"))
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 180);

const matchesSignature = (extension, buffer) => {
  if (extension === "pdf") return buffer.subarray(0, 5).toString() === "%PDF-";
  if (extension === "zip") return buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  if (extension === "png") return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (extension === "jpg" || extension === "jpeg") return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (extension === "gif") return ["GIF87a", "GIF89a"].includes(buffer.subarray(0, 6).toString());
  if (extension === "webp") return buffer.subarray(0, 4).toString() === "RIFF" && buffer.subarray(8, 12).toString() === "WEBP";
  return true;
};

const formatAttachment = (row) => ({
  id: row.id,
  roomId: row.room_id,
  originalName: row.original_name,
  mimeType: row.mime_type,
  size: Number(row.byte_size),
  createdAt: row.created_at,
});

export class ChatAttachmentService {
  static async ensureSchema() {
    await query("ALTER TABLE room_messages ADD COLUMN IF NOT EXISTS is_edited BOOLEAN NOT NULL DEFAULT FALSE");
    await query("ALTER TABLE room_messages ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP");
    await query("ALTER TABLE room_messages DROP CONSTRAINT IF EXISTS room_messages_message_type_check");
    await query(`
      ALTER TABLE room_messages ADD CONSTRAINT room_messages_message_type_check
      CHECK (message_type IN ('chat', 'system', 'announcement', 'attachment'))
    `);
    await query(`
      CREATE TABLE IF NOT EXISTS room_message_attachments (
        id UUID PRIMARY KEY,
        room_id TEXT NOT NULL REFERENCES collaboration_rooms(id) ON DELETE CASCADE,
        uploader_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        uploader_guest_id TEXT,
        message_id TEXT REFERENCES room_messages(id) ON DELETE SET NULL,
        original_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        byte_size BIGINT NOT NULL,
        storage_key UUID NOT NULL UNIQUE,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await query(
      "CREATE INDEX IF NOT EXISTS idx_room_message_attachments_room ON room_message_attachments(room_id, created_at)",
    );
  }

  static async save({ roomId, userId, guestId, fileName, buffer }) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw Object.assign(new Error("Choose a non-empty file to upload."), { statusCode: 400 });
    }
    if (buffer.length > MAX_CHAT_ATTACHMENT_BYTES) {
      throw Object.assign(new Error("Files are limited to 10 MB."), { statusCode: 413 });
    }
    const originalName = safeName(fileName);
    const extension = path.extname(originalName).slice(1).toLowerCase();
    if (!originalName || !allowedExtensions.has(extension)) {
      throw Object.assign(new Error("This file type is not supported."), { statusCode: 415 });
    }
    if (!matchesSignature(extension, buffer)) {
      throw Object.assign(new Error("The file content does not match its file type."), { statusCode: 415 });
    }

    const id = randomUUID();
    const storageKey = randomUUID();
    const filePath = path.join(storageDirectory, storageKey);
    await mkdir(storageDirectory, { recursive: true });
    try {
      await writeFile(filePath, buffer, { flag: "wx" });
      const row = await insert(
        `INSERT INTO room_message_attachments
          (id, room_id, uploader_user_id, uploader_guest_id, original_name,
           mime_type, byte_size, storage_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          id,
          roomId,
          userId ?? null,
          guestId ?? null,
          originalName,
          MIME_TYPES[extension],
          buffer.length,
          storageKey,
        ],
      );
      return formatAttachment(row);
    } catch (error) {
      await rm(filePath, { force: true });
      throw error;
    }
  }

  static async findForDownload(roomId, attachmentId) {
    return await getOne(
      `SELECT a.* FROM room_message_attachments a
       LEFT JOIN room_messages m ON m.id = a.message_id
       WHERE a.room_id = $1 AND a.id = $2
         AND (a.message_id IS NULL OR m.deleted_at IS NULL)`,
      [roomId, attachmentId],
    );
  }

  static async findPendingForMember(roomId, attachmentId, userId, guestId) {
    return await getOne(
      `SELECT * FROM room_message_attachments
       WHERE room_id = $1 AND id = $2 AND message_id IS NULL
         AND uploader_user_id IS NOT DISTINCT FROM $3
         AND uploader_guest_id IS NOT DISTINCT FROM $4`,
      [roomId, attachmentId, userId ?? null, guestId ?? null],
    );
  }

  static async attachToMessage(attachmentId, messageId) {
    const result = await query(
      `UPDATE room_message_attachments SET message_id = $2
       WHERE id = $1 AND message_id IS NULL`,
      [attachmentId, messageId],
    );
    if (result.rowCount !== 1) {
      throw new Error("Attachment is already attached to a message.");
    }
  }

  static async discardPending(roomId, attachmentId, userId, guestId) {
    const row = await this.findPendingForMember(roomId, attachmentId, userId, guestId);
    if (!row) return false;
    await rm(path.join(storageDirectory, row.storage_key));
    const result = await query(
      `DELETE FROM room_message_attachments WHERE room_id = $1 AND id = $2 AND message_id IS NULL`,
      [roomId, attachmentId],
    );
    return result.rowCount === 1;
  }

  static async read(row) {
    const filePath = path.join(storageDirectory, row.storage_key);
    return await readFile(filePath);
  }

  static describe(row) {
    return formatAttachment(row);
  }
}
