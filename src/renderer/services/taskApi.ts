// src/renderer/services/taskApi.ts
// Thin client for the backend task API + socket sync.
// Replaces/extends the local-only taskService with a networked version.

import { io, Socket } from 'socket.io-client';
import { CodeSyncTask, TaskStatus, TaskPriority, TaskFileReference } from '../types/task';

const getRawServerUrl = () => {
  const url = (import.meta.env.VITE_API_URL as string) || 'http://localhost:5000';
  return url.replace(/\/+$/, '').replace(/\/api$/, '');
};
const API_BASE = `${getRawServerUrl()}/api`;
const SOCKET_URL = getRawServerUrl();

let socket: Socket | null = null;

export function connectTaskSocket(workspaceId: string, handlers: {
  onCreated?: (task: CodeSyncTask) => void;
  onUpdated?: (task: CodeSyncTask) => void;
  onMoved?: (task: CodeSyncTask) => void;
  onDeleted?: (payload: { id: string }) => void;
}) {
  if (!socket) {
    socket = io(SOCKET_URL, { transports: ['websocket'] });
  }

  socket.emit('task:join', workspaceId);

  if (handlers.onCreated) socket.on('task:created', handlers.onCreated);
  if (handlers.onUpdated) socket.on('task:updated', handlers.onUpdated);
  if (handlers.onMoved) socket.on('task:moved', handlers.onMoved);
  if (handlers.onDeleted) socket.on('task:deleted', handlers.onDeleted);

  return () => {
    if (!socket) return;
    socket.emit('task:leave', workspaceId);
    if (handlers.onCreated) socket.off('task:created', handlers.onCreated);
    if (handlers.onUpdated) socket.off('task:updated', handlers.onUpdated);
    if (handlers.onMoved) socket.off('task:moved', handlers.onMoved);
    if (handlers.onDeleted) socket.off('task:deleted', handlers.onDeleted);
  };
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.errors?.join(', ') || body.error || `Request failed (${res.status})`);
  }
  if (res.status === 204) return undefined as unknown as T;
  return res.json();
}

export interface CreateTaskInput {
  workspaceId?: string;
  title: string;
  description?: string;
  priority?: TaskPriority;
  status?: TaskStatus;
  dueDate?: number;
  tags?: string[];
  relatedFiles?: TaskFileReference[];
}

export const taskApi = {
  list: (workspaceId?: string) =>
    request<{ tasks: CodeSyncTask[] }>(`/tasks${workspaceId ? `?workspaceId=${workspaceId}` : ''}`)
      .then(r => r.tasks),

  create: (input: CreateTaskInput) =>
    request<{ task: CodeSyncTask }>('/tasks', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then(r => r.task),

  update: (id: string, updates: Partial<CreateTaskInput>) =>
    request<{ task: CodeSyncTask }>(`/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }).then(r => r.task),

  move: (id: string, status: TaskStatus) =>
    request<{ task: CodeSyncTask }>(`/tasks/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }).then(r => r.task),

  remove: (id: string) => request<void>(`/tasks/${id}`, { method: 'DELETE' }),
};