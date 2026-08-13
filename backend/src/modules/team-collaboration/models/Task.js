// backend/src/modules/team-collaboration/models/Task.js
import { getOne, getAll, insert, update, deleteQuery } from "../../../config/database.js";
import { generateTaskId } from "../utils/formatters.js";
import { TASK_STATUS, TASK_PRIORITY } from '../constants/index.js';

export const TaskModel = {
  async create(data) {
    const id = generateTaskId();
    
    const result = await insert(
      `INSERT INTO room_tasks (
        id, room_id, title, description, status, priority,
        assigned_user_id, assigned_guest_id, assigned_name,
        created_by_id, created_by_name, due_date, progress,
        created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      RETURNING *`,
      [
        id,
        data.room_id,
        data.title,
        data.description || null,
        data.status || TASK_STATUS.TODO,
        data.priority || TASK_PRIORITY.MEDIUM,
        data.assigned_user_id || null,
        data.assigned_guest_id || null,
        data.assigned_name || null,
        data.created_by_id,
        data.created_by_name,
        data.due_date || null,
        data.progress || 0,
      ]
    );
    
    return result || null;
  },

  async findById(id) {
    return await getOne('SELECT * FROM room_tasks WHERE id = $1', [id]);
  },

  async findByRoom(roomId, status = null) {
    let query = 'SELECT * FROM room_tasks WHERE room_id = $1';
    const params = [roomId];
    
    if (status) {
      query += ' AND status = $2';
      params.push(status);
    }
    
    query += ' ORDER BY priority DESC, created_at ASC';
    
    return await getAll(query, params);
  },

  async update(id, data) {
    const fields = [];
    const values = [];
    let paramCounter = 1;

    const fieldMap = {
      title: 'title',
      description: 'description',
      status: 'status',
      priority: 'priority',
      assigned_user_id: 'assigned_user_id',
      assigned_guest_id: 'assigned_guest_id',
      assigned_name: 'assigned_name',
      due_date: 'due_date',
      progress: 'progress',
    };

    for (const [key, dbField] of Object.entries(fieldMap)) {
      if (data[key] !== undefined) {
        fields.push(`${dbField} = $${paramCounter}`);
        values.push(data[key]);
        paramCounter++;
      }
    }

    if (fields.length === 0) {
      return this.findById(id);
    }

    values.push(id);
    const result = await update(
      `UPDATE room_tasks SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
       WHERE id = $${paramCounter}
       RETURNING *`,
      values
    );
    
    return result || null;
  },

  async delete(id) {
    await deleteQuery('DELETE FROM room_tasks WHERE id = $1', [id]);
    return { success: true };
  },

  async addComment(taskId, userId, guestId, username, content) {
    const id = generateTaskId();
    
    await insert(
      'INSERT INTO task_comments (id, task_id, user_id, guest_id, username, content, created_at) VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)',
      [id, taskId, userId || null, guestId || null, username, content]
    );
    
    return this.findById(taskId);
  },

  async getComments(taskId) {
    return await getAll(
      'SELECT * FROM task_comments WHERE task_id = $1 ORDER BY created_at ASC',
      [taskId]
    );
  },
};