// backend/src/modules/team-collaboration/models/Room.js
import { getOne, getAll, insert, update, deleteQuery } from "../../../config/database.js";
import { generateRoomId, generateInviteCode } from "../utils/formatters.js";

export const RoomModel = {
  async create(data) {
    const id = generateRoomId();
    const inviteCode = generateInviteCode();
    
    console.log('📝 [RoomModel.create] Creating room with data:', data);
    
    const result = await insert(
      `INSERT INTO collaboration_rooms (
        id, name, language, is_private, allow_viewers, require_approval,
        owner_id, owner_name, invite_code, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      RETURNING *`,
      [
        id,
        data.name,
        data.language || 'plaintext',
        data.is_private === undefined ? true : data.is_private,
        data.allow_viewers === undefined ? true : data.allow_viewers,
        data.require_approval === undefined ? false : data.require_approval,
        data.owner_id,
        data.owner_name,
        inviteCode,
      ]
    );
    
    console.log('✅ [RoomModel.create] Room created:', result);
    return result;
  },

  async findById(id) {
    return await getOne(
      'SELECT * FROM collaboration_rooms WHERE id = $1 AND is_active = true',
      [id]
    );
  },

  async findByInviteCode(inviteCode) {
    return await getOne(
      'SELECT * FROM collaboration_rooms WHERE invite_code = $1 AND is_active = true',
      [inviteCode]
    );
  },

  async findByOwnerId(ownerId) {
    return await getAll(
      'SELECT * FROM collaboration_rooms WHERE owner_id = $1 AND is_active = true ORDER BY updated_at DESC',
      [ownerId]
    );
  },

  async findByParticipantId(userId) {
    return await getAll(
      `SELECT r.* FROM collaboration_rooms r
       INNER JOIN room_participants p ON r.id = p.room_id
       WHERE p.user_id = $1 AND r.is_active = true
       ORDER BY r.updated_at DESC`,
      [userId]
    );
  },

  async findRoomHistoryByUserId(userId) {
    return await getAll(
      `SELECT r.*, MAX(COALESCE(p.last_active, p.joined_at, r.updated_at)) AS last_visited_at
       FROM collaboration_rooms r
       LEFT JOIN room_participants p
         ON p.room_id = r.id AND p.user_id = $1
       WHERE r.is_active = true
         AND (r.owner_id = $1 OR p.user_id = $1)
       GROUP BY r.id
       ORDER BY last_visited_at DESC`,
      [userId],
    );
  },

  async update(id, data) {
    const fields = [];
    const values = [];
    let paramCounter = 1;

    const fieldMap = {
      name: 'name',
      language: 'language',
      is_private: 'is_private',
      allow_viewers: 'allow_viewers',
      require_approval: 'require_approval',
    };

    for (const [key, dbField] of Object.entries(fieldMap)) {
      if (data[key] !== undefined) {
        fields.push(`${dbField} = $${paramCounter}`);
        if (typeof data[key] === 'boolean') {
          values.push(data[key] ? true : false);
        } else {
          values.push(data[key]);
        }
        paramCounter++;
      }
    }

    if (fields.length === 0) {
      return this.findById(id);
    }

    values.push(id);
    const result = await update(
      `UPDATE collaboration_rooms SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
       WHERE id = $${paramCounter} AND is_active = true
       RETURNING *`,
      values
    );
    
    return result || null;
  },

  async delete(id) {
    await update(
      'UPDATE collaboration_rooms SET is_active = false, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *',
      [id]
    );
    return { success: true };
  },
};