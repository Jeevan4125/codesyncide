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
              'username', COALESCE((
                SELECT p.username FROM room_participants p
                WHERE p.room_id = m.room_id AND p.left_at IS NULL
                  AND ((r.user_id IS NOT NULL AND p.user_id = r.user_id)
                    OR (r.guest_id IS NOT NULL AND p.guest_id = r.guest_id))
                ORDER BY p.last_active DESC LIMIT 1
              ), 'Member'),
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
              'username', COALESCE((
                SELECT p.username FROM room_participants p
                WHERE p.room_id = m.room_id AND p.left_at IS NULL
                  AND ((r.user_id IS NOT NULL AND p.user_id = r.user_id)
                    OR (r.guest_id IS NOT NULL AND p.guest_id = r.guest_id))
                ORDER BY p.last_active DESC LIMIT 1
              ), 'Member'),
              'created_at', r.created_at
            )
          ) FROM message_reactions r WHERE r.message_id = m.id),
          '[]'
        ) as reactions
       FROM room_messages m
       WHERE m.room_id = $1
       ORDER BY m.created_at DESC
       LIMIT $2 OFFSET $3`,
      [roomId, limit, offset]
    );
    
    return results || [];
  },

  async findAroundMessage(roomId, messageId, limit = 100) {
    const sideLimit = Math.max(1, Math.floor(limit / 2));
    return await getAll(
      `WITH target AS (
         SELECT created_at, id FROM room_messages
         WHERE room_id = $1 AND id = $2
       ), older AS (
         SELECT m.* FROM room_messages m, target t
         WHERE m.room_id = $1
           AND (m.created_at < t.created_at OR (m.created_at = t.created_at AND m.id <= t.id))
         ORDER BY m.created_at DESC, m.id DESC
         LIMIT $3
       ), newer AS (
         SELECT m.* FROM room_messages m, target t
         WHERE m.room_id = $1
           AND (m.created_at > t.created_at OR (m.created_at = t.created_at AND m.id > t.id))
         ORDER BY m.created_at ASC, m.id ASC
         LIMIT $3
       )
       SELECT surrounding.*,
         COALESCE(
           (SELECT json_agg(
             json_build_object(
               'id', r.id,
               'user_id', r.user_id,
               'guest_id', r.guest_id,
               'reaction', r.reaction,
               'username', COALESCE((
                 SELECT p.username FROM room_participants p
                 WHERE p.room_id = surrounding.room_id AND p.left_at IS NULL
                   AND ((r.user_id IS NOT NULL AND p.user_id = r.user_id)
                     OR (r.guest_id IS NOT NULL AND p.guest_id = r.guest_id))
                 ORDER BY p.last_active DESC LIMIT 1
               ), 'Member'),
               'created_at', r.created_at
             )
           ) FROM message_reactions r WHERE r.message_id = surrounding.id),
           '[]'
         ) AS reactions
       FROM (
         SELECT * FROM older
         UNION ALL
         SELECT * FROM newer
       ) surrounding
       ORDER BY surrounding.created_at ASC, surrounding.id ASC`,
      [roomId, messageId, sideLimit]
    );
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
              'username', COALESCE((
                SELECT p.username FROM room_participants p
                WHERE p.room_id = m.room_id AND p.left_at IS NULL
                  AND ((r.user_id IS NOT NULL AND p.user_id = r.user_id)
                    OR (r.guest_id IS NOT NULL AND p.guest_id = r.guest_id))
                ORDER BY p.last_active DESC LIMIT 1
              ), 'Member'),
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
      'UPDATE room_messages SET content = $1, is_edited = TRUE, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND deleted_at IS NULL RETURNING *',
      [content, id]
    );
    return result || null;
  },

  async softDelete(id) {
    return await update(
      `UPDATE room_messages
       SET content = '', deleted_at = CURRENT_TIMESTAMP, is_pinned = FALSE,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING *`,
      [id],
    );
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
    if (userId != null) {
      await insert(
        `INSERT INTO message_reactions
          (id, message_id, user_id, guest_id, reaction, created_at)
         VALUES ($1, $2, $3, NULL, $4, CURRENT_TIMESTAMP)
         ON CONFLICT (message_id, user_id, reaction)
         WHERE user_id IS NOT NULL DO NOTHING
         RETURNING id`,
        [id, messageId, userId, reaction],
      );
    } else {
      await insert(
        `INSERT INTO message_reactions
          (id, message_id, user_id, guest_id, reaction, created_at)
         VALUES ($1, $2, NULL, $3, $4, CURRENT_TIMESTAMP)
         ON CONFLICT (message_id, guest_id, reaction)
         WHERE guest_id IS NOT NULL DO NOTHING
         RETURNING id`,
        [id, messageId, guestId, reaction],
      );
    }

    return this.findById(messageId);
  },

  async removeReaction(messageId, userId, guestId, reaction) {
    await deleteQuery(
      'DELETE FROM message_reactions WHERE message_id = $1 AND user_id IS NOT DISTINCT FROM $2 AND guest_id IS NOT DISTINCT FROM $3 AND reaction = $4',
      [messageId, userId || null, guestId || null, reaction]
    );
    return this.findById(messageId);
  },

  async search(roomId, term, senderUserId = null, senderGuestId = null, from = null, to = null) {
    return await getAll(
      `SELECT m.* FROM room_messages m
       WHERE m.room_id = $1 AND m.deleted_at IS NULL
         AND m.content ILIKE $2
         AND ($3::integer IS NULL OR m.user_id = $3)
         AND ($4::text IS NULL OR m.guest_id = $4)
         AND ($5::date IS NULL OR m.created_at >= $5::date)
         AND ($6::date IS NULL OR m.created_at < $6::date + INTERVAL '1 day')
       ORDER BY m.created_at DESC
       LIMIT 50`,
      [roomId, `%${term}%`, senderUserId, senderGuestId, from, to],
    );
  },

  async markRead(roomId, userId, guestId, username) {
    if (userId != null) {
      return await update(
        `INSERT INTO room_message_reads (room_id, user_id, username, last_read_at)
         VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
         ON CONFLICT (room_id, user_id) WHERE user_id IS NOT NULL
         DO UPDATE SET username = EXCLUDED.username, last_read_at = CURRENT_TIMESTAMP
         RETURNING room_id, user_id, guest_id, username, last_read_at`,
        [roomId, userId, username],
      );
    }

    return await update(
      `INSERT INTO room_message_reads (room_id, guest_id, username, last_read_at)
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
       ON CONFLICT (room_id, guest_id) WHERE guest_id IS NOT NULL
       DO UPDATE SET username = EXCLUDED.username, last_read_at = CURRENT_TIMESTAMP
       RETURNING room_id, user_id, guest_id, username, last_read_at`,
      [roomId, guestId, username],
    );
  },

  async getReadReceipts(roomId) {
    return await getAll(
      `SELECT user_id, guest_id, username, last_read_at
       FROM room_message_reads
       WHERE room_id = $1
       ORDER BY last_read_at DESC`,
      [roomId],
    );
  },
};