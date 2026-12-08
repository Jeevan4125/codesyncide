// backend/src/models/taskModel.js
import { query } from '../config/database.js';
import { randomUUID } from 'crypto';

export async function ensureTaskSchema() {
  try {
    await query(`
      CREATE TABLE IF NOT EXISTS tasks (
        id            TEXT PRIMARY KEY,
        workspace_id  TEXT,
        title         TEXT NOT NULL,
        description   TEXT,
        priority      TEXT NOT NULL DEFAULT 'medium',
        status        TEXT NOT NULL DEFAULT 'todo',
        due_date      BIGINT,
        tags          TEXT,
        related_files TEXT,
        created_by    TEXT,
        created_at    BIGINT NOT NULL,
        updated_at    BIGINT NOT NULL
      )
    `);
    await query('CREATE INDEX IF NOT EXISTS idx_tasks_workspace ON tasks(workspace_id)');
  } catch (err) {
    console.warn('[TaskModel] Table creation warning:', err.message);
  }
}

// In-memory fallback for zero-latency operations or offline mode
const inMemoryTasks = new Map();

function rowToTask(row) {
  if (!row) return null;
  return {
    id: row.id,
    workspaceId: row.workspace_id || undefined,
    title: row.title,
    description: row.description || undefined,
    priority: row.priority,
    status: row.status,
    dueDate: row.due_date ? Number(row.due_date) : undefined,
    tags: typeof row.tags === 'string' ? JSON.parse(row.tags) : row.tags || [],
    relatedFiles: typeof row.related_files === 'string' ? JSON.parse(row.related_files) : row.related_files || [],
    createdBy: row.created_by || undefined,
    createdAt: Number(row.created_at || Date.now()),
    updatedAt: Number(row.updated_at || Date.now()),
  };
}

export async function listTasks(workspaceId) {
  try {
    let sql = 'SELECT * FROM tasks';
    const params = [];
    if (workspaceId) {
      sql += ' WHERE workspace_id = $1';
      params.push(workspaceId);
    }
    sql += ' ORDER BY created_at DESC';
    const res = await query(sql, params);
    if (res.rows && res.rows.length) {
      return res.rows.map(rowToTask);
    }
  } catch (err) {
    console.warn('[TaskModel] DB list query failed, fallback to memory:', err.message);
  }

  const all = Array.from(inMemoryTasks.values());
  if (workspaceId) return all.filter((t) => t.workspaceId === workspaceId);
  return all;
}

export async function getTaskById(id) {
  try {
    const res = await query('SELECT * FROM tasks WHERE id = $1', [id]);
    if (res.rows && res.rows[0]) return rowToTask(res.rows[0]);
  } catch {}
  return inMemoryTasks.get(id) || null;
}

export async function createTask(input) {
  const now = Date.now();
  const id = input.id || randomUUID();
  const task = {
    id,
    workspaceId: input.workspaceId || null,
    title: input.title,
    description: input.description || null,
    priority: input.priority || 'medium',
    status: input.status || 'todo',
    dueDate: input.dueDate || null,
    tags: input.tags || [],
    relatedFiles: input.relatedFiles || [],
    createdBy: input.createdBy || null,
    createdAt: now,
    updatedAt: now,
  };

  inMemoryTasks.set(id, task);

  try {
    await query(
      `INSERT INTO tasks (id, workspace_id, title, description, priority, status, due_date, tags, related_files, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        task.id,
        task.workspaceId,
        task.title,
        task.description,
        task.priority,
        task.status,
        task.dueDate,
        JSON.stringify(task.tags),
        JSON.stringify(task.relatedFiles),
        task.createdBy,
        task.createdAt,
        task.updatedAt,
      ]
    );
  } catch (err) {
    console.warn('[TaskModel] DB insert warning, kept in memory:', err.message);
  }

  return task;
}

export async function updateTask(id, updates) {
  const existing = await getTaskById(id);
  if (!existing) return null;

  const updated = {
    ...existing,
    ...updates,
    updatedAt: Date.now(),
  };

  inMemoryTasks.set(id, updated);

  try {
    await query(
      `UPDATE tasks SET title = $1, description = $2, priority = $3, status = $4, due_date = $5, tags = $6, related_files = $7, updated_at = $8
       WHERE id = $9`,
      [
        updated.title,
        updated.description || null,
        updated.priority,
        updated.status,
        updated.dueDate || null,
        JSON.stringify(updated.tags || []),
        JSON.stringify(updated.relatedFiles || []),
        updated.updatedAt,
        id,
      ]
    );
  } catch (err) {
    console.warn('[TaskModel] DB update warning, kept in memory:', err.message);
  }

  return updated;
}

export async function deleteTask(id) {
  inMemoryTasks.delete(id);
  try {
    await query('DELETE FROM tasks WHERE id = $1', [id]);
  } catch (err) {
    console.warn('[TaskModel] DB delete warning:', err.message);
  }
  return true;
}

export default {
  ensureTaskSchema,
  createTask,
  updateTask,
  deleteTask,
  getTaskById,
  listTasks,
};
