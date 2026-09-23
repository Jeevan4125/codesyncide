// src/controllers/taskController.js

const taskModel = require('../models/taskModel');
const { emitTaskEvent } = require('../sockets/taskSocket');

const VALID_PRIORITIES = ['critical', 'high', 'medium', 'low'];
const VALID_STATUSES = ['todo', 'in-progress', 'done'];

function validateTaskInput(body, { partial = false } = {}) {
  const errors = [];

  if (!partial || body.title !== undefined) {
    if (!body.title || !String(body.title).trim()) {
      errors.push('title is required');
    }
  }
  if (body.priority !== undefined && !VALID_PRIORITIES.includes(body.priority)) {
    errors.push(`priority must be one of ${VALID_PRIORITIES.join(', ')}`);
  }
  if (body.status !== undefined && !VALID_STATUSES.includes(body.status)) {
    errors.push(`status must be one of ${VALID_STATUSES.join(', ')}`);
  }
  if (body.dueDate !== undefined && body.dueDate !== null && Number.isNaN(Number(body.dueDate))) {
    errors.push('dueDate must be a timestamp');
  }
  if (body.tags !== undefined && body.tags !== null && !Array.isArray(body.tags)) {
    errors.push('tags must be an array');
  }
  if (body.relatedFiles !== undefined && body.relatedFiles !== null && !Array.isArray(body.relatedFiles)) {
    errors.push('relatedFiles must be an array');
  }

  return errors;
}

// GET /api/tasks?workspaceId=...
async function listTasks(req, res, next) {
  try {
    const { workspaceId } = req.query;
    const tasks = taskModel.listTasks(workspaceId);
    res.json({ tasks });
  } catch (err) {
    next(err);
  }
}

// GET /api/tasks/:id
async function getTask(req, res, next) {
  try {
    const task = taskModel.getTaskById(req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    res.json({ task });
  } catch (err) {
    next(err);
  }
}

// POST /api/tasks
async function createTask(req, res, next) {
  try {
    const errors = validateTaskInput(req.body);
    if (errors.length) return res.status(400).json({ errors });

    const task = taskModel.createTask({
      workspaceId: req.body.workspaceId,
      title: req.body.title.trim(),
      description: req.body.description,
      priority: req.body.priority || 'medium',
      status: req.body.status || 'todo',
      dueDate: req.body.dueDate,
      tags: req.body.tags,
      relatedFiles: req.body.relatedFiles,
      createdBy: req.user?.id, // adjust to your auth middleware's convention
    });

    emitTaskEvent('task:created', task, { workspaceId: task.workspaceId });
    res.status(201).json({ task });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/tasks/:id
async function updateTask(req, res, next) {
  try {
    const errors = validateTaskInput(req.body, { partial: true });
    if (errors.length) return res.status(400).json({ errors });

    const task = taskModel.updateTask(req.params.id, req.body);
    if (!task) return res.status(404).json({ error: 'Task not found' });

    emitTaskEvent('task:updated', task, { workspaceId: task.workspaceId });
    res.json({ task });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/tasks/:id/status  { status }
async function moveTask(req, res, next) {
  try {
    const { status } = req.body;
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ errors: [`status must be one of ${VALID_STATUSES.join(', ')}`] });
    }

    const task = taskModel.updateTask(req.params.id, { status });
    if (!task) return res.status(404).json({ error: 'Task not found' });

    emitTaskEvent('task:moved', task, { workspaceId: task.workspaceId });
    res.json({ task });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/tasks/:id
async function deleteTask(req, res, next) {
  try {
    const existing = taskModel.getTaskById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Task not found' });

    taskModel.deleteTask(req.params.id);

    emitTaskEvent('task:deleted', { id: req.params.id }, { workspaceId: existing.workspaceId });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listTasks,
  getTask,
  createTask,
  updateTask,
  moveTask,
  deleteTask,
};