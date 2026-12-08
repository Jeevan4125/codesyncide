// backend/src/controllers/taskController.js
import * as taskModel from '../models/taskModel.js';
import { emitTaskEvent } from '../sockets/taskSocket.js';

function validateTaskInput(body, { partial = false } = {}) {
  const errors = [];
  if (!partial || body.title !== undefined) {
    if (!body.title || !String(body.title).trim()) {
      errors.push('title is required');
    }
  }
  return errors;
}

export async function listTasks(req, res, next) {
  try {
    const { workspaceId } = req.query;
    const tasks = await taskModel.listTasks(workspaceId);
    res.json({ tasks });
  } catch (err) {
    next(err);
  }
}

export async function getTask(req, res, next) {
  try {
    const task = await taskModel.getTaskById(req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    res.json({ task });
  } catch (err) {
    next(err);
  }
}

export async function createTask(req, res, next) {
  try {
    const errors = validateTaskInput(req.body);
    if (errors.length) return res.status(400).json({ errors });

    const task = await taskModel.createTask({
      id: req.body.id,
      workspaceId: req.body.workspaceId,
      title: req.body.title.trim(),
      description: req.body.description,
      priority: req.body.priority || 'medium',
      status: req.body.status || 'todo',
      dueDate: req.body.dueDate,
      tags: req.body.tags,
      relatedFiles: req.body.relatedFiles,
      createdBy: req.user?.id,
    });

    emitTaskEvent('task:created', task, { workspaceId: task.workspaceId });
    res.status(201).json({ task });
  } catch (err) {
    next(err);
  }
}

export async function updateTask(req, res, next) {
  try {
    const errors = validateTaskInput(req.body, { partial: true });
    if (errors.length) return res.status(400).json({ errors });

    const task = await taskModel.updateTask(req.params.id, req.body);
    if (!task) return res.status(404).json({ error: 'Task not found' });

    emitTaskEvent('task:updated', task, { workspaceId: task.workspaceId });
    res.json({ task });
  } catch (err) {
    next(err);
  }
}

export async function moveTask(req, res, next) {
  try {
    const { status } = req.body;
    const task = await taskModel.updateTask(req.params.id, { status });
    if (!task) return res.status(404).json({ error: 'Task not found' });

    emitTaskEvent('task:moved', task, { workspaceId: task.workspaceId });
    res.json({ task });
  } catch (err) {
    next(err);
  }
}

export async function deleteTask(req, res, next) {
  try {
    await taskModel.deleteTask(req.params.id);
    emitTaskEvent('task:deleted', { id: req.params.id }, { workspaceId: req.body?.workspaceId });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}
