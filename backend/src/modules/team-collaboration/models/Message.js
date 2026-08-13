// backend/src/modules/team-collaboration/models/Message.js
import { getOne, getAll, insert, update, deleteQuery } from "../../../config/database.js";
import { generateMessageId } from "../utils/formatters.js";
import { MESSAGE_TYPES } from '../constants/index.js';

export const MessageModel = {
  async create(data) {
    const id = generateMessageId();
    
    const result = await insert(
      `INSERT INTO room_messages (
        id, room_id, user_id, guest_id, username, content, message_type,
        parent_id, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      RETURNING *`,
      [
        id,
        data.room_id,
        data.user_id || null,
        data.guest_id || null,
        data.username,
        data.content,
        data.message_type || MESSAGE_TYPES.CHAT,
        data.parent_id || null,
      ]
    );
    
    return result || null;
  },

  async findById(id) {
    const result = await getOne(
      `SELECT m.*, 
        COALESCE(
          (SELECT json_agg(
            json_build_object(
              'id', r.id,
              'user_id', r.user_id,
              'guest_id', r.guest_id,
              'reaction', r.reaction,
              'created_at', r.created_at
            )
          ) FROM message_reactions r WHERE r.message_id = m.id),
          '[]'
        ) as reactions,
        COALESCE(
          (SELECT json_agg(
            json_build_object(
              'id', r.id,
              'user_id', r.user_id,
              'guest_id', r.guest_id,
              'username', r.username,
              'content', r.content,
              'created_at', r.created_at
            )
          ) FROM room_messages r WHERE r.parent_id = m.id),
          '[]'
        ) as replies
       FROM room_messages m WHERE m.id = $1`,
      [id]
    );
    
    return result || null;
  },

  async findByRoom(roomId, limit = 100, offset = 0) {
    const results = await getAll(
      `SELECT m.*,
        COALESCE(
          (SELECT json_agg(
            json_build_object(
              'id', r.id,
              'user_id', r.user_id,
              'guest_id', r.guest_id,
              'reaction', r.reaction,
              'created_at', r.created_at
            )
          ) FROM message_reactions r WHERE r.message_id = m.id),
          '[]'
        ) as reactions
       FROM room_messages m
       WHERE m.room_id = $1 AND m.parent_id IS NULL
       ORDER BY m.created_at DESC
       LIMIT $2 OFFSET $3`,
      [roomId, limit, offset]
    );
    
    return results || [];
  },

  async findPinned(roomId) {
    const results = await getAll(
      `SELECT m.*,
        COALESCE(
          (SELECT json_agg(
            json_build_object(
              'id', r.id,
              'user_id', r.user_id,
              'guest_id', r.guest_id,
              'reaction', r.reaction,
              'created_at', r.created_at
            )
          ) FROM message_reactions r WHERE r.message_id = m.id),
          '[]'
        ) as reactions
       FROM room_messages m
       WHERE m.room_id = $1 AND m.is_pinned = true
       ORDER BY m.created_at DESC`,
      [roomId]
    );
    
    return results || [];
  },

  async updateContent(id, content) {
    const result = await update(
      'UPDATE room_messages SET content = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      [content, id]
    );
    return result || null;
  },

  async togglePin(id) {
    const msg = await this.findById(id);
    if (!msg) throw new Error('Message not found');
    
    const result = await update(
      'UPDATE room_messages SET is_pinned = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      [!msg.is_pinned, id]
    );
    return result || null;
  },

  async delete(id) {
    await deleteQuery('DELETE FROM room_messages WHERE id = $1', [id]);
    return { success: true };
  },

  async addReaction(messageId, userId, guestId, reaction) {
    const id = generateMessageId();
    
    await insert(
      'INSERT INTO message_reactions (id, message_id, user_id, guest_id, reaction, created_at) VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)',
      [id, messageId, userId || null, guestId || null, reaction]
    );
    
    return this.findById(messageId);
  },

  async removeReaction(messageId, userId, guestId, reaction) {
    await deleteQuery(
      'DELETE FROM message_reactions WHERE message_id = $1 AND user_id = $2 AND guest_id = $3 AND reaction = $4',
      [messageId, userId || null, guestId || null, reaction]
    );
    return this.findById(messageId);
  },
};