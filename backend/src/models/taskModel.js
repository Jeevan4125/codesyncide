// src/models/taskModel.js
// Raw SQL model (better-sqlite3) for CodeSync tasks.
// Assumes `db` is a better-sqlite3 Database instance exported from your db/config module.

const db = require('../config/database'); // adjust path to match your existing config module
const { randomUUID } = require('crypto');

// ---- Schema ----------------------------------------------------------
// Run once at startup (call ensureTaskSchema() from server.js/app.js bootstrap)
function ensureTaskSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id            TEXT PRIMARY KEY,
      workspace_id  TEXT,
      title         TEXT NOT NULL,
      description   TEXT,
      priority      TEXT NOT NULL DEFAULT 'medium',
      status        TEXT NOT NULL DEFAULT 'todo',
      due_date      INTEGER,
      tags          TEXT,            -- JSON array
      related_files TEXT,            -- JSON array of {path,name,startLine,endLine}
      created_by    TEXT,
      created_at    INTEGER NOT NULL,
      updated_at    INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_workspace ON tasks(workspace_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
    CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);
  `);
}

// ---- Row <-> Task mapping ---------------------------------------------
function rowToTask(row) {
  if (!row) return null;
  return {
    id: row.id,
    workspaceId: row.workspace_id || undefined,
    title: row.title,
    description: row.description || undefined,
    priority: row.priority,
    status: row.status,
    dueDate: row.due_date || undefined,
    tags: row.tags ? JSON.parse(row.tags) : undefined,
    relatedFiles: row.related_files ? JSON.parse(row.related_files) : undefined,
    createdBy: row.created_by || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ---- Queries ------------------------------------------------------------
const statements = {
  insert: db.prepare(`
    INSERT INTO tasks (
      id, workspace_id, title, description, priority, status,
      due_date, tags, related_files, created_by, created_at, updated_at
    ) VALUES (
      @id, @workspaceId, @title, @description, @priority, @status,
      @dueDate, @tags, @relatedFiles, @createdBy, @createdAt, @updatedAt
    )
  `),
  update: db.prepare(`
    UPDATE tasks SET
      title = @title,
      description = @description,
      priority = @priority,
      status = @status,
      due_date = @dueDate,
      tags = @tags,
      related_files = @relatedFiles,
      updated_at = @updatedAt
    WHERE id = @id
  `),
  delete: db.prepare(`DELETE FROM tasks WHERE id = ?`),
  getById: db.prepare(`SELECT * FROM tasks WHERE id = ?`),
  listByWorkspace: db.prepare(`
    SELECT * FROM tasks WHERE workspace_id = ? ORDER BY created_at DESC
  `),
  listAll: db.prepare(`SELECT * FROM tasks ORDER BY created_at DESC`),
};

function createTask({ workspaceId, title, description, priority = 'medium', status = 'todo', dueDate, tags, relatedFiles, createdBy }) {
  const now = Date.now();
  const row = {
    id: randomUUID(),
    workspaceId: workspaceId || null,
    title,
    description: description || null,
    priority,
    status,
    dueDate: dueDate || null,
    tags: tags && tags.length ? JSON.stringify(tags) : null,
    relatedFiles: relatedFiles && relatedFiles.length ? JSON.stringify(relatedFiles) : null,
    createdBy: createdBy || null,
    createdAt: now,
    updatedAt: now,
  };
  statements.insert.run(row);
  return rowToTask(statements.getById.get(row.id));
}

function updateTask(id, updates) {
  const existing = statements.getById.get(id);
  if (!existing) return null;

  const merged = {
    id,
    title: updates.title ?? existing.title,
    description: (updates.description ?? (existing.description || undefined)) || null,
    priority: updates.priority ?? existing.priority,
    status: updates.status ?? existing.status,
    dueDate: (updates.dueDate ?? existing.due_date) || null,
    tags: updates.tags !== undefined
      ? (updates.tags && updates.tags.length ? JSON.stringify(updates.tags) : null)
      : existing.tags,
    relatedFiles: updates.relatedFiles !== undefined
      ? (updates.relatedFiles && updates.relatedFiles.length ? JSON.stringify(updates.relatedFiles) : null)
      : existing.related_files,
    updatedAt: Date.now(),
  };

  statements.update.run(merged);
  return rowToTask(statements.getById.get(id));
}

function deleteTask(id) {
  const existing = statements.getById.get(id);
  if (!existing) return false;
  statements.delete.run(id);
  return true;
}

function getTaskById(id) {
  return rowToTask(statements.getById.get(id));
}

function listTasks(workspaceId) {
  const rows = workspaceId
    ? statements.listByWorkspace.all(workspaceId)
    : statements.listAll.all();
  return rows.map(rowToTask);
}

module.exports = {
  ensureTaskSchema,
  createTask,
  updateTask,
  deleteTask,
  getTaskById,
  listTasks,
};