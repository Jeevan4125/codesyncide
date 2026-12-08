// backend/src/modules/team-collaboration/models/Participant.js
import { getOne, getAll, insert, update, deleteQuery } from "../../../config/database.js";
import { v4 as uuidv4 } from 'uuid';
import { PARTICIPANT_STATUS } from '../constants/index.js';

export const ParticipantModel = {
  async create(data) {
    const id = uuidv4();
    
    console.log('📝 [ParticipantModel.create] Creating participant:', data);
    
    const result = await insert(
      `INSERT INTO room_participants (
        id, room_id, user_id, guest_id, username, role, status, joined_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
      RETURNING *`,
      [
        id,
        data.room_id,
        data.user_id || null,
        data.guest_id || null,
        data.username,
        data.role || 'editor',
        PARTICIPANT_STATUS.ONLINE,
      ]
    );
    
    console.log('✅ [ParticipantModel.create] Participant created:', result);
    return result;
  },

  async findById(id) {
    return await getOne(
      'SELECT * FROM room_participants WHERE id = $1',
      [id]
    );
  },

  async findActiveByIdInRoom(id, roomId) {
    return await getOne(
      'SELECT * FROM room_participants WHERE id = $1 AND room_id = $2 AND left_at IS NULL',
      [id, roomId]
    );
  },

  async findByRoomAndUser(roomId, userId) {
    return await getOne(
      'SELECT * FROM room_participants WHERE room_id = $1 AND user_id = $2',
      [roomId, userId]
    );
  },

  async findActiveByRoomAndUser(roomId, userId) {
    return await getOne(
      'SELECT * FROM room_participants WHERE room_id = $1 AND user_id = $2 AND left_at IS NULL',
      [roomId, userId]
    );
  },

  async findByRoomAndGuest(roomId, guestId) {
    return await getOne(
      'SELECT * FROM room_participants WHERE room_id = $1 AND guest_id = $2',
      [roomId, guestId]
    );
  },

  async findActiveByRoomAndGuest(roomId, guestId) {
    return await getOne(
      'SELECT * FROM room_participants WHERE room_id = $1 AND guest_id = $2 AND left_at IS NULL',
      [roomId, guestId]
    );
  },

  async findByRoom(roomId) {
    return await getAll(
      `SELECT * FROM room_participants WHERE room_id = $1 AND left_at IS NULL
       ORDER BY 
         CASE role 
           WHEN 'owner' THEN 1 
           WHEN 'editor' THEN 2 
           WHEN 'viewer' THEN 3 
         END, 
         joined_at ASC`,
      [roomId]
    );
  },

  async findActiveRoomIdsByUser(userId) {
    return await getAll(
      'SELECT DISTINCT room_id FROM room_participants WHERE user_id = $1 AND left_at IS NULL',
      [userId]
    );
  },

  async findActiveRoomIdsByGuest(guestId) {
    return await getAll(
      'SELECT DISTINCT room_id FROM room_participants WHERE guest_id = $1 AND left_at IS NULL',
      [guestId]
    );
  },

  async updateStatus(id, status) {
    const result = await update(
      'UPDATE room_participants SET status = $1, is_typing = FALSE, last_active = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      [status, id]
    );
    return result || null;
  },

  async updateCurrentFile(id, currentFile) {
    const result = await update(
      'UPDATE room_participants SET current_file = $1, last_active = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      [currentFile, id]
    );
    return result || null;
  },

  async updateCursor(id, cursorPosition) {
    const result = await update(
      'UPDATE room_participants SET cursor_position = $1, last_active = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      [cursorPosition, id]
    );
    return result || null;
  },

  async updateTyping(id, isTyping) {
    const result = await update(
      'UPDATE room_participants SET is_typing = $1, last_active = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      [isTyping ? true : false, id]
    );
    return result || null;
  },

  async updateRole(id, role) {
    const result = await update(
      'UPDATE room_participants SET role = $1, last_active = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      [role, id]
    );
    return result || null;
  },

  async rejoin(id) {
    const result = await update(
      'UPDATE room_participants SET status = $1, left_at = NULL, is_typing = false, last_active = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      [PARTICIPANT_STATUS.ONLINE, id]
    );
    return result || null;
  },

  async leave(id) {
    const result = await update(
      'UPDATE room_participants SET status = $1, left_at = CURRENT_TIMESTAMP, is_typing = false WHERE id = $2 RETURNING *',
      [PARTICIPANT_STATUS.OFFLINE, id]
    );
    return result || null;
  },

  async remove(id) {
    await deleteQuery('DELETE FROM room_participants WHERE id = $1', [id]);
    return { success: true };
  },

  async isParticipant(roomId, userId) {
    const result = await getOne(
      'SELECT id FROM room_participants WHERE room_id = $1 AND user_id = $2 AND left_at IS NULL',
      [roomId, userId]
    );
    return !!result;
  },

  async isGuestParticipant(roomId, guestId) {
    const result = await getOne(
      'SELECT id FROM room_participants WHERE room_id = $1 AND guest_id = $2 AND left_at IS NULL',
      [roomId, guestId]
    );
    return !!result;
  },
};