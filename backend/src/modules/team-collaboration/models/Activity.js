// backend/src/modules/team-collaboration/models/Activity.js
import { getOne, getAll, insert } from "../../../config/database.js";
import { generateMessageId } from "../utils/formatters.js";

export const ActivityModel = {
  async create(data) {
    const id = generateMessageId();
    
    const result = await insert(
      `INSERT INTO room_activity (
        id, room_id, user_id, guest_id, username, activity_type, details
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *`,
      [
        id,
        data.room_id,
        data.user_id || null,
        data.guest_id || null,
        data.username,
        data.activity_type,
        data.details ? JSON.stringify(data.details) : null,
      ]
    );
    
    return result || null;
  },

  async findById(id) {
    return await getOne('SELECT * FROM room_activity WHERE id = $1', [id]);
  },

  async findByRoom(roomId, limit = 50) {
    return await getAll(
      `SELECT * FROM room_activity
       WHERE room_id = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [roomId, limit]
    );
  },

  async findByRoomAfter(roomId, afterDate) {
    return await getAll(
      `SELECT * FROM room_activity
       WHERE room_id = $1 AND created_at > $2
       ORDER BY created_at ASC`,
      [roomId, afterDate]
    );
  },
};